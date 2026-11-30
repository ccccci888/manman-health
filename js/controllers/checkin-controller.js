/*
 * C09 CheckinController 每日打卡
 * 同一日期全库唯一：再次保存直接覆盖 items，不追加记录。
 * 打卡项是保存时刻的应服清单快照，药品之后归档不会改写历史。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;

  function readAll() {
    var list = C.storage.read(K.CHECKINS);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.CHECKINS, list);
    return list;
  }

  C.controllers = C.controllers || {};
  C.controllers.checkin = {
    list: function () {
      return readAll().slice().sort(function (a, b) {
        return String(b.date).localeCompare(String(a.date));
      });
    },
    getByDate: function (key) {
      var found = readAll().filter(function (item) { return item.date === key; });
      return found.length ? found[0] : null;
    },
    summaryOfDate: function (key) {
      return C.entities.checkin.summary(this.getByDate(key));
    },
    /* 口径 C-10：当日有打卡记录即算「有活动」，不看已服几项；花园判定与水滴来源共用 */
    hasTakenOn: function (key) {
      var record = this.getByDate(key);
      return !!record && Array.isArray(record.items) && record.items.length > 0;
    },
    /* medicines：当日未归档药品；takenMap：{medicineId: boolean} */
    save: function (key, medicines, takenMap) {
      var existing = this.getByDate(key);
      var result = C.entities.checkin.build(key, medicines, takenMap, existing ? existing.id : null);
      if (!result.valid) return result;

      var list = readAll();
      var replaced = false;
      var next = list.map(function (item) {
        if (item.date === key) {
          replaced = true;
          return result.value;
        }
        return item;
      });
      saveAll(replaced ? next : next.concat([result.value]));
      return result;
    }
  };
}(window));

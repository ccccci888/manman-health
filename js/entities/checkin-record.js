/*
 * E06 CheckinRecord 打卡记录 / E07 CheckinItem 打卡项
 * 字段与约束见设计 4.2.6–4.2.7：同一日期全库唯一，同日再次保存覆盖该记录。
 * 打卡项只存 medicineId 与 taken，名称与图片在渲染时反查，改药名不会让历史错位。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;
  var date = C.utils.date;

  /* 摘要统一走 V05：应服/已服/是否全服三件事只有这一处口径 */
  function summary(record) {
    var items = record && Array.isArray(record.items) ? record.items : [];
    var takenCount = items.filter(function (item) { return item.taken; }).length;
    return C.valueObjects.checkinSummary.create({
      total: items.length,
      takenCount: takenCount
    });
  }

  C.entities.checkin = {
    summary: summary,
    /* medicines：当日未归档药品清单；takenMap：{medicineId: boolean} */
    build: function (dateKey, medicines, takenMap, existingId) {
      var key = String(dateKey || '');
      var validDate = /^\d{4}-\d{2}-\d{2}$/.test(key) && date.fromInput(key + 'T00:00') !== null;
      if (!validDate) return { valid: false, errors: { date: '打卡日期无效' }, value: null };
      if (!medicines.length) return { valid: false, errors: { items: '台账为空时不生成打卡记录' }, value: null };

      var map = takenMap || {};
      return {
        valid: true,
        errors: {},
        value: {
          id: existingId || C.utils.id.next('chk'),
          date: key,
          items: medicines.map(function (medicine) {
            return { medicineId: medicine.id, taken: !!map[medicine.id] };
          })
        }
      };
    },
    isFullDay: function (record) {
      return !!record && Array.isArray(record.items) && record.items.length > 0;
    },
    text: function (record) {
      var s = summary(record);
      return s.total ? '打卡 ' + s.label() : '无服药任务';
    }
  };
}(window));

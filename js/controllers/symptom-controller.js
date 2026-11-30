/*
 * C04 SymptomController 症状日志
 * 归属日取 recordedAt 的日期部分；列表按时间倒序，便于「最近」与历史分组共用。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var date = C.utils.date;

  function readAll() {
    var list = C.storage.read(K.SYMPTOM_LOGS);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.SYMPTOM_LOGS, list);
    return list;
  }

  /* 同一分钟记两条按 id 倒序兜底，见 diet-controller 里同样的处理 */
  function desc(list) {
    return list.slice().sort(function (a, b) {
      var byTime = String(b.recordedAt).localeCompare(String(a.recordedAt));
      if (byTime !== 0) return byTime;
      return String(b.id).localeCompare(String(a.id));
    });
  }

  C.controllers = C.controllers || {};
  C.controllers.symptom = {
    list: function () { return desc(readAll()); },
    listByDate: function (key) {
      return desc(readAll().filter(function (item) { return date.keyOfInput(item.recordedAt) === key; }));
    },
    listRange: function (startKey, endKey) {
      return desc(readAll().filter(function (item) {
        var key = date.keyOfInput(item.recordedAt);
        return key >= startKey && key <= endKey;
      }));
    },
    byId: function (id) {
      var found = readAll().filter(function (item) { return item.id === id; });
      return found.length ? found[0] : null;
    },
    create: function (input) {
      var activeIds = C.controllers.disease.listActive().map(function (item) { return item.id; });
      var result = C.entities.symptom.create(input, { activeDiseaseIds: activeIds });
      if (!result.valid) return result;
      saveAll(readAll().concat([result.value]));
      return result;
    },
    update: function (id, input) {
      var list = readAll();
      var existing = null;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) existing = list[i];
      }
      if (!existing) return { valid: false, errors: { description: '这条记录已经不在了' }, value: null };

      var result = C.entities.symptom.update(existing, input);
      if (!result.valid) return result;
      saveAll(list.map(function (item) { return item.id === id ? result.value : item; }));
      return result;
    },
    remove: function (id) {
      saveAll(readAll().filter(function (item) { return item.id !== id; }));
      return true;
    }
  };
}(window));

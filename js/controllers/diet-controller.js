/*
 * C05 DietController 饮食日志
 * 三餐规律只统计 breakfast/lunch/dinner；加餐照常记录，但不计入「吃了几餐」。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var date = C.utils.date;

  var MAIN_MEALS = ['breakfast', 'lunch', 'dinner'];
  var MEAL_LABEL = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };

  function readAll() {
    var list = C.storage.read(K.DIET_LOGS);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.DIET_LOGS, list);
    return list;
  }

  /*
   * 时间倒序；同一分钟内记两条时用 id 兜底。
   * 少了这个兜底，两条 recordedAt 相同的记录顺序取决于引擎的稳定性，
   * 「今天最近一餐」会随机指向其中一条——保存完却看不到刚存的那条。
   * id 是 /^前缀_/ + 定长时间戳 + 计数，字典序即创建顺序，可安全用来比较。
   */
  function desc(list) {
    return list.slice().sort(function (a, b) {
      var byTime = String(b.recordedAt).localeCompare(String(a.recordedAt));
      if (byTime !== 0) return byTime;
      return String(b.id).localeCompare(String(a.id));
    });
  }

  C.controllers = C.controllers || {};
  C.controllers.diet = {
    MEALS: ['breakfast', 'lunch', 'dinner', 'snack'],
    MAIN_MEALS: MAIN_MEALS,
    MEAL_LABEL: MEAL_LABEL,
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
    /* 当天已记录的餐次集合，用于餐次胶囊条与三餐规律 */
    mealsOfDate: function (key) {
      var seen = {};
      this.listByDate(key).forEach(function (item) { seen[item.mealType] = true; });
      return seen;
    },
    mainMealCount: function (key) {
      var seen = this.mealsOfDate(key);
      return MAIN_MEALS.filter(function (meal) { return seen[meal]; }).length;
    },
    create: function (input) {
      var result = C.entities.diet.create(input);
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
      if (!existing) return { valid: false, errors: { content: '这条记录已经不在了' }, value: null };

      var result = C.entities.diet.update(existing, input);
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

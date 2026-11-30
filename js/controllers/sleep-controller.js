/*
 * C06 SleepController 睡眠日志
 * 跨天判定与时长计算放在实体 E04 里，本层只负责归属日排序与持久化，
 * 保证「表单预览的时长」和「存进去的时长」用的是同一段逻辑。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var date = C.utils.date;

  function readAll() {
    var list = C.storage.read(K.SLEEP_LOGS);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.SLEEP_LOGS, list);
    return list;
  }

  /* 同一分钟入睡的两条按 id 倒序兜底，见 diet-controller 里同样的处理 */
  function desc(list) {
    return list.slice().sort(function (a, b) {
      var byTime = String(b.bedTime).localeCompare(String(a.bedTime));
      if (byTime !== 0) return byTime;
      return String(b.id).localeCompare(String(a.id));
    });
  }

  /*
   * 旧版本允许单次睡眠到 47:59，历史库里可能留着「31 小时 34 分」这类记录。
   * 不猜、不删、不悄悄改数——统一打上「待核对」，从统计里排除，由用户进编辑页改时间。
   */
  function isOutOfRange(log) {
    var max = C.constants.LIMITS.SLEEP_MAX_MINUTES;
    var minutes = Number(log && log.durationMinutes);
    return !(isFinite(minutes) && minutes >= 1 && minutes <= max);
  }

  function usable(list) {
    return list.filter(function (log) { return !isOutOfRange(log); });
  }

  function durationText(log) {
    return isOutOfRange(log) ? '时长待核对' : date.formatMinutes(log.durationMinutes);
  }

  C.controllers = C.controllers || {};
  C.controllers.sleep = {
    resolve: C.entities.sleep.resolve,
    isOutOfRange: isOutOfRange,
    durationText: durationText,
    list: function () { return desc(readAll()); },
    /* 供统计使用：剔除时长超限的历史记录 */
    listUsable: function () { return desc(usable(readAll())); },
    listByDate: function (key) {
      return desc(readAll().filter(function (item) { return item.sleepDate === key; }));
    },
    listRange: function (startKey, endKey) {
      return desc(readAll().filter(function (item) {
        return item.sleepDate >= startKey && item.sleepDate <= endKey;
      }));
    },
    byId: function (id) {
      var found = readAll().filter(function (item) { return item.id === id; });
      return found.length ? found[0] : null;
    },
    /* 昨夜：入睡日 = 今天 − 1，用于睡眠页顶部大卡 */
    lastNight: function () {
      var key = date.addDays(date.todayKey(), -1);
      var logs = this.listByDate(key);
      if (logs.length) return logs[0];
      var all = this.list();
      return all.length ? all[0] : null;
    },
    averageMinutesOfDate: function (key) {
      var logs = this.listByDate(key);
      if (!logs.length) return null;
      var total = logs.reduce(function (sum, item) { return sum + item.durationMinutes; }, 0);
      return total / logs.length;
    },
    create: function (input) {
      var result = C.entities.sleep.create(input);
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
      if (!existing) return { valid: false, errors: { bedTime: '这条记录已经不在了' }, value: null };

      var result = C.entities.sleep.update(existing, input);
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

/*
 * C11 IndexController 健康指数
 * 严格按设计 9.3.3 的伪代码实现，四个维度的边界值都有注释标注口径编号。
 * 这是一段被首页、历史分组反复调用的纯计算，不写入任何存储键。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;

  function settings() {
    return C.storage.read(K.SETTINGS);
  }

  function calcDaily(key) {
    var dietLogs = C.controllers.diet.listByDate(key);
    /* 时长超限的历史记录不参与计分，否则一条 31 小时的旧数据会把睡眠维度判成 5 分 */
    var sleepLogs = C.controllers.sleep.listByDate(key).filter(function (log) {
      return !C.controllers.sleep.isOutOfRange(log);
    });
    var checkin = C.controllers.checkin.getByDate(key);
    var activeMeds = C.controllers.medicine.listActive();
    var targetMinutes = Number(settings().sleepTargetHours) * 60;

    /* 1 饮食规律：三餐各算一次，加餐不参与 */
    var meals = {};
    dietLogs.forEach(function (log) {
      if (log.mealType === 'breakfast' || log.mealType === 'lunch' || log.mealType === 'dinner') {
        meals[log.mealType] = true;
      }
    });
    var mealCount = Object.keys(meals).length;
    var dietScore = mealCount === 3 ? 25 : mealCount === 2 ? 15 : mealCount === 1 ? 5 : 0;

    /* 2 忌口遵守：无饮食记录直接 0（C-02），命中条数按记录数算 */
    var tabooScore = 0;
    if (dietLogs.length > 0) {
      var activeTags = C.controllers.disease.tabooUnion();
      var hitCount = dietLogs.filter(function (log) {
        return (log.tabooTags || []).some(function (tag) { return activeTags.indexOf(tag) >= 0; });
      }).length;
      tabooScore = hitCount === 0 ? 25 : hitCount === 1 ? 10 : 0;
    }

    /* 3 睡眠充足：同日多条取均值，与目标比较 */
    var sleepScore = 0;
    if (sleepLogs.length > 0) {
      var totalMinutes = sleepLogs.reduce(function (sum, log) { return sum + log.durationMinutes; }, 0);
      var diff = Math.abs(totalMinutes / sleepLogs.length - targetMinutes);
      sleepScore = diff < 1e-6 ? 25 : diff < 60 ? 15 : 5;
    }

    /* 4 按时服药：历史快照优先，全空日优先判 0（C-05） */
    var items = checkin && Array.isArray(checkin.items) ? checkin.items : [];
    var hasItems = items.length > 0;
    var takenCount = items.filter(function (item) { return item.taken; }).length;
    var allDimsEmpty = dietLogs.length === 0 && sleepLogs.length === 0 && !hasItems && activeMeds.length === 0;

    var medicationScore;
    if (allDimsEmpty) medicationScore = 0;
    else if (hasItems) medicationScore = takenCount === items.length ? 25 : takenCount > 0 ? 10 : 0;
    else if (activeMeds.length === 0) medicationScore = 25;
    else medicationScore = 0;

    var total = dietScore + tabooScore + sleepScore + medicationScore;
    return C.valueObjects.healthIndex.create({
      total: total,
      dietScore: dietScore,
      tabooScore: tabooScore,
      sleepScore: sleepScore,
      medicationScore: medicationScore
    });
  }

  /* 区间批量计算，供历史分组与趋势图使用；最多 120 天，避免误传拖慢渲染 */
  function calcRange(startKey, endKey) {
    var keys = C.utils.date.rangeKeys(startKey, endKey, 120);
    return keys.map(function (key) {
      return { date: key, index: calcDaily(key) };
    });
  }

  /* 连续达标：今日不达标即为 0，空日总分为 0 会自然中断（设计 9.4.1） */
  function calcStreak(todayKey) {
    var today = todayKey || C.utils.date.todayKey();
    var days = 0;
    var cursor = today;
    while (days < 400) {
      if (!calcDaily(cursor).qualified) break;
      days += 1;
      cursor = C.utils.date.addDays(cursor, -1);
    }
    return days;
  }

  /* 本周范围：周一至周日（设计 9.4.2） */
  function weekRange(todayKey) {
    var day = C.utils.date.weekdayIndex(todayKey);
    var monday = C.utils.date.addDays(todayKey, 1 - day);
    return { start: monday, end: C.utils.date.addDays(monday, 6) };
  }

  function mean(list) {
    return list.reduce(function (sum, item) { return sum + item; }, 0) / list.length;
  }

  /* 本周四项指标：有效天数、平均睡眠、平均不适、服药依从（口径见 9.4.2） */
  function calcWeekly(todayKey) {
    var today = todayKey || C.utils.date.todayKey();
    var range = weekRange(today);
    var keys = C.utils.date.rangeKeys(range.start, range.end, 7);
    var activeDays = 0;
    var sleepDaily = [];
    var severityDaily = [];
    var adherenceDays = 0;
    var hasActiveMeds = C.controllers.medicine.listActive().length > 0;

    keys.forEach(function (key) {
      if (key > today) return;
      var symptom = C.controllers.symptom.listByDate(key);
      var diet = C.controllers.diet.listByDate(key);
      /* 同 calcDaily：时长待核对的记录不计入有效日，也不进均值 */
      var sleep = C.controllers.sleep.listByDate(key).filter(function (log) {
        return !C.controllers.sleep.isOutOfRange(log);
      });

      if (symptom.length || diet.length || sleep.length) activeDays += 1;

      if (sleep.length) {
        var minutes = sleep.reduce(function (sum, log) { return sum + log.durationMinutes; }, 0);
        sleepDaily.push(minutes / sleep.length);
      }
      if (symptom.length) {
        var severity = symptom.reduce(function (sum, log) { return sum + log.severity; }, 0);
        severityDaily.push(severity / symptom.length);
      }

      var checkin = C.controllers.checkin.getByDate(key);
      var taken = checkin && Array.isArray(checkin.items)
        ? checkin.items.some(function (item) { return item.taken; })
        : false;
      if (taken) adherenceDays += 1;
    });

    return C.valueObjects.weeklyMetrics.create({
      start: range.start,
      end: range.end,
      activeDays: activeDays,
      avgSleepHours: sleepDaily.length ? mean(sleepDaily) / 60 : null,
      avgSeverity: severityDaily.length ? mean(severityDaily) : null,
      medicationAdherenceDays: hasActiveMeds ? adherenceDays : null
    });
  }

  C.controllers = C.controllers || {};
  C.controllers.index = {
    calcDaily: calcDaily,
    calcRange: calcRange,
    calcStreak: calcStreak,
    calcWeekly: calcWeekly,
    weekRange: weekRange,
    labelOf: C.valueObjects.healthIndex.labelOf,
    levelOf: C.valueObjects.healthIndex.levelOf,
    hintOf: C.valueObjects.healthIndex.hintOf
  };
}(window));

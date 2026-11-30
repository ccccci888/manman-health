/*
 * C13 GardenController 健康花园
 * 编排点只有三件事：什么时候结算、哪些动作发水滴、状态怎么迁移。
 * 数值封顶、来源去重、字段写入全部落在 E08/E09 里，这一层不重复实现。
 * 花园与水滴始终成对读写，双键事务在 persist() 中完成（设计 7.4、9.7）。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var date = C.utils.date;

  var LOG_SOURCES = ['symptom', 'diet', 'sleep'];

  function readGarden() {
    return C.entities.garden.create(C.storage.read(K.GARDEN));
  }

  function readWallet() {
    return C.entities.wallet.create(C.storage.read(K.WALLET));
  }

  function business(message) {
    var error = new Error(message);
    error.code = 'BUSINESS_RULE';
    return error;
  }

  /* 跨键写入：先各取快照，失败时逆序回滚（先水滴、后花园） */
  function persist(garden, wallet) {
    var gardenSnapshot = C.storage.snapshot(K.GARDEN);
    var walletSnapshot = C.storage.snapshot(K.WALLET);
    try {
      C.storage.write(K.GARDEN, garden.toJSON());
      C.storage.write(K.WALLET, wallet.toJSON());
    } catch (err) {
      try {
        C.storage.restore(K.WALLET, walletSnapshot);
      } catch (walletErr) {
        /* 回滚失败保留原错误，界面上仍提示保存失败 */
      }
      try {
        C.storage.restore(K.GARDEN, gardenSnapshot);
      } catch (gardenErr) {
        /* 同上 */
      }
      throw err;
    }
  }

  function persistWallet(wallet) {
    var snapshot = C.storage.snapshot(K.WALLET);
    try {
      C.storage.write(K.WALLET, wallet.toJSON());
    } catch (err) {
      try {
        C.storage.restore(K.WALLET, snapshot);
      } catch (restoreErr) {
        /* 保留原错误 */
      }
      throw err;
    }
  }

  /* 单日事实：记录条数只数三类日志，打卡单独记（口径 C-10） */
  function dayFact(day, watered) {
    var count =
      C.controllers.symptom.listByDate(day).length +
      C.controllers.diet.listByDate(day).length +
      C.controllers.sleep.listByDate(day).length;
    return {
      day: day,
      recordCount: count,
      watered: !!watered,
      hasRecord: count > 0,
      hasTaken: C.controllers.checkin.hasTakenOn(day)
    };
  }

  /* 花园「有记录」口径 C-10：三类日志任一，或当日有打卡 */
  function hasActivityOn(day) {
    if (!day) return false;
    return (
      C.controllers.symptom.listByDate(day).length > 0 ||
      C.controllers.diet.listByDate(day).length > 0 ||
      C.controllers.sleep.listByDate(day).length > 0 ||
      C.controllers.checkin.hasTakenOn(day)
    );
  }

  /* 回退到「当前阶段的前一阶段的起点」；种子阶段无前一阶段，保持 0 */
  function rollbackTarget(growthPoints) {
    if (growthPoints >= 360) return 200;
    if (growthPoints >= 200) return 80;
    if (growthPoints >= 80) return 0;
    return 0;
  }

  /*
   * 状态迁移的唯一编排点：枯萎计数、两次枯萎后的成长回退都在这里，
   * status 最终仍由 E08.setStatus() 写入（设计 4.2.8）。
   */
  function applyStatus(garden, next) {
    var previous = garden.status;
    if (next === previous) return next;

    if (next === 'wilted') garden.bumpWilt();
    if (previous === 'wilted' && next === 'thirsty' && garden.wiltCount >= 2) {
      garden.addGrowth(rollbackTarget(garden.growthPoints) - garden.growthPoints);
    }
    garden.setStatus(next);
    return next;
  }

  /* 判定顺序见设计 9.7.4：锁存态先看恢复出口，再看无记录天数，最后看水分区间 */
  function evaluateStatus(garden, today, facts) {
    var prev = facts && facts.length >= 2 ? facts[facts.length - 2] : null;
    var noRecordDays = date.dayDiff(garden.lastRecordDate, today);

    if (garden.status === 'sick') {
      if (prev && prev.recordCount >= 2 && prev.watered) return 'thirsty';
      if (garden.water < 10 || noRecordDays >= 7) return 'wilted';
      return 'sick';
    }

    if (garden.status === 'wilted') {
      if (
        garden.waterStreak >= 3 &&
        garden.water >= 30 &&
        hasActivityOn(garden.lastWaterDate)
      ) {
        return 'thirsty';
      }
      return 'wilted';
    }

    if (noRecordDays >= 7) return 'wilted';
    if (noRecordDays >= 3) return 'sick';

    if (garden.water >= 60 && noRecordDays <= 2) return 'healthy';
    if (garden.water >= 30) return 'thirsty';
    if (garden.water >= 10) return 'sick';
    return 'wilted';
  }

  /*
   * 惰性结算：按 lastSettleDate 逐日递推，不一次性合并扣减。
   * 扣减以日初状态为准，所以先 applyDailyDecay 再判定状态（设计 9.7.3）。
   */
  function settle(todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    var garden = readGarden();
    var wallet = readWallet();
    var startDate = garden.lastSettleDate;
    var diff = date.dayDiff(startDate, today);
    var walletReset = wallet.resetForDate(today);

    if (diff <= 0) {
      if (walletReset) persistWallet(wallet);
      return garden;
    }

    /* 首个待结算日的前一日：上次结算日，供生病恢复（T6）判断 prev */
    var facts = [dayFact(startDate, garden.lastWaterDate === startDate)];

    for (var i = 1; i <= diff; i += 1) {
      var day = date.addDays(startDate, i);
      garden.applyDailyDecay(1);
      garden.resetDailyWaterIfNeeded(day);

      var fact = dayFact(day, garden.lastWaterDate === day);
      if (fact.hasRecord || fact.hasTaken) garden.setLastRecordDate(day);
      facts.push(fact);

      applyStatus(garden, evaluateStatus(garden, day, facts));
      garden.setLastSettleDate(day);
    }

    persist(garden, wallet);
    return garden;
  }

  function grant(amount, source, today) {
    var wallet = readWallet();
    var granted = wallet.earn(amount, source, today);
    if (granted > 0) persistWallet(wallet);
    return granted;
  }

  /*
   * 进入首页：先结算，再发「每日首次进入」的 1 滴。
   * 指数水滴由调用方在 calcDaily 之后调 grantForIndex，两处共用 E09 的当日上限与去重。
   */
  function onHomeEnter(todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    settle(today);
    grant(1, 'home', today);
    return getView(today);
  }

  /* 记录类动作：更新最后有记录日期，并发 1 滴（同一来源每日只发一次） */
  function recordActivity(source, today) {
    var garden = readGarden();
    var wallet = readWallet();
    var touched = false;

    if (garden.lastRecordDate < today) {
      garden.setLastRecordDate(today);
      touched = true;
    }

    var granted = wallet.earn(1, source, today);
    if (touched || granted > 0) persist(garden, wallet);
    return granted;
  }

  function onLogCreated(type, todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    if (LOG_SOURCES.indexOf(type) === -1) return 0;
    return recordActivity(type, today);
  }

  function onCheckinDone(todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    return recordActivity('checkin', today);
  }

  /* 指数奖励：low 与 high 算作同一逻辑来源，先 1 后补 1，合计不超过 2 */
  function grantForIndex(result, todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    if (!result) return 0;

    var wallet = readWallet();
    var reset = wallet.resetForDate(today);
    var hasLow = wallet.has('index_low');
    var hasHigh = wallet.has('index_high');
    var granted = 0;

    if (result.total >= 85) {
      if (!hasHigh) granted = wallet.earn(hasLow ? 1 : 2, 'index_high', today);
    } else if (result.total >= 70) {
      if (!hasLow && !hasHigh) granted = wallet.earn(1, 'index_low', today);
    }

    if (granted > 0 || reset) persistWallet(wallet);
    return granted;
  }

  /*
   * 浇水：校验余额与次数 → 改水分、成长、次数 → 当次判定状态 → 双键提交。
   * 进入首页时 settle 已跑过，这里不再承担跨日结算（设计 9.7.2 说明 6）。
   */
  function water(todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    var garden = readGarden();
    var wallet = readWallet();

    wallet.resetForDate(today);
    garden.resetDailyWaterIfNeeded(today);

    if (wallet.balance <= 0) throw business('水滴不够了，记一条记录就能再得到 1 滴');
    if (!garden.canWaterOn(today)) throw business('今天的 3 次浇水已经用完，明天再来');

    var previousWaterDate = garden.lastWaterDate;
    garden.addWater(30);
    garden.addGrowth(8);
    garden.recordWater(today);
    if (!wallet.spend(1)) throw business('水滴不够了，记一条记录就能再得到 1 滴');

    var yesterday = date.addDays(today, -1);
    var facts = [
      dayFact(yesterday, previousWaterDate === yesterday),
      dayFact(today, true)
    ];
    applyStatus(garden, evaluateStatus(garden, today, facts));

    persist(garden, wallet);
    return getView(today);
  }

  function plantTypeOf() {
    var settings = C.storage.read(K.SETTINGS);
    var key = settings && settings.plantType;
    return C.constants.ENUMS.PLANT.indexOf(key) >= 0 ? key : 'sunflower';
  }

  /*
   * 展示快照：不做任何写入。
   * 读到的是「今天」的视角——昨天的浇水次数与连续天数在这里按日期归一，
   * 避免尚未结算时卡片显示昨天的计数。
   */
  function getView(todayKeyValue) {
    var today = todayKeyValue || date.todayKey();
    var garden = readGarden();
    var wallet = readWallet();

    var countToday = garden.lastWaterDate === today ? garden.waterCountToday : 0;
    var streak = 0;
    if (garden.lastWaterDate) {
      var gap = date.dayDiff(garden.lastWaterDate, today);
      if (gap === 0 || gap === 1) streak = garden.waterStreak;
    }

    var balance = wallet.balance;
    var canWater = balance > 0 && countToday < C.entities.garden.TIMES_LIMIT;
    var blockReason = '';
    if (balance <= 0) blockReason = '水滴不够了，记一条记录就能再得到 1 滴';
    else if (!canWater) blockReason = '今天的 3 次浇水已经用完，明天再来';

    var plantType = plantTypeOf();
    var stage = garden.stage();

    return C.valueObjects.gardenView.create({
      stage: stage,
      condition: garden.status,
      water: garden.water,
      growthPercent: C.entities.garden.growthPercentOf(garden.growthPoints),
      canWater: canWater,
      remainingTimesToday: Math.max(0, C.entities.garden.TIMES_LIMIT - countToday),
      growthPoints: garden.growthPoints,
      growthToNext: C.entities.garden.nextStageAt(garden.growthPoints),
      plantType: plantType,
      plantLabel: C.constants.ENUMS.PLANT_LABEL[plantType] || plantType,
      walletBalance: balance,
      waterCountToday: countToday,
      waterStreak: streak,
      blockReason: blockReason
    });
  }

  C.controllers = C.controllers || {};
  C.controllers.garden = {
    getView: getView,
    settle: settle,
    onHomeEnter: onHomeEnter,
    onLogCreated: onLogCreated,
    onCheckinDone: onCheckinDone,
    grantForIndex: grantForIndex,
    water: water,
    /* 便于测试与调试：暴露判定与回退，不改状态 */
    evaluateStatus: evaluateStatus,
    rollbackTarget: rollbackTarget,
    dayFact: dayFact
  };
}(window));

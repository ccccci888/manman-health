/*
 * E08 GardenState 花园状态
 * 字段与不变量见设计 4.2.8：水分 0–100、四种状态、枯萎次数累计、当日浇水 0–3、连续浇水封顶 3。
 * 这个实体只管「自己的字段怎么变」：封顶、封底、连续天数都在方法里完成，
 * 判定顺序与跨日编排留给 C13，避免实体知道记录与打卡的存在。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var date = C.utils.date;

  var STATUS = ['healthy', 'thirsty', 'sick', 'wilted'];
  var STATUS_LABEL = { healthy: '健康', thirsty: '口渴', sick: '生病', wilted: '枯萎' };
  var STATUS_HINT = {
    healthy: '连续记了几天，叶片很舒展',
    thirsty: '有一点点缺水，浇一次就会好起来',
    sick: '既缺水也有几天没记录了，慢慢补回来',
    wilted: '它现在很需要你，先浇一次水，再随手记一条'
  };

  var STAGE = ['seed', 'sprout', 'bud', 'bloom'];
  var STAGE_LABEL = { seed: '种子', sprout: '幼苗', bud: '花苞', bloom: '盛开' };
  /* 绿萝、薄荷、多肉不会开花：bud 是抽新叶，bloom 是整株长满，
     用「长叶 / 繁茂」而不是「花苞 / 盛开」。 */
  var FOLIAGE_STAGE_LABEL = { seed: '种子', sprout: '幼苗', bud: '长叶', bloom: '繁茂' };
  var FLOWERING_PLANTS = { sunflower: true, daisy: true };
  var STAGE_START = { seed: 0, sprout: 80, bud: 200, bloom: 360 };

  var WATER_MAX = 100;
  var GROWTH_MAX = 360;
  var TIMES_LIMIT = 3;
  var STREAK_LIMIT = 3;
  var DECAY = { healthy: 20, thirsty: 20, sick: 30, wilted: 20 };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function intOf(value, fallback) {
    var num = Number(value);
    return isFinite(num) ? Math.round(num) : fallback;
  }

  /* 日期键：合法则用，不晚于今天；否则退回今天 */
  function dayKeyOf(value, today) {
    var text = String(value || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return today;
    return text > today ? today : text;
  }

  function stageOf(points) {
    var value = Math.max(0, intOf(points, 0));
    if (value >= STAGE_START.bloom) return 'bloom';
    if (value >= STAGE_START.bud) return 'bud';
    if (value >= STAGE_START.sprout) return 'sprout';
    return 'seed';
  }

  function stageLabelOf(points) {
    return STAGE_LABEL[stageOf(points)] || STAGE_LABEL.seed;
  }

  /* 按品种取阶段名：开花品种说「花苞 / 盛开」，观叶与多肉说「长叶 / 繁茂」 */
  function stageLabelFor(plantType, stage) {
    var labels = FLOWERING_PLANTS[plantType] ? STAGE_LABEL : FOLIAGE_STAGE_LABEL;
    return labels[stage] || labels.seed;
  }

  /* 长到顶之后首页那一栏的说明 */
  function doneLabelFor(plantType) {
    return FLOWERING_PLANTS[plantType] ? '已盛开' : '已长成';
  }

  function growthPercentOf(points) {
    var value = Math.max(0, intOf(points, 0));
    return Math.round(Math.min(100, (value / GROWTH_MAX) * 100));
  }

  /* 下一阶段的起点；已经盛开时返回 null，界面显示「已盛开」 */
  function nextStageAt(points) {
    var stage = stageOf(points);
    var index = STAGE.indexOf(stage);
    if (index === STAGE.length - 1) return null;
    return STAGE_START[STAGE[index + 1]];
  }

  /*
   * 字段归一：越界一律裁剪而不是抛错。
   * 花园是系统自己维护的单例，用户没有输入入口，损坏时应当自愈而不是把整页卡住。
   */
  function normalize(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var today = date.todayKey();
    var status = STATUS.indexOf(source.status) >= 0 ? source.status : 'healthy';
    var lastWater = String(source.lastWaterDate || '');
    var lastWaterDate = /^\d{4}-\d{2}-\d{2}$/.test(lastWater) ? dayKeyOf(lastWater, today) : null;

    return {
      growthPoints: Math.max(0, intOf(source.growthPoints, 0)),
      water: clamp(intOf(source.water, 60), 0, WATER_MAX),
      status: status,
      wiltCount: Math.max(0, intOf(source.wiltCount, 0)),
      lastSettleDate: dayKeyOf(source.lastSettleDate, today),
      lastRecordDate: dayKeyOf(source.lastRecordDate || source.lastSettleDate, today),
      lastWaterDate: lastWaterDate,
      /* 昨天之前浇的水不能算作「今天已浇」，否则跨日会以为次数用尽 */
      waterCountToday: lastWaterDate === today ? clamp(intOf(source.waterCountToday, 0), 0, TIMES_LIMIT) : 0,
      waterStreak: clamp(intOf(source.waterStreak, 0), 0, STREAK_LIMIT)
    };
  }

  /*
   * 建成可变的花园状态对象。
   * C13 照设计 9.7 的伪代码直接调方法即可，字段级的封顶与下限都在这里做完。
   */
  function create(raw) {
    var s = normalize(raw);

    var garden = {
      growthPoints: s.growthPoints,
      water: s.water,
      status: s.status,
      wiltCount: s.wiltCount,
      lastSettleDate: s.lastSettleDate,
      lastRecordDate: s.lastRecordDate,
      lastWaterDate: s.lastWaterDate,
      waterCountToday: s.waterCountToday,
      waterStreak: s.waterStreak,

      stage: function () {
        return stageOf(garden.growthPoints);
      },

      /* 浇水 +30，封顶 100；衰减传负值，封底 0 */
      addWater: function (amount) {
        garden.water = clamp(garden.water + intOf(amount, 0), 0, WATER_MAX);
        return garden.water;
      },

      /* 回退时传负值，最低 0（设计 7.6：不新增 setGrowth） */
      addGrowth: function (delta) {
        garden.growthPoints = Math.max(0, garden.growthPoints + intOf(delta, 0));
        return garden.growthPoints;
      },

      /* status 只经此方法写入（设计 4.2.8） */
      setStatus: function (next) {
        if (STATUS.indexOf(next) === -1) throw new Error('无效的花园状态：' + next);
        garden.status = next;
        return garden.status;
      },

      bumpWilt: function () {
        garden.wiltCount = Math.max(0, garden.wiltCount) + 1;
        return garden.wiltCount;
      },

      /*
       * 记一次浇水：次数递增、连续天数用「改写前」的日期算，
       * 否则同日重算 diff=0 会让连续天数永远停在 1（设计 9.7.2 说明 1）。
       */
      recordWater: function (key) {
        var previous = garden.lastWaterDate;
        if (previous === key) {
          /* 同一天再浇：次数增加，连续天数不变 */
        } else if (previous && date.dayDiff(previous, key) === 1) {
          garden.waterStreak = Math.min(STREAK_LIMIT, garden.waterStreak + 1);
        } else {
          garden.waterStreak = 1;
        }
        garden.lastWaterDate = key;
        garden.waterCountToday = Math.min(TIMES_LIMIT, garden.waterCountToday + 1);
        return garden.waterCountToday;
      },

      /* 今天还没浇过水，说明计数属于往日，直接清零 */
      resetDailyWaterIfNeeded: function (key) {
        if (garden.lastWaterDate !== key) garden.waterCountToday = 0;
        return garden.waterCountToday;
      },

      canWaterOn: function (key) {
        var count = garden.lastWaterDate === key ? garden.waterCountToday : 0;
        return count < TIMES_LIMIT;
      },

      /*
       * 按日初状态扣减：生病 −30，其余 −20（设计 9.7.3 规则 1）。
       * 逐日循环而不是一次乘 N：状态可能在中间某天变化，权重必须逐日取当时的 status。
       * C13 的 settle 只传 1，保留 days 参数是为了与 3.4 节签名一致、也便于单测。
       */
      applyDailyDecay: function (days) {
        var count = intOf(days, 1);
        for (var i = 0; i < count; i += 1) {
          var amount = DECAY[garden.status] || DECAY.healthy;
          garden.addWater(-amount);
        }
        return garden.water;
      },

      setLastSettleDate: function (key) {
        garden.lastSettleDate = key;
        return garden.lastSettleDate;
      },

      setLastRecordDate: function (key) {
        garden.lastRecordDate = key;
        return garden.lastRecordDate;
      },

      /* 只导出规范字段，方法不进存储 */
      toJSON: function () {
        return {
          growthPoints: garden.growthPoints,
          water: garden.water,
          status: garden.status,
          wiltCount: garden.wiltCount,
          lastSettleDate: garden.lastSettleDate,
          lastRecordDate: garden.lastRecordDate,
          lastWaterDate: garden.lastWaterDate,
          waterCountToday: garden.waterCountToday,
          waterStreak: garden.waterStreak
        };
      }
    };

    return garden;
  }

  C.entities = C.entities || {};
  C.entities.garden = {
    STATUS: STATUS,
    STAGE: STAGE,
    STAGE_START: STAGE_START,
    WATER_MAX: WATER_MAX,
    GROWTH_MAX: GROWTH_MAX,
    TIMES_LIMIT: TIMES_LIMIT,
    STREAK_LIMIT: STREAK_LIMIT,
    DECAY: DECAY,
    STATUS_LABEL: STATUS_LABEL,
    STATUS_HINT: STATUS_HINT,
    STAGE_LABEL: STAGE_LABEL,
    FOLIAGE_STAGE_LABEL: FOLIAGE_STAGE_LABEL,
    normalize: normalize,
    create: create,
    stageOf: stageOf,
    stageLabelOf: stageLabelOf,
    stageLabelFor: stageLabelFor,
    doneLabelFor: doneLabelFor,
    growthPercentOf: growthPercentOf,
    nextStageAt: nextStageAt
  };
}(window));

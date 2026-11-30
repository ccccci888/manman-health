/*
 * M01 常量与枚举（对应设计 附录 A）
 * 九个存储键、九个路由、枚举、阈值与首启默认值。
 * 只被读取，不在运行时修改；任何新增键都需要先改需求与设计（12.4 第 2 条）。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var STORAGE_KEYS = {
    DISEASES: 'chealth.diseases',
    MEDICINES: 'chealth.medicines',
    SYMPTOM_LOGS: 'chealth.symptomLogs',
    DIET_LOGS: 'chealth.dietLogs',
    SLEEP_LOGS: 'chealth.sleepLogs',
    CHECKINS: 'chealth.medicationCheckins',
    GARDEN: 'chealth.garden',
    WALLET: 'chealth.waterWallet',
    SETTINGS: 'chealth.settings'
  };

  var KEY_ORDER = [
    STORAGE_KEYS.DISEASES,
    STORAGE_KEYS.MEDICINES,
    STORAGE_KEYS.SYMPTOM_LOGS,
    STORAGE_KEYS.DIET_LOGS,
    STORAGE_KEYS.SLEEP_LOGS,
    STORAGE_KEYS.CHECKINS,
    STORAGE_KEYS.GARDEN,
    STORAGE_KEYS.WALLET,
    STORAGE_KEYS.SETTINGS
  ];

  var KEY_META = {
    'chealth.diseases': { label: '慢病档案', kind: 'list' },
    'chealth.medicines': { label: '药品台账', kind: 'list' },
    'chealth.symptomLogs': { label: '症状日志', kind: 'list' },
    'chealth.dietLogs': { label: '饮食记录', kind: 'list' },
    'chealth.sleepLogs': { label: '睡眠记录', kind: 'list' },
    'chealth.medicationCheckins': { label: '服药打卡', kind: 'list' },
    'chealth.garden': { label: '花园状态', kind: 'object' },
    'chealth.waterWallet': { label: '水滴钱包', kind: 'object' },
    'chealth.settings': { label: '偏好设置', kind: 'object' }
  };

  /* 路由顺序即导航顺序；group 与设计 8.2 的五组一致 */
  var ROUTES = [
    { key: 'home', title: '首页', subtitle: '今天也不必着急，慢慢记录就好', group: '总览', icon: 'i-home', tab: true },
    { key: 'symptom', title: '症状日志', subtitle: '把不舒服写下来，它就不那么模糊了', group: '记录', icon: 'i-heart' },
    { key: 'diet', title: '饮食记录', subtitle: '吃了什么，身体会记得', group: '记录', icon: 'i-bowl' },
    { key: 'sleep', title: '睡眠记录', subtitle: '昨夜睡得怎么样', group: '记录', icon: 'i-moon' },
    { key: 'disease', title: '慢性病管理', subtitle: '先有一份档案，记录才有归属', group: '台账', icon: 'i-folder' },
    { key: 'medicine', title: '药品台账', subtitle: '固定清单，每天打卡', group: '台账', icon: 'i-pill' },
    { key: 'history', title: '历史与趋势', subtitle: '回头看看，变化是慢慢发生的', group: '回顾', icon: 'i-clock', tab: true },
    { key: 'settings', title: '设置', subtitle: '外观、目标与本地数据', group: '系统', icon: 'i-settings', tab: true },
    { key: 'about', title: '关于', subtitle: '这是一个课程作品', group: '系统', icon: 'i-info' }
  ];

  var ENUMS = {
    THEME: ['green', 'blue'],
    PLANT: ['sunflower', 'pothos', 'succulent', 'mint', 'daisy'],
    THEME_LABEL: { green: '晨雾绿', blue: '云朵蓝' },
    PLANT_LABEL: {
      sunflower: '向日葵',
      pothos: '绿萝',
      succulent: '多肉',
      mint: '薄荷',
      daisy: '雏菊'
    }
  };

  var LIMITS = {
    SLEEP_TARGET_MIN: 0.5,
    SLEEP_TARGET_MAX: 14,
    SLEEP_TARGET_STEP: 0.5,
    /* 单次睡眠硬上限：23 小时 59 分。超过一天的一觉必然是日期填错了 */
    SLEEP_MAX_MINUTES: 1439,
    STORAGE_SOFT_LIMIT: 5 * 1024 * 1024,
    STORAGE_WARN_RATIO: 0.8
  };

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function todayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  /* 首启默认值：每次返回新对象，避免调用方改到常量本体 */
  var DEFAULTS = {
    'chealth.diseases': function () { return []; },
    'chealth.medicines': function () { return []; },
    'chealth.symptomLogs': function () { return []; },
    'chealth.dietLogs': function () { return []; },
    'chealth.sleepLogs': function () { return []; },
    'chealth.medicationCheckins': function () { return []; },
    'chealth.garden': function () {
      /* 品种归 E10（设计 ER-07）：花园实体不存 plantType，只存生长与水分 */
      return {
        growthPoints: 0,
        water: 60,
        status: 'healthy',
        wiltCount: 0,
        lastSettleDate: todayKey(),
        lastRecordDate: todayKey(),
        lastWaterDate: null,
        waterCountToday: 0,
        waterStreak: 0
      };
    },
    'chealth.waterWallet': function () {
      return { balance: 0, date: todayKey(), earnedToday: 0, sources: [] };
    },
    'chealth.settings': function () {
      return { theme: 'green', sleepTargetHours: 7, plantType: 'sunflower' };
    }
  };

  function defaultForKey(key) {
    var factory = DEFAULTS[key];
    if (!factory) throw new Error('未知存储键：' + key);
    return factory();
  }

  C.constants = {
    STORAGE_KEYS: STORAGE_KEYS,
    KEY_ORDER: KEY_ORDER,
    KEY_META: KEY_META,
    ROUTES: ROUTES,
    ROUTE_KEYS: ROUTES.map(function (r) { return r.key; }),
    ENUMS: ENUMS,
    LIMITS: LIMITS,
    DEFAULTS: DEFAULTS,
    defaultForKey: defaultForKey,
    todayKey: todayKey
  };
}(window));

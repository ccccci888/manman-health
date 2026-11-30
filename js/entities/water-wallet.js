/*
 * E09 WaterWallet 水滴账户
 * 字段与不变量见设计 4.2.9：余额 0–30、当日已获取 0–7、来源去重。
 * 上限、去重与跨日重置都在实体内部完成，C13 只做「哪个来源、几滴」的档位判定。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var date = C.utils.date;

  var BALANCE_MAX = 30;
  var DAILY_MAX = 7;
  var SOURCES = ['home', 'symptom', 'diet', 'sleep', 'checkin', 'index_low', 'index_high'];
  var SOURCE_LABEL = {
    home: '进入首页',
    symptom: '记录症状',
    diet: '记录饮食',
    sleep: '记录睡眠',
    checkin: '完成打卡',
    index_low: '指数不错',
    index_high: '指数很棒'
  };

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function intOf(value, fallback) {
    var num = Number(value);
    return isFinite(num) ? Math.round(num) : fallback;
  }

  function normalize(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var today = date.todayKey();
    var stored = String(source.date || '');
    var key = /^\d{4}-\d{2}-\d{2}$/.test(stored) ? stored : today;
    var fresh = key !== today;

    var list = Array.isArray(source.sources) ? source.sources : [];
    var seen = {};
    var sources = [];
    list.forEach(function (item) {
      var name = String(item || '');
      if (SOURCES.indexOf(name) === -1 || seen[name]) return;
      seen[name] = true;
      sources.push(name);
    });

    return {
      /* 余额跨日保留，不清零（设计 9.7.1 规则 5） */
      balance: clamp(intOf(source.balance, 0), 0, BALANCE_MAX),
      date: key,
      earnedToday: fresh ? 0 : clamp(intOf(source.earnedToday, 0), 0, DAILY_MAX),
      sources: fresh ? [] : sources
    };
  }

  function create(raw) {
    var s = normalize(raw);

    var wallet = {
      balance: s.balance,
      date: s.date,
      earnedToday: s.earnedToday,
      sources: s.sources,

      /* 返回是否真的发生了重置，供 C13 判断要不要写盘 */
      resetForDate: function (key) {
        if (wallet.date === key) return false;
        wallet.date = key;
        wallet.earnedToday = 0;
        wallet.sources = [];
        return true;
      },

      /*
       * 发放：上限、去重与封顶都在这里。
       * 余额已满 30 或当日已领 7 滴时返回 0 且不写 sources，
       * 这样用户消费之后同一来源还能再次触发（设计 9.7.1 规则 4）。
       */
      earn: function (amount, source, key) {
        wallet.resetForDate(key || wallet.date);
        var want = intOf(amount, 0);
        if (want <= 0) return 0;
        if (SOURCES.indexOf(source) === -1) return 0;
        if (wallet.balance >= BALANCE_MAX) return 0;
        if (wallet.earnedToday >= DAILY_MAX) return 0;
        if (wallet.sources.indexOf(source) >= 0) return 0;

        var room = Math.min(BALANCE_MAX - wallet.balance, DAILY_MAX - wallet.earnedToday);
        var granted = Math.min(want, room);
        if (granted <= 0) return 0;

        wallet.balance += granted;
        wallet.earnedToday += granted;
        wallet.sources.push(source);
        return granted;
      },

      spend: function (amount) {
        var want = intOf(amount, 0);
        if (want <= 0) return true;
        if (wallet.balance < want) return false;
        wallet.balance -= want;
        return true;
      },

      has: function (source) {
        return wallet.sources.indexOf(source) >= 0;
      },

      /*
       * 纯查询版发放判定：不写任何字段，供 C13 在发放前试探、也供单测断言。
       * 跨日时按「已重置」看待：此时 earnedToday 与 sources 都应视为空。
       */
      canEarn: function (source, key) {
        if (SOURCES.indexOf(source) === -1) return false;
        var fresh = key && key !== wallet.date;
        var earned = fresh ? 0 : wallet.earnedToday;
        var used = fresh ? [] : wallet.sources;
        if (wallet.balance >= BALANCE_MAX) return false;
        if (earned >= DAILY_MAX) return false;
        if (used.indexOf(source) >= 0) return false;
        return true;
      },

      toJSON: function () {
        return {
          balance: wallet.balance,
          date: wallet.date,
          earnedToday: wallet.earnedToday,
          sources: wallet.sources.slice()
        };
      }
    };

    return wallet;
  }

  C.entities = C.entities || {};
  C.entities.wallet = {
    BALANCE_MAX: BALANCE_MAX,
    DAILY_MAX: DAILY_MAX,
    SOURCES: SOURCES,
    SOURCE_LABEL: SOURCE_LABEL,
    normalize: normalize,
    create: create
  };
}(window));

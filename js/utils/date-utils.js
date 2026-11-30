/*
 * U02 日期工具
 * 日期键一律为本地自然日 YYYY-MM-DD，时间串为 YYYY-MM-DDTHH:mm，都不带时区。
 * 与 <input type="datetime-local"> 的取值格式一致，避免再做时区换算。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function pad(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function toKey(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  function todayKey() {
    return toKey(new Date());
  }

  /* 10月31日 · 周六 */
  function formatCN(date) {
    var d = date || new Date();
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 · ' + WEEKDAYS[d.getDay()];
  }

  function greeting(hour) {
    var h = typeof hour === 'number' ? hour : new Date().getHours();
    if (h < 5) return '夜深了';
    if (h < 11) return '早上好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  }

  function parseKey(key) {
    var parts = String(key).split('-');
    return new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  }

  function addDays(key, delta) {
    var d = parseKey(key);
    d.setDate(d.getDate() + delta);
    return toKey(d);
  }

  /* 时间串：本地时间，精确到分钟 */
  function toInput(date) {
    var d = date || new Date();
    return toKey(d) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function fromInput(value) {
    if (!value) return null;
    var date = new Date(String(value));
    return isNaN(date.getTime()) ? null : date;
  }

  /* 时间串的日期部分；已归档记录即使时间串异常也不抛错 */
  function keyOfInput(value) {
    var text = String(value || '');
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : '';
  }

  function clockOfInput(value) {
    var text = String(value || '');
    return /T\d{2}:\d{2}/.test(text) ? text.slice(11, 16) : '';
  }

  /* 2026-10-31 → 10月31日 */
  function formatKeyCN(key) {
    var parts = String(key).split('-');
    if (parts.length < 3) return String(key);
    return Number(parts[1]) + '月' + Number(parts[2]) + '日';
  }

  /* 10-31 */
  function formatKeyShort(key) {
    var parts = String(key).split('-');
    if (parts.length < 3) return String(key);
    return parts[1] + '-' + parts[2];
  }

  function weekdayOfKey(key) {
    var parts = String(key).split('-');
    if (parts.length < 3) return '';
    return WEEKDAYS[parseKey(key).getDay()];
  }

  /* 周一 = 1 … 周日 = 7，供本周范围推算（设计 9.4.2 的 U02.weekday） */
  function weekdayIndex(key) {
    var day = parseKey(key).getDay();
    return day === 0 ? 7 : day;
  }

  function dayDiff(fromKey, toKeyValue) {
    var a = parseKey(fromKey);
    var b = parseKey(toKeyValue);
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function relativeDay(key, today) {
    var base = today || todayKey();
    var diff = dayDiff(key, base);
    if (diff === 0) return '今天';
    if (diff === 1) return '昨天';
    if (diff === 2) return '前天';
    return '';
  }

  /* 闭区间生成日期键，最多 limit 项，防止误传造成长循环 */
  function rangeKeys(startKey, endKey, limit) {
    var max = limit || 400;
    var keys = [];
    var cursor = startKey;
    while (keys.length < max && cursor <= endKey) {
      keys.push(cursor);
      cursor = addDays(cursor, 1);
    }
    return keys;
  }

  /* 7 小时 20 分 */
  function formatMinutes(minutes) {
    if (minutes === null || typeof minutes === 'undefined' || minutes < 0) return '—';
    var hours = Math.floor(minutes / 60);
    var rest = minutes % 60;
    if (!hours) return rest + ' 分';
    return hours + ' 小时' + (rest ? ' ' + rest + ' 分' : '');
  }

  function formatHours(minutes) {
    if (minutes === null || typeof minutes === 'undefined' || minutes < 0) return '—';
    return (minutes / 60).toFixed(1) + ' 小时';
  }

  C.utils = C.utils || {};
  C.utils.date = {
    WEEKDAYS: WEEKDAYS,
    toKey: toKey,
    todayKey: todayKey,
    formatCN: formatCN,
    greeting: greeting,
    parseKey: parseKey,
    addDays: addDays,
    toInput: toInput,
    fromInput: fromInput,
    keyOfInput: keyOfInput,
    clockOfInput: clockOfInput,
    formatKeyCN: formatKeyCN,
    formatKeyShort: formatKeyShort,
    weekdayOfKey: weekdayOfKey,
    weekdayIndex: weekdayIndex,
    dayDiff: dayDiff,
    relativeDay: relativeDay,
    rangeKeys: rangeKeys,
    formatMinutes: formatMinutes,
    formatHours: formatHours
  };
}(window));

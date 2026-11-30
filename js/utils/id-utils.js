/*
 * U06 标识与文本工具
 * 标识规则见设计 4.5：前缀 + 时间戳 + 随机串，保证同一毫秒内连续创建也不重复。
 * 文本一律先 trim 再计数，按字符（而非 UTF-16 码元）计，emoji 不会被算成两个。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var counter = 0;

  function next(prefix) {
    counter = (counter + 1) % 1296;
    var stamp = Date.now().toString(36);
    var tail = counter.toString(36);
    while (tail.length < 2) tail = '0' + tail;
    return prefix + '_' + stamp + tail + Math.random().toString(36).slice(2, 5);
  }

  function text(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function length(value) {
    return Array.from(text(value)).length;
  }

  C.utils = C.utils || {};
  C.utils.id = {
    next: next,
    text: text,
    length: length
  };
}(window));

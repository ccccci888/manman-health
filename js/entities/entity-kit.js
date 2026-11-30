/*
 * 实体公共工具
 * 所有实体都返回 { value, errors }：errors 为空才算通过，视图只负责把消息落到字段上。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  C.entities = C.entities || {};

  var date = C.utils.date;

  function text(value) {
    return C.utils.id.text(value);
  }

  function length(value) {
    return C.utils.id.length(value);
  }

  function addError(errors, field, message) {
    if (!errors[field]) errors[field] = message;
    return errors;
  }

  function passed(errors) {
    return Object.keys(errors).length === 0;
  }

  function nowStamp() {
    var d = new Date();
    return date.toInput(d) + ':' + (d.getSeconds() < 10 ? '0' : '') + d.getSeconds();
  }

  /* 时间串解析与「不晚于当前」判定，允许 1 分钟输入误差 */
  function readMoment(value) {
    return date.fromInput(value);
  }

  function isFuture(value) {
    var moment = readMoment(value);
    return !!moment && moment.getTime() > Date.now() + 60000;
  }

  function normalizeTags(raw, maxItems, maxLength) {
    var list = Array.isArray(raw) ? raw : [];
    var seen = {};
    var out = [];
    list.forEach(function (item) {
      var tag = text(item);
      if (!tag || length(tag) > maxLength || seen[tag]) return;
      if (out.length >= maxItems) return;
      seen[tag] = true;
      out.push(tag);
    });
    return out;
  }

  C.entities.kit = {
    text: text,
    length: length,
    addError: addError,
    passed: passed,
    nowStamp: nowStamp,
    readMoment: readMoment,
    isFuture: isFuture,
    normalizeTags: normalizeTags
  };
}(window));

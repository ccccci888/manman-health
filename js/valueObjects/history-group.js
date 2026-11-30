/*
 * V04 HistoryGroup 历史分组（不可变值对象）
 * 一个日期一份只读快照：组头指数、当日打卡摘要、按时间倒序的记录引用。
 * records 只持有 E02/E03/E04 的引用，不复制字段，也不允许视图改写；
 * index 是 V01、checkinSummary 是 V05 或 null（当日没有服药任务）。
 * 与其余值对象一样只在内存中存在，不写任何存储键。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var proto = {
    recordCount: function () {
      return Array.isArray(this.records) ? this.records.length : 0;
    },
    hasCheckin: function () {
      return this.checkinSummary !== null && this.checkinSummary !== undefined;
    }
  };

  function create(input) {
    var source = input || {};
    var records = Array.isArray(source.records) ? source.records.slice() : [];

    var value = Object.create(proto);
    value.date = source.date ? String(source.date) : '';
    value.index = source.index || null;
    value.checkinSummary = source.checkinSummary || null;
    value.records = Object.freeze(records);
    return Object.freeze(value);
  }

  function recordCountOf(group) {
    return group && Array.isArray(group.records) ? group.records.length : 0;
  }

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.historyGroup = {
    create: create,
    recordCount: recordCountOf,
    hasCheckin: function (group) {
      return !!(group && group.checkinSummary);
    }
  };
}(window));

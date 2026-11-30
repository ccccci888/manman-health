/*
 * V02 WeeklyMetrics 本周指标（不可变值对象）
 * 字段与口径见设计 4.3 与 9.4.2；无数据用 null，界面显示「—」或「无服药任务」。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function create(input) {
    var value = {
      start: input.start,
      end: input.end,
      activeDays: Math.min(7, Math.max(0, Math.round(input.activeDays || 0))),
      avgSleepHours: input.avgSleepHours === null ? null : round1(input.avgSleepHours),
      avgSeverity: input.avgSeverity === null ? null : round1(input.avgSeverity),
      medicationAdherenceDays:
        input.medicationAdherenceDays === null ? null : Math.min(7, Math.max(0, Math.round(input.medicationAdherenceDays)))
    };
    return Object.freeze(value);
  }

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.weeklyMetrics = { create: create, round1: round1 };
}(window));

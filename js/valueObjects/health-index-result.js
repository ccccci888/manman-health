/*
 * V01 HealthIndexResult 健康指数结果（不可变值对象）
 * 只在内存中存在，不写任何存储键；四维之和即总分。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var LEVEL_LABEL = { excellent: '优', good: '良', fair: '一般', poor: '需关注' };
  var LEVEL_HINT = {
    excellent: '今天的状态很好，按自己的节奏继续就好',
    good: '整体不错，还有一点点可以照顾的地方',
    fair: '有些地方没顾上，不用责备自己',
    poor: '今天大概不太舒服，先照顾好当下'
  };

  function levelOf(total) {
    if (total >= 85) return 'excellent';
    if (total >= 70) return 'good';
    if (total >= 50) return 'fair';
    return 'poor';
  }

  /* 冻结实例，避免视图层顺手改分数导致图表与列表不一致 */
  function create(input) {
    var total = Math.round(input.total);
    var value = {
      total: total,
      dietScore: input.dietScore,
      tabooScore: input.tabooScore,
      sleepScore: input.sleepScore,
      medicationScore: input.medicationScore,
      level: input.level || levelOf(total),
      qualified: total >= 85
    };
    return Object.freeze(value);
  }

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.healthIndex = {
    create: create,
    levelOf: levelOf,
    labelOf: function (level) { return LEVEL_LABEL[level] || '—'; },
    hintOf: function (level) { return LEVEL_HINT[level] || ''; }
  };
}(window));

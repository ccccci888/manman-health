/*
 * V05 CheckinSummary 打卡摘要（不可变值对象）
 * 只记录「应服几条、已服几条、是否全服」，不持有打卡项本身，
 * 这样历史页与首页都拿到同一份口径，且不会把 E06 的集合泄露给视图。
 * 方法挂原型、字段为自有属性，JSON 里只出现三个数字/布尔。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var proto = {
    isComplete: function () { return this.allTaken; },
    ratio: function () {
      if (!this.total) return 0;
      return Math.round((this.takenCount / this.total) * 100) / 100;
    },
    /* 视图用的短文案：无任务时给空串，由视图决定显示「无服药任务」还是一行留白 */
    label: function () {
      return this.total ? this.takenCount + ' / ' + this.total : '';
    }
  };

  function create(input) {
    var source = input || {};
    var total = Math.max(0, Math.round(Number(source.total) || 0));
    var takenCount = Math.min(total, Math.max(0, Math.round(Number(source.takenCount) || 0)));
    var value = Object.create(proto);
    value.total = total;
    value.takenCount = takenCount;
    value.allTaken = total > 0 && takenCount === total;
    return Object.freeze(value);
  }

  /* 空摘要：当日没有打卡记录时用它占位，避免视图到处判 null */
  var EMPTY = create({ total: 0, takenCount: 0 });

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.checkinSummary = {
    create: create,
    empty: function () { return EMPTY; },
    ratioOf: function (summary) { return summary ? summary.ratio() : 0; }
  };
}(window));

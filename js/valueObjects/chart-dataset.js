/*
 * V03 ChartDataset 图表数据集（不可变值对象）
 * 承载 7/30 天窗口的横轴标签与三条序列。睡眠与症状用 null 表示「当天没有这条数据」，
 * 由视图在 null 处断线——不插值、不用 0 顶替，避免把「没记」画成「记为 0」；
 * 指数由积分算法逐日给出（当日无记录即 0 分），因此始终是数字、连续绘制。
 * 方法挂在原型上、字段是自有属性：既能 dataset.isEmpty()，也不会让方法混进 JSON。
 * 与 V01/V02 一样只在内存中存在，不写任何存储键。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  function seriesOf(list) {
    return (Array.isArray(list) ? list : []).map(function (value) {
      return typeof value === 'number' && isFinite(value) ? value : null;
    });
  }

  function filledCount(list) {
    return (Array.isArray(list) ? list : []).filter(function (v) { return v !== null; }).length;
  }

  function isEmptyOf(dataset) {
    if (!dataset) return true;
    return [dataset.sleepSeries, dataset.severitySeries, dataset.indexSeries].every(function (list) {
      return !Array.isArray(list) || filledCount(list) === 0;
    });
  }

  var proto = {
    isEmpty: function () { return isEmptyOf(this); },
    pointCount: function () { return this.labels ? this.labels.length : 0; }
  };

  function create(input) {
    var source = input || {};
    var labels = (Array.isArray(source.labels) ? source.labels : []).map(String);
    var value = Object.create(proto);
    value.labels = labels;
    value.sleepSeries = seriesOf(source.sleepSeries);
    value.severitySeries = seriesOf(source.severitySeries);
    value.indexSeries = seriesOf(source.indexSeries);
    value.windowDays = labels.length;
    return Object.freeze(value);
  }

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.chartDataset = {
    create: create,
    isEmpty: isEmptyOf,
    pointCount: function (dataset) { return dataset && dataset.labels ? dataset.labels.length : 0; },
    filledCount: filledCount
  };
}(window));

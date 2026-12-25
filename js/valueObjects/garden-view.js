/*
 * V06 GardenView 花园展示快照（不可变值对象）
 * 规范字段见设计 4.3：stage / condition / water / growthPercent / canWater / remainingTimesToday。
 * 另有几个只读展示字段（成长值、品种、余额、今日次数），让视图不必越过 C13 直接读 E08/E09。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  function create(input) {
    var garden = C.entities.garden;
    var water = Math.min(100, Math.max(0, Math.round(input.water)));

    var value = {
      /* —— 规范字段（设计 4.3 V06） —— */
      stage: input.stage,
      condition: input.condition,
      water: water,
      growthPercent: Math.round(Math.min(100, Math.max(0, input.growthPercent))),
      canWater: !!input.canWater,
      remainingTimesToday: Math.min(3, Math.max(0, Math.round(input.remainingTimesToday))),

      /* —— 展示补充：首页与设置页共用，不写存储 —— */
      growthPoints: Math.max(0, Math.round(input.growthPoints)),
      growthToNext: typeof input.growthToNext === 'number' ? input.growthToNext : null,
      plantType: input.plantType,
      plantLabel: input.plantLabel,
      walletBalance: Math.max(0, Math.round(input.walletBalance)),
      walletMax: C.entities.wallet.BALANCE_MAX,
      waterCountToday: Math.min(3, Math.max(0, Math.round(input.waterCountToday))),
      waterLimit: 3,
      waterStreak: Math.min(3, Math.max(0, Math.round(input.waterStreak || 0))),
      stageLabel: garden.stageLabelFor(input.plantType, input.stage),
      doneLabel: garden.doneLabelFor(input.plantType),
      statusLabel: garden.STATUS_LABEL[input.condition] || garden.STATUS_LABEL.healthy,
      statusHint: garden.STATUS_HINT[input.condition] || garden.STATUS_HINT.healthy,
      /* 不可浇水时的原因，直接当作按钮的 title 与说明文案 */
      blockReason: input.blockReason || ''
    };

    return Object.freeze(value);
  }

  C.valueObjects = C.valueObjects || {};
  C.valueObjects.gardenView = { create: create };
}(window));

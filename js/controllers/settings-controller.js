/*
 * C14 SettingsController 系统设置
 * 单例，三个字段（主题、目标睡眠、植物品种）都由这里写入。
 * 品种只影响 V06 的形象，不写进花园实体（设计 ER-07）。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var ENUMS = C.constants.ENUMS;
  var LIMITS = C.constants.LIMITS;

  /* 小医生的接口配置随偏好一起存。导出备份时会被剔除，见 settings-view 的 exportAll */
  function normalizeAssistant(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    return {
      baseUrl: String(source.baseUrl || '').trim().slice(0, 300),
      apiKey: String(source.apiKey || '').trim().slice(0, 400),
      model: String(source.model || '').trim().slice(0, 80),
      remoteConsent: source.remoteConsent === true
    };
  }

  function normalize(raw) {
    var source = raw && typeof raw === 'object' ? raw : {};
    var theme = ENUMS.THEME.indexOf(source.theme) >= 0 ? source.theme : 'green';
    var plant = ENUMS.PLANT.indexOf(source.plantType) >= 0 ? source.plantType : 'sunflower';
    var target = Number(source.sleepTargetHours);
    if (!isFinite(target)) target = 7;
    target = Math.min(LIMITS.SLEEP_TARGET_MAX, Math.max(LIMITS.SLEEP_TARGET_MIN, Math.round(target * 2) / 2));
    return {
      theme: theme,
      sleepTargetHours: target,
      plantType: plant,
      assistant: normalizeAssistant(source.assistant)
    };
  }

  function get() {
    return normalize(C.storage.read(K.SETTINGS));
  }

  function save(patch) {
    var next = get();
    Object.keys(patch || {}).forEach(function (key) {
      next[key] = patch[key];
    });
    var value = normalize(next);
    C.storage.write(K.SETTINGS, value);
    return value;
  }

  C.controllers = C.controllers || {};
  C.controllers.settings = {
    get: get,
    save: save,
    setTheme: function (theme) {
      return save({ theme: ENUMS.THEME.indexOf(theme) >= 0 ? theme : 'green' });
    },
    setSleepTarget: function (hours) {
      return save({ sleepTargetHours: hours });
    },
    setPlantType: function (plantType) {
      return save({ plantType: ENUMS.PLANT.indexOf(plantType) >= 0 ? plantType : 'sunflower' });
    },
    plantLabel: function (key) {
      return ENUMS.PLANT_LABEL[key] || key;
    }
  };
}(window));

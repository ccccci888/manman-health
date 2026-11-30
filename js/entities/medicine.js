/*
 * E05 Medicine 药品
 * 字段与约束见设计 4.2.5：名称 1–20 字且未归档内唯一。
 *
 * 用量与频次在 v1.1 从自由文本改成结构化字段（D-24）：
 *   doseAmount 数量（0.25–1000 的十进制数）  doseUnit 单位（枚举）
 *   timesPerDay 每天次数（1–10 的整数）      timing 服用时机（饭前 / 随餐 / 饭后）
 * dosage 与 frequency 保留为**派生展示文本**，由上面四个字段生成，
 * 这样卡片、历史、检索、打卡都不用改，导出里也能直接读懂。
 *
 * 旧数据（只有自由文本）不做破坏性迁移：留空结构化字段即走旧路径，
 * 原文本原样保留；用户在表单里改一次才会转成结构化。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;

  var IMAGE_LIMIT_BYTES = 100 * 1024;
  var IMAGE_PREFIX = 'data:image/jpeg;base64,';

  /* 覆盖口服、外用与液体制剂的常用单位；顺序按使用频率排，下拉第一屏就是常用的 */
  var DOSE_UNITS = ['粒', '片', '袋', '包', 'mL', 'mg', 'g', 'μg', '滴', '喷', '枚', '支', '勺', '单位'];
  var TIMINGS = ['before', 'with', 'after'];
  var TIMING_LABEL = { before: '饭前', with: '随餐', after: '饭后' };
  /* 计量单位后面不空格，量词单位前留一个空格：「20mg / 次」「1 粒 / 次」 */
  var MEASURE_UNITS = { mg: true, g: true, mL: true, μg: true };

  function imageBytes(data) {
    if (typeof data !== 'string' || data.indexOf(IMAGE_PREFIX) !== 0) return 0;
    return Math.ceil((data.length - IMAGE_PREFIX.length) * 0.75);
  }

  function checkImage(data, errors) {
    if (!data) return null;
    if (String(data).indexOf(IMAGE_PREFIX) !== 0) {
      kit.addError(errors, 'imageData', '图片格式不支持，请重新选择 JPEG、PNG 或 WEBP');
      return null;
    }
    if (imageBytes(data) > IMAGE_LIMIT_BYTES) {
      kit.addError(errors, 'imageData', '压缩后仍然超过 100KB，换一张更小的图片试试');
      return null;
    }
    return data;
  }

  function checkText(value, field, label, errors) {
    var content = kit.text(value);
    var size = kit.length(content);
    if (!size) kit.addError(errors, field, '请填写' + label);
    else if (size > 20) kit.addError(errors, field, label + '最多 20 字，现在 ' + size + ' 字');
    return content;
  }

  /* ---------- 结构化字段的解析与格式化 ---------- */

  /* 数量：允许一位小数（0.5 片、47.5mg），不接受 0 与负数 */
  function parseAmount(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text) return { ok: false, reason: 'empty' };
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return { ok: false, reason: 'format' };
    var num = Number(text);
    if (!isFinite(num) || num <= 0) return { ok: false, reason: 'zero' };
    if (num > 1000) return { ok: false, reason: 'tooBig' };
    return { ok: true, value: text };
  }

  function parseTimes(value) {
    var text = String(value == null ? '' : value).trim();
    if (!text) return { ok: false, reason: 'empty' };
    if (!/^\d+$/.test(text)) return { ok: false, reason: 'format' };
    var num = Number(text);
    if (num < 1) return { ok: false, reason: 'zero' };
    if (num > 10) return { ok: false, reason: 'tooBig' };
    return { ok: true, value: String(num) };
  }

  function formatDosage(amount, unit) {
    if (!amount || !unit) return '';
    return (MEASURE_UNITS[unit] ? amount + unit : amount + ' ' + unit) + ' / 次';
  }

  function formatFrequency(times, timing) {
    if (!times) return '';
    var base = '每日 ' + times + ' 次';
    return timing && TIMING_LABEL[timing] ? base + '，' + TIMING_LABEL[timing] : base;
  }

  /*
   * 旧数据预填：从「20mg / 次」「1 片 / 次」里抠数量与单位，
   * 从「每日 3 次，餐后」里抠次数与时机。抠不出来就留空，让用户重新选，
   * 不做「猜一个差不多」的自动迁移——用量是能影响安全的信息，不能猜。
   */
  function parseLegacyDosage(text) {
    var match = String(text || '').match(/(\d+(?:\.\d{1,2})?)\s*(μg|ug|mg|g|mL|ml|粒|片|袋|包|滴|喷|枚|支|勺|单位)/i);
    if (!match) return null;
    var unit = match[2].replace(/^ug$/i, 'μg').replace(/^ml$/, 'mL');
    if (DOSE_UNITS.indexOf(unit) === -1) return null;
    return { amount: match[1], unit: unit };
  }

  function parseLegacyFrequency(text) {
    var source = String(text || '');
    var times = null;
    var hit = source.match(/(?:每日|每天|一日)\s*(\d+)\s*次/) || source.match(/(\d+)\s*次\s*\/\s*(?:日|天)/);
    if (hit) times = hit[1];
    var timing = null;
    if (/随餐|餐中/.test(source)) timing = 'with';
    else if (/(饭前|餐前|空腹)/.test(source)) timing = 'before';
    else if (/(饭后|餐后)/.test(source)) timing = 'after';
    return { times: times, timing: timing };
  }

  /* ---------- 构建 ---------- */

  function build(input, id) {
    var errors = {};
    var name = checkText(input.name, 'name', '药品名称', errors);
    if (name && (input.taken || []).indexOf(name) >= 0) {
      kit.addError(errors, 'name', '在服清单里已经有同名药品');
    }

    var value = {
      id: id,
      name: name,
      imageData: checkImage(input.imageData, errors),
      archived: !!input.archived,
      createdAt: input.createdAt || kit.nowStamp()
    };

    /*
     * 走结构化还是走旧文本，由「有没有传 doseUnit / timesPerDay」决定。
     * 结构化路径下 dosage / frequency 由字段生成，用户不再手写，所以没有 20 字上限的问题。
     */
    if (input.doseUnit !== undefined || input.timesPerDay !== undefined) {
      var amount = parseAmount(input.doseAmount);
      if (!amount.ok) {
        kit.addError(errors, 'doseAmount',
          amount.reason === 'tooBig' ? '单次用量不超过 1000' : '请填写单次用量的数字，可以用小数');
      }
      var unit = DOSE_UNITS.indexOf(input.doseUnit) === -1 ? null : input.doseUnit;
      if (!unit) kit.addError(errors, 'doseUnit', '请选择用量单位');

      var times = parseTimes(input.timesPerDay);
      if (!times.ok) {
        kit.addError(errors, 'timesPerDay',
          times.reason === 'tooBig' ? '每天次数不超过 10 次' : '请填写每天服用几次');
      }
      var timing = TIMINGS.indexOf(input.timing) === -1 ? null : input.timing;

      value.doseAmount = amount.ok ? amount.value : '';
      value.doseUnit = unit || '';
      value.timesPerDay = times.ok ? times.value : '';
      value.timing = timing;
      value.dosage = formatDosage(value.doseAmount, value.doseUnit);
      value.frequency = formatFrequency(value.timesPerDay, value.timing);
    } else {
      value.dosage = checkText(input.dosage, 'dosage', '单次用量', errors);
      value.frequency = checkText(input.frequency, 'frequency', '服用频率', errors);
      value.doseAmount = '';
      value.doseUnit = '';
      value.timesPerDay = '';
      value.timing = null;
    }

    return { valid: kit.passed(errors), errors: errors, value: value };
  }

  C.entities.medicine = {
    IMAGE_LIMIT_BYTES: IMAGE_LIMIT_BYTES,
    DOSE_UNITS: DOSE_UNITS,
    TIMINGS: TIMINGS,
    TIMING_LABEL: TIMING_LABEL,
    imageBytes: imageBytes,
    formatDosage: formatDosage,
    formatFrequency: formatFrequency,
    parseLegacyDosage: parseLegacyDosage,
    parseLegacyFrequency: parseLegacyFrequency,
    create: function (input) {
      return build(input, C.utils.id.next('med'));
    },
    update: function (existing, input) {
      return build({
        name: input.name,
        dosage: input.dosage,
        frequency: input.frequency,
        doseAmount: input.doseAmount,
        doseUnit: input.doseUnit,
        timesPerDay: input.timesPerDay,
        timing: input.timing,
        imageData: input.imageData,
        archived: typeof input.archived === 'boolean' ? input.archived : existing.archived,
        createdAt: existing.createdAt,
        taken: input.taken
      }, existing.id);
    },
    setArchived: function (existing, archived) {
      return {
        id: existing.id,
        name: existing.name,
        dosage: existing.dosage,
        frequency: existing.frequency,
        doseAmount: existing.doseAmount || '',
        doseUnit: existing.doseUnit || '',
        timesPerDay: existing.timesPerDay || '',
        timing: existing.timing || null,
        imageData: existing.imageData || null,
        archived: !!archived,
        createdAt: existing.createdAt
      };
    }
  };
}(window));

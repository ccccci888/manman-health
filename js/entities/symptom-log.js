/*
 * E02 SymptomLog 症状日志
 * 字段与约束见设计 4.2.2：分值 1–10 整数、描述 1–50 字、时间不晚于当前。
 * 编辑只改分值、描述与时间，不允许更换慢病（外键在创建时就固定）。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;
  var date = C.utils.date;

  function checkSeverity(value, errors) {
    var number = Number(value);
    if (!isFinite(number) || Math.floor(number) !== number) {
      kit.addError(errors, 'severity', '不适程度需要 1–10 的整数');
      return 1;
    }
    if (number < 1 || number > 10) {
      kit.addError(errors, 'severity', '不适程度只能在 1–10 之间');
      return Math.min(10, Math.max(1, number));
    }
    return number;
  }

  function checkTime(value, errors) {
    if (!date.fromInput(value)) {
      kit.addError(errors, 'recordedAt', '请选择有效的日期和时间');
      return date.toInput(new Date());
    }
    if (kit.isFuture(value)) kit.addError(errors, 'recordedAt', '记录时间不能晚于现在');
    return String(value).slice(0, 16);
  }

  C.entities.symptom = {
    create: function (input, options) {
      var errors = {};
      var opts = options || {};
      var active = opts.activeDiseaseIds || [];
      var diseaseId = kit.text(input.diseaseId);

      if (!diseaseId) kit.addError(errors, 'diseaseId', '请选择关联的慢病');
      else if (active.indexOf(diseaseId) === -1) kit.addError(errors, 'diseaseId', '这条慢病已归档或不存在，请重新选择');

      var description = kit.text(input.description);
      var descriptionLength = kit.length(description);
      if (!descriptionLength) kit.addError(errors, 'description', '写一句症状描述吧，哪怕只有几个字');
      else if (descriptionLength > 50) kit.addError(errors, 'description', '描述最多 50 字，现在 ' + descriptionLength + ' 字');

      /* 先把所有字段校验完再判 valid，否则先判后校验会漏掉错误 */
      var severity = checkSeverity(input.severity, errors);
      var recordedAt = checkTime(input.recordedAt, errors);

      return {
        valid: kit.passed(errors),
        errors: errors,
        value: {
          id: C.utils.id.next('sym'),
          diseaseId: diseaseId,
          severity: severity,
          description: description,
          recordedAt: recordedAt
        }
      };
    },

    update: function (existing, input) {
      var errors = {};
      var description = kit.text(input.description);
      var descriptionLength = kit.length(description);
      if (!descriptionLength) kit.addError(errors, 'description', '写一句症状描述吧，哪怕只有几个字');
      else if (descriptionLength > 50) kit.addError(errors, 'description', '描述最多 50 字，现在 ' + descriptionLength + ' 字');

      var severity = checkSeverity(input.severity, errors);
      var recordedAt = checkTime(input.recordedAt, errors);

      return {
        valid: kit.passed(errors),
        errors: errors,
        value: {
          id: existing.id,
          diseaseId: existing.diseaseId,
          severity: severity,
          description: description,
          recordedAt: recordedAt
        }
      };
    }
  };
}(window));

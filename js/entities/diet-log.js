/*
 * E03 DietLog 饮食日志
 * 字段与约束见设计 4.2.3：餐次四值枚举、内容 1–50 字、备注 0–100 字。
 * tabooTags 是保存时刻的快照，之后慢病标签再改也不会回写这条记录。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;
  var date = C.utils.date;

  var MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];

  function checkContent(value, errors) {
    var content = kit.text(value);
    var size = kit.length(content);
    if (!size) kit.addError(errors, 'content', '写一下吃了什么，几个字也可以');
    else if (size > 50) kit.addError(errors, 'content', '内容最多 50 字，现在 ' + size + ' 字');
    return content;
  }

  function checkNote(value, errors) {
    var note = kit.text(value);
    if (kit.length(note) > 100) {
      kit.addError(errors, 'note', '备注最多 100 字，现在 ' + kit.length(note) + ' 字');
      return note.slice(0, 100);
    }
    return note;
  }

  function checkTime(value, errors) {
    if (!date.fromInput(value)) {
      kit.addError(errors, 'recordedAt', '请选择有效的日期和时间');
      return date.toInput(new Date());
    }
    if (kit.isFuture(value)) kit.addError(errors, 'recordedAt', '记录时间不能晚于现在');
    return String(value).slice(0, 16);
  }

  C.entities.diet = {
    MEALS: MEALS,
    create: function (input) {
      var errors = {};
      var mealType = kit.text(input.mealType);
      if (MEALS.indexOf(mealType) === -1) kit.addError(errors, 'mealType', '请选择这一餐是早、中、晚还是加餐');

      /* 先校验完再判 valid：字段错误必须在 valid 之前写入 */
      var content = checkContent(input.content, errors);
      var note = checkNote(input.note, errors);
      var recordedAt = checkTime(input.recordedAt, errors);

      return {
        valid: kit.passed(errors),
        errors: errors,
        value: {
          id: C.utils.id.next('diet'),
          mealType: mealType,
          content: content,
          note: note,
          tabooTags: kit.normalizeTags(input.tabooTags, 10, 10),
          recordedAt: recordedAt
        }
      };
    },

    update: function (existing, input) {
      var errors = {};
      var mealType = kit.text(input.mealType);
      if (MEALS.indexOf(mealType) === -1) kit.addError(errors, 'mealType', '请选择这一餐是早、中、晚还是加餐');

      var content = checkContent(input.content, errors);
      var note = checkNote(input.note, errors);
      var recordedAt = checkTime(input.recordedAt, errors);

      return {
        valid: kit.passed(errors),
        errors: errors,
        value: {
          id: existing.id,
          mealType: mealType,
          content: content,
          note: note,
          tabooTags: kit.normalizeTags(input.tabooTags, 10, 10),
          recordedAt: recordedAt
        }
      };
    }
  };
}(window));

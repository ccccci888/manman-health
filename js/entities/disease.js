/*
 * E01 Disease 慢性病
 * 字段与约束见设计 4.2.1：名称 1–20 字且未归档内唯一；标签 0–10 个、每个 1–10 字、去重。
 * 归档只改 archived，不删除条目，历史记录才能继续反查到名称。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;

  function validate(input, options) {
    var errors = {};
    var opts = options || {};
    var name = kit.text(input.name);
    var nameLength = kit.length(name);

    if (!nameLength) kit.addError(errors, 'name', '请填写慢病名称');
    else if (nameLength > 20) kit.addError(errors, 'name', '名称最多 20 字，现在 ' + nameLength + ' 字');
    else if ((opts.taken || []).indexOf(name) >= 0) kit.addError(errors, 'name', '已经有同名慢病，换个更容易区分的名字');

    var rawTags = Array.isArray(input.tabooTags) ? input.tabooTags : [];
    var tags = [];
    var seen = {};
    rawTags.forEach(function (item) {
      var tag = kit.text(item);
      if (!tag) return;
      if (kit.length(tag) > 10) kit.addError(errors, 'tabooTags', '「' + tag + '」超过 10 个字');
      else if (seen[tag]) return;
      else if (tags.length >= 10) kit.addError(errors, 'tabooTags', '忌口标签最多 10 个');
      else {
        seen[tag] = true;
        tags.push(tag);
      }
    });

    return {
      valid: kit.passed(errors),
      errors: errors,
      value: {
        id: input.id || C.utils.id.next('dis'),
        name: name,
        tabooTags: tags,
        archived: !!input.archived,
        createdAt: input.createdAt || kit.nowStamp()
      }
    };
  }

  C.entities.disease = {
    create: function (input, options) {
      return validate(input, options);
    },
    update: function (existing, input, options) {
      return validate({
        id: existing.id,
        createdAt: existing.createdAt,
        archived: typeof input.archived === 'boolean' ? input.archived : existing.archived,
        name: input.name,
        tabooTags: input.tabooTags
      }, options);
    },
    /* 归档/恢复只需翻转标记，不走完整校验，避免旧数据卡住 */
    setArchived: function (existing, archived) {
      return {
        id: existing.id,
        name: existing.name,
        tabooTags: (existing.tabooTags || []).slice(),
        archived: !!archived,
        createdAt: existing.createdAt
      };
    }
  };
}(window));

/*
 * M09 药品搜索
 * 候选顺序：名称前缀 → 名称包含 → 别名 → 全拼/首字母，最多 8 条。
 * 已在台账里的同名药品不再出现在候选里，避免重复添加。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});

  var MAX_ITEMS = 8;

  function lower(value) {
    return String(value || '').trim().toLowerCase();
  }

  function score(item, keyword) {
    var name = lower(item.name);
    if (name.indexOf(keyword) === 0) return 0;
    if (name.indexOf(keyword) > 0) return 1;
    var aliasHit = (item.aliases || []).some(function (alias) {
      return lower(alias).indexOf(keyword) >= 0;
    });
    if (aliasHit) return 2;
    if (item.initials.indexOf(keyword) === 0) return 3;
    if (item.pinyin.indexOf(keyword) === 0) return 4;
    if (item.pinyin.indexOf(keyword) > 0) return 5;
    return -1;
  }

  C.controllers = C.controllers || {};
  C.controllers.medicineSearch = {
    MAX_ITEMS: MAX_ITEMS,
    /* existingNames：未归档台账里的名称，用于去重 */
    search: function (query, existingNames) {
      var keyword = lower(query);
      if (!keyword) return [];
      var taken = existingNames || [];

      return C.data.medicineLibrary
        .all()
        .map(function (item, index) {
          return { item: item, index: index, score: score(item, keyword) };
        })
        .filter(function (entry) {
          return entry.score >= 0 && taken.indexOf(entry.item.name) === -1;
        })
        .sort(function (a, b) {
          return a.score === b.score ? a.index - b.index : a.score - b.score;
        })
        .slice(0, MAX_ITEMS)
        .map(function (entry) { return entry.item; });
    }
  };
}(window));

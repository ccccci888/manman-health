/*
 * C03 DiseaseController 慢病台账
 * 只经由 C02 读写 chealth.diseases；名称唯一性、标签并集等判断都在这一层完成。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;

  function readAll() {
    var list = C.storage.read(K.DISEASES);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.DISEASES, list);
    return list;
  }

  function sortCreated(list) {
    return list.slice().sort(function (a, b) {
      return String(a.createdAt).localeCompare(String(b.createdAt));
    });
  }

  function activeNames(exceptId) {
    return readAll()
      .filter(function (item) { return !item.archived && item.id !== exceptId; })
      .map(function (item) { return item.name; });
  }

  C.controllers = C.controllers || {};
  C.controllers.disease = {
    list: function () { return sortCreated(readAll()); },
    listActive: function () {
      return sortCreated(readAll().filter(function (item) { return !item.archived; }));
    },
    listArchived: function () {
      return sortCreated(readAll().filter(function (item) { return item.archived; }));
    },
    byId: function (id) {
      var found = readAll().filter(function (item) { return item.id === id; });
      return found.length ? found[0] : null;
    },
    /* 未归档慢病的标签并集，供饮食表单与忌口判定使用 */
    tabooUnion: function () {
      var seen = {};
      var tags = [];
      this.listActive().forEach(function (item) {
        (item.tabooTags || []).forEach(function (tag) {
          if (!seen[tag]) {
            seen[tag] = true;
            tags.push(tag);
          }
        });
      });
      return tags;
    },
    create: function (input) {
      var result = C.entities.disease.create(input, { taken: activeNames() });
      if (!result.valid) return result;
      saveAll(readAll().concat([result.value]));
      return result;
    },
    update: function (id, input) {
      var list = readAll();
      var existing = null;
      for (var i = 0; i < list.length; i += 1) {
        if (list[i].id === id) existing = list[i];
      }
      if (!existing) return { valid: false, errors: { name: '这条慢病已经不在了' }, value: null };

      var result = C.entities.disease.update(existing, input, { taken: activeNames(id) });
      if (!result.valid) return result;
      saveAll(list.map(function (item) { return item.id === id ? result.value : item; }));
      return result;
    },
    setArchived: function (id, archived) {
      var list = readAll();
      var next = list.map(function (item) {
        return item.id === id ? C.entities.disease.setArchived(item, archived) : item;
      });
      saveAll(next);
      return C.controllers.disease.byId(id);
    },
    /* 归档不会删除条目，历史日志靠 id 仍能拿到名称 */
    remove: function (id) {
      saveAll(readAll().filter(function (item) { return item.id !== id; }));
      return true;
    }
  };
}(window));

/*
 * C08 MedicineController 药品台账
 * 名称唯一只针对未归档条目；归档不删图片与历史打卡。
 * 图片压缩也在这一层：统一转 JPEG，长边不超过 720px，逐档降质直到 ≤100KB。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;

  var MAX_EDGE = 720;
  var QUALITY_STEPS = [0.82, 0.72, 0.62, 0.52, 0.42, 0.34];

  function readAll() {
    var list = C.storage.read(K.MEDICINES);
    return Array.isArray(list) ? list : [];
  }

  function saveAll(list) {
    C.storage.write(K.MEDICINES, list);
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

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () {
        URL.revokeObjectURL(url);
        resolve(image);
      };
      image.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('图片读不出来，换一张试试'));
      };
      image.src = url;
    });
  }

  /*
   * compress(file) → Promise<dataURL>
   * 只接受 image/jpeg、image/png、image/webp；超过 100KB 会继续降质，仍超限则报错由视图提示。
   */
  function compress(file) {
    var allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (!file || allowed.indexOf(file.type) === -1) {
      return Promise.reject(new Error('只支持 JPEG、PNG 或 WEBP 图片'));
    }

    return loadImage(file).then(function (image) {
      var scale = Math.min(1, MAX_EDGE / Math.max(image.width, image.height));
      var canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      var context = canvas.getContext('2d');
      /* JPEG 无透明通道，先铺白底，避免 PNG 的透明区域变黑 */
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      var data = '';
      for (var i = 0; i < QUALITY_STEPS.length; i += 1) {
        data = canvas.toDataURL('image/jpeg', QUALITY_STEPS[i]);
        if (C.entities.medicine.imageBytes(data) <= C.entities.medicine.IMAGE_LIMIT_BYTES) break;
      }
      if (C.entities.medicine.imageBytes(data) > C.entities.medicine.IMAGE_LIMIT_BYTES) {
        throw new Error('压缩后仍然超过 100KB，换一张更小的图片试试');
      }
      return data;
    });
  }

  C.controllers = C.controllers || {};
  C.controllers.medicine = {
    compress: compress,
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
    create: function (input) {
      var result = C.entities.medicine.create({
        name: input.name,
        dosage: input.dosage,
        frequency: input.frequency,
        doseAmount: input.doseAmount,
        doseUnit: input.doseUnit,
        timesPerDay: input.timesPerDay,
        timing: input.timing,
        imageData: input.imageData,
        taken: activeNames()
      });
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
      if (!existing) return { valid: false, errors: { name: '这条药品已经不在了' }, value: null };

      var result = C.entities.medicine.update(existing, {
        name: input.name,
        dosage: input.dosage,
        frequency: input.frequency,
        doseAmount: input.doseAmount,
        doseUnit: input.doseUnit,
        timesPerDay: input.timesPerDay,
        timing: input.timing,
        imageData: input.imageData,
        taken: activeNames(id)
      });
      if (!result.valid) return result;
      saveAll(list.map(function (item) { return item.id === id ? result.value : item; }));
      return result;
    },
    setArchived: function (id, archived) {
      saveAll(readAll().map(function (item) {
        return item.id === id ? C.entities.medicine.setArchived(item, archived) : item;
      }));
      return C.controllers.medicine.byId(id);
    },
    remove: function (id) {
      saveAll(readAll().filter(function (item) { return item.id !== id; }));
      return true;
    }
  };
}(window));

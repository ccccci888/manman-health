/*
 * C02 存储控制器（骨架阶段）
 * 单入口读写、首启补默认值、写入失败回滚、损坏 JSON 自愈、容量估算。
 * 任何视图都不得直接调用 localStorage。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var K = C.constants.STORAGE_KEYS;
  var LIMITS = C.constants.LIMITS;

  var RECOVERED = [];
  var LAST_ERROR = null;
  var ERROR_SINK = null;

  /*
   * 写入失败的通知口（NFR‑06「写入失败时回滚并提示」）
   * 数据层不碰 DOM：这里只把错误对象交给订阅者（main.js 注册 toast），
   * 比依赖 window.onerror 可靠——file:// 下 error 事件拿不到 error 对象，
   * 而且事件语义是「未捕获异常」，不适合承载「预期内的写入失败」。
   */
  function notify(error) {
    if (typeof ERROR_SINK === 'function') {
      try {
        ERROR_SINK(error);
      } catch (ignore) {
        /* 提示本身失败不影响数据层 */
      }
    }
    return error;
  }

  function storage() {
    try {
      return global.localStorage;
    } catch (err) {
      return null;
    }
  }

  function fail(code, key, cause) {
    var error = new Error(code === 'QUOTA' ? '存储空间不足' : '本地数据写入失败');
    error.code = code;
    error.key = key;
    error.cause = cause;
    return error;
  }

  function isQuotaError(err) {
    if (!err) return false;
    return (
      err.name === 'QuotaExceededError' ||
      err.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
      err.code === 22 ||
      err.code === 1014
    );
  }

  function isPlainObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function readRaw(key) {
    var store = storage();
    if (!store) return null;
    try {
      return store.getItem(key);
    } catch (err) {
      LAST_ERROR = fail('READ', key, err);
      return null;
    }
  }

  function writeRaw(key, raw) {
    var store = storage();
    if (!store) throw fail('UNAVAILABLE', key);
    var previous;
    try {
      previous = store.getItem(key);
    } catch (err) {
      previous = null;
    }
    try {
      store.setItem(key, raw);
    } catch (err) {
      /* 回滚：写入前有值就恢复原值，无值就删除半成品 */
      try {
        if (previous === null) store.removeItem(key);
        else store.setItem(key, previous);
      } catch (restoreErr) {
        /* 回滚也失败时保留原错误，交由上层提示 */
      }
      LAST_ERROR = notify(fail(isQuotaError(err) ? 'QUOTA' : 'WRITE', key, err));
      throw LAST_ERROR;
    }
  }

  function shapeOk(key, value) {
    var meta = C.constants.KEY_META[key];
    if (!meta) return true;
    return meta.kind === 'list' ? Array.isArray(value) : isPlainObject(value);
  }

  /* 备份只校验持久化结构。历史睡眠时长仍由原有「待核对」规则处理。 */
  function text(value) { return typeof value === 'string'; }
  function nonempty(value) { return text(value) && value.trim().length > 0; }
  function optional(value, valid) { return value == null || valid(value); }
  function number(value) { return typeof value === 'number' && isFinite(value); }
  function flag(value) { return typeof value === 'boolean'; }
  function texts(value) { return Array.isArray(value) && value.every(text); }
  function day(value) {
    var date = C.utils.date;
    return text(value) && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      date.fromInput(value + 'T00:00') !== null && date.addDays(value, 0) === value;
  }
  function time(value) {
    return text(value) && /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) &&
      day(value.slice(0, 10));
  }

  var rows = {};
  rows[K.DISEASES] = function (row) {
    return nonempty(row.name) && optional(row.tabooTags, texts) && optional(row.archived, flag) &&
      optional(row.createdAt, text);
  };
  rows[K.MEDICINES] = function (row) {
    return nonempty(row.name) && optional(row.dosage, text) && optional(row.frequency, text) &&
      optional(row.archived, flag) && optional(row.createdAt, text) && (!row.imageData || (text(row.imageData) &&
        /^data:image\/(?:webp|png|jpeg);base64,/i.test(row.imageData)));
  };
  rows[K.SYMPTOM_LOGS] = function (row) {
    return nonempty(row.diseaseId) && nonempty(row.description) && time(row.recordedAt) &&
      Number.isInteger(row.severity) && row.severity >= 1 && row.severity <= 10;
  };
  rows[K.DIET_LOGS] = function (row) {
    return ['breakfast', 'lunch', 'dinner', 'snack'].indexOf(row.mealType) !== -1 &&
      nonempty(row.content) && time(row.recordedAt) && optional(row.tabooTags, texts) &&
      optional(row.note, text);
  };
  rows[K.SLEEP_LOGS] = function (row) {
    return time(row.bedTime) && time(row.wakeTime) && row.sleepDate === row.bedTime.slice(0, 10) &&
      number(row.durationMinutes) && Number.isInteger(row.rating) && row.rating >= 1 &&
      row.rating <= 5 && optional(row.note, text);
  };
  rows[K.CHECKINS] = function (row) {
    return day(row.date) && Array.isArray(row.items) && row.items.every(function (item) {
      return isPlainObject(item) && nonempty(item.medicineId) && flag(item.taken);
    });
  };

  var fieldsByKey = {};
  fieldsByKey[K.GARDEN] = {
    lastSettleDate: day, lastRecordDate: day, lastWaterDate: day, status: text,
    growthPoints: number, water: number, wiltCount: number, waterCountToday: number, waterStreak: number
  };
  fieldsByKey[K.WALLET] = { date: day, balance: number, earnedToday: number, sources: texts };
  fieldsByKey[K.SETTINGS] = { theme: text, sleepTargetHours: number, plantType: text };

  function backupProblem(key, value) {
    var check = rows[key];
    if (check) {
      var seen = new Set();
      var bad = value.findIndex(function (row) {
        if (!isPlainObject(row) || !nonempty(row.id) || !check(row)) return true;
        var identity = key === K.CHECKINS ? row.date : row.id;
        if (seen.has(identity)) return true;
        seen.add(identity);
        return false;
      });
      return bad < 0 ? '' : '第 ' + (bad + 1) + ' 条记录';
    }
    var fields = fieldsByKey[key] || {};
    var badField = Object.keys(fields).find(function (field) {
      return !optional(value[field], fields[field]);
    });
    return badField || '';
  }

  function read(key) {
    var raw = readRaw(key);
    if (raw === null) {
      var initial = C.constants.defaultForKey(key);
      write(key, initial);
      return initial;
    }
    try {
      var value = JSON.parse(raw);
      if (!shapeOk(key, value)) throw new Error('结构不符');
      return value;
    } catch (err) {
      if (RECOVERED.indexOf(key) === -1) RECOVERED.push(key);
      var fallback = C.constants.defaultForKey(key);
      try {
        write(key, fallback);
      } catch (writeErr) {
        LAST_ERROR = writeErr;
      }
      return fallback;
    }
  }

  /*
   * 软上限保护（NFR‑06「整体占用控制在 5MB 内」）
   * 浏览器给 file:// 的配额常远大于 5MB，若只等 setItem 抛错再回滚，
   * 用户会一路写到 8–10MB 才看到失败。这里在序列化之后先算一次「写入后的总量」，
   * 超过软上限就直接拒绝，让界面提示清理，而不是等到浏览器报错。
   * 注意只在 write 上拦截：restore 走 writeRaw，否则回滚本身会被拦下，反而留下半成品。
   * 另外，已经超限的库仍允许写入更小的值，否则用户连删都删不动。
   */
  function guardQuota(key, raw) {
    if (!storage()) return;
    var nextBytes = byteLength(key + raw);
    var old = readRaw(key);
    var oldBytes = old === null ? 0 : byteLength(key + old);
    var base = 0;
    C.constants.KEY_ORDER.forEach(function (other) {
      if (other === key) return;
      var value = readRaw(other);
      if (value !== null) base += byteLength(other + value);
    });
    var total = base + nextBytes;
    if (total <= LIMITS.STORAGE_SOFT_LIMIT) return;
    /* 新值比旧值小：即便已超限也放行，否则清理时反而写不进去 */
    if (old !== null && nextBytes < oldBytes) return;
    var error = fail('QUOTA', key, new Error('超过软上限：' + total + ' / ' + LIMITS.STORAGE_SOFT_LIMIT));
    error.message = '存储空间不足，已接近 5 MB 上限，先清理一些记录再保存';
    throw notify(error);
  }

  function write(key, value) {
    var raw;
    try {
      raw = JSON.stringify(value);
    } catch (err) {
      throw fail('SERIALIZE', key, err);
    }
    guardQuota(key, raw);
    writeRaw(key, raw);
    return value;
  }

  function ensureDefaults() {
    var created = [];
    C.constants.KEY_ORDER.forEach(function (key) {
      if (readRaw(key) === null) {
        write(key, C.constants.defaultForKey(key));
        created.push(key);
      }
    });
    return created;
  }

  function remove(key) {
    var store = storage();
    if (!store) return false;
    try {
      store.removeItem(key);
      return true;
    } catch (err) {
      LAST_ERROR = fail('REMOVE', key, err);
      return false;
    }
  }

  /*
   * 快照与回滚（设计 7.4）
   * 单键写入由 write 内部自愈；跨键写入（花园 + 水滴）由 C13 先各取一份原始串，
   * 第二个键写失败时按逆序写回，避免出现「扣了水滴却没浇水」的中间态。
   */
  function snapshot(key) {
    return { key: key, raw: readRaw(key) };
  }

  function restore(key, snap) {
    if (!snap) return false;
    if (snap.raw === null) {
      return remove(key);
    }
    writeRaw(key, snap.raw);
    return true;
  }

  function byteLength(text) {
    if (typeof TextEncoder === 'function') {
      return new TextEncoder().encode(text).length;
    }
    return unescape(encodeURIComponent(text)).length;
  }

  function stats() {
    return C.constants.KEY_ORDER.map(function (key) {
      var raw = readRaw(key);
      var valid = true;
      var value = null;
      if (raw !== null) {
        try {
          value = JSON.parse(raw);
          valid = shapeOk(key, value);
        } catch (err) {
          valid = false;
        }
      }
      return {
        key: key,
        label: C.constants.KEY_META[key].label,
        exists: raw !== null,
        raw: raw,
        bytes: raw === null ? 0 : byteLength(key + raw),
        valid: valid,
        value: value
      };
    });
  }

  function usage() {
    var items = stats();
    var total = items.reduce(function (sum, item) { return sum + item.bytes; }, 0);
    return {
      items: items,
      bytes: total,
      ratio: total / LIMITS.STORAGE_SOFT_LIMIT,
      warn: total >= LIMITS.STORAGE_SOFT_LIMIT * LIMITS.STORAGE_WARN_RATIO
    };
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / 1024 / 1024).toFixed(2) + ' MB';
  }

  function resetAll() {
    var removed = [];
    C.constants.KEY_ORDER.forEach(function (key) {
      if (readRaw(key) !== null && remove(key)) removed.push(key);
    });
    RECOVERED = RECOVERED.filter(function (key) { return removed.indexOf(key) === -1; });
    ensureDefaults();
    return removed;
  }

  C.storage = {
    KEYS: K,
    read: read,
    backupProblem: backupProblem,
    write: write,
    remove: remove,
    snapshot: snapshot,
    restore: restore,
    ensureDefaults: ensureDefaults,
    resetAll: resetAll,
    stats: stats,
    usage: usage,
    formatBytes: formatBytes,
    onError: function (fn) { ERROR_SINK = typeof fn === 'function' ? fn : null; },
    recoveredKeys: function () { return RECOVERED.slice(); },
    lastError: function () { return LAST_ERROR; }
  };
}(window));

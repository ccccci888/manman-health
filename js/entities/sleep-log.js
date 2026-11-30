/*
 * E04 SleepLog 睡眠日志
 * 字段与约束见设计 4.2.4：时长由「起床 − 入睡」得出，用户不能直接输入。
 * 起床早于或等于入睡时按次日处理，补偿后仍不得超过次日 23:59。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.entities.kit;
  var date = C.utils.date;

  function minutesOf(value) {
    var moment = date.fromInput(value);
    return moment ? moment.getTime() / 60000 : null;
  }

  /*
   * 跨天解释：返回 { ok, durationMinutes, sleepDate, crossDay, message }
   * 入睡与起床都用同一套本地时间串，跨天只做 +24h 位移，不改时区。
   *
   * 三道闸门按顺序过，每一道都对应一种真实的填错方式：
   *   ① 两端完全同一时刻 → 曾经会被当成跨天，安静地算出 24 小时整；
   *   ② 起床日期早于入睡日期 → 位移 +24h 后会得到 0 或负数，必须直接拒绝；
   *   ③ 时长超过 23:59 → 两个时间分属不同天（例如入睡填了昨天早上），
   *      旧上限 47:59 太宽，实测出现过「31 小时 34 分」这种首页数字。
   */
  function resolve(bedTime, wakeTime) {
    var bed = minutesOf(bedTime);
    var wake = minutesOf(wakeTime);
    if (bed === null || wake === null) {
      return { ok: false, message: '请选择有效的入睡与起床时间' };
    }

    var raw = wake - bed;
    if (raw === 0) {
      return { ok: false, crossDay: false, message: '入睡与起床时间不能相同，请检查起床时间' };
    }

    var crossDay = raw < 0;
    if (crossDay && raw <= -1440) {
      return { ok: false, crossDay: true, message: '起床日期早于入睡日期，请检查两个时间' };
    }

    var duration = crossDay ? raw + 24 * 60 : raw;
    var max = C.constants.LIMITS.SLEEP_MAX_MINUTES;
    if (duration > max) {
      return { ok: false, crossDay: crossDay, message: '单次睡眠不能超过 24 小时，请检查起床日期' };
    }
    return {
      ok: true,
      crossDay: crossDay,
      durationMinutes: Math.round(duration),
      sleepDate: String(bedTime).slice(0, 10)
    };
  }

  /* 记录里的时长与两端时间是否自洽；0 表示自洽，其余为实际算出的分钟数，-1 表示时间本身非法 */
  function measure(log) {
    var result = resolve(log.bedTime, log.wakeTime);
    return result.ok ? result.durationMinutes : -1;
  }


  function checkTimes(input, errors) {
    var bed = String(input.bedTime || '').slice(0, 16);
    var wake = String(input.wakeTime || '').slice(0, 16);

    if (!date.fromInput(bed)) kit.addError(errors, 'bedTime', '请选择入睡时间');
    if (!date.fromInput(wake)) kit.addError(errors, 'wakeTime', '请选择起床时间');
    if (errors.bedTime || errors.wakeTime) return null;

    if (kit.isFuture(bed)) kit.addError(errors, 'bedTime', '入睡时间不能晚于现在');
    if (kit.isFuture(wake)) kit.addError(errors, 'wakeTime', '起床时间不能晚于现在');

    var result = resolve(bed, wake);
    if (!result.ok) {
      kit.addError(errors, 'wakeTime', result.message);
      return null;
    }
    return { bedTime: bed, wakeTime: wake, resolved: result };
  }

  function checkRating(value, errors) {
    var rating = Number(value);
    if (!isFinite(rating) || Math.floor(rating) !== rating || rating < 1 || rating > 5) {
      kit.addError(errors, 'rating', '请给这一夜 1–5 星');
      return 3;
    }
    return rating;
  }

  function checkNote(value, errors) {
    var note = kit.text(value);
    if (kit.length(note) > 100) {
      kit.addError(errors, 'note', '备注最多 100 字，现在 ' + kit.length(note) + ' 字');
      return note.slice(0, 100);
    }
    return note;
  }

  function build(input, id) {
    var errors = {};
    var times = checkTimes(input, errors);
    var rating = checkRating(input.rating, errors);
    var note = checkNote(input.note, errors);
    var value = null;

    if (times) {
      value = {
        id: id,
        bedTime: times.bedTime,
        wakeTime: times.wakeTime,
        sleepDate: times.resolved.sleepDate,
        durationMinutes: times.resolved.durationMinutes,
        rating: rating,
        note: note
      };
    }

    return { valid: kit.passed(errors), errors: errors, value: value, resolved: times ? times.resolved : null };
  }

  C.entities.sleep = {
    resolve: resolve,
    measure: measure,
    create: function (input) {
      return build(input, C.utils.id.next('sleep'));
    },
    update: function (existing, input) {
      return build(input, existing.id);
    }
  };
}(window));

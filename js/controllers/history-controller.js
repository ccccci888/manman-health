/*
 * C10 HistoryController 历史查询 / C12 图表数据
 * 只把已有的记录整理成「按日分组」与「三线序列」，不缓存、不改写记录。
 * 图表只用内联 SVG 绘制（对应设计 12.5 D-02），所以这里只产出数据，不碰 DOM。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var date = C.utils.date;

  function diseaseName(id) {
    var disease = C.controllers.disease.byId(id);
    return disease ? disease.name : '未知慢病';
  }

  function symptomRow(log) {
    return {
      type: 'symptom',
      id: log.id,
      time: date.clockOfInput(log.recordedAt) || '—',
      sortKey: log.recordedAt,
      title: log.description,
      meta: diseaseName(log.diseaseId) + ' · ' + log.severity + '/10',
      detail: log.description
    };
  }

  function dietRow(log) {
    var label = C.controllers.diet.MEAL_LABEL[log.mealType] || '用餐';
    var tags = (log.tabooTags || []).length ? ' · ' + log.tabooTags.join('/') : '';
    return {
      type: 'diet',
      id: log.id,
      time: date.clockOfInput(log.recordedAt) || '—',
      sortKey: log.recordedAt,
      title: label,
      meta: log.content + tags,
      detail: log.content + (log.note ? '。' + log.note : '')
    };
  }

  function sleepRow(log) {
    var rating = '★'.repeat(log.rating) + '☆'.repeat(5 - log.rating);
    return {
      type: 'sleep',
      id: log.id,
      time: '入睡 ' + date.clockOfInput(log.bedTime),
      sortKey: log.bedTime,
      title: C.controllers.sleep.durationText(log),
      meta: date.clockOfInput(log.bedTime) + ' → ' + date.clockOfInput(log.wakeTime) + ' · ' + rating,
      detail: log.note || '这一夜没有写备注。'
    };
  }

  function checkinRow(record, medicines) {
    var summary = C.entities.checkin.summary(record);
    var names = record.items.map(function (item) {
      var medicine = null;
      for (var i = 0; i < medicines.length; i += 1) {
        if (medicines[i].id === item.medicineId) medicine = medicines[i];
      }
      return (medicine ? medicine.name : '已删除药品') + (item.taken ? '已服' : '待服');
    });
    return {
      type: 'checkin',
      id: record.id,
      time: '—',
      sortKey: record.date + 'T00:00',
      title: '服药打卡',
      meta: summary.label() + ' 已服',
      detail: names.length ? names.join(' · ') : '当日没有打卡项。'
    };
  }

  function buildGroups(startKey, endKey, type) {
    var wanted = type || 'all';
    var allMeds = C.controllers.medicine.list();
    var days = {};

    function push(key, row) {
      if (!days[key]) days[key] = [];
      if (wanted === 'all' || wanted === row.type) days[key].push(row);
    }

    C.controllers.symptom.listRange(startKey, endKey).forEach(function (log) {
      push(date.keyOfInput(log.recordedAt), symptomRow(log));
    });
    C.controllers.diet.listRange(startKey, endKey).forEach(function (log) {
      push(date.keyOfInput(log.recordedAt), dietRow(log));
    });
    C.controllers.sleep.listRange(startKey, endKey).forEach(function (log) {
      push(log.sleepDate, sleepRow(log));
    });
    C.controllers.checkin.list().forEach(function (record) {
      if (record.date >= startKey && record.date <= endKey) push(record.date, checkinRow(record, allMeds));
    });

    var keys = Object.keys(days).sort(function (a, b) { return b.localeCompare(a); });
    return keys.map(function (key) {
      var groups = days[key].sort(function (a, b) { return String(b.sortKey).localeCompare(String(a.sortKey)); });
      var checkin = C.controllers.checkin.getByDate(key);
      /* 每个日期封装成 V04：日期、V01 指数、V05 摘要、三类记录引用 */
      return C.valueObjects.historyGroup.create({
        date: key,
        index: C.controllers.index.calcDaily(key),
        checkinSummary: checkin ? C.entities.checkin.summary(checkin) : null,
        records: groups
      });
    });
  }

  /*
   * 7/30 天窗口 → V03 ChartDataset。
   * 睡眠与症状「当天没有数据」一律给 null，视图据此断线——不插值、不补 0；
   * 指数由积分算法逐日给出（当日无记录即 0 分），始终连续，不做断线。
   */
  function buildDataset(days, endKey) {
    var end = endKey || date.todayKey();
    var labels = [];
    for (var i = days - 1; i >= 0; i -= 1) labels.push(date.addDays(end, -i));

    return C.valueObjects.chartDataset.create({
      labels: labels,
      sleepSeries: labels.map(function (key) {
        var minutes = C.controllers.sleep.averageMinutesOfDate(key);
        return minutes === null ? null : Number((minutes / 60).toFixed(1));
      }),
      severitySeries: labels.map(function (key) {
        var logs = C.controllers.symptom.listByDate(key);
        if (!logs.length) return null;
        var total = logs.reduce(function (sum, log) { return sum + log.severity; }, 0);
        return Number((total / logs.length).toFixed(1));
      }),
      indexSeries: labels.map(function (key) {
        return C.controllers.index.calcDaily(key).total;
      })
    });
  }

  function countRecords(groups) {
    var total = 0;
    groups.forEach(function (group) { total += group.records.length; });
    return total;
  }

  C.controllers = C.controllers || {};
  C.controllers.history = {
    buildGroups: buildGroups,
    buildDataset: buildDataset,
    countRecords: countRecords
  };
}(window));

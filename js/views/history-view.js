/*
 * B09 历史与趋势视图
 * 上方是区间与类型筛选，中间是 7/30 天三线图（内联 SVG，无第三方库），下方按日手风琴。
 * 图表只读数据、不改记录；点击某条记录会跳到对应页并把那条记录放进编辑态。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;

  var TYPE_LABEL = { symptom: '症状', diet: '饮食', sleep: '睡眠', checkin: '打卡' };
  var TYPE_ICON = { symptom: 'i-heart', diet: 'i-bowl', sleep: 'i-moon', checkin: 'i-pill' };
  var TYPE_ROUTE = { symptom: 'symptom', diet: 'diet', sleep: 'sleep' };

  /*
   * 绘图区尺寸。视图宽度固定 1000 单位，靠 viewBox 等比缩放：
   * 桌面 1000×300，手机把高度拉到 1000×620，否则窄屏里整张图会被压成一条细带。
   */
  var PLOT = measurePlot();

  function measurePlot() {
    if (global.innerWidth < 768) {
      return { width: 1000, height: 620, left: 44, right: 936, top: 24, base: 552, tick: 596 };
    }
    return { width: 1000, height: 300, left: 44, right: 960, top: 22, base: 244, tick: 274 };
  }

  C.views = C.views || {};

  C.views.history = function (root) {
    var today = date.todayKey();
    var state = {
      start: date.addDays(today, -6),
      end: today,
      type: 'all',
      days: 7
    };

    var nodes = {};

    render();

    function render() {
      dom.clear(root);
      var wrap = dom.el('div', { class: 'history-page' });
      wrap.appendChild(filterCard());
      wrap.appendChild(trendCard());
      wrap.appendChild(listSection());
      root.appendChild(wrap);

      nodes.groups = kit.one(wrap, '[data-groups]');
      nodes.empty = kit.one(wrap, '[data-empty]');
      nodes.count = kit.one(wrap, '[data-list-count]');
      nodes.chart = kit.one(wrap, '.trend-chart');
      nodes.chartBody = kit.one(wrap, '[data-chart-body]');
      nodes.chartEmpty = kit.one(wrap, '[data-chart-empty]');
      nodes.tooltip = kit.one(wrap, '[data-tooltip]');
      nodes.summary = kit.one(wrap, '[data-chart-summary]');

      refreshChart();
      refreshList();
    }

    /* ---------- 筛选 ---------- */

    function filterCard() {
      var startInput = dom.el('input', {
        class: 'field__control',
        type: 'date',
        id: 'range-start',
        value: state.start,
        max: today
      });
      var endInput = dom.el('input', {
        class: 'field__control',
        type: 'date',
        id: 'range-end',
        value: state.end,
        max: today
      });
      var error = dom.el('p', { class: 'history-filter__error', role: 'alert', hidden: 'hidden' });

      var chips = dom.el('div', { class: 'history-filter__chips', role: 'group', 'aria-labelledby': 'filter-title' });
      [['all', '全部'], ['symptom', '症状'], ['diet', '饮食'], ['sleep', '睡眠'], ['checkin', '打卡']].forEach(function (pair) {
        var chip = dom.el('button', {
          class: 'chip',
          type: 'button',
          text: pair[1],
          'aria-pressed': state.type === pair[0] ? 'true' : 'false'
        });
        if (state.type === pair[0]) chip.classList.add('chip--selected');
        chip.addEventListener('click', function () {
          state.type = pair[0];
          kit.all(chips, '.chip').forEach(function (other) {
            var on = other === chip;
            other.setAttribute('aria-pressed', on ? 'true' : 'false');
            other.classList.toggle('chip--selected', on);
          });
          refreshList();
        });
        chips.appendChild(chip);
      });

      var query = dom.el('button', { class: 'btn btn--primary btn--small', type: 'button' }, [
        dom.icon('i-search'),
        dom.el('span', { text: '查询' })
      ]);
      var reset = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '重置' });

      function apply() {
        var start = startInput.value;
        var end = endInput.value;
        if (!start || !end) {
          error.textContent = '请把开始与结束日期都选上';
          error.hidden = false;
          return false;
        }
        if (start > end) {
          error.textContent = '开始日期不能晚于结束日期，换个顺序再看看';
          error.hidden = false;
          return false;
        }
        if (end > today) {
          error.textContent = '结束日期不能晚于今天';
          error.hidden = false;
          return false;
        }
        if (date.dayDiff(start, end) > 120) {
          error.textContent = '一次最多回看 120 天，选短一点的区间吧';
          error.hidden = false;
          return false;
        }
        error.hidden = true;
        state.start = start;
        state.end = end;
        refreshList();
        return true;
      }

      query.addEventListener('click', apply);
      reset.addEventListener('click', function () {
        state.start = date.addDays(today, -6);
        state.end = today;
        state.type = 'all';
        startInput.value = state.start;
        endInput.value = state.end;
        kit.all(chips, '.chip').forEach(function (chip, index) {
          var on = index === 0;
          chip.setAttribute('aria-pressed', on ? 'true' : 'false');
          chip.classList.toggle('chip--selected', on);
        });
        error.hidden = true;
        refreshList();
      });

      return dom.el('section', { class: 'history-filter glass glass--solid', 'aria-labelledby': 'filter-title' }, [
        dom.el('div', { class: 'history-filter__dates' }, [
          dom.el('div', { class: 'field' }, [
            dom.el('label', { class: 'field__label', for: 'range-start', text: '开始日期' }),
            startInput
          ]),
          dom.el('span', { class: 'history-filter__dash', 'aria-hidden': 'true', text: '—' }),
          dom.el('div', { class: 'field' }, [
            dom.el('label', { class: 'field__label', for: 'range-end', text: '结束日期' }),
            endInput
          ])
        ]),
        dom.el('div', { class: 'history-filter__types' }, [
          dom.el('span', { class: 'history-filter__label', id: 'filter-title', text: '想回看哪一类' }),
          chips
        ]),
        dom.el('div', { class: 'history-filter__actions' }, [reset, query]),
        error
      ]);
    }

    /* ---------- 趋势图 ---------- */

    function trendCard() {
      var segmented = dom.el('div', { class: 'segmented', role: 'group', 'aria-label': '趋势窗口' });
      [7, 30].forEach(function (days) {
        var button = dom.el('button', {
          class: 'segmented__item',
          type: 'button',
          text: days + ' 天',
          'aria-pressed': state.days === days ? 'true' : 'false'
        });
        button.addEventListener('click', function () {
          if (state.days === days) return;
          state.days = days;
          kit.all(segmented, '.segmented__item').forEach(function (other) {
            other.setAttribute('aria-pressed', other === button ? 'true' : 'false');
          });
          refreshChart();
        });
        segmented.appendChild(button);
      });

      return dom.el('section', { class: 'trend-card glass glass--solid', 'aria-labelledby': 'trend-title' }, [
        dom.el('div', { class: 'trend-card__head' }, [
          dom.el('div', {}, [
            dom.el('h2', { class: 'trend-card__title', id: 'trend-title', text: '身体的轻轻起伏' }),
            dom.el('span', { class: 'trend-card__subtitle', 'data-trend-range': '', text: '—' })
          ]),
          segmented
        ]),
        dom.el('div', { class: 'trend-card__legend', 'aria-label': '图例' }, [
          dom.el('span', { class: 'trend-legend trend-legend--sleep', text: '睡眠 · 小时' }),
          dom.el('span', { class: 'trend-legend trend-legend--severity', text: '不适 · 1–10 分' }),
          dom.el('span', { class: 'trend-legend trend-legend--index', text: '健康指数 · 0–100' })
        ]),
        dom.el('div', { class: 'trend-card__body', 'data-chart-body': '' }, [
          dom.svg('trend-chart', '0 0 1000 300', ''),
          dom.el('div', { class: 'trend-tooltip', 'data-tooltip': '', hidden: 'hidden' }),
          dom.el('div', { class: 'trend-card__empty', 'data-chart-empty': '', hidden: 'hidden' }, [
            dom.el('div', {}, [
              dom.el('strong', { text: '这段日子还没有留下数据' }),
              dom.el('p', { text: '换一个时间窗口，或先记下今天的一条记录。' })
            ])
          ])
        ]),
        dom.el('div', { class: 'trend-summary', 'aria-label': '趋势摘要' }, [
          summaryItem('平均睡眠', 'data-summary-sleep'),
          summaryItem('平均不适', 'data-summary-severity'),
          summaryItem('指数最高', 'data-summary-index')
        ]),
        dom.el('p', { class: 'trend-card__accessible-summary', 'data-chart-summary': '', text: '' })
      ]);
    }

    function summaryItem(label, attr) {
      var strong = dom.el('strong', { text: '—' });
      strong.setAttribute(attr, '');
      return dom.el('div', { class: 'trend-summary__item' }, [dom.el('span', { text: label }), strong]);
    }

    function svgNode(name, attrs) {
      var node = document.createElementNS('http://www.w3.org/2000/svg', name);
      Object.keys(attrs || {}).forEach(function (key) { node.setAttribute(key, attrs[key]); });
      return node;
    }

    function xFor(index, length) {
      if (length === 1) return (PLOT.left + PLOT.right) / 2;
      return PLOT.left + index * ((PLOT.right - PLOT.left) / (length - 1));
    }

    function yForIndex(value) {
      return PLOT.base - (value / 100) * (PLOT.base - PLOT.top);
    }

    function yForLife(value) {
      return PLOT.base - (Math.min(12, Math.max(0, value)) / 12) * (PLOT.base - PLOT.top);
    }

    /* 曲线用 Catmull-Rom 近似，控制点夹在绘图区内，避免端点越界后画出折角 */
    function smoothPath(points) {
      if (!points.length) return '';
      if (points.length === 1) return 'M' + points[0].x + ' ' + points[0].y + 'l.1 0';
      var path = 'M' + points[0].x + ' ' + points[0].y;
      for (var i = 0; i < points.length - 1; i += 1) {
        var p0 = points[i - 1] || points[i];
        var p1 = points[i];
        var p2 = points[i + 1];
        var p3 = points[i + 2] || p2;
        var c1x = p1.x + (p2.x - p0.x) / 6;
        var c1y = Math.max(PLOT.top, Math.min(PLOT.base, p1.y + (p2.y - p0.y) / 6));
        var c2x = p2.x - (p3.x - p1.x) / 6;
        var c2y = Math.max(PLOT.top, Math.min(PLOT.base, p2.y - (p3.y - p1.y) / 6));
        path += 'C' + c1x.toFixed(1) + ' ' + c1y.toFixed(1) + ' ' + c2x.toFixed(1) + ' ' + c2y.toFixed(1) +
          ' ' + p2.x.toFixed(1) + ' ' + p2.y.toFixed(1);
      }
      return path;
    }

    function dataset() {
      return C.controllers.history.buildDataset(state.days, state.end);
    }

    var data = null;

    function refreshChart() {
      data = dataset();
      var chart = nodes.chart;
      var length = data.labels.length;
      PLOT = measurePlot();
      dom.clear(chart);
      chart.setAttribute('viewBox', '0 0 ' + PLOT.width + ' ' + PLOT.height);

      chart.setAttribute('aria-label', '近 ' + state.days + ' 天睡眠、不适与健康指数趋势图，睡眠和不适没有记录的地方断开');

      var defs = svgNode('defs');
      var gradient = svgNode('linearGradient', { id: 'trend-index-area', x1: '0', y1: '0', x2: '0', y2: '1' });
      gradient.appendChild(svgNode('stop', { offset: '0%', 'stop-color': 'var(--accent)', 'stop-opacity': '.16' }));
      gradient.appendChild(svgNode('stop', { offset: '100%', 'stop-color': 'var(--accent)', 'stop-opacity': '0' }));
      defs.appendChild(gradient);
      chart.appendChild(defs);

      for (var g = 0; g <= 4; g += 1) {
        var y = PLOT.top + g * ((PLOT.base - PLOT.top) / 4);
        chart.appendChild(svgNode('line', { x1: PLOT.left, x2: PLOT.right, y1: y, y2: y, class: 'trend-chart__grid' }));
        var leftText = svgNode('text', { x: 8, y: y + 4 });
        leftText.textContent = 12 - g * 3;
        chart.appendChild(leftText);
        var rightText = svgNode('text', { x: 994, y: y + 4, 'text-anchor': 'end' });
        rightText.textContent = 100 - g * 25;
        chart.appendChild(rightText);
      }

      var axisLeft = svgNode('text', { x: 8, y: 12, class: 'trend-chart__axis-title' });
      axisLeft.textContent = 'h / 分';
      chart.appendChild(axisLeft);
      var axisRight = svgNode('text', { x: 994, y: 12, class: 'trend-chart__axis-title', 'text-anchor': 'end' });
      axisRight.textContent = '指数';
      chart.appendChild(axisRight);

      ticks(length).forEach(function (index) {
        var label = svgNode('text', { x: xFor(index, length), y: PLOT.tick, 'text-anchor': 'middle' });
        label.textContent = date.formatKeyShort(data.labels[index]);
        chart.appendChild(label);
      });

      var area = svgNode('path', {
        d: 'M' + xFor(0, length) + ' ' + PLOT.base + ' ' +
          data.indexSeries.map(function (value, i) { return 'L' + xFor(i, length) + ' ' + yForIndex(value); }).join(' ') +
          'L' + xFor(length - 1, length) + ' ' + PLOT.base + 'Z',
        fill: 'url(#trend-index-area)'
      });
      chart.appendChild(area);

      plotSeries(data.indexSeries, yForIndex, 'index', length);
      plotSeries(data.sleepSeries, yForLife, 'sleep', length);
      plotSeries(data.severitySeries, yForLife, 'severity', length);

      data.labels.forEach(function (label, index) {
        var hit = svgNode('rect', {
          x: xFor(index, length) - 10,
          y: PLOT.top,
          width: 20,
          height: PLOT.base - PLOT.top,
          class: 'trend-chart__hit'
        });
        hit.addEventListener('mouseenter', function () { showTooltip(index); });
        hit.addEventListener('mouseleave', hideTooltip);
        chart.appendChild(hit);
      });

      chart.onfocusin = function (event) {
        if (event.target.classList && event.target.classList.contains('trend-chart__point')) {
          showTooltip(Number(event.target.getAttribute('data-index')));
        }
      };
      chart.onfocusout = hideTooltip;

      updateSummary();
    }

    function ticks(length) {
      if (length > 7) return [0, 4, 9, 14, 19, 24, length - 1];
      var out = [];
      for (var i = 0; i < length; i += 1) out.push(i);
      return out;
    }

    function plotSeries(series, yFor, kind, length) {
      var fragments = [];
      var current = [];
      series.forEach(function (value, index) {
        if (value === null) {
          if (current.length) fragments.push(current);
          current = [];
        } else {
          current.push({ x: xFor(index, length), y: yFor(value) });
        }
      });
      if (current.length) fragments.push(current);

      fragments.forEach(function (fragment) {
        nodes.chart.appendChild(svgNode('path', {
          d: smoothPath(fragment),
          class: 'trend-chart__line trend-chart__line--' + kind
        }));
      });

      series.forEach(function (value, index) {
        if (value === null) return;
        var text = date.formatKeyCN(data.labels[index]) + '：' + describe(kind, value);
        var dot = svgNode('circle', {
          cx: xFor(index, length),
          cy: yFor(value),
          r: 3.4,
          class: 'trend-chart__point trend-chart__point--' + kind,
          tabindex: '0',
          role: 'img',
          'data-index': index,
          'aria-label': text
        });
        var title = svgNode('title');
        title.textContent = text;
        dot.appendChild(title);
        dot.addEventListener('mouseenter', function () { showTooltip(index); });
        dot.addEventListener('mouseleave', hideTooltip);
        nodes.chart.appendChild(dot);
      });
    }

    function describe(kind, value) {
      if (kind === 'sleep') return value + ' 小时';
      if (kind === 'severity') return value.toFixed(1) + ' 分';
      return value + ' 分';
    }

    function showTooltip(index) {
      if (!data) return;
      var sleep = data.sleepSeries[index];
      var severity = data.severitySeries[index];
      var box = nodes.tooltip;
      dom.clear(box);
      box.appendChild(dom.el('span', { class: 'trend-tooltip__date', text: date.formatKeyCN(data.labels[index]) }));
      box.appendChild(tooltipRow('睡眠', sleep === null ? '未记录' : sleep.toFixed(1) + ' h'));
      box.appendChild(tooltipRow('不适', severity === null ? '未记录' : severity.toFixed(1) + ' 分'));
      box.appendChild(tooltipRow('健康指数', data.indexSeries[index] + ' 分'));
      box.hidden = false;

      var width = nodes.chartBody.clientWidth || 1;
      var px = xFor(index, data.labels.length) / 1000 * width;
      box.style.left = 'clamp(95px, ' + px + 'px, calc(100% - 95px))';
    }

    function tooltipRow(label, value) {
      return dom.el('span', { class: 'trend-tooltip__row' }, [
        dom.el('span', { text: label }),
        dom.el('strong', { text: value })
      ]);
    }

    function hideTooltip() {
      if (nodes.tooltip) nodes.tooltip.hidden = true;
    }

    function updateSummary() {
      var sleepValues = data.sleepSeries.filter(function (value) { return value !== null; });
      var severityValues = data.severitySeries.filter(function (value) { return value !== null; });
      var avgSleep = sleepValues.length
        ? (sleepValues.reduce(function (sum, value) { return sum + value; }, 0) / sleepValues.length).toFixed(1)
        : null;
      var avgSeverity = severityValues.length
        ? (severityValues.reduce(function (sum, value) { return sum + value; }, 0) / severityValues.length).toFixed(1)
        : null;
      var peak = Math.max.apply(null, data.indexSeries);

      var sleepNode = kit.one(root, '[data-summary-sleep]');
      var severityNode = kit.one(root, '[data-summary-severity]');
      var peakNode = kit.one(root, '[data-summary-index]');
      var rangeNode = kit.one(root, '[data-trend-range]');

      sleepNode.textContent = avgSleep ? avgSleep + ' 小时' : '暂无记录';
      severityNode.textContent = avgSeverity ? avgSeverity + ' 分' : '暂无记录';
      peakNode.textContent = peak + ' 分';
      rangeNode.textContent = date.formatKeyCN(data.labels[0]) + ' – ' + date.formatKeyCN(data.labels[data.labels.length - 1]);

      nodes.summary.textContent = '近 ' + state.days + ' 天' +
        (avgSleep ? '平均睡眠 ' + avgSleep + ' 小时' : '没有足够的睡眠记录') + '，' +
        (avgSeverity ? '平均不适 ' + avgSeverity + ' 分' : '没有足够的不适记录') + '，健康指数最高 ' + peak + ' 分。' +
        '睡眠和不适的空白处表示当天没有对应记录，指数为 0 表示那天还没有任何记录。';

      var hasAny = sleepValues.length || severityValues.length || peak > 0;
      nodes.chartEmpty.hidden = !!hasAny;
      nodes.chart.style.visibility = hasAny ? 'visible' : 'hidden';
    }

    /* ---------- 按日分组 ---------- */

    function listSection() {
      return dom.el('section', { class: 'history-list-section', 'aria-labelledby': 'history-list-title' }, [
        dom.el('div', { class: 'history-list-section__head' }, [
          dom.el('h2', { id: 'history-list-title', text: '日子，一天一天' }),
          dom.el('span', { 'data-list-count': '', text: '—' })
        ]),
        dom.el('div', { class: 'history-groups', 'data-groups': '' }),
        emptyBlock()
      ]);
    }

    function emptyBlock() {
      var reset = dom.el('button', { class: 'btn btn--secondary', type: 'button', text: '看最近 7 天' });
      reset.addEventListener('click', function () {
        state.start = date.addDays(today, -6);
        state.end = today;
        state.type = 'all';
        render();
      });
      return dom.el('div', { class: 'history-empty glass glass--solid', 'data-empty': '', hidden: 'hidden' }, [
        dom.el('div', { class: 'empty-state' }, [
          kit.emptyArt(),
          dom.el('h3', { class: 'empty-state__title', text: '这几天还是空白的' }),
          dom.el('p', { class: 'empty-state__desc', text: '换一个日期范围，或者把类型切回「全部」，再看看。' }),
          reset
        ])
      ]);
    }

    function refreshList() {
      var groups = C.controllers.history.buildGroups(state.start, state.end, state.type);
      var total = C.controllers.history.countRecords(groups);
      dom.clear(nodes.groups);

      nodes.empty.hidden = groups.length > 0;
      nodes.groups.hidden = groups.length === 0;
      nodes.count.textContent = groups.length
        ? groups.length + ' 天 · ' + total + ' 条记录'
        : '区间内没有记录';

      groups.forEach(function (group) { nodes.groups.appendChild(groupNode(group)); });
    }

    function groupNode(group) {
      var levelClass = group.index.level === 'poor'
        ? ' history-group__index--poor'
        : group.index.level === 'fair' ? ' history-group__index--low' : '';
      var relative = date.relativeDay(group.date, today);
      var bodyId = 'group-' + group.date;

      var toggle = dom.el('button', {
        class: 'history-group__toggle',
        type: 'button',
        'aria-expanded': 'true',
        'aria-controls': bodyId
      }, [
        dom.el('span', { class: 'history-group__date' }, [
          dom.el('strong', { text: date.formatKeyCN(group.date) }),
          dom.el('span', {
            text: (relative ? relative + ' · ' : '') + date.weekdayOfKey(group.date)
          })
        ]),
        dom.el('span', { class: 'history-group__index' + levelClass }, [
          dom.el('strong', { text: String(group.index.total) }),
          dom.el('span', { text: C.controllers.index.labelOf(group.index.level) })
        ]),
        dom.el('span', {
          class: 'history-group__checkin',
          text: group.hasCheckin() ? '打卡 ' + group.checkinSummary.label() : '无服药任务'
        }),
        dom.icon('i-chevron', 'history-group__chevron')
      ]);

      var timeline = dom.el('div', { class: 'history-timeline' });
      group.records.forEach(function (record) { timeline.appendChild(recordNode(record, group.date)); });

      var body = dom.el('div', { class: 'history-group__body', id: bodyId }, [timeline]);

      toggle.addEventListener('click', function () {
        var expanded = toggle.getAttribute('aria-expanded') === 'true';
        toggle.setAttribute('aria-expanded', expanded ? 'false' : 'true');
        body.hidden = expanded;
      });

      return dom.el('article', { class: 'history-group glass glass--solid', 'data-group': group.date }, [toggle, body]);
    }

    function recordNode(record, groupDate) {
      var button = dom.el('button', {
        class: 'history-record history-record--' + record.type,
        type: 'button',
        'data-record-type': record.type
      }, [
        dom.el('span', { class: 'history-record__icon' }, [dom.icon(TYPE_ICON[record.type])]),
        dom.el('span', { class: 'history-record__time', text: record.time }),
        dom.el('span', { class: 'history-record__content' }, [
          dom.el('span', { class: 'history-record__title', text: record.title }),
          dom.el('span', { class: 'history-record__meta', text: record.meta })
        ]),
        dom.el('span', { class: 'history-record__tag', text: TYPE_LABEL[record.type] })
      ]);

      var hint = record.type === 'checkin'
        ? '去药品页修改这天的打卡'
        : '去' + TYPE_LABEL[record.type] + '页编辑：' + record.title;
      button.setAttribute('aria-label', date.formatKeyCN(groupDate) + ' ' + record.time + '，' + hint);

      button.addEventListener('click', function () {
        if (record.type === 'checkin') {
          C.router.go('medicine');
          C.ui.toast('这天的打卡可以在药品页按日期查看和修改');
          return;
        }
        if (C.app.requestEdit) C.app.requestEdit(TYPE_ROUTE[record.type], record.id);
      });

      return button;
    }

    /* ---------- 尺寸变化与离场 ---------- */

    var resizeTimer = null;
    function onResize() {
      if (!nodes.chart) return;
      global.clearTimeout(resizeTimer);
      resizeTimer = global.setTimeout(refreshChart, 160);
    }
    global.addEventListener('resize', onResize);

    C.views.kit.onLeave('history', function () {
      global.removeEventListener('resize', onResize);
      global.clearTimeout(resizeTimer);
      nodes = {};
    });
  };
}(window));

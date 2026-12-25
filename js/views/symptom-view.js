/*
 * B05 症状日志视图
 * 表单直接落在页面上（不套弹窗），右侧是实时摘要与最近记录。
 * 编辑同一条记录时复用同一张表单：切换标题、锁定慢病下拉，避免维护第二套表单。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;
  var K = C.constants.STORAGE_KEYS;

  var SEVERITY_LABEL = [
    '几乎无感',
    '很轻，几乎可以忽略',
    '轻微，有些存在感',
    '有点在意',
    '明显不适',
    '比较难受',
    '很难受',
    '相当难受',
    '非常难受',
    '难以忍受'
  ];

  /* 侧栏插画：卡皮巴拉记录症状。装饰性，读屏由 .record-aside 的标题承担 */
  var ART_HTML =
    '<img class="record-aside__img" src="assets/mascot/capybara-symptom.webp" alt="" decoding="async">';

  C.views = C.views || {};

  C.views.symptom = function (root) {
    var editingId = null;
    var form = null;

    var pending = C.app.takeEdit ? C.app.takeEdit('symptom') : null;
    if (pending) editingId = pending;

    render();

    function todayLogs() {
      return C.controllers.symptom.listByDate(date.todayKey());
    }

    function briefData() {
      var logs = todayLogs();
      var avg = logs.length
        ? (logs.reduce(function (sum, log) { return sum + log.severity; }, 0) / logs.length).toFixed(1)
        : null;
      return {
        count: logs.length,
        avg: avg,
        last: logs.length ? date.clockOfInput(logs[0].recordedAt) : null
      };
    }

    function render() {
      var active = C.controllers.disease.listActive();
      var editingLog = editingId ? C.controllers.symptom.byId(editingId) : null;
      if (!editingLog) editingId = null;

      dom.clear(root);

      if (!active.length && !editingLog) {
        root.appendChild(
          kit.emptyCard({
            title: '先添加一份慢病档案',
            desc: '症状记录要挂在某一种慢病上，这样回看时才知道它在说什么。',
            action: { href: '#/disease', text: '去添加慢病' },
            extra: { href: '#/home', text: '回首页' }
          })
        );
        return;
      }

      var brief = briefData();
      var wrap = dom.el('div', { class: 'record-page' });
      wrap.appendChild(briefBar(brief));
      wrap.appendChild(
        dom.el('div', { class: 'record-layout' }, [formCard(active, editingLog), sideColumn(editingLog)])
      );
      root.appendChild(wrap);

      if (editingLog) fillForm(editingLog);
      refreshSummary();
      kit.fitSide(root);
    }

    function briefBar(brief) {
      return dom.el('div', { class: 'record-brief glass glass--card' }, [
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '今天' }),
          dom.el('strong', { text: brief.count ? brief.count + ' 条' : '还没有记录' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '平均不适' }),
          dom.el('strong', { text: brief.avg ? brief.avg + ' / 10' : '—' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '最近一次' }),
          dom.el('strong', { text: brief.last || '—' })
        ])
      ]);
    }

    function formCard(active, editingLog) {
      var card = dom.el('section', { class: 'record-form-card glass glass--solid' });
      kit.fill(card,
        '<form class="record-form" novalidate data-form>' +
          '<header class="record-form__head">' +
            '<span class="record-form__icon"><svg class="btn__icon"><use href="#i-heart"/></svg></span>' +
            '<div><h2 data-form-heading>留下一条症状记录</h2>' +
            '<p data-form-sub>分值只是帮助回看，不代表疾病严重程度或诊断结果。</p></div>' +
          '</header>' +
          '<div class="record-form__grid">' +
            '<div class="field field--wide" data-field="diseaseId">' +
              '<label class="field__label" for="symptom-disease">关联慢病<span class="field__required" aria-hidden="true">*</span></label>' +
              '<select class="field__control" id="symptom-disease" name="diseaseId" required data-disease></select>' +
              '<p class="field__hint" data-disease-hint>这里只显示未归档的慢病。</p>' +
              '<p class="field__error" data-error="diseaseId"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="severity">' +
              '<div class="field__label-row">' +
                '<span class="field__label" id="symptom-severity-label">此刻的不适程度</span>' +
                '<span class="field__count">1–10 分</span>' +
              '</div>' +
              '<div class="severity">' +
                '<div class="severity__readout">' +
                  '<strong class="severity__value"><span data-severity-value>3</span><small>/ 10</small></strong>' +
                  '<span class="severity__label" data-severity-label>轻微，有些存在感</span>' +
                '</div>' +
                '<input class="severity__range" id="symptom-severity" name="severity" type="range" min="1" max="10" step="1" value="3" aria-labelledby="symptom-severity-label">' +
                '<div class="severity__scale" aria-hidden="true"><span>1 · 几乎无感</span><span>5 · 明显不适</span><span>10 · 非常难受</span></div>' +
              '</div>' +
              '<p class="field__error" data-error="severity"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="description">' +
              '<div class="field__label-row">' +
                '<label class="field__label" for="symptom-description">症状描述<span class="field__required" aria-hidden="true">*</span></label>' +
                '<span class="field__count"><span data-count-for="symptom-description">0</span> / 50</span>' +
              '</div>' +
              '<textarea class="field__control" id="symptom-description" name="description" maxlength="50" required placeholder="比如：饭后有一点胃胀，休息后慢慢缓解。" aria-describedby="symptom-description-error"></textarea>' +
              '<p class="field__error" id="symptom-description-error" data-error="description"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="recordedAt">' +
              '<label class="field__label" for="symptom-time">记录时间<span class="field__required" aria-hidden="true">*</span></label>' +
              '<input class="field__control" id="symptom-time" name="recordedAt" type="datetime-local" required aria-describedby="symptom-time-error">' +
              '<p class="field__error" id="symptom-time-error" data-error="recordedAt"></p>' +
            '</div>' +
          '</div>' +
          '<footer class="record-form__footer">' +
            '<span class="record-form__privacy"><svg class="btn__icon"><use href="#i-lock"/></svg>只保存在这台设备</span>' +
            '<div class="record-form__actions">' +
              '<button class="btn btn--ghost" type="button" data-cancel-edit hidden>取消编辑</button>' +
              '<button class="btn btn--ghost" type="reset">重新填写</button>' +
              '<button class="btn btn--primary" type="submit">保存记录</button>' +
            '</div>' +
          '</footer>' +
        '</form>'
      );

      form = kit.one(card, '[data-form]');
      fillDiseaseOptions(active, editingLog);
      kit.bindCounters(form);
      setDefaultTime(form);
      wireForm();
      return card;
    }

    function fillDiseaseOptions(active, editingLog) {
      var select = kit.one(form, '[data-disease]');
      var hint = kit.one(form, '[data-disease-hint]');
      var list = active.slice();

      if (editingLog) {
        /* 设计 4.2.2：编辑只改分值、描述与时间，不允许更换慢病 */
        if (!list.some(function (item) { return item.id === editingLog.diseaseId; })) {
          var archived = C.controllers.disease.byId(editingLog.diseaseId);
          if (archived) list = [archived].concat(list);
        }
        select.disabled = true;
        hint.textContent = '编辑时不能更换慢病。要换的话，删掉这条重新记一次就好。';
      }

      select.textContent = '';
      list.forEach(function (disease) {
        select.appendChild(
          dom.el('option', {
            value: disease.id,
            text: disease.name + (disease.archived ? '（已归档）' : '')
          })
        );
      });
      if (editingLog) select.value = editingLog.diseaseId;
      if (!list.length) select.appendChild(dom.el('option', { value: '', text: '没有可选的慢病' }));
    }

    function setDefaultTime() {
      var time = kit.one(form, '[name="recordedAt"]');
      time.value = date.toInput(new Date());
      time.max = date.toInput(new Date());
    }

    function wireForm() {
      var range = kit.one(form, '[name="severity"]');
      var desc = kit.one(form, '[name="description"]');
      var select = kit.one(form, '[name="diseaseId"]');

      range.addEventListener('input', function () {
        kit.one(form, '[data-severity-value]').textContent = range.value;
        kit.one(form, '[data-severity-label]').textContent = SEVERITY_LABEL[Number(range.value) - 1];
        refreshSummary();
      });
      desc.addEventListener('input', refreshSummary);
      select.addEventListener('change', refreshSummary);

      form.addEventListener('submit', onSubmit);
      form.addEventListener('reset', function () {
        global.setTimeout(function () {
          if (editingId) {
            /* 重置回到「编辑中」的原始值，而不是清成空白 */
            var log = C.controllers.symptom.byId(editingId);
            if (log) fillForm(log);
            return;
          }
          setDefaultTime(form);
          refreshSummary();
        }, 0);
      });
      kit.one(form, '[data-cancel-edit]').addEventListener('click', function () {
        editingId = null;
        render();
        C.ui.toast('已取消编辑，表单回到新增状态');
      });
    }

    function fillForm(log) {
      editingId = log.id;
      kit.errors.clear(form);
      kit.one(form, '[name="diseaseId"]').value = log.diseaseId;
      kit.one(form, '[name="severity"]').value = String(log.severity);
      kit.one(form, '[data-severity-value]').textContent = String(log.severity);
      kit.one(form, '[data-severity-label]').textContent = SEVERITY_LABEL[log.severity - 1];
      kit.one(form, '[name="description"]').value = log.description;
      kit.one(form, '[name="recordedAt"]').value = log.recordedAt;
      kit.one(form, '[data-form-heading]').textContent = '正在编辑这条记录';
      kit.one(form, '[data-form-sub]').textContent = '修改后会覆盖原来那条，慢病归属不会变。';
      kit.one(form, '[data-cancel-edit]').hidden = false;
      var target = kit.one(form, '[name="description"]');
      if (pending) {
        pending = null;
        if (target.scrollIntoView) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
      }
      refreshSummary();
    }

    function readForm() {
      return {
        diseaseId: kit.one(form, '[name="diseaseId"]').value,
        severity: Number(kit.one(form, '[name="severity"]').value),
        description: kit.one(form, '[name="description"]').value,
        recordedAt: kit.one(form, '[name="recordedAt"]').value
      };
    }

    function onSubmit(event) {
      event.preventDefault();
      kit.errors.clear(form);
      var input = readForm();
      var result = editingId
        ? C.controllers.symptom.update(editingId, input)
        : C.controllers.symptom.create(input);

      if (!result.valid) {
        kit.errors.apply(form, result.errors);
        kit.errors.focusFirst(form);
        C.ui.toast('还有几处需要补充', { danger: true });
        return;
      }

      if (editingId) {
        C.ui.toast('已更新这条记录');
      } else {
        var granted = C.controllers.garden.onLogCreated('symptom');
        C.ui.toast(granted ? '记下了，获得 1 滴小水滴' : '记下了，谢谢你照顾自己');
      }
      editingId = null;
      render();
    }

    function startEdit(id) {
      var log = C.controllers.symptom.byId(id);
      if (!log) return;
      if (!form) {
        editingId = id;
        render();
        return;
      }
      fillForm(log);
      if (form.scrollIntoView) form.scrollIntoView({ block: 'start', behavior: 'smooth' });
      kit.one(form, '[name="severity"]').focus({ preventScroll: true });
    }

    function removeLog(id, title) {
      C.ui
        .confirm({
          title: '删除这条症状记录？',
          desc: '「' + title + '」会被永久删除，指数与趋势会随之变化。这个操作不能撤销。',
          confirmText: '删除',
          danger: true
        })
        .then(function (ok) {
          if (!ok) return;
          C.controllers.symptom.remove(id);
          if (editingId === id) editingId = null;
          C.ui.toast('已删除这条记录');
          render();
        });
    }

    function sideColumn(editingLog) {
      var aside = dom.el('aside', { class: 'record-side', 'aria-label': '记录摘要与最近记录' });
      var summary = dom.el('section', { class: 'record-aside glass glass--card' });
      kit.fill(summary,
        '<div class="record-aside__art record-aside__art--symptom record-aside__art--art" aria-hidden="true">' + ART_HTML + '</div>' +
        '<div class="record-aside__eyebrow">YOUR MOMENT</div>' +
        '<h2>这一刻的记录</h2>' +
        '<p class="record-aside__desc">如实记下，就已经是在照顾自己。</p>' +
        '<p class="record-aside__mode" data-summary-mode aria-live="polite">正在记录这一刻</p>' +
        '<div class="record-summary">' +
          '<div class="record-summary__row"><span>关联慢病</span><strong data-summary-disease>—</strong></div>' +
          '<div class="record-summary__row"><span>不适感受</span><strong data-summary-severity>3 / 10 · 轻微</strong></div>' +
          '<div class="record-summary__row"><span>记录内容</span><strong data-summary-desc>还没写</strong></div>' +
        '</div>' +
        '<p class="record-aside__tip">如果不适持续或加重，请及时联系专业医生。这里的分数不用于自我诊断。</p>'
      );
      aside.appendChild(summary);

      var recent = C.controllers.symptom.list().slice(0, 5);
      var card = dom.el('section', { class: 'app-card glass glass--card record-recent' }, [
        dom.el('div', { class: 'app-card__head' }, [
          dom.el('div', {}, [
            dom.el('h3', { class: 'app-card__title', text: '最近记录' }),
            dom.el('span', {
              class: 'app-card__sub',
              text: recent.length ? '按时间倒序，点编辑可以改这一条' : ''
            })
          ])
        ]),
        kit.recordRows({
          items: recent.map(function (log) {
            var disease = C.controllers.disease.byId(log.diseaseId);
            return {
              id: log.id,
              icon: 'i-heart',
              title: log.description,
              meta: kit.metaText(log, log.recordedAt) + ' · ' + (disease ? disease.name : '未知慢病') + ' · ' + log.severity + '/10'
            };
          }),
          empty: '还没有症状记录，从上面开始吧',
          onEdit: startEdit,
          onDelete: removeLog
        })
      ]);
      aside.appendChild(card);
      return aside;
    }

  /*
   * 右侧摘要有两种模式（与饮食页 D-25 同一套逻辑）：
   *   有草稿（描述写了字 / 正在编辑）→ 跟着表单走
   *   空表单                        → 回落成「今天最近一次」，读已经存下来的记录
   * 之前只读表单：保存成功后表单被清空，右侧立刻变回「记录内容：还没写」，
   * 看起来像刚存的记录没生效。回落后保存完能马上在右侧看到那一条。
   */
  function refreshSummary() {
    if (!form) return;
    var select = kit.one(form, '[name="diseaseId"]');
    var selected = select.options[select.selectedIndex];
    var severity = Number(kit.one(form, '[name="severity"]').value);
    var desc = kit.one(form, '[name="description"]').value.trim();

    var diseaseNode = kit.one(root, '[data-summary-disease]');
    var severityNode = kit.one(root, '[data-summary-severity]');
    var descNode = kit.one(root, '[data-summary-desc]');
    var modeNode = kit.one(root, '[data-summary-mode]');
    if (!diseaseNode || !severityNode || !descNode) return;

    if (!editingId && !desc) {
      var logs = todayLogs();
      if (logs.length) {
        var latest = logs[0];
        var disease = C.controllers.disease.byId(latest.diseaseId);
        var clock = date.clockOfInput(latest.recordedAt);
        if (modeNode) modeNode.textContent = '今天最近一次' + (clock ? ' · ' + clock : '');
        diseaseNode.textContent = disease ? disease.name : '未知慢病';
        severityNode.textContent = latest.severity + ' / 10 · ' + shortLabel(latest.severity);
        descNode.textContent = latest.description;
        return;
      }
      if (modeNode) modeNode.textContent = '今天还没有记录，从这一刻开始';
    } else if (modeNode) {
      modeNode.textContent = editingId ? '正在编辑这条记录' : '正在记录这一刻';
    }

    diseaseNode.textContent = selected ? selected.textContent.replace('（已归档）', '') : '—';
    severityNode.textContent = severity + ' / 10 · ' + shortLabel(severity);
    descNode.textContent = desc || '还没写';
  }

  /* 「3 / 10 · 轻微」里的短标签：拿逗号前那段，长句在侧栏放不下 */
  function shortLabel(score) {
    var label = SEVERITY_LABEL[score - 1] || '';
    return label.split('，')[0];
  }

    /* 设置页清空数据后，视图里的旧 id 必须失效 */
    C.views.kit.onLeave('symptom', function () {
      editingId = null;
      form = null;
    });
  };
}(window));

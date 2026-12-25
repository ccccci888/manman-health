/*
 * B06 饮食日志视图
 * 餐次用分段控件（隐藏域承载值），忌口标签来自未归档慢病的标签并集；
 * 保存时标签做快照，之后慢病标签再改也不会回写。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;

  var MEALS = ['breakfast', 'lunch', 'dinner', 'snack'];
  var MEAL_LABEL = { breakfast: '早餐', lunch: '午餐', dinner: '晚餐', snack: '加餐' };

  /* 侧栏插画：卡皮巴拉吃饭。装饰性，读屏由 .record-aside 的标题承担 */
  var ART_HTML =
    '<img class="record-aside__img" src="assets/mascot/capybara-meal.webp" alt="" decoding="async">';

  function defaultMeal() {
    var hour = new Date().getHours();
    if (hour < 10) return 'breakfast';
    if (hour < 15) return 'lunch';
    if (hour < 21) return 'dinner';
    return 'snack';
  }

  C.views = C.views || {};

  C.views.diet = function (root) {
    var editingId = null;
    var form = null;
    var mealType = defaultMeal();
    /* 用户主动点过餐次：即使还没写内容，也说明在准备记这一餐，摘要不要回落 */
    var mealTouched = false;

    var pending = C.app.takeEdit ? C.app.takeEdit('diet') : null;
    if (pending) editingId = pending;

    render();

    function render() {
      var editingLog = editingId ? C.controllers.diet.byId(editingId) : null;
      if (!editingLog) editingId = null;

      dom.clear(root);
      var wrap = dom.el('div', { class: 'record-page' });
      wrap.appendChild(briefBar());
      wrap.appendChild(dom.el('div', { class: 'record-layout' }, [formCard(editingLog), sideColumn()]));
      root.appendChild(wrap);

      if (editingLog) fillForm(editingLog);
      else mealTouched = false;
      refreshSummary();
      kit.fitSide(root);
    }

    function briefBar() {
      var today = date.todayKey();
      var logs = C.controllers.diet.listByDate(today);
      var mealCount = C.controllers.diet.mainMealCount(today);
      var union = C.controllers.disease.tabooUnion();
      var hit = logs.filter(function (log) {
        return (log.tabooTags || []).some(function (tag) { return union.indexOf(tag) !== -1; });
      }).length;

      return dom.el('div', { class: 'record-brief glass glass--card' }, [
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '今日餐次' }),
          dom.el('strong', { text: mealCount + ' / 3 餐' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '今日记录' }),
          dom.el('strong', { text: logs.length ? logs.length + ' 条' : '还没有记录' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '忌口命中' }),
          dom.el('strong', { text: logs.length ? hit + ' 条' : '—' })
        ])
      ]);
    }

    function formCard(editingLog) {
      var card = dom.el('section', { class: 'record-form-card glass glass--solid' });
      kit.fill(card,
        '<form class="record-form" novalidate data-form>' +
          '<header class="record-form__head">' +
            '<span class="record-form__icon record-form__icon--diet"><svg class="btn__icon"><use href="#i-bowl"/></svg></span>' +
            '<div><h2 data-form-heading>记下这一餐的味道</h2>' +
            '<p data-form-sub>不用计算卡路里，留下吃了什么和当时的感受就很好。</p></div>' +
          '</header>' +
          '<div class="field" data-field="mealType">' +
            '<span class="field__label" id="diet-meal-label">这一餐是<span class="field__required" aria-hidden="true">*</span></span>' +
            '<div class="segmented" role="group" aria-labelledby="diet-meal-label" data-meal-group>' +
              '<button class="segmented__item" type="button" data-meal="breakfast" aria-pressed="false">早餐</button>' +
              '<button class="segmented__item" type="button" data-meal="lunch" aria-pressed="false">午餐</button>' +
              '<button class="segmented__item" type="button" data-meal="dinner" aria-pressed="false">晚餐</button>' +
              '<button class="segmented__item" type="button" data-meal="snack" aria-pressed="false">加餐</button>' +
            '</div>' +
            '<input type="hidden" name="mealType" value="lunch">' +
            '<p class="field__error" data-error="mealType"></p>' +
          '</div>' +
          '<div class="record-form__grid">' +
            '<div class="field field--wide" data-field="content">' +
              '<div class="field__label-row">' +
                '<label class="field__label" for="diet-content">吃了什么<span class="field__required" aria-hidden="true">*</span></label>' +
                '<span class="field__count"><span data-count-for="diet-content">0</span> / 50</span>' +
              '</div>' +
              '<textarea class="field__control" id="diet-content" name="content" maxlength="50" required placeholder="比如：清蒸鲈鱼、西兰花和半碗米饭" aria-describedby="diet-content-error"></textarea>' +
              '<p class="field__error" id="diet-content-error" data-error="content"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="tabooTags">' +
              '<span class="field__label">本次涉及的忌口标签<span class="field__optional">可多选</span></span>' +
              '<div class="chip-group" data-taboo-group></div>' +
              '<p class="taboo-note" data-taboo-note><svg class="btn__icon"><use href="#i-info"/></svg>只是如实标记，不做好坏评判。没有涉及可以不选。</p>' +
              '<p class="field__error" data-error="tabooTags"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="note">' +
              '<div class="field__label-row">' +
                '<label class="field__label" for="diet-note">补充一点备注<span class="field__optional">选填</span></label>' +
                '<span class="field__count"><span data-count-for="diet-note">0</span> / 100</span>' +
              '</div>' +
              '<textarea class="field__control" id="diet-note" name="note" maxlength="100" placeholder="比如：慢慢吃完，饭后没有不舒服。" aria-describedby="diet-note-error"></textarea>' +
              '<p class="field__error" id="diet-note-error" data-error="note"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="recordedAt">' +
              '<label class="field__label" for="diet-time">用餐时间<span class="field__required" aria-hidden="true">*</span></label>' +
              '<input class="field__control" id="diet-time" name="recordedAt" type="datetime-local" required aria-describedby="diet-time-error">' +
              '<p class="field__error" id="diet-time-error" data-error="recordedAt"></p>' +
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
      buildTabooChips(editingLog);
      kit.bindCounters(form);
      setMeal(mealType);
      setDefaultTime();
      wireForm();
      return card;
    }

    /* 标签并集 + 编辑时保留旧快照里已不在并集中的标签 */
    function buildTabooChips(editingLog) {
      var group = kit.one(form, '[data-taboo-group]');
      var note = kit.one(form, '[data-taboo-note]');
      var tags = C.controllers.disease.tabooUnion();
      if (!tags.length) {
        note.textContent = '还没有忌口标签，可在慢病档案里添加。';
        note.classList.add('taboo-note--empty');
        return;
      }
      if (editingLog) {
        (editingLog.tabooTags || []).forEach(function (tag) {
          if (tags.indexOf(tag) === -1) tags.push(tag);
        });
      }
      tags.forEach(function (tag) {
        group.appendChild(
          dom.el('button', {
            class: 'chip',
            type: 'button',
            text: tag,
            'data-taboo': tag,
            'aria-pressed': 'false'
          })
        );
      });
      group.addEventListener('click', function (event) {
        var chip = event.target.closest('[data-taboo]');
        if (!chip) return;
        var pressed = chip.getAttribute('aria-pressed') === 'true';
        chip.setAttribute('aria-pressed', pressed ? 'false' : 'true');
        chip.classList.toggle('chip--selected', !pressed);
        refreshSummary();
      });
    }

    function setMeal(key) {
      mealType = MEALS.indexOf(key) === -1 ? 'lunch' : key;
      kit.one(form, '[name="mealType"]').value = mealType;
      kit.all(form, '[data-meal]').forEach(function (button) {
        var active = button.getAttribute('data-meal') === mealType;
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (editingId) return;
      var rhythm = kit.one(root, '[data-summary-meal]');
      if (rhythm) rhythm.textContent = MEAL_LABEL[mealType];
    }

    function setDefaultTime() {
      var time = kit.one(form, '[name="recordedAt"]');
      time.value = date.toInput(new Date());
      time.max = date.toInput(new Date());
    }

    function wireForm() {
      kit.one(form, '[data-meal-group]').addEventListener('click', function (event) {
        var button = event.target.closest('[data-meal]');
        if (!button) return;
        setMeal(button.getAttribute('data-meal'));
        mealTouched = true;
        refreshSummary();
      });

      ['[name="content"]', '[name="note"]'].forEach(function (selector) {
        kit.one(form, selector).addEventListener('input', refreshSummary);
      });

      form.addEventListener('submit', onSubmit);
      form.addEventListener('reset', function () {
        global.setTimeout(function () {
          if (editingId) {
            var log = C.controllers.diet.byId(editingId);
            if (log) fillForm(log);
            return;
          }
          setMeal(defaultMeal());
          mealTouched = false;
          kit.all(form, '[data-taboo]').forEach(function (chip) {
            chip.setAttribute('aria-pressed', 'false');
            chip.classList.remove('chip--selected');
          });
          setDefaultTime();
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
      setMeal(log.mealType);
      kit.one(form, '[name="content"]').value = log.content;
      kit.one(form, '[name="note"]').value = log.note || '';
      kit.one(form, '[name="recordedAt"]').value = log.recordedAt;
      kit.all(form, '[data-taboo]').forEach(function (chip) {
        var on = (log.tabooTags || []).indexOf(chip.getAttribute('data-taboo')) !== -1;
        chip.setAttribute('aria-pressed', on ? 'true' : 'false');
        chip.classList.toggle('chip--selected', on);
      });
      kit.one(form, '[data-form-heading]').textContent = '正在编辑这条饮食记录';
      kit.one(form, '[data-form-sub]').textContent = '修改后会覆盖原来那条，餐次与忌口都可以调整。';
      kit.one(form, '[data-cancel-edit]').hidden = false;
      if (pending) {
        pending = null;
        var target = kit.one(form, '[name="content"]');
        if (target.scrollIntoView) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
      }
      refreshSummary();
    }

    function readForm() {
      return {
        mealType: kit.one(form, '[name="mealType"]').value,
        content: kit.one(form, '[name="content"]').value,
        note: kit.one(form, '[name="note"]').value,
        tabooTags: kit.all(form, '[data-taboo][aria-pressed="true"]').map(function (chip) {
          return chip.getAttribute('data-taboo');
        }),
        recordedAt: kit.one(form, '[name="recordedAt"]').value
      };
    }

    function onSubmit(event) {
      event.preventDefault();
      kit.errors.clear(form);
      var input = readForm();
      var result = editingId ? C.controllers.diet.update(editingId, input) : C.controllers.diet.create(input);

      if (!result.valid) {
        kit.errors.apply(form, result.errors);
        kit.errors.focusFirst(form);
        C.ui.toast('还有几处需要补充', { danger: true });
        return;
      }

      if (editingId) {
        C.ui.toast('已更新这条饮食记录');
      } else {
        var granted = C.controllers.garden.onLogCreated('diet');
        C.ui.toast(granted ? '记下了，获得 1 滴小水滴' : '记下了，这一餐也算好好照顾自己');
      }
      editingId = null;
      render();
    }

    function startEdit(id) {
      var log = C.controllers.diet.byId(id);
      if (!log) return;
      if (!form) {
        editingId = id;
        render();
        return;
      }
      fillForm(log);
      if (form.scrollIntoView) form.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    function removeLog(id, title) {
      C.ui
        .confirm({
          title: '删除这条饮食记录？',
          desc: '「' + title + '」会被永久删除，饮食规律与忌口得分会随之变化。',
          confirmText: '删除',
          danger: true
        })
        .then(function (ok) {
          if (!ok) return;
          C.controllers.diet.remove(id);
          if (editingId === id) editingId = null;
          C.ui.toast('已删除这条记录');
          render();
        });
    }

    function sideColumn() {
      var aside = dom.el('aside', { class: 'record-side', 'aria-label': '今日餐次与最近记录' });
      var summary = dom.el('section', { class: 'record-aside glass glass--card' });
      var meals = C.controllers.diet.mealsOfDate(date.todayKey());
      var todayLogs = C.controllers.diet.listByDate(date.todayKey());
      var counts = {};
      todayLogs.forEach(function (log) {
        counts[log.mealType] = (counts[log.mealType] || 0) + 1;
      });

      /* 每个餐次带一条计数语义：只高亮不给数字，用户看不出「记了几条」，D-25 */
      function rhythmItem(key, label) {
        return (
          '<span class="meal-rhythm__item" data-rhythm="' + key + '">' + label +
            '<span class="meal-rhythm__count" data-count="' + key + '" hidden></span>' +
          '</span>'
        );
      }

      kit.fill(summary,
        '<div class="record-aside__art record-aside__art--diet record-aside__art--art" aria-hidden="true">' + ART_HTML + '</div>' +
        '<div class="record-aside__eyebrow">A GENTLE MEAL</div>' +
        '<h2>今日餐次</h2>' +
        '<p class="record-aside__desc">同一餐次可以记录多次，不需要合并成一条。</p>' +
        '<div class="meal-rhythm">' +
          rhythmItem('breakfast', '早餐') +
          rhythmItem('lunch', '午餐') +
          rhythmItem('dinner', '晚餐') +
          rhythmItem('snack', '加餐') +
        '</div>' +
        '<p class="record-aside__mode" data-summary-mode aria-live="polite">正在填写这一餐</p>' +
        '<div class="record-summary">' +
          '<div class="record-summary__row"><span>这一餐</span><strong data-summary-meal>午餐</strong></div>' +
          '<div class="record-summary__row"><span>吃了什么</span><strong data-summary-content>还没写</strong></div>' +
          '<div class="record-summary__row"><span>忌口标记</span><strong data-summary-taboo>未勾选</strong></div>' +
        '</div>' +
        '<p class="record-aside__tip">标签只用于回看饮食与症状的关系，不必因为一次勾选而责怪自己。</p>'
      );

      kit.all(summary, '[data-rhythm]').forEach(function (node) {
        var key = node.getAttribute('data-rhythm');
        var count = counts[key] || 0;
        if (meals[key]) node.classList.add('is-active');
        var badge = node.querySelector('[data-count]');
        if (badge) {
          badge.hidden = count === 0;
          badge.textContent = String(count);
        }
        node.setAttribute('aria-label', MEAL_LABEL[key] + (count ? '，今天已记 ' + count + ' 条' : '，今天还没有记录'));
      });
      aside.appendChild(summary);

      var recent = C.controllers.diet.list().slice(0, 5);
      aside.appendChild(
        dom.el('section', { class: 'app-card glass glass--card record-recent' }, [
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
              return {
                id: log.id,
                icon: 'i-bowl',
                title: MEAL_LABEL[log.mealType] + ' · ' + log.content,
                meta: kit.metaText(log, log.recordedAt) + ((log.tabooTags || []).length ? ' · ' + log.tabooTags.join('/') : '')
              };
            }),
            empty: '还没有饮食记录，从这一餐开始吧',
            onEdit: startEdit,
            onDelete: removeLog
          })
        ])
      );
      return aside;
    }

  /*
   * 右侧摘要有两种模式（D-25）：
   *   有草稿（正在打字 / 勾了标签）→ 「正在填写这一餐」，跟着表单走
   *   空表单          → 回落成「今天最近一餐」，读已经存下来的记录
   * 之前只有前一种，保存后表单被清空，右侧立刻变回「吃了什么：还没写」，
   * 看起来像刚存的记录丢了。回落后保存完能马上在右侧看到那一条。
   */
  function refreshSummary() {
    if (!form) return;
    var content = kit.one(form, '[name="content"]').value.trim();
    var activeTags = kit.all(form, '[data-taboo][aria-pressed="true"]').map(function (chip) {
      return chip.getAttribute('data-taboo');
    });
    var mealNode = kit.one(root, '[data-summary-meal]');
    var contentNode = kit.one(root, '[data-summary-content]');
    var tabooNode = kit.one(root, '[data-summary-taboo]');
    var modeNode = kit.one(root, '[data-summary-mode]');

    if (!mealNode || !contentNode || !tabooNode) return;

    var hasDraft = !!content || activeTags.length > 0 || (mealTouched && !editingId);

    if (editingId) {
      if (modeNode) modeNode.textContent = '正在编辑这条记录';
    } else if (hasDraft) {
      if (modeNode) modeNode.textContent = '正在填写这一餐';
    } else {
      var todayLogs = C.controllers.diet.listByDate(date.todayKey());
      if (todayLogs.length) {
        var latest = todayLogs[0];
        if (modeNode) {
          modeNode.textContent = '今天最近一餐 · ' + (latest.recordedAt || '').slice(11, 16);
        }
        mealNode.textContent = MEAL_LABEL[latest.mealType];
        contentNode.textContent = latest.content;
        tabooNode.textContent = (latest.tabooTags || []).length ? latest.tabooTags.join('、') : '未勾选';
        return;
      }
      if (modeNode) modeNode.textContent = '今天还没有记录，从这一餐开始';
    }

    if (mealNode) mealNode.textContent = MEAL_LABEL[mealType];
    contentNode.textContent = content || '还没写';
    tabooNode.textContent = activeTags.length ? activeTags.join('、') : '未勾选';
  }
  };
}(window));

/*
 * B07 睡眠记录视图
 * 入睡与起床都用本地时间串，跨天只做 +24h 位移；时长不接受手填，始终由两端时间算出。
 * 星级用 role="radio" 的一组按钮，支持 ← → 与 Home/End 键。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;
  var kit = C.views.kit;

  var RATING_TEXT = {
    1: '很疲惫',
    2: '有点疲惫',
    3: '还可以',
    4: '比较轻松',
    5: '精力充沛'
  };

  /* 侧栏插画：卡皮巴拉睡觉。装饰性，读屏由 .record-aside 的标题承担 */
  var ART_HTML =
    '<img class="record-aside__img" src="assets/mascot/capybara-sleep.webp" alt="" decoding="async">';

  C.views = C.views || {};

  C.views.sleep = function (root) {
    var editingId = null;
    var form = null;
    var rating = 4;

    var pending = C.app.takeEdit ? C.app.takeEdit('sleep') : null;
    if (pending) editingId = pending;

    render();

    function render() {
      var editingLog = editingId ? C.controllers.sleep.byId(editingId) : null;
      if (!editingLog) editingId = null;

      dom.clear(root);
      var wrap = dom.el('div', { class: 'record-page' });
      wrap.appendChild(briefBar());
      wrap.appendChild(dom.el('div', { class: 'record-layout' }, [formCard(editingLog), sideColumn()]));
      root.appendChild(wrap);

      if (editingLog) fillForm(editingLog);
      refreshSummary();
      kit.fitSide(root);
    }

    function briefBar() {
      var last = C.controllers.sleep.lastNight();
      var target = Number(C.storage.read(C.constants.STORAGE_KEYS.SETTINGS).sleepTargetHours);
      var week = date.addDays(date.todayKey(), -6);
      /* 时长超限的记录不进均值，否则一条旧数据能把「近 7 天平均」拉到十几小时 */
      var weekLogs = C.controllers.sleep.listRange(week, date.todayKey()).filter(function (log) {
        return !C.controllers.sleep.isOutOfRange(log);
      });
      var avg = weekLogs.length
        ? (weekLogs.reduce(function (sum, log) { return sum + log.durationMinutes; }, 0) / weekLogs.length / 60).toFixed(1)
        : null;

      return dom.el('div', { class: 'record-brief glass glass--card' }, [
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '最近一夜' }),
          dom.el('strong', { text: last ? C.controllers.sleep.durationText(last) : '还没有记录' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '近 7 天平均' }),
          dom.el('strong', { text: avg ? avg + ' 小时' : '—' })
        ]),
        dom.el('div', { class: 'record-brief__item' }, [
          dom.el('span', { text: '目标' }),
          dom.el('strong', { text: target.toFixed(1) + ' 小时' })
        ])
      ]);
    }

    function formCard(editingLog) {
      var card = dom.el('section', { class: 'record-form-card glass glass--solid' });
      var stars = '';
      for (var i = 1; i <= 5; i += 1) {
        stars +=
          '<button class="rating__star" type="button" role="radio" data-rating="' + i + '" aria-checked="false" ' +
          'aria-label="' + i + ' 星，' + RATING_TEXT[i] + '" tabindex="-1"><svg><use href="#i-star"/></svg></button>';
      }

      kit.fill(card,
        '<form class="record-form" novalidate data-form>' +
          '<header class="record-form__head">' +
            '<span class="record-form__icon record-form__icon--sleep"><svg class="btn__icon"><use href="#i-moon"/></svg></span>' +
            '<div><h2 data-form-heading>为昨夜留一页</h2>' +
            '<p data-form-sub>不论睡得长短，都先温柔地看见自己的休息。</p></div>' +
          '</header>' +
          '<div class="record-form__grid">' +
            '<div class="field" data-field="bedTime">' +
              '<label class="field__label" for="sleep-bed">入睡时间<span class="field__required" aria-hidden="true">*</span></label>' +
              '<input class="field__control" id="sleep-bed" name="bedTime" type="datetime-local" required aria-describedby="sleep-bed-error">' +
              '<p class="field__error" id="sleep-bed-error" data-error="bedTime"></p>' +
            '</div>' +
            '<div class="field" data-field="wakeTime">' +
              '<label class="field__label" for="sleep-wake">起床时间<span class="field__required" aria-hidden="true">*</span></label>' +
              '<input class="field__control" id="sleep-wake" name="wakeTime" type="datetime-local" required aria-describedby="sleep-wake-error">' +
              '<p class="field__error" id="sleep-wake-error" data-error="wakeTime"></p>' +
            '</div>' +
            '<p class="sleep-notice field--wide" data-cross-day hidden><svg class="btn__icon"><use href="#i-info"/></svg>' +
              '<span>起床时间早于入睡时间，已按<strong>次日</strong>计算。这条记录仍归属于入睡日。</span></p>' +
            '<div class="field field--wide" data-field="rating">' +
              '<span class="field__label" id="rating-label">醒来的感觉<span class="field__required" aria-hidden="true">*</span></span>' +
              '<div class="rating" role="radiogroup" aria-labelledby="rating-label" data-rating-group>' + stars + '</div>' +
              '<span class="rating__text" data-rating-text>4 星 · 比较轻松</span>' +
              '<input type="hidden" name="rating" value="4">' +
              '<p class="field__error" data-error="rating"></p>' +
            '</div>' +
            '<div class="field field--wide" data-field="note">' +
              '<div class="field__label-row">' +
                '<label class="field__label" for="sleep-note">这一夜的备注<span class="field__optional">选填</span></label>' +
                '<span class="field__count"><span data-count-for="sleep-note">0</span> / 100</span>' +
              '</div>' +
              '<textarea class="field__control" id="sleep-note" name="note" maxlength="100" placeholder="比如：夜里醒了一次，但很快又睡着了。" aria-describedby="sleep-note-error"></textarea>' +
              '<p class="field__error" id="sleep-note-error" data-error="note"></p>' +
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
      kit.bindCounters(form);
      setDefaultTimes();
      setRating(4);
      wireForm();
      return card;
    }

    function defaultTimes() {
      var now = new Date();
      var wake = new Date(now);
      wake.setSeconds(0, 0);
      /* 白天补记时回到「昨夜 23:30 → 今早 07:00」，避免出现 15:55 起床这类怪时间 */
      if (now.getHours() >= 12) {
        wake.setHours(7, 0, 0, 0);
      }
      var bed = new Date(wake.getTime() - 7.5 * 3600 * 1000);
      return { bed: date.toInput(bed), wake: date.toInput(wake) };
    }

    function setDefaultTimes() {
      var times = defaultTimes();
      kit.one(form, '[name="bedTime"]').value = times.bed;
      kit.one(form, '[name="wakeTime"]').value = times.wake;
      var now = date.toInput(new Date());
      kit.one(form, '[name="bedTime"]').max = now;
      kit.one(form, '[name="wakeTime"]').max = now;
      syncCrossDay();
    }

    function setRating(value) {
      rating = Math.min(5, Math.max(1, Number(value) || 4));
      kit.one(form, '[name="rating"]').value = String(rating);
      kit.one(form, '[data-rating-text]').textContent = rating + ' 星 · ' + RATING_TEXT[rating];
      kit.all(form, '[data-rating]').forEach(function (button) {
        var value = Number(button.getAttribute('data-rating'));
        var active = value === rating;
        button.setAttribute('aria-checked', active ? 'true' : 'false');
        button.setAttribute('tabindex', active ? '0' : '-1');
        /* 星级按累计点亮：4 星时前四颗一起填色 */
        button.classList.toggle('is-filled', value <= rating);
      });
    }

    function syncCrossDay() {
      var bed = kit.one(form, '[name="bedTime"]').value;
      var wake = kit.one(form, '[name="wakeTime"]').value;
      var notice = kit.one(form, '[data-cross-day]');
      var result = C.controllers.sleep.resolve(bed, wake);
      notice.hidden = !result.ok || !result.crossDay;
      return result;
    }

    function wireForm() {
      kit.one(form, '[data-rating-group]').addEventListener('click', function (event) {
        var button = event.target.closest('[data-rating]');
        if (!button) return;
        setRating(button.getAttribute('data-rating'));
        refreshSummary();
      });
      kit.one(form, '[data-rating-group]').addEventListener('keydown', function (event) {
        var step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
        if (step) {
          event.preventDefault();
          setRating(rating + step);
          kit.one(form, '[data-rating="' + rating + '"]').focus();
          refreshSummary();
          return;
        }
        if (event.key === 'Home' || event.key === 'End') {
          event.preventDefault();
          setRating(event.key === 'Home' ? 1 : 5);
          kit.one(form, '[data-rating="' + rating + '"]').focus();
          refreshSummary();
        }
      });

      ['[name="bedTime"]', '[name="wakeTime"]'].forEach(function (selector) {
        kit.one(form, selector).addEventListener('input', function () {
          syncCrossDay();
          refreshSummary();
        });
      });
      kit.one(form, '[name="note"]').addEventListener('input', refreshSummary);

      form.addEventListener('submit', onSubmit);
      form.addEventListener('reset', function () {
        global.setTimeout(function () {
          if (editingId) {
            var log = C.controllers.sleep.byId(editingId);
            if (log) fillForm(log);
            return;
          }
          setDefaultTimes();
          setRating(4);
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
      kit.one(form, '[name="bedTime"]').value = log.bedTime;
      kit.one(form, '[name="wakeTime"]').value = log.wakeTime;
      kit.one(form, '[name="note"]').value = log.note || '';
      setRating(log.rating);
      syncCrossDay();
      kit.one(form, '[data-form-heading]').textContent = '正在编辑这条睡眠记录';
      kit.one(form, '[data-form-sub]').textContent = '改入睡时间会重新计算归属日与时长。';
      kit.one(form, '[data-cancel-edit]').hidden = false;
      if (pending) {
        pending = null;
        var target = kit.one(form, '[name="bedTime"]');
        if (target.scrollIntoView) target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        target.focus({ preventScroll: true });
      }
      refreshSummary();
    }

    function readForm() {
      return {
        bedTime: kit.one(form, '[name="bedTime"]').value,
        wakeTime: kit.one(form, '[name="wakeTime"]').value,
        rating: Number(kit.one(form, '[name="rating"]').value),
        note: kit.one(form, '[name="note"]').value
      };
    }

    function onSubmit(event) {
      event.preventDefault();
      kit.errors.clear(form);
      var input = readForm();
      var result = editingId ? C.controllers.sleep.update(editingId, input) : C.controllers.sleep.create(input);

      if (!result.valid) {
        kit.errors.apply(form, result.errors);
        kit.errors.focusFirst(form);
        C.ui.toast('还有几处需要补充', { danger: true });
        return;
      }

      if (editingId) {
        C.ui.toast('已更新这条睡眠记录');
      } else {
        var granted = C.controllers.garden.onLogCreated('sleep');
        C.ui.toast(granted ? '记下了，晚安也算照顾自己，获得 1 滴小水滴' : '记下了，晚安也算照顾自己');
      }
      editingId = null;
      render();
    }

    function startEdit(id) {
      var log = C.controllers.sleep.byId(id);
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
          title: '删除这条睡眠记录？',
          desc: '「' + title + '」会被永久删除，睡眠维度得分与趋势会随之变化。',
          confirmText: '删除',
          danger: true
        })
        .then(function (ok) {
          if (!ok) return;
          C.controllers.sleep.remove(id);
          if (editingId === id) editingId = null;
          C.ui.toast('已删除这条记录');
          render();
        });
    }

    function sideColumn() {
      var aside = dom.el('aside', { class: 'record-side', 'aria-label': '这一夜的预览与最近记录' });
      var summary = dom.el('section', { class: 'record-aside glass glass--card' });
      kit.fill(summary,
        '<div class="record-aside__art record-aside__art--sleep record-aside__art--art" aria-hidden="true">' + ART_HTML + '</div>' +
        '<div class="record-aside__eyebrow">REST &amp; RECOVER</div>' +
        '<h2>这一夜的预览</h2>' +
        '<p class="record-aside__desc">跨天睡眠会归到入睡的那一天。</p>' +
        '<div class="record-summary__duration"><strong data-summary-duration>—</strong><span data-summary-sleep-date>入睡日</span></div>' +
        '<div class="record-summary">' +
          '<div class="record-summary__row"><span>入睡 → 起床</span><strong data-summary-times>—</strong></div>' +
          '<div class="record-summary__row"><span>醒来感受</span><strong data-summary-rating>4 星</strong></div>' +
        '</div>' +
        '<p class="record-aside__tip">目标睡眠用于个人回看，不必为了达标而焦虑。时长与星级都没有标准答案。</p>'
      );
      aside.appendChild(summary);

      var recent = C.controllers.sleep.list().slice(0, 5);
      aside.appendChild(
        dom.el('section', { class: 'app-card glass glass--card record-recent' }, [
          dom.el('div', { class: 'app-card__head' }, [
            dom.el('div', {}, [
              dom.el('h3', { class: 'app-card__title', text: '最近记录' }),
              dom.el('span', {
                class: 'app-card__sub',
                text: recent.length ? '按入睡时间倒序' : ''
              })
            ])
          ]),
          kit.recordRows({
            items: recent.map(function (log) {
              return {
                id: log.id,
                icon: 'i-moon',
                title: C.controllers.sleep.durationText(log) + ' · ' + date.clockOfInput(log.bedTime) + ' → ' + date.clockOfInput(log.wakeTime),
                meta: date.formatKeyCN(log.sleepDate) + ' 入睡 · ' + log.rating + ' 星 · ' + (log.note || '没有备注')
              };
            }),
            empty: '还没有睡眠记录，从昨夜开始吧',
            onEdit: startEdit,
            onDelete: removeLog
          })
        ])
      );
      return aside;
    }

    function refreshSummary() {
      if (!form) return;
      var bed = kit.one(form, '[name="bedTime"]').value;
      var wake = kit.one(form, '[name="wakeTime"]').value;
      var result = C.controllers.sleep.resolve(bed, wake);
      var duration = kit.one(root, '[data-summary-duration]');
      var times = kit.one(root, '[data-summary-times]');
      var dateLabel = kit.one(root, '[data-summary-sleep-date]');
      var ratingNode = kit.one(root, '[data-summary-rating]');

      duration.textContent = result.ok ? date.formatMinutes(result.durationMinutes) : '—';
      times.textContent = result.ok
        ? date.clockOfInput(bed) + ' → ' + date.clockOfInput(wake) + (result.crossDay ? '（次日）' : '')
        : '—';
      /* 不 ok 时把原因写在这里，用户不必等提交才知道哪里填错了 */
      dateLabel.textContent = result.ok
        ? '入睡日 ' + date.formatKeyCN(result.sleepDate)
        : (result.message || '请检查两个时间');
      dateLabel.classList.toggle('is-warning', !result.ok);
      ratingNode.textContent = rating + ' 星 · ' + RATING_TEXT[rating];
    }
  };
}(window));

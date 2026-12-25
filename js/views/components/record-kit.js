/*
 * 视图公共件：卡片、空状态、字段错误与字符计数、最近记录列表
 * 三个记录页与慢病/药品页共用，避免同一套校验提示写四遍。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;
  var date = C.utils.date;

  function fill(node, markup) {
    node.innerHTML = markup;
    return node;
  }

  function one(scope, selector) {
    return scope.querySelector(selector);
  }

  function all(scope, selector) {
    return Array.prototype.slice.call(scope.querySelectorAll(selector));
  }

  function card(title, sub, children, extras) {
    var head = dom.el('div', { class: 'app-card__head' }, [
      dom.el('div', {}, [
        dom.el('h3', { class: 'app-card__title', text: title }),
        sub ? dom.el('span', { class: 'app-card__sub', text: sub }) : null
      ])
    ]);
    return dom.el('section', { class: 'app-card glass glass--card' }, [head].concat(children || [], extras || []));
  }

  function kv(labelText, valueText) {
    return dom.el('div', { class: 'app-kv__row' }, [
      dom.el('dt', { text: labelText }),
      dom.el('dd', { text: valueText })
    ]);
  }

  /*
   * 空状态插画：同一套线条语言（currentColor 描边 + 淡色块面），按页面气质挑一张。
   * plant 用于记录类页面，pill 用于药品台账。
   */
  var emptyArtwork = {
    plant: function () {
      return dom.svg('empty-state__art', '0 0 120 120',
        '<path d="M60 104V58" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>' +
        '<path d="M58 78C39 76 27 63 29 45c19-1 31 13 29 33Z" fill="var(--accent-soft)" stroke="currentColor"/>' +
        '<path d="M61 62c19-2 30-15 28-32-18 0-30 13-28 32Z" fill="var(--accent-soft)" stroke="currentColor"/>' +
        '<path d="M38 92h44l-4 14H42Z" fill="var(--apricot-100)" stroke="currentColor"/>');
    },
    pill: function () {
      return dom.svg('empty-state__art', '0 0 120 120',
        '<g transform="rotate(-38 60 56)">' +
          '<rect x="30" y="41" width="60" height="30" rx="15" fill="var(--accent-soft)" stroke="currentColor" stroke-width="2"/>' +
          '<path d="M60 41v30" stroke="currentColor" stroke-width="2"/>' +
          '<path d="M60 41h15a15 15 0 0 1 0 30H60Z" fill="var(--surface-solid)" stroke="currentColor" stroke-width="2"/>' +
        '</g>' +
        '<g transform="rotate(24 87 89)">' +
          '<rect x="70" y="81" width="34" height="16" rx="8" fill="var(--accent-soft)" stroke="currentColor" stroke-width="2"/>' +
          '<path d="M87 81v16" stroke="currentColor" stroke-width="2"/>' +
        '</g>' +
        '<circle cx="27" cy="95" r="6.5" fill="var(--apricot-100)" stroke="currentColor" stroke-width="2"/>');
    }
  };

  function emptyArt(kind) {
    var draw = emptyArtwork[kind] || emptyArtwork.plant;
    return draw();
  }

  /* 整页空状态：标题 + 说明 + 一个主行动 */
  function emptyCard(options) {
    var opts = options || {};
    var body = dom.el('div', { class: 'empty-state' }, [
      emptyArt(opts.art),
      dom.el('h3', { class: 'empty-state__title', text: opts.title || '这里还是空的' }),
      opts.desc ? dom.el('p', { class: 'empty-state__desc', text: opts.desc }) : null
    ]);
    if (opts.action) {
      body.appendChild(
        dom.el('a', { class: 'btn btn--primary', href: opts.action.href || '#/home', text: opts.action.text })
      );
    }
    if (opts.extra) {
      body.appendChild(dom.el('a', { class: 'btn btn--ghost', href: opts.extra.href, text: opts.extra.text }));
    }
    return dom.el('section', { class: 'app-card glass glass--card app-card--large' }, [body]);
  }

  /* 行内空状态：放在列表位置，比整页空状态轻 */
  function inlineEmpty(text) {
    return dom.el('p', { class: 'record-recent__empty', text: text });
  }

  var errors = {
    clear: function (form) {
      all(form, '.field--invalid').forEach(function (field) { field.classList.remove('field--invalid'); });
      all(form, '[data-error]').forEach(function (node) { node.textContent = ''; });
      all(form, '[aria-invalid="true"]').forEach(function (control) { control.removeAttribute('aria-invalid'); });
    },
    set: function (form, field, message) {
      var box = form.querySelector('[data-field="' + field + '"]');
      if (!box) return;
      box.classList.add('field--invalid');
      var text = box.querySelector('[data-error="' + field + '"]');
      if (text) text.textContent = message;
      var control = box.querySelector('.field__control') || box.querySelector('[name="' + field + '"]');
      if (control) control.setAttribute('aria-invalid', 'true');
    },
    apply: function (form, map) {
      Object.keys(map || {}).forEach(function (field) { errors.set(form, field, map[field]); });
    },
    /* 首个出错字段获得焦点；分组控件（餐次、星级）聚焦到内部按钮 */
    focusFirst: function (form) {
      var box = form.querySelector('.field--invalid');
      if (!box) return;
      var target = box.querySelector('.field__control, [name], button');
      if (target) target.focus();
      if (box.scrollIntoView) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  };

  /* 字符计数：[data-count-for] 与目标 id 关联 */
  function bindCounters(scope) {
    all(scope, '[data-count-for]').forEach(function (output) {
      var target = document.getElementById(output.getAttribute('data-count-for'));
      if (!target) return;
      function sync() {
        output.textContent = String(C.utils.id.length(target.value));
      }
      target.addEventListener('input', sync);
      sync();
    });
  }

  /*
   * 最近记录列表
   * items: [{ id, icon, title, meta, editLabel }]
   * onEdit(id) / onDelete(id)
   */
  function recordRows(options) {
    var opts = options || {};
    var items = opts.items || [];
    if (!items.length) return inlineEmpty(opts.empty || '还没有记录');

    var list = dom.el('ul', { class: 'list' });
    items.forEach(function (item) {
      var row = dom.el('li', { class: 'list-item' });
      row.appendChild(dom.el('span', { class: 'list-item__leading' }, [dom.icon(item.icon)]));
      row.appendChild(
        dom.el('div', { class: 'list-item__body' }, [
          dom.el('p', { class: 'list-item__title', text: item.title }),
          dom.el('p', { class: 'list-item__meta', text: item.meta })
        ])
      );
      var actions = dom.el('div', { class: 'list-item__trailing record-row__actions' });
      var edit = dom.el('button', {
        class: 'btn btn--ghost btn--small',
        type: 'button',
        text: '编辑',
        'aria-label': '编辑：' + item.title
      });
      var remove = dom.el('button', {
        class: 'btn btn--ghost btn--small',
        type: 'button',
        text: '删除',
        'aria-label': '删除：' + item.title
      });
      edit.addEventListener('click', function () { if (opts.onEdit) opts.onEdit(item.id); });
      remove.addEventListener('click', function () { if (opts.onDelete) opts.onDelete(item.id, item.title); });
      actions.appendChild(edit);
      actions.appendChild(remove);
      row.appendChild(actions);
      list.appendChild(row);
    });
    return list;
  }

  /* 记录行上的一行元信息：日期 · 时间 · 其他 */
  function metaText(log, recordedAt) {
    var key = date.keyOfInput(recordedAt);
    var clock = date.clockOfInput(recordedAt);
    return date.formatKeyCN(key) + ' ' + clock;
  }

  /*
   * 通用弹窗：慢病与药品的编辑表单共用
   * actions: [{ label, variant: 'primary'|'ghost'|'danger', onClick(api) }]
   * api: { node, panel, close() }
   */
  function modal(options) {
    var opts = options || {};
    var opener = document.activeElement;
    var titleId = 'modal-title-' + Date.now();
    var descId = 'modal-desc-' + Date.now();

    var panel = dom.el('div', { class: 'modal__panel glass glass--solid' }, [
      dom.el('button', { class: 'modal__close', type: 'button', 'aria-label': '关闭' }, [dom.icon('i-close')]),
      dom.el('h2', { class: 'modal__title', id: titleId, text: opts.title || '' })
    ]);
    if (opts.desc) panel.appendChild(dom.el('p', { class: 'modal__desc', id: descId, text: opts.desc }));
    if (opts.content) panel.appendChild(opts.content);

    var footer = dom.el('div', { class: 'modal__actions' });
    (opts.actions || []).forEach(function (action) {
      var button = dom.el('button', {
        class: 'btn btn--' + (action.variant || 'ghost'),
        type: 'button',
        text: action.label
      });
      button.addEventListener('click', function () {
        if (action.onClick) action.onClick(api);
      });
      footer.appendChild(button);
    });
    panel.appendChild(footer);

    var backdrop = dom.el('button', { class: 'modal__backdrop', type: 'button', 'aria-label': '关闭' });
    var node = dom.el('div', {
      class: 'modal',
      role: 'dialog',
      'aria-modal': 'true',
      'aria-labelledby': titleId,
      'aria-describedby': opts.desc ? descId : null
    }, [backdrop, panel]);

    function close() {
      document.removeEventListener('keydown', onKey, true);
      if (node.parentNode) node.parentNode.removeChild(node);
      document.body.style.removeProperty('overflow');
      if (opts.onClose) opts.onClose();
      if (opener && typeof opener.focus === 'function') opener.focus();
    }

    function onKey(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
        return;
      }
      if (event.key !== 'Tab') return;
      var focusables = all(panel, 'button, input, select, textarea, [href]').filter(function (node2) {
        return !node2.disabled && node2.offsetParent !== null;
      });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    var api = { node: node, panel: panel, close: close };
    panel.querySelector('.modal__close').addEventListener('click', close);
    backdrop.addEventListener('click', close);
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(node);
    document.body.style.overflow = 'hidden';

    var firstField = panel.querySelector('.field__control, button:not(.modal__close)');
    if (firstField) firstField.focus();

    return api;
  }

  /*
   * 记录页两栏等高：把右侧栏贴合左侧表单卡片高度，多出的「最近记录」在卡内滚动。
   * 窄屏单列时恢复自然高度，由整页滚动；监听随 DOM 离场自动解绑，避免重复注册。
   */
  var sideFitters = new WeakMap();
  function fitSide(root) {
    var layout = one(root, '.record-layout');
    if (!layout) return;
    var form = one(layout, '.record-form-card');
    var side = one(layout, '.record-side');
    if (!form || !side) return;

    var prev = sideFitters.get(root);
    if (prev) window.removeEventListener('resize', prev);

    function sync() {
      if (!side.isConnected) {
        window.removeEventListener('resize', sync);
        sideFitters.delete(root);
        return;
      }
      if (window.innerWidth <= 820) {
        side.style.height = '';
        return;
      }
      /* 取表单高度与「摘要卡 + 间距 + 最近记录下限」的较大值：
         表单够高时严格对齐，表单偏矮时（如睡眠页）侧栏自然略高，避免卡片溢出重叠 */
      var formH = form.getBoundingClientRect().height;
      var aside = one(side, '.record-aside');
      var recent = one(side, '.record-recent');
      var minRecent = recent ? (parseFloat(getComputedStyle(recent).minHeight) || 0) : 0;
      var gap = parseFloat(getComputedStyle(side).rowGap) || 16;
      var floor = (aside ? aside.getBoundingClientRect().height : 0) + gap + minRecent;
      side.style.height = Math.ceil(Math.max(formH, floor)) + 'px';
    }
    sideFitters.set(root, sync);
    sync();
    window.addEventListener('resize', sync);
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(sync);
  }

  /* 离场清理：视图注册自己的收尾动作（如移除 resize 监听），由 C01 统一调用 */
  var leaveHandlers = {};

  C.views = C.views || {};
  C.views.onLeave = function (route) {
    var handler = leaveHandlers[route];
    if (!handler) return;
    leaveHandlers[route] = null;
    try {
      handler();
    } catch (err) {
      /* 清理失败不影响路由切换 */
    }
  };

  C.views.kit = {
    onLeave: function (route, handler) {
      leaveHandlers[route] = handler;
    },
    fill: fill,
    one: one,
    all: all,
    card: card,
    kv: kv,
    emptyCard: emptyCard,
    inlineEmpty: inlineEmpty,
    emptyArt: emptyArt,
    errors: errors,
    bindCounters: bindCounters,
    recordRows: recordRows,
    metaText: metaText,
    fitSide: fitSide,
    modal: modal
  };
}(window));

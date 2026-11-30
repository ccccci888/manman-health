/*
 * B12 反馈组件（骨架阶段）：Toast 与二次确认弹窗
 * Toast 进 aria-live 区域；确认框默认焦点在「取消」，Esc 关闭后焦点回到触发元素。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;

  function region() {
    var node = document.querySelector('[data-toast-region]');
    if (!node) {
      node = dom.el('div', { class: 'toast-region', 'aria-live': 'polite', 'aria-atomic': 'true', 'data-toast-region': '' });
      document.body.appendChild(node);
    }
    return node;
  }

  function toast(message, options) {
    var opts = options || {};
    var host = region();
    var node = dom.el('div', { class: 'toast glass glass--solid' + (opts.danger ? ' toast--danger' : ''), role: 'status' }, [
      dom.el('span', { class: 'toast__icon' }, [dom.icon(opts.danger ? 'i-info' : 'i-check')]),
      dom.el('p', { class: 'toast__message', text: message }),
      dom.el('button', { class: 'toast__close', type: 'button', 'aria-label': '关闭提示' }, [dom.icon('i-close')])
    ]);

    function close() {
      if (!node.parentNode) return;
      node.parentNode.removeChild(node);
    }

    node.querySelector('.toast__close').addEventListener('click', close);
    host.appendChild(node);
    while (host.children.length > 3) host.removeChild(host.firstElementChild);
    global.setTimeout(close, opts.duration || (opts.danger ? 5000 : 2600));
    return close;
  }

  /*
   * confirm({title, desc, confirmText, danger, requireText})
   * requireText 存在时，输入完全一致才允许确认（用于清空数据）。
   */
  function confirm(options) {
    var opts = options || {};
    var opener = document.activeElement;

    return new Promise(function (resolve) {
      var titleId = 'confirm-title-' + Date.now();
      var input = null;
      var confirmBtn;

      var panel = dom.el('div', { class: 'modal__panel glass glass--solid' }, [
        dom.el('button', { class: 'modal__close', type: 'button', 'aria-label': '关闭' }, [dom.icon('i-close')]),
        dom.el('h2', { class: 'modal__title', id: titleId, text: opts.title || '确认操作' }),
        dom.el('p', { class: 'modal__desc', text: opts.desc || '' })
      ]);

      if (opts.requireText) {
        input = dom.el('input', {
          class: 'field__control',
          type: 'text',
          id: 'confirm-input',
          autocomplete: 'off',
          placeholder: '输入「' + opts.requireText + '」'
        });
        panel.appendChild(
          dom.el('div', { class: 'field', style: 'margin-bottom:18px' }, [
            dom.el('label', { class: 'field__label', for: 'confirm-input', text: '请输入「' + opts.requireText + '」以确认' }),
            input
          ])
        );
      }

      confirmBtn = dom.el('button', {
        class: 'btn ' + (opts.danger ? 'btn--danger' : 'btn--primary'),
        type: 'button',
        text: opts.confirmText || '确认',
        disabled: opts.requireText ? 'disabled' : null
      });

      var cancelBtn = dom.el('button', { class: 'btn btn--ghost', type: 'button', text: '取消' });
      panel.appendChild(dom.el('div', { class: 'modal__actions' }, [cancelBtn, confirmBtn]));

      var backdrop = dom.el('button', { class: 'modal__backdrop', type: 'button', 'aria-label': '关闭' });
      var modal = dom.el('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, [
        backdrop,
        panel
      ]);

      function finish(result) {
        document.removeEventListener('keydown', onKey, true);
        if (modal.parentNode) modal.parentNode.removeChild(modal);
        document.body.style.removeProperty('overflow');
        if (opener && typeof opener.focus === 'function') opener.focus();
        resolve(result);
      }

      function onKey(event) {
        if (event.key === 'Escape') {
          event.preventDefault();
          finish(false);
          return;
        }
        if (event.key !== 'Tab') return;
        var focusables = panel.querySelectorAll('button, input');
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

      if (input) {
        input.addEventListener('input', function () {
          confirmBtn.disabled = input.value.trim() !== opts.requireText;
        });
      }

      panel.querySelector('.modal__close').addEventListener('click', function () { finish(false); });
      backdrop.addEventListener('click', function () { finish(false); });
      cancelBtn.addEventListener('click', function () { finish(false); });
      confirmBtn.addEventListener('click', function () { finish(true); });
      document.addEventListener('keydown', onKey, true);

      document.body.appendChild(modal);
      document.body.style.overflow = 'hidden';
      if (input) input.focus();
      else cancelBtn.focus();
    });
  }

  C.ui = {
    toast: toast,
    confirm: confirm
  };
}(window));

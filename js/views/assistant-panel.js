/*
 * V10 卡皮小医生面板（浮在页面上，不占路由）
 * 首页到设置页都能唤出；问答走 C15，本地/远端由 C15 决定。
 * 消息只存在内存里，刷新即清空——健康对话不落盘，也就不进备份。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var dom = C.utils.dom;

  var MASCOT = 'assets/mascot/capybara-doctor.webp';
  var fab = null;
  var panel = null;
  var log = null;
  var input = null;
  var statusNode = null;
  var chips = null;
  var configBox = null;
  var configBtn = null;
  var busy = false;
  var greeted = false;
  var sessionId = 0;

  function bubble(role, text) {
    return dom.el('div', { class: 'assistant__msg assistant__msg--' + role }, [
      dom.el('p', { class: 'assistant__text', text: text })
    ]);
  }

  function note(text) {
    return dom.el('p', { class: 'assistant__note', text: text });
  }

  function typing() {
    return dom.el('div', {
      class: 'assistant__msg assistant__msg--bot assistant__typing',
      'aria-label': '正在想'
    }, [
      dom.el('span', {}), dom.el('span', {}), dom.el('span', {})
    ]);
  }

  function scrollToEnd() {
    if (log) log.scrollTop = log.scrollHeight;
  }

  function say(role, text) {
    log.appendChild(bubble(role, text));
    scrollToEnd();
    return log.lastChild;
  }

  function renderChips() {
    dom.clear(chips);
    C.controllers.assistant.starters().forEach(function (text) {
      var chip = dom.el('button', { class: 'assistant__chip', type: 'button', text: text });
      chip.addEventListener('click', function () {
        if (busy) return;
        send(text);
      });
      chips.appendChild(chip);
    });
  }

  function greetOnce() {
    if (greeted) return;
    greeted = true;
    say('bot', C.controllers.assistant.opening());
    renderChips();
  }

  function setStatus() {
    if (!statusNode) return;
    var remote = C.controllers.assistant.isRemote();
    statusNode.textContent = remote ? '已配置模型' : '本地回答';
    statusNode.setAttribute('data-mode', remote ? 'remote' : 'local');
  }

  function loadConfig() {
    var current = C.controllers.assistant.getConfig();
    panel.querySelector('#assistant-base').value = current.baseUrl;
    panel.querySelector('#assistant-key').value = current.apiKey;
    panel.querySelector('#assistant-model').value = current.model;
  }

  function resetSession() {
    C.controllers.assistant.reset();
    if (!panel) return;
    sessionId += 1;
    busy = false;
    greeted = false;
    dom.clear(log);
    chips.hidden = false;
    input.value = '';
    loadConfig();
    setStatus();
    if (!panel.hidden) greetOnce();
  }

  function send(text) {
    var clean = String(text || '').trim();
    if (!clean || busy) return;
    busy = true;
    say('user', clean);
    if (input) input.value = '';
    chips.hidden = true;

    var pending = typing();
    log.appendChild(pending);
    scrollToEnd();

    var started = Date.now();
    var session = sessionId;
    Promise.resolve()
      .then(function () {
        if (session === sessionId) return C.controllers.assistant.ask(clean);
      })
      .then(function (result) {
        if (session !== sessionId) return;
        /* 太快的回答会像机器弹窗，留一点呼吸 */
        var wait = Math.max(0, 320 - (Date.now() - started));
        global.setTimeout(function () {
          if (session !== sessionId) return;
          if (pending.parentNode) pending.parentNode.removeChild(pending);
          say('bot', result.text);
          if (result.source === 'fallback') {
            log.appendChild(note('接口没连上（' + (result.error || '网络不通') + '），先按本地记录回答。'));
            scrollToEnd();
          }
          busy = false;
        }, wait);
      })
      .catch(function () {
        if (session !== sessionId) return;
        if (pending.parentNode) pending.parentNode.removeChild(pending);
        say('bot', '刚才没答上来，再问一次试试。');
        busy = false;
      });
  }

  /* ---------------- 模型设置 ---------------- */

  function buildConfig() {
    var current = C.controllers.assistant.getConfig();

    function field(id, label, placeholder, value, type) {
      return dom.el('label', { class: 'assistant__field', for: id }, [
        dom.el('span', { class: 'assistant__field-label', text: label }),
        dom.el('input', {
          class: 'assistant__field-input',
          id: id,
          type: type || 'text',
          value: value || '',
          placeholder: placeholder,
          autocomplete: 'off',
          spellcheck: 'false'
        })
      ]);
    }

    var save = dom.el('button', { class: 'btn btn--primary btn--small', type: 'button', text: '保存' });
    var clear = dom.el('button', { class: 'btn btn--ghost btn--small', type: 'button', text: '清除' });

    function applyConfig(config) {
      try {
        C.controllers.assistant.saveConfig(config);
      } catch (err) {
        C.ui.toast(err.message || '接口配置保存失败', { danger: true });
        return;
      }
      resetSession();
      configBox.hidden = true;
      configBtn.setAttribute('aria-expanded', 'false');
      if (!panel.hidden) input.focus();
      C.ui.toast(config.baseUrl ? '已开启远程回答，已开始新会话' : '已切回本地回答');
    }

    save.addEventListener('click', function () {
      var baseUrl = panel.querySelector('#assistant-base').value.trim();
      var apiKey = panel.querySelector('#assistant-key').value.trim();
      var model = panel.querySelector('#assistant-model').value.trim();
      var endpoint = C.controllers.assistant.endpointOf(baseUrl);
      if (baseUrl && !endpoint) {
        C.ui.toast('请填写有效的 HTTPS 接口地址，地址里不要带凭证或查询参数', { danger: true });
        return;
      }
      if (baseUrl && !apiKey) {
        C.ui.toast('请填写该接口的密钥', { danger: true });
        return;
      }
      var config = { baseUrl: baseUrl, apiKey: apiKey, model: model };
      if (!endpoint) return applyConfig(config);
      C.ui.confirm({
        title: '开启远程回答？',
        desc: '每次提问会向 ' + endpoint + ' 发送密钥、健康摘要和本次远程会话的近期消息。摘要包含指数、饮食、昨夜睡眠、症状程度、服药打卡和花园状态。请确认你信任该服务。',
        confirmText: '同意并开启'
      }).then(function (ok) {
        if (!ok) return;
        config.remoteConsent = true;
        applyConfig(config);
      });
    });

    clear.addEventListener('click', function () {
      applyConfig({ baseUrl: '', apiKey: '', model: '' });
    });

    return dom.el('section', { class: 'assistant__config', hidden: true }, [
      dom.el('p', {
        class: 'assistant__config-title',
        text: '填一个兼容 OpenAI 的接口，回答会更灵活；不填也能用。'
      }),
      field('assistant-base', '接口地址', 'https://api.deepseek.com/v1', current.baseUrl),
      field('assistant-key', '密钥', 'sk-…', current.apiKey, 'password'),
      field('assistant-model', '模型', 'deepseek-chat', current.model),
      dom.el('p', { class: 'assistant__config-hint', text: '远程回答会发送健康摘要和会话消息。密钥保存在本机浏览器，备份会排除密钥和接口配置。' }),
      dom.el('div', { class: 'assistant__config-actions' }, [save, clear])
    ]);
  }

  /* ---------------- 开关 ---------------- */

  function open() {
    panel.hidden = false;
    setStatus();
    fab.setAttribute('aria-expanded', 'true');
    greetOnce();
    if (input) input.focus();
  }

  function close() {
    panel.hidden = true;
    fab.setAttribute('aria-expanded', 'false');
    if (fab) fab.focus();
  }

  function mount() {
    if (fab) return;
    if (!C.controllers.assistant) return;

    fab = dom.el('button', {
      class: 'assistant-fab',
      type: 'button',
      'aria-label': '打开卡皮小医生',
      'aria-expanded': 'false',
      'aria-controls': 'assistant-panel'
    }, [
      dom.el('img', { class: 'assistant-fab__img', src: MASCOT, alt: '', decoding: 'async' })
    ]);

    statusNode = dom.el('span', { class: 'assistant__status', 'data-assistant-status': 'true' });

    configBtn = dom.el('button', {
      class: 'assistant__icon-btn',
      type: 'button',
      'aria-label': '模型设置',
      'aria-expanded': 'false'
    }, [dom.icon('i-settings', 'assistant__icon')]);

    var closeBtn = dom.el('button', {
      class: 'assistant__icon-btn',
      type: 'button',
      'aria-label': '关闭小医生'
    }, [dom.icon('i-close', 'assistant__icon')]);

    log = dom.el('div', {
      class: 'assistant__log',
      role: 'log',
      'aria-live': 'polite',
      'aria-relevant': 'additions'
    });
    chips = dom.el('div', { class: 'assistant__chips' });
    input = dom.el('input', {
      class: 'assistant__input',
      id: 'assistant-input',
      type: 'text',
      maxlength: '200',
      autocomplete: 'off',
      placeholder: '问问今天的记录…',
      'aria-label': '问小医生'
    });

    var form = dom.el('form', { class: 'assistant__compose' }, [
      input,
      dom.el('button', { class: 'assistant__send', type: 'submit', 'aria-label': '发送' }, [
        dom.icon('i-chevron', 'assistant__send-icon')
      ])
    ]);

    panel = dom.el('div', {
      class: 'assistant',
      id: 'assistant-panel',
      role: 'dialog',
      'aria-label': '卡皮小医生'
    }, [
      dom.el('header', { class: 'assistant__head' }, [
        dom.el('img', { class: 'assistant__avatar', src: MASCOT, alt: '', decoding: 'async' }),
        dom.el('div', { class: 'assistant__id' }, [
          dom.el('strong', { class: 'assistant__name', text: '卡皮小医生' }),
          statusNode
        ]),
        configBtn,
        closeBtn
      ]),
      log,
      chips,
      form
    ]);
    panel.hidden = true;
    configBox = buildConfig();

    /* 配置区挂在面板末尾，随面板一起定位 */
    panel.appendChild(configBox);

    document.body.appendChild(fab);
    document.body.appendChild(panel);
    setStatus();

    fab.addEventListener('click', open);
    closeBtn.addEventListener('click', close);
    configBtn.addEventListener('click', function () {
      configBox.hidden = !configBox.hidden;
      configBtn.setAttribute('aria-expanded', configBox.hidden ? 'false' : 'true');
      if (!configBox.hidden) {
        loadConfig();
        var first = configBox.querySelector('input');
        if (first) first.focus();
      }
    });

    form.addEventListener('submit', function (event) {
      event.preventDefault();
      send(input.value);
    });

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !panel.hidden && !document.querySelector('.modal')) {
        if (!configBox.hidden) {
          configBox.hidden = true;
          configBtn.setAttribute('aria-expanded', 'false');
          return;
        }
        close();
      }
    });
  }

  C.views = C.views || {};
  C.views.assistantPanel = {
    mount: mount,
    open: open,
    close: close,
    resetSession: resetSession
  };
}(window));

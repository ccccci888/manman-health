/*
 * 启动编排（B01 + C14 的最小实现）
 * 顺序：补默认值 → 读设置 → 应用主题 → 绑定外壳交互 → 启动路由。
 * 任何一步失败都不白屏：降级到默认主题并给出提示。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var root = document.documentElement;

  /*
   * 桌宠小窗：index.html?panel=1。
   * 窗口的标题栏由桌宠那边裁掉，页面自己顶上一条细栏（名字 + 关闭），
   * 标题也换成不带页名的短标题，任务栏与 Alt+Tab 里就不会像一张网页。
   */
  var panelMode = /(?:^|[?&])panel=1(?:&|$)/.test(global.location.search);
  var PANEL_TITLE = '慢慢健康 · 小窗';
  /*
   * 小窗什么时候算「可以露出来了」：DOM 建好还不够，得等这一帧真的画出去，
   * 否则桌宠在标题一变就把窗口亮出来，用户先看到的是一块空白。
   * 两帧之后标题才带上「小窗」标记，桌宠认这个标记。
   */
  function markPanelReady() {
    if (!panelMode) return;
    var done = false;
    function ready() {
      if (done) return;
      done = true;
      C.app.panelReady = true;
      document.title = PANEL_TITLE;
    }
    global.requestAnimationFrame(function () {
      global.requestAnimationFrame(ready);
    });
    /* 兜底：窗口还没露出来时浏览器可能不给 rAF，别让桌宠一直等不到标记 */
    global.setTimeout(ready, 160);
  }

  function currentSettings() {
    try {
      return C.controllers.settings.get();
    } catch (err) {
      return { theme: 'green', sleepTargetHours: 7, plantType: 'sunflower' };
    }
  }

  function applyTheme(theme) {
    var next = C.constants.ENUMS.THEME.indexOf(theme) === -1 ? 'green' : theme;
    root.setAttribute('data-theme', next);
    var label = C.constants.ENUMS.THEME_LABEL[next];
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (button) {
      button.textContent = label;
      button.setAttribute('aria-label', '当前主题' + label + '，点击切换');
    });
    return next;
  }

  function toggleTheme() {
    var settings = currentSettings();
    var index = C.constants.ENUMS.THEME.indexOf(settings.theme);
    var next = C.constants.ENUMS.THEME[(index + 1) % C.constants.ENUMS.THEME.length];
    try {
      C.controllers.settings.setTheme(next);
    } catch (err) {
      C.ui.toast('主题没能保存，可能是存储空间不足', { danger: true });
    }
    applyTheme(next);
    C.ui.toast('已切换为' + C.constants.ENUMS.THEME_LABEL[next]);
    if (C.router.current() === 'settings') {
      var body = document.querySelector('[data-view="settings"] [data-view-body]');
      if (body) C.views.settings(body, { key: 'settings' });
    }
  }

  function bindSheet() {
    var sheet = document.querySelector('[data-sheet]');
    var opener = document.querySelector('[data-sheet-open]');
    if (!sheet || !opener) return;

    function open() {
      sheet.hidden = false;
      document.body.style.overflow = 'hidden';
      var first = sheet.querySelector('.shell-sheet__action');
      if (first) first.focus();
    }

    function close() {
      sheet.hidden = true;
      document.body.style.removeProperty('overflow');
      opener.focus();
    }

    opener.addEventListener('click', open);
    Array.prototype.forEach.call(sheet.querySelectorAll('[data-sheet-close]'), function (button) {
      button.addEventListener('click', close);
    });
    Array.prototype.forEach.call(sheet.querySelectorAll('[data-sheet-route]'), function (button) {
      button.addEventListener('click', function () {
        var route = button.getAttribute('data-sheet-route');
        close();
        if (route) C.router.go(route);
      });
    });
    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && !sheet.hidden) close();
    });
  }

  function bindTheme() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-theme-toggle]'), function (button) {
      button.addEventListener('click', toggleTheme);
    });
  }

  /*
   * 跨日检测（设计 2.3 步骤 8）
   * 每次路由挂载、页面恢复可见、以及每分钟各查一次日期键；
   * 日期一变就先结算花园，再重挂当前视图，避免跨零点后首页还停在昨天。
   */
  var dayCursor = null;

  function checkDayChange() {
    var key = C.utils.date.todayKey();
    if (key === dayCursor) return false;
    var first = dayCursor === null;
    dayCursor = key;
    if (first) return false;

    try {
      C.controllers.garden.settle(key);
    } catch (err) {
      C.ui.toast('跨日结算没能完成，数据没有丢失', { danger: true });
    }
    C.router.refresh();
    return true;
  }

  function bindDayWatcher() {
    dayCursor = C.utils.date.todayKey();
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) checkDayChange();
    });
    global.addEventListener('hashchange', checkDayChange);
    global.setInterval(checkDayChange, 60000);
  }

  /*
   * 写入失败提示（NFR‑06「写入失败时回滚并提示」）
   * 写入点分散在八个控制器，逐个包 try 容易漏；C02 已经统一回滚，
   * 这里只订阅它的失败通知并弹一条 danger 提示。
   * 不用 window.onerror：file:// 下 error 事件拿不到 error 对象，
   * 而且「预期内的写入失败」不该走未捕获异常这条路。
   */
  function bindStorageGuard() {
    C.storage.onError(function (err) {
      C.ui.toast(err.message || '本地存储写入失败，这次改动没有生效', { danger: true, duration: 6000 });
    });
  }

  /*
   * 小医生面板挂在 body 上，跨路由常驻。
   * 挂不上只影响对话，记录与导航照常，所以单独包一层 try。
   */
  function mountAssistant() {
    if (!C.views || !C.views.assistantPanel || !C.views.assistantPanel.mount) return;
    try {
      C.views.assistantPanel.mount();
    } catch (err) {
      if (global.console) console.error('[CHealth] 小医生没能挂载', err);
    }
  }

  /*
   * 小窗顶栏：一个名字加一个关闭按钮。
   * window.close() 对 --app 打开的窗口是有效的，关掉就是真的关掉。
   */
  function mountPanelBar() {
    root.classList.add('is-panel');
    var close = C.utils.dom.el('button', {
      class: 'panel-bar__close',
      type: 'button',
      'aria-label': '关闭小窗',
      'data-panel-close': 'true'
    }, ['✕']);
    var bar = C.utils.dom.el('div', { class: 'panel-bar' }, [
      C.utils.dom.el('span', { class: 'panel-bar__title', text: '慢慢健康' }),
      close
    ]);
    document.body.appendChild(bar);
    close.addEventListener('click', function () {
      global.close();
    });
  }

  function boot() {
    var bootError = null;
    try {
      C.storage.ensureDefaults();
    } catch (err) {
      bootError = err;
    }

    var settings = currentSettings();
    applyTheme(settings.theme);
    if (panelMode) mountPanelBar();
    bindTheme();
    bindSheet();
    bindStorageGuard();
    mountAssistant();

    C.router.start();
    bindDayWatcher();

    if (bootError) {
      C.ui.toast('本地存储不可用，本次记录不会保存', { danger: true, duration: 6000 });
    } else {
      var recovered = C.storage.recoveredKeys();
      if (recovered.length) {
        C.ui.toast('有 ' + recovered.length + ' 个键的数据异常，已用默认值恢复', { danger: true, duration: 6000 });
      }
    }
    markPanelReady();
  }

  /*
   * 跨页编辑：历史页点「编辑」时先把目标记在这里，再切路由。
   * 路由不接受查询串（设计 2.5.1），所以用一次性交接而不是 URL 参数。
   */
  var pendingEdit = null;

  function requestEdit(route, id) {
    if (!route || !id) return false;
    pendingEdit = { route: route, id: id };
    if (C.router.current() === route) {
      /* 已经在目标页：直接重挂，让视图读到交接值，不改地址也不滚动 */
      C.router.refresh();
      return true;
    }
    C.router.go(route);
    return true;
  }

  function takeEdit(route) {
    if (!pendingEdit || pendingEdit.route !== route) return null;
    var id = pendingEdit.id;
    pendingEdit = null;
    return id;
  }

  C.app = {
    panelMode: panelMode,
    panelReady: false,
    panelTitle: PANEL_TITLE,
    applyTheme: applyTheme,
    toggleTheme: toggleTheme,
    requestEdit: requestEdit,
    takeEdit: takeEdit,
    reboot: boot
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
}(window));

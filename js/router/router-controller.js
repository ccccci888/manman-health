/*
 * C01 路由控制器（骨架阶段）
 * Hash 路由：#/<route>，空或未知一律回落 #/home，不整页刷新。
 * 只做「解析 → 离场 → 切换 → 渲染 → 恢复」五步，视图内部状态由视图自己管。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var ROUTES = C.constants.ROUTES;
  var KEYS = C.constants.ROUTE_KEYS;

  var current = null;
  var scrollMemory = {};
  var firstMount = true;

  function byKey(key) {
    for (var i = 0; i < ROUTES.length; i += 1) {
      if (ROUTES[i].key === key) return ROUTES[i];
    }
    return null;
  }

  function resolve(hash) {
    var raw = String(hash || '')
      .replace(/^#/, '')
      .replace(/^\/+|\/+$/g, '')
      .toLowerCase();
    if (!raw) return 'home';
    return KEYS.indexOf(raw) === -1 ? 'home' : raw;
  }

  function normalize(route) {
    var wanted = '#/' + route;
    if (global.location.hash === wanted) return;
    try {
      global.history.replaceState(null, '', wanted);
    } catch (err) {
      /* file:// 下若被拒绝，保留原 hash，但视图已挂载，不阻断使用 */
    }
  }

  function setNav(route) {
    var links = document.querySelectorAll('[data-route]');
    Array.prototype.forEach.call(links, function (link) {
      var match = link.getAttribute('data-route') === route;
      if (match) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  function setHeader(route) {
    var meta = byKey(route);
    if (!meta) return;
    var title = document.querySelector('[data-page-title]');
    var subtitle = document.querySelector('[data-page-subtitle]');
    var mobileTitle = document.querySelector('[data-mobile-title]');
    var date = document.querySelector('[data-page-date]');
    if (title) title.textContent = meta.title;
    if (subtitle) subtitle.textContent = meta.subtitle;
    if (mobileTitle) mobileTitle.textContent = meta.title;
    if (date) date.textContent = C.utils.date.formatCN(new Date());
    /* 小窗的标题要短：桌宠按「小窗」这个标记认窗口，也别让任务栏像一张网页。
       标记要等页面画出来之后才带（见 main.js 的 markPanelReady）：桌宠一见标记
       就把窗口露出来，标题早一步，用户就先看到一块空白。 */
    document.title = (C.app && C.app.panelMode && C.app.panelReady)
      ? C.app.panelTitle
      : meta.title + ' · 慢慢健康';
  }

  function announce(meta) {
    var region = document.querySelector('[data-route-live]');
    if (region) region.textContent = meta.title + '页面已打开';
  }

  function mount(route, options) {
    var opts = options || {};
    var meta = byKey(route) || byKey('home');
    var target = document.querySelector('[data-view="' + meta.key + '"]');
    if (!target) return;

    if (current && current !== meta.key) {
      scrollMemory[current] = global.scrollY || 0;
      if (typeof C.views.onLeave === 'function') {
        try {
          C.views.onLeave(current);
        } catch (err) {
          /* 离场清理失败不影响切换 */
        }
      }
    }

    var panels = document.querySelectorAll('[data-view]');
    Array.prototype.forEach.call(panels, function (panel) {
      var match = panel.getAttribute('data-view') === meta.key;
      panel.hidden = !match;
      panel.setAttribute('aria-hidden', match ? 'false' : 'true');
    });

    var body = target.querySelector('[data-view-body]');
    var render = C.views[meta.key] || C.views.placeholder;
    try {
      if (body) render(body, meta);
      var heading = target.querySelector('[data-view-title]');
      if (heading && !firstMount) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    } catch (err) {
      if (body) {
        body.innerHTML =
          '<div class="app-fail glass glass--solid" role="alert">' +
          '<strong>这一页没能画出来</strong>' +
          '<p>可以先回到首页，其他记录不会受影响。</p>' +
          '<a class="btn btn--secondary" href="#/home">回到首页</a>' +
          '</div>';
      }
      if (global.console) console.error('[CHealth] 视图渲染失败', err);
    }

    setNav(meta.key);
    setHeader(meta.key);
    announce(meta);

    if (!opts.silent) {
      var remembered = scrollMemory[meta.key];
      var top = typeof remembered === 'number' ? remembered : 0;
      global.scrollTo({ top: top, behavior: 'auto' });
    }

    current = meta.key;
    firstMount = false;
  }

  function start() {
    var route = resolve(global.location.hash);
    mount(route, { silent: false });
    normalize(route);
    global.addEventListener('hashchange', function () {
      var next = resolve(global.location.hash);
      mount(next, { silent: false });
      normalize(next);
    });
  }

  C.router = {
    resolve: resolve,
    start: start,
    go: function (route) {
      if (KEYS.indexOf(route) === -1) return;
      global.location.hash = '#/' + route;
    },
    current: function () {
      return current;
    },
    /* 原地重挂当前视图：不切地址、不恢复滚动，供跨页编辑与数据清空后使用 */
    refresh: function () {
      if (current) mount(current, { silent: true });
    }
  };
}(window));

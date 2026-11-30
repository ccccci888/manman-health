/*
 * 兜底视图：路由表之外或视图未注册时使用
 * 十一个真实视图都已注册，这里只负责「万一」。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  var kit = C.views.kit;

  C.views.placeholder = function (root) {
    root.innerHTML = '';
    root.appendChild(
      kit.emptyCard({
        title: '这一页还没有做出来',
        desc: '地址里可能多了一个字符，或者这个入口还没接上视图。九个主页面都在左侧导航里。',
        action: { href: '#/home', text: '回到首页' },
        extra: { href: '#/about', text: '看看这个项目' }
      })
    );
  };
}(window));

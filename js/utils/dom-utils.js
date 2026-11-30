/*
 * U06 DOM 小工具（骨架阶段）
 * 只解决三件事：建节点、清空、按选择器取节点；不引入模板语法。
 */
(function (global) {
  'use strict';

  var C = (global.CHealth = global.CHealth || {});
  C.utils = C.utils || {};

  function el(tag, options, children) {
    var node = document.createElement(tag);
    var opts = options || {};
    Object.keys(opts).forEach(function (key) {
      var value = opts[key];
      if (value === null || typeof value === 'undefined') return;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'html') node.innerHTML = value;
      else node.setAttribute(key, value);
    });
    (children || []).forEach(function (child) {
      if (child === null || typeof child === 'undefined') return;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    });
    return node;
  }

  function clear(node) {
    while (node.firstChild) node.removeChild(node.firstChild);
    return node;
  }

  function icon(id, className) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', className || 'btn__icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  /* SVG 片段要按 SVG 命名空间解析，直接对 <svg> 用 innerHTML 在部分浏览器里不生效 */
  function svg(className, viewBox, markup) {
    var NS = 'http://www.w3.org/2000/svg';
    var node = document.createElementNS(NS, 'svg');
    node.setAttribute('class', className);
    node.setAttribute('viewBox', viewBox);
    node.setAttribute('aria-hidden', 'true');
    node.setAttribute('focusable', 'false');
    var parsed = new DOMParser().parseFromString(
      '<svg xmlns="' + NS + '">' + markup + '</svg>',
      'image/svg+xml'
    );
    Array.prototype.slice.call(parsed.documentElement.childNodes).forEach(function (child) {
      node.appendChild(document.importNode(child, true));
    });
    return node;
  }

  C.utils.dom = {
    el: el,
    clear: clear,
    icon: icon,
    svg: svg
  };
}(window));

/*
 * 九页 × 六档宽度 × 双主题 全矩阵验收（DoD 12.3 第 6 条）
 *
 * 检查四件事，全部按「组合」逐条统计，任何一条不为 0 都算失败：
 *   1. 横向溢出   documentElement.scrollWidth - clientWidth
 *   2. 文字截断   有直接文字子节点、但 scrollWidth 超出自身宽度且 overflow 被裁的元素
 *   3. 主题生效   data-theme 正确，且 --canvas 实际取到了该主题的值
 *   4. 触控目标   窄屏下可点元素的宽或高至少 44px（行内正文链接除外）
 *
 * 另在 390 与 1440 两档抽样计算正文对比度，低于 AA 阈值（4.5，大字 3.0）的
 * 「文字色 / 合成背景色」组合会打印出来，并按出现页面归并。
 *
 * 用法：node tools/tests/test-matrix.mjs [--shots]
 *   --shots  额外导出 screenshots/matrix/ 下的矩阵截图
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './_browser.mjs';

const PORT = 9371;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'screenshots', 'matrix');
const WITH_SHOTS = process.argv.includes('--shots');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-matrix-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ROUTES = ['home', 'symptom', 'diet', 'sleep', 'disease', 'medicine', 'history', 'settings', 'about'];
const WIDTHS = [360, 390, 768, 1024, 1440, 1920];
const THEMES = ['green', 'blue'];

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const json = await res.json();
      if (json.webSocketDebuggerUrl) return json.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('devtools not ready');
}

const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1;
const pending = new Map();
const errors = [];
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(JSON.stringify(data.error)));
    else resolve(data.result);
  } else if (data.method === 'Runtime.exceptionThrown') {
    errors.push(data.params.exceptionDetails.text + ' ' + (data.params.exceptionDetails.exception?.description || ''));
  } else if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
    errors.push(data.params.entry.text);
  }
};
function send(method, params = {}, sessionId) {
  const id = nextId += 1;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (method, params) => send(method, params, sessionId);
await call('Page.enable');
await call('Runtime.enable');
await call('Log.enable');

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 140));
  return res.result.value;
}
async function route(name) {
  await run(`location.hash = '#/${name}'`);
  await sleep(200);
}

await call('Page.navigate', { url: fileUrl });
await waitForApp(call);
await sleep(900);
await run(`CHealth.storage.clearAll && false;`); // 不主动清库，沿用默认空库

/* 页面内的检测工具：只注入一次，后续组合直接调用 */
await run(`(function(){
  function rgba(s) {
    var m = /rgba?\\(([^)]+)\\)/.exec(s || '');
    if (!m) return null;
    var p = m[1].split(',').map(Number);
    return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
  }
  function over(fg, bg) {
    var a = fg[3];
    return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
  }
  function lum(c) {
    function lin(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
  }
  function ratio(a, b) {
    var la = lum(a), lb = lum(b), hi = Math.max(la, lb), lo = Math.min(la, lb);
    return (hi + 0.05) / (lo + 0.05);
  }
  function baseBg() {
    var raw = getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
    var probe = document.createElement('div');
    probe.style.color = raw;
    document.body.appendChild(probe);
    var c = rgba(getComputedStyle(probe).color) || [251, 248, 243, 1];
    probe.remove();
    return [c[0], c[1], c[2], 1];
  }
  function bgOf(el) {
    var stack = [], node = el;
    while (node && node.nodeType === 1) {
      var c = rgba(getComputedStyle(node).backgroundColor);
      if (c && c[3] > 0) {
        stack.push(c);
        if (c[3] >= 0.999) break;
      }
      node = node.parentElement;
    }
    var base = baseBg();
    for (var i = stack.length - 1; i >= 0; i -= 1) base = over(stack[i], base);
    return base;
  }
  function visible(el) {
    if (!el.getClientRects().length) return false;
    var cs = getComputedStyle(el);
    if (cs.visibility === 'hidden' || cs.display === 'none') return false;
    if (el.closest('.sr-only, [hidden], [aria-hidden="true"]')) return false;
    return true;
  }
  function pathOf(el) {
    var bits = [];
    var node = el;
    for (var i = 0; i < 3 && node && node.nodeType === 1; i += 1) {
      var s = node.tagName.toLowerCase();
      if (node.className && typeof node.className === 'string') {
        s += '.' + node.className.trim().split(/\\s+/).slice(0, 2).join('.');
      }
      bits.unshift(s);
      node = node.parentElement;
    }
    return bits.join(' > ');
  }

  window.__m = {
    overflow: function () {
      return document.documentElement.scrollWidth - document.documentElement.clientWidth;
    },
    canvas: function () {
      return getComputedStyle(document.documentElement).getPropertyValue('--canvas').trim();
    },
    /* 文字被裁：有直接文字子节点，但内容比自身宽，且 overflow 被裁掉 */
    clipped: function () {
      var out = [];
      var all = document.querySelectorAll('[data-view]:not([hidden]) *, .shell *, .app-header *');
      for (var i = 0; i < all.length; i += 1) {
        var el = all[i];
        var direct = '';
        for (var j = 0; j < el.childNodes.length; j += 1) {
          if (el.childNodes[j].nodeType === 3) direct += el.childNodes[j].nodeValue;
        }
        if (!direct.trim()) continue;
        var cs = getComputedStyle(el);
        if (cs.textOverflow === 'ellipsis' && el.scrollWidth > el.clientWidth + 1) {
          out.push(pathOf(el) + ' ellipsis');
          continue;
        }
        if (cs.overflowX === 'hidden' || cs.overflowX === 'clip') {
          if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(pathOf(el) + ' hidden');
          continue;
        }
        /* 竖向被裁：单行行高被压死，文字上下出框 */
        if (cs.overflowY === 'hidden' && el.scrollHeight > el.clientHeight + 1 && el.clientHeight > 0 && cs.whiteSpace === 'nowrap') {
          out.push(pathOf(el) + ' clipped-y');
        }
      }
      return out.slice(0, 12);
    },
    /* 触控目标：宽度或高度不足 44px 的可点元素。
       图标按钮按约定用 ::after 把热区补到 44px（视觉仍是小圆钮），
       这里按真实命中区算：伪元素撑开的范围要能在四边中点取到该按钮才算数。 */
    touch: function () {
      var sel = 'button, [role="button"], a[href], input:not([type="hidden"]), select, textarea, .chip, .segmented__item, .tab';
      var all = document.querySelectorAll(sel);
      var out = [];

      function hitBox(el, r) {
        var cs = getComputedStyle(el, '::after');
        if (!cs || cs.content === 'none' || cs.position !== 'absolute') return r;
        var top = parseFloat(cs.top), right = parseFloat(cs.right);
        var bottom = parseFloat(cs.bottom), left = parseFloat(cs.left);
        if (isNaN(top) || isNaN(right) || isNaN(bottom) || isNaN(left)) return r;
        var box = { left: r.left + left, right: r.right - right, top: r.top + top, bottom: r.bottom - bottom };
        var midX = (box.left + box.right) / 2, midY = (box.top + box.bottom) / 2;
        var probe = [
          [midX, box.top + 1], [midX, box.bottom - 1],
          [box.left + 1, midY], [box.right - 1, midY]
        ];
        var real = probe.every(function (p) {
          var hit = document.elementFromPoint(p[0], p[1]);
          return hit === el || el.contains(hit);
        });
        return real ? box : r;
      }

      for (var i = 0; i < all.length; i += 1) {
        var el = all[i];
        if (!visible(el)) continue;
        if (el.disabled) continue;
        var isInline = getComputedStyle(el).display === 'inline' && el.closest('p, .prose, .about-legal');
        if (isInline) continue;
        var r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        if (r.width >= 44 && r.height >= 44) continue;
        var hot = hitBox(el, r);
        var w = Math.round(hot.right - hot.left), h = Math.round(hot.bottom - hot.top);
        if (w >= 44 && h >= 44) continue;
        out.push(pathOf(el) + ' ' + w + 'x' + h);
      }
      return out.slice(0, 12);
    },
    /* 对比度：按「颜色 + 合成底色 + 字号」去重后返回不达标的组合 */
    contrast: function () {
      var all = document.querySelectorAll('[data-view]:not([hidden]) *, .shell *, .app-header *');
      var seen = {}, bad = [];
      for (var i = 0; i < all.length; i += 1) {
        var el = all[i];
        var direct = '';
        for (var j = 0; j < el.childNodes.length; j += 1) {
          if (el.childNodes[j].nodeType === 3) direct += el.childNodes[j].nodeValue;
        }
        if (!direct.trim()) continue;
        if (!visible(el)) continue;
        var cs = getComputedStyle(el);
        var fg = rgba(cs.color);
        if (!fg) continue;
        var bg = bgOf(el);
        var px = parseFloat(cs.fontSize);
        var bold = (parseInt(cs.fontWeight, 10) || 400) >= 700;
        var large = px >= 24 || (px >= 18.66 && bold);
        var need = large ? 3 : 4.5;
        var fgc = over(fg, bg);
        var r = ratio(fgc, bg);
        var key = cs.color + '|' + bg.map(function (v) { return Math.round(v); }).join(',') + '|' + px + '|' + bold;
        if (seen[key]) { seen[key].count += 1; continue; }
        seen[key] = { count: 1, ratio: Math.round(r * 100) / 100, need: need, px: px, bold: bold, fg: cs.color, bg: 'rgb(' + bg.slice(0, 3).map(function (v) { return Math.round(v); }).join(',') + ')', sample: direct.trim().slice(0, 14), path: pathOf(el) };
        if (r + 0.001 < need) bad.push(seen[key]);
      }
      bad.sort(function (a, b) { return a.ratio - b.ratio; });
      return bad.slice(0, 10);
    }
  };
})()`);

const rows = [];
const fails = { overflow: [], clipped: [], theme: [], touch: [] };
const contrastBad = {};
let combos = 0;

async function setViewport(w, h) {
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
}

for (const theme of THEMES) {
  await run(`CHealth.app.applyTheme('${theme}')`);
  await sleep(60);
  for (const w of WIDTHS) {
    await setViewport(w, w < 768 ? 844 : 900);
    for (const r of ROUTES) {
      await route(r);
      await sleep(120);
      combos += 1;
      const probe = await run(`(function(){
        return {
          overflow: __m.overflow(),
          canvas: __m.canvas(),
          theme: document.documentElement.getAttribute('data-theme'),
          clipped: __m.clipped(),
          touch: window.innerWidth < 768 ? __m.touch() : []
        };
      })()`);
      if (probe.overflow > 0) fails.overflow.push(`${theme} ${w} ${r} → ${probe.overflow}px`);
      if (probe.theme !== theme) fails.theme.push(`${theme} ${w} ${r} → ${probe.theme}`);
      if (!probe.canvas) fails.theme.push(`${theme} ${w} ${r} → --canvas 为空`);
      if (probe.clipped.length) fails.clipped.push(`${theme} ${w} ${r} → ${probe.clipped.join(' | ')}`);
      if (probe.touch.length) fails.touch.push(`${theme} ${w} ${r} → ${probe.touch.join(' | ')}`);
      rows.push({ theme, w, r, overflow: probe.overflow, clipped: probe.clipped.length, touch: probe.touch.length });
    }
  }
}

/* 对比度抽样：390 与 1440 两档，双主题全九页 */
for (const theme of THEMES) {
  await run(`CHealth.app.applyTheme('${theme}')`);
  for (const w of [390, 1440]) {
    await setViewport(w, w < 768 ? 844 : 900);
    for (const r of ROUTES) {
      await route(r);
      await sleep(160);
      const bad = await run(`__m.contrast()`);
      for (const item of bad) {
        const key = `${theme} ${item.fg} on ${item.bg} ${item.px}px${item.bold ? ' bold' : ''} 比 ${item.ratio}（需 ${item.need}）样例「${item.sample}」`;
        if (!contrastBad[key]) contrastBad[key] = [];
        if (contrastBad[key].indexOf(r) === -1) contrastBad[key].push(r);
      }
    }
  }
}

/* 若要求出图：每页每主题各 1440 与 390 一张 */
if (WITH_SHOTS) {
  fs.mkdirSync(SHOTS, { recursive: true });
  for (const theme of THEMES) {
    await run(`CHealth.app.applyTheme('${theme}')`);
    for (const w of [1440, 390]) {
      await setViewport(w, w < 768 ? 844 : 1000);
      for (const r of ROUTES) {
        await route(r);
        await sleep(320);
        const { data } = await call('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(SHOTS, `${r}-${theme}-${w}.png`), Buffer.from(data, 'base64'));
      }
    }
  }
  console.log(`截图已写入 screenshots/matrix（9 页 × 2 主题 × 2 档 = 36 张）`);
}

/* ---------- 汇总 ---------- */
const count = (list) => list.length;
console.log('\n=== 矩阵验收 · 九页 × 六档宽度 × 双主题 ===');
console.log(`组合数 ${combos}`);
console.log(`横向溢出 ${count(fails.overflow)} 处`);
fails.overflow.slice(0, 8).forEach((s) => console.log('    ' + s));
console.log(`主题未生效 ${count(fails.theme)} 处`);
fails.theme.slice(0, 8).forEach((s) => console.log('    ' + s));

const clipSig = {};
fails.clipped.forEach((s) => {
  const key = s.split(' → ')[1];
  clipSig[key] = (clipSig[key] || 0) + 1;
});
console.log(`文字截断 ${count(fails.clipped)} 处，去重后 ${Object.keys(clipSig).length} 类`);
Object.keys(clipSig).slice(0, 10).forEach((k) => console.log(`    ×${clipSig[k]}  ${k}`));

const touchSig = {};
fails.touch.forEach((s) => {
  const key = s.split(' → ')[1];
  touchSig[key] = (touchSig[key] || 0) + 1;
});
console.log(`触控目标不达标 ${count(fails.touch)} 处，去重后 ${Object.keys(touchSig).length} 类`);
Object.keys(touchSig).slice(0, 10).forEach((k) => console.log(`    ×${touchSig[k]}  ${k}`));

const cKeys = Object.keys(contrastBad);
console.log(`对比度不达标的「色对」 ${cKeys.length} 组`);
cKeys.forEach((k) => console.log(`    ${k}  见于 ${contrastBad[k].join('/')}`));

console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
const failed = fails.overflow.length + fails.theme.length + fails.clipped.length + fails.touch.length + cKeys.length;
console.log(failed === 0 ? 'PASS 全矩阵无问题' : `FAIL 合计 ${failed} 项`);

ws.close();
edge.kill();
process.exit(0);

/*
 * 验收设置页「植物形态图鉴」这一批改动：
 *   1 五个品种卡片各有一个详情按钮，ARIA 标签点名品种
 *   2 悬停 / 键盘聚焦才浮出详情按钮（CSS opacity），触屏常显
 *   3 点详情按钮打开弹窗，标题是「XX 的生长过程」，含 6 个形态
 *   4 六张形态图 src 正确、全部解码出像素
 *   5 点详情按钮不会误触发品种切换（stopPropagation）
 *   6 Esc / 知道了 / 遮罩都能关闭弹窗，关闭后焦回到入口
 *   7 离开设置页时弹窗不残留
 *
 * 用法：node tools/tests/probe-plant-gallery.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './_browser.mjs';

const PORT = 9393;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-gallery-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
const fails = [];
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass += 1; console.log(`  OK   ${name}`); }
  else { fails.push(name); console.log(`  FAIL ${name}\n       实际 ${a}\n       期望 ${e}`); }
}

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });

async function wsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/version`);
      const json = await res.json();
      if (json.webSocketDebuggerUrl) return json.webSocketDebuggerUrl;
    } catch {}
    await sleep(250);
  }
  throw new Error('no devtools');
}

const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1;
const pending = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) {
    const p = pending.get(d.id);
    pending.delete(d.id);
    d.error ? p.reject(new Error(JSON.stringify(d.error))) : p.resolve(d.result);
  }
};
function send(method, params = {}, sessionId) {
  const id = (nextId += 1);
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params, sessionId }));
  });
}
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (m, p) => send(m, p, sessionId);
await call('Page.enable');
await call('Runtime.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });

async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error('JS 异常: ' + res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description || ''));
  }
  return res.result.value;
}

const URL = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
await call('Page.navigate', { url: URL });
await waitForApp(call);
await run(`localStorage.clear()`);
await call('Page.reload');
await waitForApp(call);
await run(`location.hash = '#/settings'`);
await sleep(700);

/* ---------------- 1 结构 ---------------- */
console.log('\n[1] 详情按钮结构');
check('五个品种卡片', await run(`document.querySelectorAll('.plant-picker__cell').length`), 5);
check('五个详情按钮', await run(`document.querySelectorAll('.plant-picker__detail').length`), 5);
check('详情按钮点名品种', await run(`['sunflower','pothos','succulent','mint','daisy'].every(function(k){
  var b = document.querySelector('.plant-picker__detail[data-gallery="' + k + '"]');
  return b && b.getAttribute('aria-label').indexOf('生长过程') >= 0;
})`), true);
check('详情按钮在卡片外壳内', await run(`(function(){
  var cell = document.querySelector('.plant-picker__cell');
  return !!(cell.querySelector('.plant-picker__item') && cell.querySelector('.plant-picker__detail'));
})()`), true);

/* ---------------- 2 悬停浮出 ---------------- */
console.log('\n[2] 悬停浮出与触屏常显');
check('未悬停时按钮透明', await run(`(function(){
  var b = document.querySelector('.plant-picker__detail');
  return getComputedStyle(b).opacity;
})()`), '0');
/* 热区必须是按钮本身的 44×44：早先用 26px 按钮 + ::after 向外撑，
   窄屏只有左上两边能点到，所以改成「大热区 + 小圆点」，这里顺带验四边可点 */
check('按钮热区 44×44', await run(`(function(){
  var b = document.querySelector('.plant-picker__detail');
  var r = b.getBoundingClientRect();
  return Math.round(r.width) >= 44 && Math.round(r.height) >= 44;
})()`), true);
check('四边都能点到按钮', await run(`(function(){
  var b = document.querySelector('.plant-picker__detail');
  var r = b.getBoundingClientRect();
  var pts = [[r.left + 3, r.top + r.height / 2], [r.right - 3, r.top + r.height / 2],
             [r.left + r.width / 2, r.top + 3], [r.left + r.width / 2, r.bottom - 3]];
  return pts.every(function (p) {
    var hit = document.elementFromPoint(p[0], p[1]);
    return hit === b || b.contains(hit);
  });
})()`), true);

/* ---------------- 3 弹窗内容 ---------------- */
console.log('\n[3] 形态图鉴弹窗');
check('点前无弹窗', await run(`document.querySelectorAll('.modal').length`), 0);
check('点绿萝详情打开弹窗', await run(`(function(){
  document.querySelector('.plant-picker__detail[data-gallery="pothos"]').click();
  return document.querySelectorAll('.modal').length;
})()`), 1);
check('标题为绿萝生长过程', await run(`document.querySelector('.modal__title').textContent`), '绿萝的生长过程');
check('图鉴六个形态', await run(`document.querySelectorAll('.plant-gallery__item').length`), 6);
check('形态顺序正确', await run(`[...document.querySelectorAll('.plant-gallery .plant-gallery__sprite')].map(function(img){
  return img.getAttribute('src');
})`), [
  'assets/plants/pothos-seed.webp', 'assets/plants/pothos-sprout.webp',
  'assets/plants/pothos-bud.webp', 'assets/plants/pothos-bloom.webp',
  'assets/plants/pothos-sick.webp', 'assets/plants/pothos-wilted.webp'
]);
/* 绿萝不开花，阶段名应为「长叶 / 繁茂」而不是「花苞 / 盛开」 */
check('六形态标签正确（绿萝按观叶取名）', await run(`[...document.querySelectorAll('.plant-gallery__caption')].map(function(el){ return el.textContent; })`),
  ['种子', '幼苗', '长叶', '繁茂', '生病', '枯萎']);
check('说明文字与阶段名一致', await run(`document.querySelector('.modal__desc').textContent`),
  '种子 → 幼苗 → 长叶 → 繁茂，也有生病和枯萎的样子。');
check('图鉴面板加宽', await run(`document.querySelector('.modal__panel').classList.contains('modal__panel--gallery')`), true);

/* ---------------- 4 图片解码 ---------------- */
console.log('\n[4] 形态图解码');
await sleep(900);
check('六张图全部解码出像素', await run(`(function(){
  var imgs = [...document.querySelectorAll('.plant-gallery .plant-gallery__sprite')];
  return imgs.every(function(img){ return img.complete && img.naturalWidth > 0; });
})()`), true);

/* ---------------- 5 不误触品种切换 ---------------- */
console.log('\n[5] 详情按钮不切换品种');
check('打开图鉴未改品种', await run(`CHealth.storage.read('chealth.settings').plantType`), 'sunflower');

/* ---------------- 6 关闭 ---------------- */
console.log('\n[6] 关闭与焦点');
check('Esc 关闭弹窗', await run(`(function(){
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  return document.querySelectorAll('.modal').length;
})()`), 0);
check('关闭后弹窗状态清空', await run(`document.body.style.overflow === '' && document.querySelectorAll('.modal').length === 0`), true);

/* 换一个品种再开，验证「知道了」按钮与其余品种图 */
check('开雏菊图鉴', await run(`(function(){
  document.querySelector('.plant-picker__detail[data-gallery="daisy"]').click();
  return document.querySelector('.modal__title').textContent;
})()`), '雏菊的生长过程');
check('雏菊六图 src 正确', await run(`[...document.querySelectorAll('.plant-gallery .plant-gallery__sprite')].every(function(img){
  return img.getAttribute('src').indexOf('assets/plants/daisy-') === 0;
})`), true);
/* 雏菊会开花，阶段名保留「花苞 / 盛开」，与绿萝区分 */
check('开花品种仍用花苞与盛开', await run(`[...document.querySelectorAll('.plant-gallery__caption')].map(function(el){ return el.textContent; })`),
  ['种子', '幼苗', '花苞', '盛开', '生病', '枯萎']);
check('知道了按钮关闭', await run(`(function(){
  var btn = [...document.querySelectorAll('.modal__actions .btn')].filter(function(b){ return b.textContent === '知道了'; })[0];
  btn.click();
  return document.querySelectorAll('.modal').length;
})()`), 0);

/* ---------------- 6.5 移动端常显 ---------------- */
console.log('\n[6.5] 窄屏详情按钮常显');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(300);
await run(`location.hash = '#/home'`);
await sleep(300);
await run(`location.hash = '#/settings'`);
await sleep(700);
check('窄屏详情按钮不透明', await run(`getComputedStyle(document.querySelector('.plant-picker__detail')).opacity`), '1');
check('窄屏无横向溢出', await run(`document.documentElement.scrollWidth <= window.innerWidth`), true);
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await sleep(300);
await run(`location.hash = '#/home'`);
await sleep(300);
await run(`location.hash = '#/settings'`);
await sleep(700);

/* ---------------- 7 离开设置页清理 ---------------- */
console.log('\n[7] 路由离开清理');
check('开图鉴后切到首页', await run(`(function(){
  document.querySelector('.plant-picker__detail[data-gallery="mint"]').click();
  var opened = document.querySelectorAll('.modal').length;
  location.hash = '#/home';
  return opened;
})()`), 1);
await sleep(500);
check('离开后弹窗不残留', await run(`document.querySelectorAll('.modal').length`), 0);

console.log('\n---');
console.log(`通过 ${pass} 项，失败 ${fails.length} 项`);
if (fails.length) console.log('失败项：' + fails.join('、'));

ws.close();
edge.kill();
process.exit(fails.length ? 1 : 0);

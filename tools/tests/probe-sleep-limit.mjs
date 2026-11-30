/*
 * 验收两处返工：
 *   1 睡眠时长加一道闸门：同一时刻、起床日期早于入睡、超过 24 小时一律拦下；
 *     历史库里已存在的超限记录不改数、不静默吞掉，统一标「时长待核对」且不进统计，
 *     但仍留在最近记录与历史里，用户能点开改。
 *   2 侧栏品牌标记换成「慢慢健康」logo（assets/brand/brand-mark.webp）。
 *
 * 用法：node tools/tests/probe-sleep-limit.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9388;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'screenshots', 'report');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-sleeplimit-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let pass = 0;
const fails = [];
function check(name, actual, expected) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) { pass += 1; console.log(`  OK   ${name}`); }
  else { fails.push(name); console.log(`  FAIL ${name}\n       实际 ${a}\n       期望 ${e}`); }
}
function checkTrue(name, actual) { check(name, !!actual, true); }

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
    if (d.error) p.reject(new Error(JSON.stringify(d.error)));
    else p.resolve(d.result);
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
async function shot(name) {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
}

const URL = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
await call('Page.navigate', { url: URL });
await sleep(1600);

/* 干净起点 */
await run('localStorage.clear()');
await call('Page.reload');
await sleep(1600);

/* 相对此刻的时间串工具，避免写死时刻在凌晨跑成未来时间 */
await run(`window.__t = function (backMin) {
  function pad(n) { return ('0' + n).slice(-2); }
  var d = new Date(Date.now() - backMin * 60000);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + 'T' + pad(d.getHours()) + ':' + pad(d.getMinutes());
};
true`);

console.log('\n[1] 实体闸门：三种填错方式都拦下');
checkTrue('同一时刻被拒', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-01T23:30', '2026-11-01T23:30');
  return !r.ok && r.message.indexOf('不能相同') >= 0;
})()`));
checkTrue('起床日期早于入睡被拒', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-02T08:00', '2026-11-01T07:00');
  return !r.ok && r.message.indexOf('早于') >= 0;
})()`));
checkTrue('超过 24 小时被拒', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-01T10:35', '2026-11-02T16:35');
  return !r.ok && r.message.indexOf('24 小时') >= 0;
})()`));
checkTrue('刚好 24 小时整被拒', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-01T10:00', '2026-11-02T10:00');
  return !r.ok;
})()`));
check('23:59 是边界内', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-01T10:00', '2026-11-02T09:59');
  return r.ok && r.durationMinutes;
})()`), 1439);
/* 输入带日期时 raw 为正，crossDay 为 false；crossDay 只在「同一天里起床早于入睡」时才为真 */
check('跨天 7 小时 30 分照常通过', await run(`(function(){
  var r = CHealth.entities.sleep.resolve('2026-11-01T23:30', '2026-11-02T07:00');
  return r.ok ? [r.durationMinutes, r.sleepDate] : r.message;
})()`), [450, '2026-11-01']);

console.log('\n[2] 表单：填出 29 小时，存不进去');
await run(`location.hash = '#/sleep'`);
await sleep(800);
await run(`(function(){
  function set(id, v) {
    var el = document.querySelector(id);
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  set('#sleep-bed', window.__t(1800));
  set('#sleep-wake', window.__t(5));
})()`);
await sleep(300);
check('右侧时长显示 —', await run(`document.querySelector('[data-summary-duration]').textContent`), '—');
checkTrue('右侧给出原因', await run(`document.querySelector('[data-summary-sleep-date]').textContent.indexOf('24 小时') >= 0`));
checkTrue('原因行有警示样式', await run(`document.querySelector('[data-summary-sleep-date]').classList.contains('is-warning')`));
const beforeCount = await run(`CHealth.controllers.sleep.list().length`);
await run(`document.querySelector('.record-form [type="submit"]').click()`);
await sleep(600);
check('没有写进存储', await run(`CHealth.controllers.sleep.list().length`), beforeCount);
checkTrue('起床字段下方有错误提示', await run(`document.querySelector('#sleep-wake-error').textContent.indexOf('24 小时') >= 0`));
await shot('sleep-limit-form');

console.log('\n[3] 正常记录照常保存');
await run(`(function(){
  function set(id, v) {
    var el = document.querySelector(id);
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  set('#sleep-bed', window.__t(455));
  set('#sleep-wake', window.__t(5));
})()`);
await sleep(300);
check('预览时长', await run(`document.querySelector('[data-summary-duration]').textContent`), '7 小时 30 分');
await run(`document.querySelector('.record-form [type="submit"]').click()`);
await sleep(700);
check('写进 1 条', await run(`CHealth.controllers.sleep.list().length`), 1);
check('存储里的时长', await run(`CHealth.controllers.sleep.list()[0].durationMinutes`), 450);
check('最近一夜显示正常时长', await run(`document.querySelector('.record-brief__item strong').textContent`), '7 小时 30 分');
checkTrue('最近记录标题是时长', await run(`document.querySelector('[data-view="sleep"] .record-recent .list-item__title').textContent.indexOf('7 小时 30 分') === 0`));
/* 目标 7.0 小时，实际 7.5 小时，差 30 分钟 → 15 分档（见 4.8.1 的分钟级边界） */
check('睡眠维度按差值计分', await run(`CHealth.controllers.index.calcDaily(CHealth.utils.date.todayKey()).sleepScore`), 15);

console.log('\n[4] 历史脏数据：标待核对、不进统计、仍可编辑');
await run(`(function(){
  var key = CHealth.constants.STORAGE_KEYS.SLEEP_LOGS;
  var list = CHealth.storage.read(key);
  var yesterday = CHealth.utils.date.addDays(CHealth.utils.date.todayKey(), -1);
  list.push({
    id: 'sleep-legacy-0001',
    bedTime: yesterday + 'T10:35',
    wakeTime: CHealth.utils.date.todayKey() + 'T18:09',
    sleepDate: yesterday,
    durationMinutes: 1894,
    rating: 3,
    note: '旧版本留下的超限记录'
  });
  CHealth.storage.write(key, list);
  return list.length;
})()`);
check('库里现在 2 条', await run(`CHealth.controllers.sleep.list().length`), 2);
check('待核对判定', await run(`CHealth.controllers.sleep.isOutOfRange(CHealth.controllers.sleep.list().filter(function(l){return l.id==='sleep-legacy-0001';})[0])`), true);
check('文案为待核对', await run(`CHealth.controllers.sleep.durationText(CHealth.controllers.sleep.list().filter(function(l){return l.id==='sleep-legacy-0001';})[0])`), '时长待核对');

check('不拖累指数：睡眠维度不计分', await run(`CHealth.controllers.index.calcDaily(CHealth.utils.date.addDays(CHealth.utils.date.todayKey(), -1)).sleepScore`), 0);


/* 此刻已经停在 #/sleep，同值改 hash 不会重新渲染，必须先跳走再回来 */
await run(`location.hash = '#/home'`);
await sleep(500);
await run(`location.hash = '#/sleep'`);
await sleep(900);
check('睡眠页最近一夜', await run(`document.querySelector('.record-brief__item strong').textContent`), '时长待核对');
check('近 7 天平均不把它算进去', await run(`document.querySelectorAll('.record-brief__item strong')[1].textContent`), '7.5 小时');
check('脏数据仍在最近记录里（可点开改）', await run(`(function(){
  var titles = Array.prototype.slice.call(document.querySelectorAll('[data-view="sleep"] .record-recent .list-item__title'))
    .map(function (el) { return el.textContent; });
  return titles.some(function (t) { return t.indexOf('时长待核对') >= 0; });
})()`), true);
await shot('sleep-limit-list');

/* 首页默认读「今天的睡眠，没有就取昨夜」。要让昨夜那条脏数据暴露出来，
   先把今天这条正常记录摘掉，模拟「昨天记错了、今天还没记」的真实状态。 */
await run(`(function(){
  var key = CHealth.constants.STORAGE_KEYS.SLEEP_LOGS;
  var today = CHealth.utils.date.todayKey();
  var kept = CHealth.storage.read(key).filter(function (log) { return log.sleepDate !== today; });
  CHealth.storage.write(key, kept);
  return kept.length;
})()`);
await run(`location.hash = '#/home'`);
await sleep(900);
check('首页昨夜睡眠文案', await run(`(function(){
  var items = Array.prototype.slice.call(document.querySelectorAll('.today-item'));
  var hit = items.filter(function (item) { return item.textContent.indexOf('昨夜睡眠') >= 0; })[0];
  return hit ? hit.querySelector('.today-item__value').textContent : 'no row';
})()`), '时长待核对');

await run(`location.hash = '#/history'`);
await sleep(900);
check('历史页也标待核对', await run(`document.body.textContent.indexOf('时长待核对') >= 0`), true);

console.log('\n[5] 品牌标记换成慢慢健康 logo');
await run(`location.hash = '#/home'`);
await sleep(800);
checkTrue('侧栏用的是 brand-mark.webp', await run(`getComputedStyle(document.querySelector('.shell__brand-mark')).backgroundImage.indexOf('assets/brand/brand-mark.webp') >= 0`));
check('侧栏标记尺寸', await run(`(function(){
  var r = document.querySelector('.shell__brand-mark').getBoundingClientRect();
  return [Math.round(r.width), Math.round(r.height)];
})()`), [36, 36]);
check('圆形裁切', await run(`getComputedStyle(document.querySelector('.shell__brand-mark')).borderRadius`), '50%');
check('logo 解码出像素', await run(`new Promise(function (resolve) {
  var img = new Image();
  img.onload = function () { resolve([img.naturalWidth, img.naturalHeight]); };
  img.onerror = function () { resolve('load error'); };
  img.src = 'assets/brand/brand-mark.webp';
})`), [256, 256]);
checkTrue('logo 是正方形（圆形裁切不会切到主体）', await run(`new Promise(function (resolve) {
  var img = new Image();
  img.onload = function () { resolve(img.naturalWidth === img.naturalHeight); };
  img.onerror = function () { resolve(false); };
  img.src = 'assets/brand/brand-mark.webp';
})`));
check('品牌文字仍在', await run(`document.querySelector('.shell__brand-text').textContent`), '慢慢健康');
await shot('brand-mark');
check('带一点数据时首页能正常渲染', await run(`document.querySelectorAll('.home__card').length > 0`), true);
await shot('brand-home');

console.log('\n[6] 移动端：标记不溢出、不被压扁');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await run(`location.hash = '#/home'`);
await sleep(900);
check('移动端无横向滚动', await run(`document.documentElement.scrollWidth <= window.innerWidth + 1`), true);
/* 侧栏与移动顶栏各有一个标记，桌面下侧栏那个在窄屏是 0×0，必须挑可见的那个 */
checkTrue('移动端标记可见', await run(`(function(){
  var marks = Array.prototype.slice.call(document.querySelectorAll('.shell__brand-mark'));
  var seen = marks.filter(function (el) {
    var r = el.getBoundingClientRect();
    return r.width >= 24 && r.width <= 40 && r.top >= 0 && r.top < 120;
  });
  return seen.length === 1 && !!seen[0].closest('.shell__mobile-topbar');
})()`));
await shot('brand-mobile');

console.log('\n==================================');
console.log(`通过 ${pass} 项${fails.length ? `，失败 ${fails.length} 项：` : '，全部通过'}`);
if (fails.length) fails.forEach((f) => console.log('  - ' + f));
ws.close();
edge.kill();
process.exit(fails.length ? 1 : 0);

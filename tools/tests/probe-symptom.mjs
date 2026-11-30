/*
 * 验收症状页这一批改动：
 *   1 侧栏插画换成卡皮巴拉记录症状（assets/mascot/capybara-symptom.webp）
 *   2 保存记录后右侧摘要立刻显示刚存下的那条（D-26 双模式）
 *   3 有草稿 / 编辑中仍然跟着表单走
 *   4 刷新后摘要回落读已存记录，最近记录列表同步
 *   5 移动端无横向溢出
 *
 * 用法：node tools/tests/probe-symptom.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9387;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'screenshots', 'report');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-symptom-'));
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
await run(`localStorage.clear()`);
await call('Page.reload');
await sleep(1600);

/* 症状记录必须挂在未归档慢病上 */
await run(`(function(){
  var r = CHealth.controllers.disease.create({ name: '慢性胃炎', tabooTags: ['辛辣'] });
  return r.valid;
})()`);

await run(`location.hash = '#/symptom'`);
await sleep(700);

console.log('\n[1] 侧栏插画');
check('插画路径', await run(`(function(){
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  return img ? img.getAttribute('src') : 'no img';
})()`), 'assets/mascot/capybara-symptom.webp');
await sleep(500);
check('插画解码出像素', await run(`(function(){
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  return img ? img.naturalWidth > 0 : false;
})()`), true);
check('插画在视口内可见', await run(`(function(){
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  if (!img) return false;
  var r = img.getBoundingClientRect();
  return r.width > 120 && r.height > 100 && r.top >= 0 && r.top < window.innerHeight;
})()`), true);
check('原内联 SVG 已移除', await run(`!!document.querySelector('[data-view="symptom"] .record-aside__art svg')`), false);

console.log('\n[2] 初始（今天还没记录）');
check('提示为「还没有记录」', await run(`document.querySelector('[data-summary-mode]').textContent`), '今天还没有记录，从这一刻开始');
check('内容还是空', await run(`document.querySelector('[data-summary-desc]').textContent`), '还没写');

console.log('\n[3] 填写草稿时跟着表单');
await run(`(function(){
  var t = document.querySelector('#symptom-description');
  t.value = '饭后有一点胃胀';
  t.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
check('草稿模式提示', await run(`document.querySelector('[data-summary-mode]').textContent`), '正在记录这一刻');
check('草稿内容同步', await run(`document.querySelector('[data-summary-desc]').textContent`), '饭后有一点胃胀');
await run(`(function(){
  var r = document.querySelector('#symptom-severity');
  r.value = '6';
  r.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
check('分值同步', await run(`document.querySelector('[data-summary-severity]').textContent`), '6 / 10 · 比较难受');

console.log('\n[4] 保存后右侧立刻显示刚存的记录');
await run(`document.querySelector('.record-form [type="submit"]').click()`);
await sleep(600);
check('表单已清空', await run(`document.querySelector('#symptom-description').value`), '');
check('摘要显示刚存的内容', await run(`document.querySelector('[data-summary-desc]').textContent`), '饭后有一点胃胀');
check('提示切到最近一次', await run(`document.querySelector('[data-summary-mode]').textContent.indexOf('今天最近一次') === 0`), true);
check('摘要分值仍是那条', await run(`document.querySelector('[data-summary-severity]').textContent`), '6 / 10 · 比较难受');
check('摘要慢病名', await run(`document.querySelector('[data-summary-disease]').textContent`), '慢性胃炎');
check('顶栏今日条数', await run(`document.querySelector('.record-brief__item strong').textContent`), '1 条');
check('最近记录出现 1 条', await run(`document.querySelectorAll('[data-view="symptom"] .record-recent .list-item').length`), 1);
check('最近记录内容正确', await run(`document.querySelector('[data-view="symptom"] .record-recent .list-item__title').textContent`), '饭后有一点胃胀');
check('最近记录元信息带慢病名', await run(`document.querySelector('[data-view="symptom"] .record-recent .list-item__meta').textContent.indexOf('慢性胃炎') > -1`), true);

await shot('symptom-side-desktop');

console.log('\n[5] 编辑态跟着表单');
await run(`document.querySelector('[data-view="symptom"] .record-recent .list-item button').click()`);
await sleep(400);
check('编辑提示', await run(`document.querySelector('[data-summary-mode]').textContent`), '正在编辑这条记录');
check('编辑时表单回填', await run(`document.querySelector('#symptom-description').value`), '饭后有一点胃胀');
await run(`(function(){
  var t = document.querySelector('#symptom-description');
  t.value = '饭后胃胀，休息后缓解';
  t.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(150);
check('编辑时摘要跟手', await run(`document.querySelector('[data-summary-desc]').textContent`), '饭后胃胀，休息后缓解');
await run(`document.querySelector('.record-form [type="submit"]').click()`);
await sleep(600);
check('更新没有新增记录', await run(`CHealth.controllers.symptom.list().length`), 1);
check('更新后摘要同步', await run(`document.querySelector('[data-summary-desc]').textContent`), '饭后胃胀，休息后缓解');
check('恢复新增态标题', await run(`document.querySelector('[data-form-heading]').textContent`), '留下一条症状记录');

console.log('\n[6] 刷新后仍是已存记录');
await call('Page.reload');
await sleep(1700);
await run(`location.hash = '#/symptom'`);
await sleep(700);
check('刷新后摘要仍有内容', await run(`document.querySelector('[data-summary-desc]').textContent`), '饭后胃胀，休息后缓解');
check('刷新后提示是最近一次', await run(`document.querySelector('[data-summary-mode]').textContent.indexOf('今天最近一次') === 0`), true);
check('刷新后最近记录 1 条', await run(`document.querySelectorAll('[data-view="symptom"] .record-recent .list-item').length`), 1);

console.log('\n[7] 移动端');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(600);
check('无横向溢出', await run(`document.documentElement.scrollWidth <= window.innerWidth + 1`), true);
check('移动端插画可见', await run(`(function(){
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  if (!img) return false;
  var r = img.getBoundingClientRect();
  return r.width > 80 && r.height > 60;
})()`), true);
await shot('symptom-side-mobile');

console.log('\n[8] 删除后回落');
await run(`CHealth.controllers.symptom.remove(CHealth.controllers.symptom.list()[0].id)`);
await run(`location.hash = '#/home'`);
await sleep(300);
await run(`location.hash = '#/symptom'`);
await sleep(700);
check('删空后回到空提示', await run(`document.querySelector('[data-summary-mode]').textContent`), '今天还没有记录，从这一刻开始');
check('删空后内容回到「还没写」', await run(`document.querySelector('[data-summary-desc]').textContent`), '还没写');

console.log('\n---');
console.log(`通过 ${pass} 项，失败 ${fails.length} 项`);
if (fails.length) console.log('失败项：' + fails.join('、'));

ws.close();
edge.kill();
process.exit(fails.length ? 1 : 0);

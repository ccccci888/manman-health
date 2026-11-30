import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9365;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-quota-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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
    errors.push(data.params.exceptionDetails.text);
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
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
const results = [];
function check(name, value, expected) {
  const ok = JSON.stringify(value) === JSON.stringify(expected);
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}${ok ? '' : '  期望 ' + JSON.stringify(expected)}`;
  results.push(line);
  console.log(line);
}
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 160));
  return res.result.value;
}
async function route(name) {
  await run(`location.hash = '#/${name}'`);
  await sleep(320);
}

await call('Page.navigate', { url: fileUrl });
await sleep(1000);

/* 正常路径：一条慢病能正常保存 */
const normal = await run(`(function(){
  var C = CHealth;
  var d = C.controllers.disease.create({ name: '慢性胃炎', tabooTags: [] });
  return { disease: d.valid, count: C.controllers.disease.list().length };
})()`);
check('正常写入', [normal.disease, normal.count], [true, 1]);

/* 把软上限临时压到「当前占用 + 10 字节」，模拟已写满 5MB 的库 */
const filled = await run(`(function(){
  var C = CHealth;
  var before = C.storage.usage().bytes;
  C.constants.LIMITS.STORAGE_SOFT_LIMIT = before + 10;
  var u = C.storage.usage();
  return { bytes: before, limit: C.constants.LIMITS.STORAGE_SOFT_LIMIT, warn: u.warn };
})()`);
check('软上限已压低', filled.limit, filled.bytes + 10);

/* 在症状页真实点一次保存，看是否弹提示且数据未写入 */
await route('symptom');
const filledForm = await run(`(function(){
  var view = document.querySelector('[data-view]:not([hidden])');
  var select = view.querySelector('select');
  if (select && select.options.length) select.selectedIndex = 0;
  var textarea = view.querySelector('textarea');
  if (textarea) textarea.value = '超限时的一次保存尝试';
  var range = view.querySelector('input[type="range"], input[type="number"]');
  return { hasForm: !!view.querySelector('form'), hasText: !!textarea };
})()`);
check('症状表单可填', [filledForm.hasForm, filledForm.hasText], [true, true]);

await run(`(function(){
  var view = document.querySelector('[data-view]:not([hidden])');
  var btn = view.querySelector('form button[type="submit"]');
  btn.click();
  return true;
})()`);
await sleep(400);

const afterSave = await run(`(function(){
  var toasts = Array.prototype.slice.call(document.querySelectorAll('.toast')).map(function (t) { return t.textContent.trim(); });
  var stored = JSON.parse(localStorage.getItem('chealth.symptomLogs') || '[]');
  return { toasts: toasts, stored: stored.length };
})()`);
check('保存被拦下', afterSave.stored, 0);
check('弹出了空间不足提示', afterSave.toasts.some(function (t) { return t.indexOf('存储空间不足') >= 0; }), true);

/* 恢复软上限后恢复正常 */
const recover = await run(`(function(){
  CHealth.constants.LIMITS.STORAGE_SOFT_LIMIT = 5 * 1024 * 1024;
  CHealth.storage.ensureDefaults();
  var r = CHealth.controllers.symptom.create({ diseaseId: CHealth.controllers.disease.list()[0].id, severity: 3, description: '清理后可以正常保存', recordedAt: CHealth.utils.date.todayKey() + 'T00:10' });
  return { valid: r.valid, count: CHealth.controllers.symptom.list().length };
})()`);
check('恢复上限后可写入', [recover.valid, recover.count], [true, 1]);

console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
console.log('FAIL 数：', results.filter((r) => r.startsWith('FAIL')).length);

ws.close();
edge.kill();

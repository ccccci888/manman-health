/*
 * 导入备份的验收脚本
 *
 * 用法：node tools/tests/probe-import.mjs
 *
 * 测的是真实应用（index.html）的设置页，不是 tools/ 下的静态预览页。
 * 文件选择用 CDP 的 DOM.setFileInputFiles 直接喂路径，不需要人工点对话框。
 *
 * 四条路径：
 *   1. 非本应用的 JSON        → 拒绝，九个键一个都不动
 *   2. 合法备份 + 用户取消    → 不写入
 *   3. 合法备份 + 确认        → 九个键被覆盖，数量与备份一致
 *   4. 部分键形态不符         → 只导入形态正确的键，其余跳过并说明
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9367;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEMO = path.join(ROOT, 'tools', 'demo-data.json');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'chealth-import-'));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-import-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 三份临时文件：错应用、形态不符、正常 */
const BAD_APP = path.join(TMP, 'other-app.json');
fs.writeFileSync(BAD_APP, JSON.stringify({ app: 'OtherApp', keys: {} }), 'utf8');

const BAD_SHAPE = path.join(TMP, 'bad-shape.json');
const demo = JSON.parse(fs.readFileSync(DEMO, 'utf8'));
fs.writeFileSync(
  BAD_SHAPE,
  JSON.stringify({
    app: 'CHealth',
    version: '1.0.0',
    keys: {
      'chealth.diseases': [{ id: 'x1', name: '只导入这一条' }],
      'chealth.dietLogs': '这不是数组'
    }
  }),
  'utf8'
);

const edge = spawn(
  EDGE,
  ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
   '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'],
  { stdio: 'ignore' }
);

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
  const id = (nextId += 1);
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
await call('DOM.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + expression);
  return res.result.value;
}

const results = [];
function check(name, value, expected) {
  const ok = JSON.stringify(value) === JSON.stringify(expected);
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}${ok ? '' : ' 期望 ' + JSON.stringify(expected)}`);
}

/* 当前九键的「指纹」：键数 + 各列表长度，用来判断有没有被改动 */
const FINGERPRINT = `(function(){
  var out = {};
  CHealth.constants.KEY_ORDER.forEach(function (key) {
    var value = CHealth.storage.read(key);
    out[key] = Array.isArray(value) ? value.length : (value === null ? 'null' : 'obj');
  });
  return out;
})()`;

/* 把文件塞给设置页里那个 hidden input，并等 change 回调跑完 */
async function pickFile(file) {
  const { root } = await call('DOM.getDocument', { depth: -1 });
  const { nodeId } = await call('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' });
  if (!nodeId) throw new Error('设置页里找不到 input[type=file]');
  await call('DOM.setFileInputFiles', { files: [file], nodeId });
  /* FileReader 是异步的，给一拍时间读完 */
  await sleep(500);
}

async function clickConfirm() {
  await run(`(function(){
    var btns = [].slice.call(document.querySelectorAll('.modal__actions .btn'));
    var hit = btns.filter(function (b) { return /导入|覆盖/.test(b.textContent); })[0];
    if (hit) hit.click();
    return !!hit;
  })()`);
  await sleep(350);
}

async function clickCancel() {
  await run(`(function(){
    var btns = [].slice.call(document.querySelectorAll('.modal__actions .btn'));
    var hit = btns.filter(function (b) { return /取消/.test(b.textContent); })[0];
    if (hit) hit.click();
    return !!hit;
  })()`);
  await sleep(300);
}

/* 从上一颗 toast 里读文案；toast 会在几秒后消失，所以点完立刻读 */
const LAST_TOAST = `(function(){
  var list = document.querySelectorAll('.toast, .toast__body, [data-toast]');
  return list.length ? list[list.length - 1].textContent.trim() : '';
})()`;

/* ---------- 打开真实应用 ---------- */
await call('Page.navigate', { url: 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/')) });
await sleep(900);
await run(`location.hash = '#/settings'`);
await sleep(600);

check('设置页有导入按钮', await run(`[].slice.call(document.querySelectorAll('button')).some(function(b){return b.textContent.trim()==='导入 JSON'})`), true);
check('文件输入存在且隐藏', await run(`(function(){var i=document.querySelector('input[type=file]');return i?i.hasAttribute('hidden'):false})()`), true);

/* ---------- 1 错应用 ---------- */
const before = await run(FINGERPRINT);
await pickFile(BAD_APP);
check('非本应用备份被拒', /不是「慢慢健康」导出的备份/.test(await run(LAST_TOAST)), true);
check('拒绝后无弹窗', await run(`document.querySelectorAll('.modal').length`), 0);
check('拒绝后数据未变', await run(FINGERPRINT), before);

/* ---------- 2 合法备份但取消 ---------- */
await pickFile(DEMO);
check('合法备份弹出确认', await run(`document.querySelectorAll('.modal').length`), 1);
check('确认框标题', await run(`document.querySelector('.modal__title').textContent`), '导入备份会覆盖当前数据');
await clickCancel();
check('取消后弹窗关闭', await run(`document.querySelectorAll('.modal').length`), 0);
check('取消后数据未变', await run(FINGERPRINT), before);

/* ---------- 3 合法备份并确认 ---------- */
await pickFile(DEMO);
await clickConfirm();
const after = await run(FINGERPRINT);
check('慢病已导入', after['chealth.diseases'], demo.keys['chealth.diseases'].length);
check('药品已导入', after['chealth.medicines'], demo.keys['chealth.medicines'].length);
check('症状已导入', after['chealth.symptomLogs'], demo.keys['chealth.symptomLogs'].length);
check('饮食已导入', after['chealth.dietLogs'], demo.keys['chealth.dietLogs'].length);
check('睡眠已导入', after['chealth.sleepLogs'], demo.keys['chealth.sleepLogs'].length);
check('打卡已导入', after['chealth.medicationCheckins'], demo.keys['chealth.medicationCheckins'].length);
check('花园为对象', after['chealth.garden'], 'obj');
check('水滴为对象', after['chealth.waterWallet'], 'obj');
check('设置已导入', after['chealth.settings'], 'obj');
check('导入后主题与本机一致', await run(`document.documentElement.dataset.theme`), demo.keys['chealth.settings'].theme);

/* 导入的是真数据，不是只写了长度：去首页看指数环有没有渲染出来 */
await run(`location.hash = '#/home'`);
await sleep(500);
check('首页渲染出指数环', await run(`document.querySelectorAll('.score-ring__number').length`), 1);

/*
 * 指数要按「备份里最新的那天」算，不能按系统今天。
 * 备份是导出那天造的，隔天导入时今天本来就没有记录，查今天只会查到 0。
 */
const latestDay = await run(`(function(){
  var keys = [];
  CHealth.controllers.diet.list().forEach(function (r) { keys.push(CHealth.utils.date.keyOfInput(r.recordedAt)); });
  CHealth.controllers.symptom.list().forEach(function (r) { keys.push(CHealth.utils.date.keyOfInput(r.recordedAt)); });
  CHealth.controllers.sleep.list().forEach(function (r) { keys.push(CHealth.utils.date.keyOfInput(r.bedTime)); });
  keys.sort();
  return keys[keys.length - 1];
})()`);
check('备份里有可算指数的日期', !!latestDay, true);
check('指数按导入数据算出', await run(`CHealth.controllers.index.calcDaily(${JSON.stringify(latestDay)}).total > 0`), true);

/* ---------- 4 部分键形态不符 ---------- */
await run(`location.hash = '#/settings'`);
await sleep(400);
await pickFile(BAD_SHAPE);
check('形态不符时仍弹确认', await run(`document.querySelectorAll('.modal').length`), 1);
check('说明里点名跳过的键', /饮食记录/.test(await run(`document.querySelector('.modal__desc').textContent`)), true);
await clickConfirm();
const shaped = await run(FINGERPRINT);
check('形态正确的键已写入', shaped['chealth.diseases'], 1);
check('形态不符的键保持原值', shaped['chealth.dietLogs'], demo.keys['chealth.dietLogs'].length);

console.log(results.join('\n'));
console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log('共 ' + results.length + ' 项，PASS ' + (results.length - fails) + '，FAIL ' + fails);

ws.close();
edge.kill();

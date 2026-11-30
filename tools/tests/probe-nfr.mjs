import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9362;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-nfr-'));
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
const requests = [];
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(JSON.stringify(data.error)));
    else resolve(data.result);
  } else if (data.method === 'Runtime.exceptionThrown') {
    errors.push(data.params.exceptionDetails.text);
  } else if (data.method === 'Log.entryAdded' && data.params.entry.level === 'error') {
    errors.push(data.params.entry.text);
  } else if (data.method === 'Network.requestWillBeSent') {
    requests.push(data.params.request.url);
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
await call('Network.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 160));
  return res.result.value;
}
async function open() {
  const t0 = Date.now();
  await call('Page.navigate', { url: fileUrl });
  for (let i = 0; i < 400; i += 1) {
    const ready = await run(`(function(){
      if (document.readyState !== 'complete') return false;
      if (typeof window.CHealth === 'undefined' || !window.CHealth.controllers) return false;
      var v = document.querySelector('[data-view]:not([hidden])');
      return !!(v && v.querySelector('*'));
    })()`);
    if (ready) return Date.now() - t0;
    await sleep(10);
  }
  throw new Error('first view not rendered');
}

/* ---------- 1. 空库首屏 ---------- */
const bootEmpty = await open();
console.log(`空库首屏（导航 → 首个视图有内容）：${bootEmpty} ms`);

/* ---------- 2. 注入 1000 条记录 ---------- */
const seeded = await run(`(function(){
  var C = CHealth, ST = C.storage, D = C.utils.date;
  var today = D.todayKey();
  var dis = C.controllers.disease.create({ name: '高血压', tabooTags: ['高盐'] });
  var med = C.controllers.medicine.create({ name: '氨氯地平片', dosage: '5mg / 次', frequency: '每日 1 次' });
  var did = dis.value.id, mid = med.value.id;
  var yest = D.addDays(today, -1);
  var symTpl = C.controllers.symptom.create({ diseaseId: did, severity: 4, description: '午后头有点沉', recordedAt: today + 'T00:10' }).value;
  var dietTpl = C.controllers.diet.create({ mealType: 'lunch', content: '杂粮饭和清炒时蔬', note: '', tabooTags: [], recordedAt: today + 'T00:20' }).value;
  var sleepTpl = C.controllers.sleep.create({ bedTime: yest + 'T23:10', wakeTime: today + 'T06:40', rating: 4, note: '' }).value;
  var meals = ['breakfast', 'lunch', 'dinner', 'snack'];
  var syms = [], diets = [], sleeps = [], checks = [];
  function clone(tpl, id) { var o = JSON.parse(JSON.stringify(tpl)); o.id = id; return o; }
  for (var i = 0; i < 120; i += 1) {
    var key = D.addDays(today, -i);
    var next = D.addDays(key, 1);
    var clock = i === 0 ? ['00:10', '00:20', '00:30'] : ['08:10', '14:20', '20:30'];
    var symCount = i % 2 === 0 ? 3 : 2;
    for (var j = 0; j < symCount; j += 1) {
      var s = clone(symTpl, 'sym_' + i + '_' + j);
      s.recordedAt = key + 'T' + clock[j];
      s.severity = 2 + ((i + j) % 7);
      s.description = '第 ' + (i + 1) + ' 天的第 ' + (j + 1) + ' 条症状记录';
      syms.push(s);
    }
    var dietCount = i < 40 ? 4 : 3;
    for (var k = 0; k < dietCount; k += 1) {
      var d = clone(dietTpl, 'diet_' + i + '_' + k);
      d.mealType = meals[k % 4];
      d.recordedAt = key + 'T' + clock[k % 3];
      d.content = '第 ' + (i + 1) + ' 天的' + meals[k % 4] + '：家常菜与主食';
      diets.push(d);
    }
    var sleepCount = i % 3 === 0 ? 1 : 2;
    for (var m = 0; m < sleepCount; m += 1) {
      var sl = clone(sleepTpl, 'sleep_' + i + '_' + m);
      sl.bedTime = (m === 0 ? key : D.addDays(key, -1)) + 'T23:1' + m;
      sl.wakeTime = (m === 0 ? next : key) + 'T06:4' + m;
      sl.sleepDate = sl.bedTime.slice(0, 10);
      sl.durationMinutes = m === 0 ? 450 : 420;
      sleeps.push(sl);
    }
    var items = [{ medicineId: mid, taken: i % 4 !== 0 }];
    checks.push({ id: 'chk_' + i, date: key, items: items });
  }
  ST.write(ST.KEYS.SYMPTOM_LOGS, syms);
  ST.write(ST.KEYS.DIET_LOGS, diets);
  ST.write(ST.KEYS.SLEEP_LOGS, sleeps);
  ST.write(ST.KEYS.CHECKINS, checks);
  return { symptom: syms.length, diet: diets.length, sleep: sleeps.length, checkin: checks.length, total: syms.length + diets.length + sleeps.length };
})()`);
console.log(`注入：症状 ${seeded.symptom} + 饮食 ${seeded.diet} + 睡眠 ${seeded.sleep} = ${seeded.total} 条记录，打卡 ${seeded.checkin} 天`);

/* ---------- 3. 有数据首屏 ---------- */
const boots = [];
for (let i = 0; i < 3; i += 1) boots.push(await open());
console.log(`有 1000 条记录时首屏（3 次）：${boots.join(' / ')} ms`);

/* ---------- 4. 历史页 120 天渲染 ---------- */
await run(`location.hash = '#/history'`);
await sleep(500);
const hist = await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var start = C.utils.date.addDays(today, -119);
  var t0 = performance.now();
  var groups = C.controllers.history.buildGroups(start, today);
  var dataMs = performance.now() - t0;

  document.querySelector('#range-start').value = start;
  document.querySelector('#range-end').value = today;
  var btn = document.querySelector('.history-filter__actions .btn--primary');
  var t1 = performance.now();
  btn.click();
  var renderMs = performance.now() - t1;
  var domGroups = document.querySelectorAll('[data-view]:not([hidden]) .history-group').length;
  var nodes = document.querySelectorAll('[data-view]:not([hidden]) .history-group *').length;
  return {
    groups: groups.length,
    records: groups.reduce(function (s, g) { return s + g.recordCount(); }, 0),
    dataMs: Math.round(dataMs * 10) / 10,
    renderMs: Math.round(renderMs * 10) / 10,
    domGroups: domGroups,
    nodes: nodes
  };
})()`);
console.log(`历史 120 天：${hist.groups} 组 / ${hist.records} 条记录；数据构建 ${hist.dataMs} ms，点击查询到 DOM 完成 ${hist.renderMs} ms；DOM 分组 ${hist.domGroups}、节点 ${hist.nodes}`);

/* ---------- 5. 单次操作耗时 ---------- */
const ops = await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var out = {};
  function time(name, fn, n) {
    var list = [];
    for (var i = 0; i < n; i += 1) { var t = performance.now(); fn(i); list.push(performance.now() - t); }
    list.sort(function (a, b) { return a - b; });
    out[name] = Math.round(list[Math.floor(list.length / 2)] * 10) / 10;
  }
  var did = C.controllers.disease.list()[0].id;
  time('symptom', function (i) { C.controllers.symptom.create({ diseaseId: did, severity: 3, description: '基准测试 ' + i, recordedAt: today + 'T00:0' + (i % 9) }); }, 5);
  time('diet', function (i) { C.controllers.diet.create({ mealType: 'snack', content: '基准测试 ' + i, note: '', tabooTags: [], recordedAt: today + 'T00:0' + (i % 9) }); }, 5);
  time('index', function () { C.controllers.index.calcDaily(today); }, 5);
  time('dataset', function () { C.controllers.history.buildDataset(30); }, 5);
  return out;
})()`);
console.log(`单次操作（中位）：症状 ${ops.symptom} ms、饮食 ${ops.diet} ms、指数 ${ops.index} ms、30 天数据集 ${ops.dataset} ms`);

/* ---------- 6. 容量 ---------- */
const cap = await run(`(function(){
  var u = CHealth.storage.usage();
  return {
    bytes: u.bytes,
    text: CHealth.storage.formatBytes(u.bytes),
    ratio: Math.round(u.ratio * 1000) / 10,
    warn: u.warn,
    limit: CHealth.constants.LIMITS.STORAGE_SOFT_LIMIT,
    biggest: u.items.slice().sort(function (a, b) { return b.bytes - a.bytes; }).slice(0, 3).map(function (x) { return x.label + ' ' + CHealth.storage.formatBytes(x.bytes); })
  };
})()`);
console.log(`存储占用：${cap.text}（${cap.bytes} B），上限 ${CHealthLimitText(cap.limit)}，占比 ${cap.ratio}%，预警 ${cap.warn}；前三：${cap.biggest.join('、')}`);
function CHealthLimitText(n) { return (n / 1024 / 1024).toFixed(0) + ' MB'; }

/* ---------- 7. 跨日幂等 ---------- */
const idem = await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var before = JSON.stringify(C.storage.read(C.storage.KEYS.GARDEN));
  C.controllers.garden.settle(today);
  var once = JSON.stringify(C.storage.read(C.storage.KEYS.GARDEN));
  C.controllers.garden.settle(today);
  var twice = JSON.stringify(C.storage.read(C.storage.KEYS.GARDEN));
  return { sameAfterFirst: before === once, sameAfterSecond: once === twice, garden: JSON.parse(once) };
})()`);
console.log(`花园结算幂等：第一次改变状态 ${!idem.sameAfterFirst}，第二次与第一次相同 ${idem.sameAfterSecond}`);

/* ---------- 8. 离线 ---------- */
requests.length = 0;
await open();
await sleep(400);
const remote = requests.filter((u) => !u.startsWith('file:') && !u.startsWith('data:') && !u.startsWith('blob:'));
console.log(`重载后请求 ${requests.length} 个，其中非本地 ${remote.length} 个${remote.length ? '：' + remote.slice(0, 5).join(' | ') : ''}`);

/* ---------- 9. 断开网络再跑一次 ---------- */
await call('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
const bootOffline = await open();
await run(`location.hash = '#/history'`);
await sleep(400);
const offlineOk = await run(`document.querySelectorAll('[data-view]:not([hidden]) .history-group').length`);
console.log(`断网下首屏 ${bootOffline} ms，历史页分组 ${offlineOk} 个`);
await call('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });

console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');

ws.close();
edge.kill();

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9366;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-vo-'));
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
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 140));
  return res.result.value;
}

const results = [];
function check(name, value, expected) {
  const ok = JSON.stringify(value) === JSON.stringify(expected);
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}${ok ? '' : '  期望 ' + JSON.stringify(expected)}`;
  results.push(line);
  console.log(line);
}

await call('Page.navigate', { url: fileUrl });
await sleep(900);

/* 造数据：一条慢病 + 一条症状 + 一个药品 + 当日全勾选打卡 */
const seed = await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var d = C.controllers.disease.create({ name: '慢性胃炎', tabooTags: ['辛辣'] });
  /*
   * 症状时间取「此刻前 1 分钟」，而不是写死 14:10。
   * 凌晨跑脚本时 14:10 是未来时刻，会被实体校验拒掉，今天的分组就只剩打卡一条，
   * V04 的 recordCount 断言随之失败。
   */
  var nowD = new Date();
  var midnight = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
  var m = Math.max(0, Math.floor((nowD.getTime() - midnight.getTime()) / 60000) - 1);
  var at = today + 'T' + ('0' + Math.floor(m / 60)).slice(-2) + ':' + ('0' + (m % 60)).slice(-2);
  C.controllers.symptom.create({ diseaseId: d.value.id, severity: 4, description: '饭后胃胀', recordedAt: at });
  C.controllers.medicine.create({ name: '奥美拉唑', dosage: '20mg', frequency: '每日 1 次' });
  var map = {};
  C.controllers.medicine.listActive().forEach(function (m) { map[m.id] = true; });
  var ck = C.controllers.checkin.save(today, C.controllers.medicine.listActive(), map);
  return { today: today, checkin: ck.valid, medCount: C.controllers.medicine.listActive().length };
})()`);
check('数据就绪', seed.checkin, true);

/* ---------- V03 ---------- */
const v03 = await run(`(function(){
  var ds = CHealth.controllers.history.buildDataset(7);
  return {
    frozen: Object.isFrozen(ds),
    hasIsEmpty: typeof ds.isEmpty === 'function',
    hasPointCount: typeof ds.pointCount === 'function',
    points: ds.pointCount(),
    windowDays: ds.windowDays,
    labels: ds.labels.length,
    everySeriesLen: [ds.sleepSeries, ds.severitySeries, ds.indexSeries].every(function (s) { return s.length === ds.labels.length; }),
    emptyFlag: ds.isEmpty(),
    jsonHasMethod: JSON.stringify(ds).indexOf('function') >= 0,
    jsonKeys: Object.keys(JSON.parse(JSON.stringify(ds))).sort()
  };
})()`);
check('V03 冻结', v03.frozen, true);
check('V03 方法在原型', [v03.hasIsEmpty, v03.hasPointCount], [true, true]);
check('V03 pointCount', v03.points, 7);
check('V03 windowDays', [v03.windowDays, v03.labels], [7, 7]);
check('V03 三序列等长', v03.everySeriesLen, true);
check('V03 有数据不为空', v03.emptyFlag, false);
check('V03 JSON 不含方法', v03.jsonHasMethod, false);
check('V03 JSON 键', v03.jsonKeys, ['indexSeries', 'labels', 'severitySeries', 'sleepSeries', 'windowDays']);

/* ---------- V05 ---------- */
const v05 = await run(`(function(){
  var today = CHealth.utils.date.todayKey();
  var rec = CHealth.controllers.checkin.getByDate(today);
  var s = CHealth.entities.checkin.summary(rec);
  var over = CHealth.valueObjects.checkinSummary.create({ total: 2, takenCount: 5 });
  var zero = CHealth.valueObjects.checkinSummary.empty();
  return {
    frozen: Object.isFrozen(s),
    hasRatio: typeof s.ratio === 'function',
    hasComplete: typeof s.isComplete === 'function',
    total: s.total,
    taken: s.takenCount,
    allTaken: s.allTaken,
    ratio: s.ratio(),
    complete: s.isComplete(),
    label: s.label(),
    clamp: over.takenCount,
    overRatio: over.ratio(),
    emptyRatio: zero.ratio(),
    emptyLabel: zero.label()
  };
})()`);
check('V05 冻结', v05.frozen, true);
check('V05 方法在原型', [v05.hasRatio, v05.hasComplete], [true, true]);
check('V05 计数', [v05.total, v05.taken], [seed.medCount, seed.medCount]);
check('V05 全服判定', [v05.allTaken, v05.complete], [true, true]);
check('V05 ratio', v05.ratio, 1);
check('V05 label', v05.label, seed.medCount + ' / ' + seed.medCount);
check('V05 超量被夹紧', [v05.clamp, v05.overRatio], [2, 1]);
check('V05 空摘要', [v05.emptyRatio, v05.emptyLabel], [0, '']);

/* ---------- V04 ---------- */
const v04 = await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var start = C.utils.date.addDays(today, -6);
  var groups = C.controllers.history.buildGroups(start, today);
  var g = groups[0];
  return {
    count: groups.length,
    frozen: Object.isFrozen(g),
    recordsFrozen: Object.isFrozen(g.records),
    hasRecordCount: typeof g.recordCount === 'function',
    hasHasCheckin: typeof g.hasCheckin === 'function',
    records: g.recordCount(),
    hasCheckin: g.hasCheckin(),
    summaryTotal: g.checkinSummary ? g.checkinSummary.total : null,
    legacyField: Object.prototype.hasOwnProperty.call(g, 'checkin'),
    date: g.date
  };
})()`);
check('V04 有分组', v04.count > 0, true);
check('V04 冻结', v04.frozen, true);
check('V04 records 冻结', v04.recordsFrozen, true);
check('V04 方法在原型', [v04.hasRecordCount, v04.hasHasCheckin], [true, true]);
check('V04 recordCount', v04.records, 2);
check('V04 hasCheckin', v04.hasCheckin, true);
check('V04 摘要总数', v04.summaryTotal, seed.medCount);
check('V04 旧字段已移除', v04.legacyField, false);

/* ---------- 历史页渲染 ---------- */
await run(`location.hash = '#/history'`);
await sleep(400);
const view = await run(`(function(){
  var el = document.querySelector('[data-view]:not([hidden]) .history-group__checkin');
  return {
    text: el ? el.textContent : null,
    groups: document.querySelectorAll('[data-view]:not([hidden]) .history-group').length,
    segments: document.querySelectorAll('[data-view]:not([hidden]) .history-chart path').length
  };
})()`);
check('历史页分组数', view.groups > 0, true);
check('分组打卡文案', view.text, '打卡 ' + seed.medCount + ' / ' + seed.medCount);

console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
console.log('FAIL 数：', results.filter((r) => r.startsWith('FAIL')).length);

ws.close();
edge.kill();

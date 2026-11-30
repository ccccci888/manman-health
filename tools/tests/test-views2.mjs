import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9353;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'screenshots');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-views2-'));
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
async function open() {
  await call('Page.navigate', { url: fileUrl });
  await sleep(900);
}
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 140));
  return res.result.value;
}
async function route(name) {
  await run(`location.hash = '#/${name}'`);
  await sleep(230);
}

const results = [];
function check(name, value, expected) {
  const ok = JSON.stringify(value) === JSON.stringify(expected);
  const line = `${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}${ok ? '' : '  期望 ' + JSON.stringify(expected)}`;
  results.push(line);
  console.log(line);
}

await open();
/* 只查当前可见视图，避免命中隐藏面板里的同名节点 */
await run(`window.__a = function (s) { return document.querySelector('[data-view]:not([hidden]) ' + s); };
window.__all = function (s) { return Array.prototype.slice.call(document.querySelectorAll('[data-view]:not([hidden]) ' + s)); };
window.__n = function (s) { return document.querySelectorAll('[data-view]:not([hidden]) ' + s).length; };`);

/* ---------- 1. 实体与控制器 ---------- */
const seed = await run(`(function(){
  var C = CHealth;
  var d = C.controllers.disease;
  var today = C.utils.date.todayKey();
  var yest = C.utils.date.addDays(today, -1);
  /*
   * 造数时间不能写死成「今天 14:10」——凌晨跑的时候那是未来时刻，
   * 会被「记录时间不能晚于现在」拦掉，表现为今日记录凭空少几条。
   * 这里按「此刻」反推：今天的数据依次往前挪几分钟，睡眠则保证入睡日落在昨天。
   */
  var nowD = new Date();
  var midnight = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
  var elapsedMin = Math.floor((nowD.getTime() - midnight.getTime()) / 60000);
  function todayAt(backMin) {
    var total = Math.max(0, elapsedMin - backMin);
    /* 必须补零：String(0).slice(-2) 得到的是 "0"，拼出来是 "T0:46"，被格式校验拒掉 */
    var hh = ('0' + Math.floor(total / 60)).slice(-2);
    var mm = ('0' + (total % 60)).slice(-2);
    return today + 'T' + hh + ':' + mm;
  }
  /* 起床时刻取「今天 06:40」与「此刻前 2 分钟」里更早的那个，且不早于今天零点 */
  var wakeDefault = new Date(today + 'T06:40');
  var wakeLimit = new Date(nowD.getTime() - 2 * 60000);
  var wakeD = new Date(Math.max(midnight.getTime(), Math.min(wakeDefault.getTime(), wakeLimit.getTime())));
  var bedD = new Date(wakeD.getTime() - 450 * 60000);
  var bedInput = C.utils.date.toInput(bedD);
  var wakeInput = C.utils.date.toInput(wakeD);
  var a = d.create({ name: '慢性胃炎', tabooTags: ['辛辣', '油腻'] });
  var b = d.create({ name: '2 型糖尿病', tabooTags: ['高糖'] });
  var dup = d.create({ name: '慢性胃炎', tabooTags: [] });
  var noName = d.create({ name: '   ', tabooTags: [] });
  var todayLog = C.controllers.symptom.create({ diseaseId: a.value.id, severity: 4, description: '饭后胃胀', recordedAt: todayAt(3) });
  var badSeverity = C.controllers.symptom.create({ diseaseId: a.value.id, severity: 11, description: 'x', recordedAt: todayAt(3) });
  C.controllers.diet.create({ mealType: 'breakfast', content: '小米粥和蒸蛋', note: '', tabooTags: [], recordedAt: todayAt(2) });
  C.controllers.diet.create({ mealType: 'lunch', content: '清蒸鲈鱼和米饭', note: '慢慢吃', tabooTags: ['辛辣'], recordedAt: todayAt(1) });
  C.controllers.diet.create({ mealType: 'dinner', content: '番茄鸡蛋面', note: '', tabooTags: [], recordedAt: todayAt(0) });
  var sl = C.controllers.sleep.create({ bedTime: bedInput, wakeTime: wakeInput, rating: 4, note: '夜里醒了一次' });
  var badSleep = C.controllers.sleep.create({ bedTime: todayAt(1), wakeTime: todayAt(2), rating: 9, note: '' });
  var med = C.controllers.medicine.create({ name: '奥美拉唑肠溶胶囊', dosage: '20mg / 次', frequency: '每日 1 次' });
  var map = {}; map[med.value.id] = true;
  var ck = C.controllers.checkin.save(today, C.controllers.medicine.listActive(), map);
  return {
    a: a.valid, b: b.valid, dup: dup.valid, dupMsg: dup.errors.name, noName: noName.valid,
    symptom: todayLog.valid, badSeverity: badSeverity.valid, severityMsg: badSeverity.errors.severity,
    sleep: sl.valid, sleepDuration: sl.value.durationMinutes,
    badSleep: badSleep.valid, med: med.valid, checkin: ck.valid,
    index: C.controllers.index.calcDaily(today)
  };
})()`);
check('慢病创建', seed.a && seed.b, true);
check('重名被拒', seed.dup, false);
check('空名称被拒', seed.noName, false);
check('症状创建', seed.symptom, true);
check('分值越界被拒', seed.badSeverity, false);
check('分值提示', seed.severityMsg, '不适程度只能在 1–10 之间');
check('睡眠跨天时长', seed.sleepDuration, 450);
check('睡眠星级越界被拒', seed.badSleep, false);
check('药品创建', seed.med, true);
check('打卡保存', seed.checkin, true);
check('今日指数', seed.index.total, 60);
check('指数等级', seed.index.level, 'fair');

/* ---------- 2. 六页渲染 ---------- */
await route('disease');
check('慢病卡片数', await run(`__n('.disease-card')`), 2);
check('慢病标签数', await run(`__all('.disease-card .chip').length`), 3);
check('慢病工具条', await run(`__a('.page-toolbar__title').textContent`), '2 项未归档');

await route('symptom');
check('症状表单存在', await run(`!!__a('[data-form]')`), true);
check('慢病下拉项', await run(`__all('[name="diseaseId"] option').length`), 2);
check('最近记录条数', await run(`__n('.record-recent .list-item')`), 1);
check('摘要慢病名', await run(`__a('[data-summary-disease]').textContent`), '慢性胃炎');

await route('diet');
check('餐次按钮数', await run(`__n('[data-meal]')`), 4);
check('忌口标签并集', await run(`__n('[data-taboo]')`), 3);
check('今日餐次', await run(`__a('.record-brief__item strong').textContent`), '3 / 3 餐');
check('最近饮食', await run(`__n('.record-recent .list-item')`), 3);

await route('sleep');
check('睡眠表单', await run(`!!__a('[name="bedTime"]')`), true);
check('睡眠最近记录', await run(`__n('.record-recent .list-item')`), 1);
check('睡眠摘要时长', await run(`__a('[data-summary-duration]').textContent`), '7 小时 30 分');

await route('medicine');
check('药品卡片数', await run(`__n('.medicine-card')`), 1);
check('打卡行数', await run(`__n('.checkin-row')`), 1);
check('打卡已勾选（首行）', await run(`__a('.checkin-row input').checked`), true);
check('已添加药品不再出现在候选', await run(`(function(){
  var i = __a('[data-search]');
  i.value = 'amlz';
  i.dispatchEvent(new Event('input'));
  return __n('.medicine-candidate');
})()`), 0);
check('首字母搜未添加药品', await run(`(function(){
  var i = __a('[data-search]');
  i.value = 'aspl';
  i.dispatchEvent(new Event('input'));
  return __n('.medicine-candidate');
})()`), 1);
check('全拼搜未添加药品', await run(`(function(){
  var i = __a('[data-search]');
  i.value = 'atuofa';
  i.dispatchEvent(new Event('input'));
  return __n('.medicine-candidate');
})()`), 1);

await route('history');
check('历史分组数（今天 + 昨夜）', await run(`__n('.history-group')`), 2);
check('分组指数', await run(`__a('.history-group__index strong').textContent`), '60');
check('今日记录数', await run(`__all('.history-group')[0].querySelectorAll('.history-record').length`), 5);
check('昨日记录数', await run(`__all('.history-group')[1].querySelectorAll('.history-record').length`), 1);
check('趋势曲线段数', await run(`__n('.trend-chart__line') > 0`), true);
check('趋势数据点', await run(`__n('.trend-chart__point') > 0`), true);
check('趋势摘要睡眠', await run(`__a('[data-summary-sleep]').textContent`), '7.5 小时');

/* ---------- 3. 跨页编辑 ---------- */
await run(`__a('.history-record--symptom').click()`);
await sleep(320);
check('跳转到症状页', await run(`location.hash`), '#/symptom');
check('进入编辑态', await run(`__a('[data-form-heading]').textContent`), '正在编辑这条记录');
check('带出原描述', await run(`__a('[data-form] [name="description"]').value`), '饭后胃胀');
check('慢病下拉被锁定', await run(`__a('[data-form] [name="diseaseId"]').disabled`), true);

await run(`(function(){
  var t = __a('[data-form] [name="description"]');
  t.value = '饭后胃胀，休息后缓解';
  t.dispatchEvent(new Event('input'));
  __a('[data-form]').requestSubmit();
})()`);
await sleep(280);
check('编辑保存成功', await run(`CHealth.controllers.symptom.list()[0].description`), '饭后胃胀，休息后缓解');
check('保存后退出编辑态', await run(`__a('[data-form-heading]').textContent`), '留下一条症状记录');

/* ---------- 4. 表单校验 ---------- */
await run(`(function(){
  var t = __a('[data-form] [name="description"]');
  t.value = '';
  t.dispatchEvent(new Event('input'));
  __a('[data-form]').requestSubmit();
})()`);
await sleep(220);
check('空描述被拦下', await run(`__a('[data-error="description"]').textContent`), '写一句症状描述吧，哪怕只有几个字');
check('字段标红', await run(`__a('[data-field="description"]').classList.contains('field--invalid')`), true);
check('没有新增记录', await run(`CHealth.controllers.symptom.list().length`), 1);

/* ---------- 5. 新增慢病（弹窗 + 标签） ---------- */
await route('disease');
await run(`__a('.page-toolbar .btn').click()`);
await sleep(200);
check('弹窗打开', await run(`!!document.querySelector('.modal__panel')`), true);
await run(`(function(){
  var n = document.querySelector('#disease-name');
  n.value = '过敏性鼻炎';
  n.dispatchEvent(new Event('input'));
  var t = document.querySelector('#disease-tag');
  t.value = '花粉';
  document.querySelector('.modal-form [data-field="tabooTags"] .btn').click();
  document.querySelectorAll('.modal__actions .btn')[1].click();
})()`);
await sleep(260);
check('新增慢病成功', await run(`CHealth.controllers.disease.listActive().length`), 3);
check('标签已保存', await run(`CHealth.controllers.disease.listActive()[2].tabooTags[0]`), '花粉');
check('弹窗已关闭', await run(`!!document.querySelector('.modal__panel')`), false);

/* ---------- 6. 归档 ---------- */
await run(`(function(){
  var card = __all('.disease-card').filter(function (n) { return n.textContent.indexOf('过敏性鼻炎') >= 0; })[0];
  card.querySelectorAll('.disease-card__actions .btn')[1].click();
})()`);
await sleep(220);
check('归档确认弹窗', await run(`!!document.querySelector('.modal__panel')`), true);
await run(`document.querySelectorAll('.modal__actions .btn')[1].click()`);
await sleep(260);
check('归档后未归档数', await run(`CHealth.controllers.disease.listActive().length`), 2);
check('归档折叠区出现', await run(`!!__a('.disease-archived')`), true);

/* ---------- 7. 药品搜索添加 ---------- */
await route('medicine');
await run(`(function(){
  var i = __a('[data-search]');
  i.value = '氨氯';
  i.dispatchEvent(new Event('input'));
  __a('.medicine-candidate').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
})()`);
await sleep(240);
check('候选填入弹窗', await run(`document.querySelector('#medicine-name').value`), '氨氯地平片');
/* 用量与频次是结构化控件（D-24）：自由文本先解析成数量/单位/次数，再回填到下拉与步进器 */
check('候选带出用量数量', await run(`document.querySelector('#medicine-doseAmount').value`), '5');
check('候选带出用量单位', await run(`document.querySelector('#medicine-doseUnit').value`), 'mg');
check('候选带出每天次数', await run(`document.querySelector('#medicine-timesPerDay').value`), '1');
check('候选带出后预览句', await run(`document.querySelector('.dose-preview').textContent`), '5mg / 次 · 每日 1 次');
await run(`document.querySelectorAll('.modal__actions .btn')[1].click()`);
await sleep(260);
check('药品新增成功', await run(`CHealth.controllers.medicine.listActive().length`), 2);
check('药品卡片数', await run(`__n('.medicine-card')`), 2);

/* ---------- 8. 打卡保存 ---------- */
await run(`(function(){
  var boxes = __all('.checkin-row input');
  boxes[1].checked = true;
  boxes[1].dispatchEvent(new Event('change'));
  __a('.checkin-actions .btn').click();
})()`);
await sleep(280);
check('打卡全勾选', await run(`(function(){
  var t = CHealth.utils.date.todayKey();
  return CHealth.controllers.checkin.summaryOfDate(t).takenCount;
})()`), 2);
check('打卡计数显示', await run(`__a('.checkin-count').textContent`), '已服 2 / 2');

/* ---------- 9. 饮食新增与删除 ---------- */
await route('diet');
await run(`(function(){
  __a('[data-meal="snack"]').click();
  var c = __a('[data-form] [name="content"]');
  c.value = '一小把坚果';
  c.dispatchEvent(new Event('input'));
  __a('[data-form]').requestSubmit();
})()`);
await sleep(280);
check('饮食新增成功', await run(`CHealth.controllers.diet.listByDate(CHealth.utils.date.todayKey()).length`), 4);
check('加餐进入最近记录', await run(`__n('.record-recent .list-item')`), 4);
check('表单回到新增态', await run(`__a('[data-meal].is-active, [data-meal][aria-pressed="true"]') !== null`), true);

await run(`(function(){
  var row = __all('.record-recent .list-item')[0];
  row.querySelectorAll('.btn')[1].click();
})()`);
await sleep(220);
await run(`document.querySelectorAll('.modal__actions .btn')[1].click()`);
await sleep(280);
check('饮食删除成功', await run(`CHealth.controllers.diet.listByDate(CHealth.utils.date.todayKey()).length`), 3);

/* ---------- 10. 睡眠跨天提示 ---------- */
await route('sleep');
await run(`(function(){
  var bed = __a('[name="bedTime"]');
  var wake = __a('[name="wakeTime"]');
  var today = CHealth.utils.date.todayKey();
  bed.value = today + 'T23:10';
  bed.dispatchEvent(new Event('input'));
  wake.value = today + 'T06:40';
  wake.dispatchEvent(new Event('input'));
})()`);
await sleep(180);
check('跨天提示可见', await run(`!__a('[data-cross-day]').hidden`), true);
check('跨天时长', await run(`__a('[data-summary-duration]').textContent`), '7 小时 30 分');

/* ---------- 11. 历史筛选 ---------- */
await route('history');
await run(`__all('.history-filter__chips .chip')[1].click()`);
await sleep(200);
check('只看症状', await run(`__n('.history-record')`), 1);
check('筛选不改变图表', await run(`__n('.trend-chart__point') > 0`), true);
await run(`__all('.history-filter__chips .chip')[0].click()`);
await sleep(150);

/* ---------- 12. 多视口溢出 ---------- */
const widths = [360, 390, 768, 1024, 1100, 1440, 1920];
const overflow = [];
for (const w of widths) {
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 768 });
  for (const r of ['disease', 'symptom', 'diet', 'sleep', 'medicine', 'history']) {
    await route(r);
    await sleep(110);
    const over = await run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
    if (over > 0) overflow.push(w + 'px ' + r + ' 溢出 ' + over);
  }
}
check('无横向溢出', overflow, []);

/* ---------- 13. 截图 ---------- */
fs.mkdirSync(SHOTS, { recursive: true });
async function shot(name, width, height, r) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await route(r);
  await sleep(360);
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOTS, name), Buffer.from(data, 'base64'));
}
await shot('view-disease-1440.png', 1440, 1000, 'disease');
await shot('view-symptom-1440.png', 1440, 1000, 'symptom');
await shot('view-diet-1440.png', 1440, 1000, 'diet');
await shot('view-sleep-1440.png', 1440, 1000, 'sleep');
await shot('view-medicine-1440.png', 1440, 1000, 'medicine');
await shot('view-history-1440.png', 1440, 1100, 'history');
await shot('view-disease-390.png', 390, 844, 'disease');
await shot('view-symptom-390.png', 390, 844, 'symptom');
await shot('view-medicine-390.png', 390, 844, 'medicine');
await shot('view-history-390.png', 390, 844, 'history');

console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
console.log('FAIL 数：', results.filter((r) => r.startsWith('FAIL')).length);
ws.close();
edge.kill();
process.exit(0);

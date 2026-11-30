import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9361;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOTS = path.join(ROOT, 'screenshots');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-garden-'));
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

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
async function open() {
  await call('Page.navigate', { url: fileUrl });
  await sleep(900);
}
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 160));
  return res.result.value;
}
async function route(name) {
  await run(`location.hash = '#/${name}'`);
  await sleep(260);
}
async function shot(name, width, height = 900) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
  await sleep(320);
  const { data } = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(path.join(SHOTS, name + '.png'), Buffer.from(data, 'base64'));
}

const results = [];
function check(name, value, expected) {
  const ok = JSON.stringify(value) === JSON.stringify(expected);
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}${ok ? '' : '  期望 ' + JSON.stringify(expected)}`);
  return ok;
}
function checkTrue(name, value) {
  const ok = value === true || value === 1;
  results.push(`${ok ? 'PASS' : 'FAIL'}  ${name} → ${JSON.stringify(value)}`);
  return ok;
}

await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await open();

/* —— 1. 干净起步 —— */
await run('localStorage.clear()');
await open();

check('首页存在 .home', await run(`!!document.querySelector('[data-view="home"] .home')`), true);
check('植物场景已渲染', await run(`!!document.querySelector('.plant-scene__svg')`), true);
/* 向日葵与多肉是插画（<img>），没有 SVG 叶片节点；这里只要求「有可见的植株图形」 */
check('植物有可见形态', await run(`(function(){
  var scene = document.querySelector('.plant-scene');
  if (!scene) return false;
  var img = scene.querySelector('img.plant-scene__img');
  if (img) return img.naturalWidth > 0;
  return scene.querySelectorAll('.plant__leaf').length > 0;
})()`), true);
check('状态胶囊显示健康', await run(`document.querySelector('.garden-status').textContent.trim()`), '健康');
check('指数环存在', await run(`!!document.querySelector('.score-ring__value')`), true);
check('快捷入口 9 个', await run(`document.querySelectorAll('.quick-tile').length`), 9);
check('本周指标 4 格', await run(`document.querySelectorAll('.week-stat').length`), 4);

const garden0 = await run(`CHealth.storage.read('chealth.garden')`);
check('默认水分 60', garden0.water, 60);
check('默认成长 0', garden0.growthPoints, 0);
check('默认状态 healthy', garden0.status, 'healthy');
check('花园不存品种', Object.prototype.hasOwnProperty.call(garden0, 'plantType'), false);

const wallet0 = await run(`CHealth.storage.read('chealth.waterWallet')`);
check('首入首页得 1 滴', wallet0.balance, 1);
check('来源记录 home', wallet0.sources, ['home']);

/* —— 2. 浇水 —— */
await run(`(function(){ var b = document.querySelector('.home__water'); b.click(); })()`);
await sleep(260);
const garden1 = await run(`CHealth.storage.read('chealth.garden')`);
const wallet1 = await run(`CHealth.storage.read('chealth.waterWallet')`);
check('浇水后水分 90', garden1.water, 90);
check('浇水后成长 8', garden1.growthPoints, 8);
check('浇水次数 1', garden1.waterCountToday, 1);
check('水滴扣 1', wallet1.balance, 0);
check('余额不足时按钮禁用', await run(`document.querySelector('.home__water').disabled`), true);
check('禁用原因写在下面', await run(`document.querySelector('.home__water-hint').textContent.includes('水滴不够')`), true);

/* —— 3. 记录发水滴 —— */
await run(`(function(){
  localStorage.setItem('chealth.diseases', JSON.stringify([{id:'d1',name:'慢性胃炎',tabooTags:[],archived:false,createdAt:'2026-10-01T08:00'}]));
  CHealth.storage.write('chealth.symptomLogs', []);
})()`);
const grantedSymptom = await run(`(function(){
  var r = CHealth.controllers.symptom.create({ diseaseId:'d1', severity:3, description:'午后轻微反酸', recordedAt: CHealth.utils.date.toInput(new Date()) });
  if (!r.valid) return 'invalid:' + JSON.stringify(r.errors);
  return CHealth.controllers.garden.onLogCreated('symptom');
})()`);
check('新增症状发 1 滴', grantedSymptom, 1);
check('同来源第二次不发', await run(`CHealth.controllers.garden.onLogCreated('symptom')`), 0);
check('其它来源仍可发', await run(`CHealth.controllers.garden.onLogCreated('diet')`), 1);
check('余额累计 2', await run(`CHealth.storage.read('chealth.waterWallet').balance`), 2);
check('lastRecordDate 为今天', await run(`CHealth.storage.read('chealth.garden').lastRecordDate === CHealth.utils.date.todayKey()`), true);

/* —— 4. 指数水滴：先 low 后 high 只补 1 —— */
await run(`CHealth.storage.write('chealth.waterWallet', { balance:0, date: CHealth.utils.date.todayKey(), earnedToday:0, sources:[] })`);
check('70–84 发 1 滴', await run(`CHealth.controllers.garden.grantForIndex({ total: 70 })`), 1);
check('≥85 补差 1 滴', await run(`CHealth.controllers.garden.grantForIndex({ total: 88 })`), 1);
check('重复高分不再发', await run(`CHealth.controllers.garden.grantForIndex({ total: 88 })`), 0);
check('合计只有 2 滴', await run(`CHealth.storage.read('chealth.waterWallet').balance`), 2);
check('<70 不发', await run(`CHealth.controllers.garden.grantForIndex({ total: 40 })`), 0);

/* —— 5. E09 上限与去重 —— */
check('余额 30 时不再发', await run(`(function(){
  var w = CHealth.entities.wallet.create({ balance:30, date: CHealth.utils.date.todayKey(), earnedToday:0, sources:[] });
  return w.earn(2, 'index_high', CHealth.utils.date.todayKey());
})()`), 0);
check('余额满时不记来源', await run(`(function(){
  var w = CHealth.entities.wallet.create({ balance:30, date: CHealth.utils.date.todayKey(), earnedToday:0, sources:[] });
  w.earn(2, 'index_high', CHealth.utils.date.todayKey());
  return w.sources.length;
})()`), 0);
check('当日 7 滴封顶', await run(`(function(){
  var w = CHealth.entities.wallet.create({ balance:0, date: CHealth.utils.date.todayKey(), earnedToday:7, sources:[] });
  return w.earn(1, 'symptom', CHealth.utils.date.todayKey());
})()`), 0);

/* —— 6. 状态判定边界（9.8.3） —— */
const statusCases = await run(`(function(){
  var g = CHealth.entities.garden, c = CHealth.controllers.garden, today = CHealth.utils.date.todayKey();
  function make(patch) {
    var base = { water:60, status:'healthy', lastRecordDate: today, lastWaterDate: null, waterStreak:0 };
    Object.keys(patch).forEach(function (k) { base[k] = patch[k]; });
    return CHealth.entities.garden.create(base);
  }
  var flat = { recordCount:0, watered:false, hasRecord:false, hasTaken:false };
  return {
    w59: c.evaluateStatus(make({ water:59 }), today, [flat]),
    w60: c.evaluateStatus(make({ water:60 }), today, [flat]),
    w29: c.evaluateStatus(make({ water:29 }), today, [flat]),
    w9: c.evaluateStatus(make({ water:9 }), today, [flat]),
    noRecord3: c.evaluateStatus(make({ water:60, lastRecordDate: CHealth.utils.date.addDays(today,-3) }), today, [flat]),
    noRecord7: c.evaluateStatus(make({ water:60, lastRecordDate: CHealth.utils.date.addDays(today,-7) }), today, [flat]),
    sickRecover: c.evaluateStatus(make({ water:40, status:'sick', lastRecordDate: today }), today, [{ recordCount:2, watered:true, hasRecord:true, hasTaken:false }, flat]),
    sickNoWater: c.evaluateStatus(make({ water:40, status:'sick', lastRecordDate: today }), today, [{ recordCount:3, watered:false, hasRecord:true, hasTaken:false }, flat]),
    wiltedWater29: c.evaluateStatus(make({ water:29, status:'wilted', lastWaterDate: today, waterStreak:3 }), today, [flat]),
    wiltedRecover: c.evaluateStatus(make({ water:30, status:'wilted', lastWaterDate: today, waterStreak:3 }), today, [flat])
  };
})()`);
check('water=59 口渴', statusCases.w59, 'thirsty');
check('water=60 健康', statusCases.w60, 'healthy');
check('water=29 生病', statusCases.w29, 'sick');
check('water=9 枯萎', statusCases.w9, 'wilted');
check('连续 3 天无记录 → 生病', statusCases.noRecord3, 'sick');
check('连续 7 天无记录 → 枯萎', statusCases.noRecord7, 'wilted');
check('生病：前日 2 条记录 + 浇水 → 口渴', statusCases.sickRecover, 'thirsty');
check('生病：前日 3 条但未浇水 → 生病', statusCases.sickNoWater, 'sick');
check('枯萎 water=29 保持枯萎', statusCases.wiltedWater29, 'wilted');
check('枯萎 3 连浇 + 有记录 + water30 → 口渴', statusCases.wiltedRecover, 'thirsty');

/* —— 7. 阶段与回退 —— */
const stages = await run(`(function(){
  var g = CHealth.entities.garden, c = CHealth.controllers.garden;
  return {
    s79: g.stageOf(79), s80: g.stageOf(80), s199: g.stageOf(199),
    s200: g.stageOf(200), s359: g.stageOf(359), s360: g.stageOf(360),
    p360: g.growthPercentOf(360), p180: g.growthPercentOf(180),
    r360: c.rollbackTarget(360), r200: c.rollbackTarget(200), r80: c.rollbackTarget(80), r10: c.rollbackTarget(10)
  };
})()`);
check('79 种子', stages.s79, 'seed');
check('80 幼苗', stages.s80, 'sprout');
check('199 幼苗', stages.s199, 'sprout');
check('200 花苞', stages.s200, 'bud');
check('359 花苞', stages.s359, 'bud');
check('360 盛开', stages.s360, 'bloom');
check('360 进度 100', stages.p360, 100);
check('180 进度 50', stages.p180, 50);
check('盛开回退到 200', stages.r360, 200);
check('花苞回退到 80', stages.r200, 80);
check('幼苗回退到 0', stages.r80, 0);
check('种子保持 0', stages.r10, 0);

/* —— 8. 跨日衰减 —— */
const settled = await run(`(function(){
  var today = CHealth.utils.date.todayKey();
  CHealth.storage.write('chealth.garden', {
    growthPoints: 40, water: 100, status: 'healthy', wiltCount: 0,
    lastSettleDate: CHealth.utils.date.addDays(today, -3), lastRecordDate: today,
    lastWaterDate: null, waterCountToday: 0, waterStreak: 0
  });
  CHealth.controllers.garden.settle(today);
  var g = CHealth.storage.read('chealth.garden');
  return { water: g.water, settle: g.lastSettleDate === today, status: g.status };
})()`);
check('3 天衰减 60 点', settled.water, 40);
check('结算游标推进到今天', settled.settle, true);
check('水分 40 判为口渴', settled.status, 'thirsty');

/* —— 9. 浇水上限与水滴不足 —— */
const limits = await run(`(function(){
  var today = CHealth.utils.date.todayKey();
  CHealth.storage.write('chealth.garden', {
    growthPoints: 0, water: 100, status: 'healthy', wiltCount: 0,
    lastSettleDate: today, lastRecordDate: today,
    lastWaterDate: today, waterCountToday: 3, waterStreak: 1
  });
  CHealth.storage.write('chealth.waterWallet', { balance: 5, date: today, earnedToday: 0, sources: [] });
  var timesUp = '';
  try { CHealth.controllers.garden.water(today); } catch (e) { timesUp = e.message; }

  CHealth.storage.write('chealth.garden', {
    growthPoints: 0, water: 100, status: 'healthy', wiltCount: 0,
    lastSettleDate: today, lastRecordDate: today,
    lastWaterDate: null, waterCountToday: 0, waterStreak: 0
  });
  CHealth.storage.write('chealth.waterWallet', { balance: 0, date: today, earnedToday: 0, sources: [] });
  var noWater = '';
  try { CHealth.controllers.garden.water(today); } catch (e) { noWater = e.message; }

  return { timesUp: timesUp, noWater: noWater };
})()`);
check('第 4 次浇水被拒绝', limits.timesUp.includes('3 次'), true);
check('水滴不足被拒绝', limits.noWater.includes('水滴不够'), true);

/* —— 10. 打卡全未服仍发 1 滴 —— */
const checkinDrop = await run(`(function(){
  var today = CHealth.utils.date.todayKey();
  CHealth.storage.write('chealth.medicationCheckins', [{ id:'c1', date: today, items:[{ medicineId:'m9', taken:false }] }]);
  CHealth.storage.write('chealth.waterWallet', { balance: 0, date: today, earnedToday: 0, sources: [] });
  return CHealth.controllers.garden.onCheckinDone(today);
})()`);
check('打卡全未服仍发 1 滴', checkinDrop, 1);

/* —— 11. 品种切换反映到首页 —— */
await run(`CHealth.controllers.settings.setPlantType('pothos')`);
/* 从别的路由回到首页才会重挂，正对应用户「设置页改完再回首页」的路径 */
await route('settings');
await route('home');
check('设置改品种后花园跟随', await run(`CHealth.storage.read('chealth.settings').plantType`), 'pothos');
check('首页副标题写品种', await run(`document.querySelector('.home__garden .home__card-subtitle').textContent.includes('绿萝')`), true);

await route('settings');
check('设置页有 5 个品种', await run(`document.querySelectorAll('.plant-picker__item').length`), 5);
check('每个品种有 48px 缩略图', await run(`document.querySelectorAll('.plant-picker__sprite').length`), 5);
await run(`(function(){ document.querySelector('[data-plant="daisy"]').click(); })()`);
await sleep(240);
check('点击切换为雏菊', await run(`CHealth.storage.read('chealth.settings').plantType`), 'daisy');
check('切换后仍 5 个按钮', await run(`document.querySelectorAll('.plant-picker__item').length`), 5);

/* —— 12. 五个品种 × 四个阶段都能画出来 —— */
const shapes = await run(`(function(){
  var out = {};
  CHealth.constants.ENUMS.PLANT.forEach(function (type) {
    out[type] = CHealth.views.plant.STAGES.map(function (stage) {
      var figure = CHealth.views.plantSprite(type, stage, 'healthy', '');
      /* 向日葵与多肉改用手绘插画：元素是 <img>，看图是否真的加载出来；
         其余品种仍是内联 SVG，看结构部件在不在。 */
      if (figure.tagName === 'IMG') {
        return figure.getAttribute('src').indexOf(type) >= 0 && figure.getAttribute('src').length > 0;
      }
      return (figure.querySelectorAll('.plant__leaf').length + figure.querySelectorAll('.plant__petal').length + figure.querySelectorAll('.plant__bud').length) > 0;
    });
  });
  return out;
})()`);
Object.keys(shapes).forEach((type) => {
  check(`${type} 四阶段均有部件`, shapes[type], [true, true, true, true]);
});

/* 插画必须真的解码出像素：离屏 img 不会加载，挂进 DOM 后才算数 */
const artLoad = await run(`(function(){
  var box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-9999px;top:0';
  document.body.appendChild(box);
  var list = [];
  ['sunflower', 'succulent'].forEach(function (type) {
    CHealth.views.plant.STAGES.forEach(function (stage) {
      list.push(CHealth.views.plantSprite(type, stage, 'healthy', ''));
    });
    ['sick', 'wilted'].forEach(function (condition) {
      list.push(CHealth.views.plantSprite(type, 'bloom', condition, ''));
    });
  });
  list.forEach(function (el) { box.appendChild(el); });
  return Promise.all(list.map(function (el) {
    return new Promise(function (resolve) {
      if (el.complete) return resolve(el.naturalWidth > 0);
      el.onload = function () { resolve(el.naturalWidth > 0); };
      el.onerror = function () { resolve(false); };
    });
  }));
})()`);
check('插画全部加载成功（2 品种 × 6 形态）', artLoad.filter(Boolean).length, 12);

/* —— 13. 多断点无横向溢出 —— */
await route('home');
const widths = [360, 390, 768, 1024, 1100, 1440, 1920];
const overflow = {};
for (const w of widths) {
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 768 });
  await sleep(240);
  overflow[w] = await run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
}
widths.forEach((w) => check(`首页 ${w}px 无横向溢出`, overflow[w] <= 1, true));

const settingsOverflow = {};
await route('settings');
for (const w of [360, 390, 1440]) {
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 768 });
  await sleep(240);
  settingsOverflow[w] = await run(`document.documentElement.scrollWidth - document.documentElement.clientWidth`);
}
[360, 390, 1440].forEach((w) => check(`设置页 ${w}px 无横向溢出`, settingsOverflow[w] <= 1, true));

/* —— 14. 典型数据：只看观感，不再影响上面的断言 —— */
await run(`(function(){
  var today = CHealth.utils.date.todayKey();
  var yesterday = CHealth.utils.date.addDays(today, -1);
  CHealth.storage.write('chealth.diseases', [
    { id:'d1', name:'慢性胃炎', tabooTags:['辛辣','油腻','生冷'], archived:false, createdAt:'2026-10-01T08:00' },
    { id:'d2', name:'高血脂', tabooTags:['高糖','高脂'], archived:false, createdAt:'2026-10-12T09:00' }
  ]);
  CHealth.storage.write('chealth.medicines', [
    { id:'m1', name:'奥美拉唑', dosage:'20mg', frequency:'早餐后', archived:false, createdAt:'2026-10-01T08:00' },
    { id:'m2', name:'氨氯地平', dosage:'5mg', frequency:'晚餐后', archived:false, createdAt:'2026-10-01T08:00' }
  ]);
  CHealth.storage.write('chealth.symptomLogs', [
    { id:'s1', diseaseId:'d1', severity:4, description:'早餐后上腹隐痛，持续约 20 分钟', recordedAt: today + 'T08:40' },
    { id:'s2', diseaseId:'d1', severity:2, description:'午后轻微反酸', recordedAt: today + 'T14:10' },
    { id:'s3', diseaseId:'d2', severity:5, description:'晚餐后有点胀', recordedAt: yesterday + 'T19:30' }
  ]);
  CHealth.storage.write('chealth.dietLogs', [
    { id:'e1', mealType:'breakfast', content:'小米粥、水煮蛋', note:'', tabooTags:[], recordedAt: today + 'T07:40' },
    { id:'e2', mealType:'lunch', content:'清蒸鱼、青菜、米饭', note:'', tabooTags:[], recordedAt: today + 'T12:10' },
    { id:'e3', mealType:'dinner', content:'番茄鸡蛋面', note:'', tabooTags:[], recordedAt: today + 'T18:30' }
  ]);
  CHealth.storage.write('chealth.sleepLogs', [
    { id:'z1', bedTime: yesterday + 'T23:10', wakeTime: today + 'T06:40', sleepDate: yesterday, durationMinutes: 450, rating: 4, note:'' }
  ]);
  CHealth.storage.write('chealth.medicationCheckins', [
    { id:'c1', date: today, items:[{ medicineId:'m1', taken:true }, { medicineId:'m2', taken:false }] }
  ]);
  CHealth.storage.write('chealth.garden', {
    growthPoints: 168, water: 78, status:'healthy', wiltCount:1,
    lastSettleDate: today, lastRecordDate: today, lastWaterDate: today,
    waterCountToday: 1, waterStreak: 2
  });
  CHealth.storage.write('chealth.waterWallet', { balance: 6, date: today, earnedToday: 0, sources: [] });
  CHealth.controllers.settings.setPlantType('sunflower');
})()`);

await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await route('settings');
await route('home');
await shot('garden-home-1440', 1440, 1100);
await shot('garden-home-390', 390, 844);
await route('settings');
await shot('garden-settings-1440', 1440, 1100);
await shot('garden-settings-390', 390, 844);

/* —— 15. 四种状态各裁一张 —— */
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await route('home');
for (const condition of ['healthy', 'thirsty', 'sick', 'wilted']) {
  await run(`(function(){
    var wrap = document.querySelector('[data-view="home"] .garden-scene');
    wrap.className = wrap.className.replace(/plant--\\w+/g, 'plant--${condition}');
    var status = document.querySelector('.garden-status');
    status.className = 'garden-status garden-status--${condition}';
    status.textContent = ${JSON.stringify({ healthy: '健康', thirsty: '口渴', sick: '生病', wilted: '枯萎' }[condition])};
  })()`);
  await sleep(200);
  const box = await run(`(function(){ var r = document.querySelector('[data-view="home"] .home__garden').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
  const { data } = await call('Page.captureScreenshot', {
    format: 'png',
    clip: { x: box.x, y: box.y, width: box.width, height: box.height, scale: 1 }
  });
  fs.writeFileSync(path.join(SHOTS, `garden-state-${condition}.png`), Buffer.from(data, 'base64'));
}

/* —— 16. 五品种 × 四阶段总览：一次看清 20 种组合 —— */
await run(`(function(){
  var labels = { seed:'种子', sprout:'幼苗', bud:'花苞', bloom:'盛开' };
  var wrap = document.createElement('div');
  wrap.id = 'sprite-matrix';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;padding:14px 20px;background:#FBF8F3;overflow:hidden';
  CHealth.constants.ENUMS.PLANT.forEach(function (type) {
    CHealth.views.plant.STAGES.forEach(function (stage) {
      var cell = document.createElement('div');
      cell.style.cssText = 'display:grid;justify-items:center;gap:0;padding:4px;border:1px solid rgba(80,91,80,.09);border-radius:16px;background:#FFFEFB;font:12px/1.4 "PingFang SC","Microsoft YaHei",sans-serif;color:#69716B';
      var svg = CHealth.views.plantSprite(type, stage, 'healthy', '');
      svg.style.width = '140px';
      svg.style.height = '118px';
      cell.appendChild(svg);
      var cap = document.createElement('span');
      cap.textContent = CHealth.constants.ENUMS.PLANT_LABEL[type] + ' · ' + labels[stage];
      cell.appendChild(cap);
      wrap.appendChild(cell);
    });
  });
  document.body.appendChild(wrap);
})()`);
await sleep(400);
await shot('garden-matrix', 1440, 900);

const pass = results.filter((r) => r.startsWith('PASS')).length;
const fail = results.filter((r) => r.startsWith('FAIL'));
console.log(results.join('\n'));
console.log(`\n共 ${results.length} 项，PASS ${pass}，FAIL ${fail.length}`);
if (fail.length) console.log('\n' + fail.join('\n'));
console.log('JS 异常：', errors.length ? errors.join('\n') : '无');

edge.kill();
process.exit(0);

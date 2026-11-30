/*
 * 出报告用截图与拼图
 *
 * 用法：node tools/tests/shot-report.mjs
 *
 * 产物：
 *   screenshots/report/web-<route>.png     1440 × 1000，九页
 *   screenshots/report/mobile-<route>.png  390 × 844，九页
 *   screenshots/report/blue-<route>.png    1440 × 1000，云朵蓝主题两页
 *   docs/report/fig-r-1-web-screens.png    九页总览拼图
 *   docs/report/fig-r-2-mobile-screens.png 移动端五页拼图
 *
 * 与 test-matrix 的空库截图不同，这里先通过控制器接口造一批演示数据：
 * 三条慢病、三种药品（含 canvas 现画的药盒图）、14 天的症状/饮食/睡眠与打卡。
 * 报告里的截图若全是空状态，说明不了「能用」，所以这一步是必要的。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9372;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SHOT = path.join(ROOT, 'screenshots', 'report');
const OUT = path.join(ROOT, 'docs', 'report');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-report-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const ROUTES = ['home', 'symptom', 'diet', 'sleep', 'disease', 'medicine', 'history', 'settings', 'about'];
const LABEL = {
  home: ['首页', '健康指数 · 花园 · 今日概览'],
  symptom: ['症状', '严重度 · 关联慢病 · 描述'],
  diet: ['饮食', '三餐与加餐 · 忌口多选'],
  sleep: ['睡眠', '入睡起床 · 跨天时长 · 五星评价'],
  disease: ['慢病', '名称 · 标签 · 归档'],
  medicine: ['药品', '拍摄 · 检索 · 用法用量'],
  history: ['历史与趋势', '日期筛选 · 三线趋势 · 时间流'],
  settings: ['设置', '主题 · 目标 · 数据管理'],
  about: ['关于', '免责声明 · 隐私 · 版本'],
};

fs.mkdirSync(SHOT, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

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

const fileUrl = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text + ' :: '
      + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 160));
  }
  return res.result.value;
}
async function viewport(w, h) {
  await call('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 768 });
}
async function go(route) {
  await run(`location.hash = '#/${route}'`);
  await sleep(260);
  await run(`window.scrollTo(0, 0)`);
  await sleep(120);
}
async function shot(name) {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(SHOT, name + '.png'), Buffer.from(data, 'base64'));
}

await viewport(1440, 1000);
await call('Page.navigate', { url: fileUrl });
await sleep(1000);

/* ---------- 演示数据 ---------- */
const seeded = await run(`(function(){
  var C = CHealth;
  var date = C.utils.date;
  C.storage.resetAll();
  C.storage.ensureDefaults();

  /* 药盒缩略图：报告里药品页不能只有文字行，用 canvas 现画一张 */
  function boxImage(name, tint) {
    var c = document.createElement('canvas');
    c.width = 360; c.height = 240;
    var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 360, 240);
    g.addColorStop(0, tint[0]); g.addColorStop(1, tint[1]);
    x.fillStyle = g; x.fillRect(0, 0, 360, 240);
    /* 盒体 */
    x.fillStyle = '#FFFFFF';
    x.strokeStyle = 'rgba(120,140,125,.45)';
    x.lineWidth = 2;
    var r = 16, bx = 46, by = 46, bw = 268, bh = 148;
    x.beginPath();
    x.moveTo(bx + r, by); x.lineTo(bx + bw - r, by); x.quadraticCurveTo(bx + bw, by, bx + bw, by + r);
    x.lineTo(bx + bw, by + bh - r); x.quadraticCurveTo(bx + bw, by + bh, bx + bw - r, by + bh);
    x.lineTo(bx + r, by + bh); x.quadraticCurveTo(bx, by + bh, bx, by + bh - r);
    x.lineTo(bx, by + r); x.quadraticCurveTo(bx, by, bx + r, by);
    x.closePath(); x.fill(); x.stroke();
    /* 顶部色带 */
    x.fillStyle = tint[2];
    x.fillRect(bx, by, bw, 26);
    /* 药片图形 */
    x.beginPath(); x.arc(bx + 52, by + 92, 26, 0, Math.PI * 2);
    x.fillStyle = 'rgba(255,255,255,.9)'; x.fill();
    x.strokeStyle = tint[2]; x.lineWidth = 3; x.stroke();
    x.beginPath(); x.moveTo(bx + 34, by + 92); x.lineTo(bx + 70, by + 92);
    x.strokeStyle = tint[2]; x.lineWidth = 2; x.stroke();
    /* 文字 */
    x.fillStyle = '#3E4641';
    x.font = '600 23px "Microsoft YaHei", sans-serif';
    x.fillText(name, bx + 94, by + 86);
    x.fillStyle = '#69716B';
    x.font = '15px "Microsoft YaHei", sans-serif';
    x.fillText('口服 · 请遵医嘱', bx + 94, by + 114);
    return c.toDataURL('image/jpeg', 0.82);
  }

  var d1 = C.controllers.disease.create({ name: '高血压', tabooTags: ['高盐', '腌制'] }).value;
  var d2 = C.controllers.disease.create({ name: '2 型糖尿病', tabooTags: ['高糖', '精制碳水'] }).value;
  var d3 = C.controllers.disease.create({ name: '慢性胃炎', tabooTags: ['辛辣', '生冷'] }).value;

  var m1 = C.controllers.medicine.create({ name: '氨氯地平片', dosage: '5 mg / 次', frequency: '每日 1 次，早饭后', imageData: boxImage('氨氯地平片', ['#F1F5F0', '#DCE7DB', '#8FA98F']) }).value;
  var m2 = C.controllers.medicine.create({ name: '二甲双胍缓释片', dosage: '0.5 g / 次', frequency: '每日 2 次，随餐', imageData: boxImage('二甲双胍缓释片', ['#F2F6F8', '#DDE8EF', '#8AA6B8']) }).value;
  var m3 = C.controllers.medicine.create({ name: '铝碳酸镁咀嚼片', dosage: '1 片 / 次', frequency: '胃部不适时服用' }).value;

  var today = date.todayKey();
  /* 今天的数据按「此刻之前」反推，写死时刻在凌晨跑会变成未来时间被拒，截图全是空态 */
  var nowD = new Date();
  var midnightD = new Date(nowD.getFullYear(), nowD.getMonth(), nowD.getDate());
  var elapsedMin = Math.floor((nowD.getTime() - midnightD.getTime()) / 60000);
  function pad2(n) { return ('0' + n).slice(-2); }
  function todayAt(backMin) {
    var total = Math.max(0, elapsedMin - backMin);
    return today + 'T' + pad2(Math.floor(total / 60)) + ':' + pad2(total % 60);
  }
  var wakeCap = new Date(Math.min(new Date(today + 'T06:40').getTime(), nowD.getTime() - 2 * 60000));
  var wakeToday = new Date(Math.max(midnightD.getTime(), wakeCap.getTime()));
  var bedToday = new Date(wakeToday.getTime() - 450 * 60000);
  var diets = [
    ['breakfast', '小米粥、水煮蛋、凉拌菠菜'],
    ['lunch', '杂粮饭、清蒸鲈鱼、蒜蓉西兰花'],
    ['dinner', '南瓜山药粥、白灼菜心'],
    ['snack', '一个苹果']
  ];
  var syms = ['午后头有点沉，量了血压 138/86', '饭后胃部隐隐发胀', '手指有点发麻，活动后缓解',
              '早起口干，喝水后好转', '下午乏力，小睡二十分钟'];
  var symSeed = 0;

  for (var back = 13; back >= 0; back -= 1) {
    var day = date.addDays(today, -back);
    var prev = date.addDays(today, -(back + 1));
    /* 睡眠归属日 = 入睡日（设计 4.2.4），所以「今天」的那条要从今天凌晨入睡，
       否则今日指数的睡眠维度永远是 0——首页看起来像漏算。 */
    var bed = back === 0
      ? date.toInput(bedToday)
      : prev + 'T' + (22 + back % 2) + ':' + (10 + back % 40);
    var wake = back === 0
      ? date.toInput(wakeToday)
      : day + 'T0' + (6 + back % 2) + ':' + (30 + back % 25);
    C.controllers.sleep.create({
      bedTime: bed,
      wakeTime: wake,
      rating: 3 + (back % 3 === 0 ? 1 : 0),
      note: back % 4 === 0 ? '夜里醒了一次，很快又睡着' : ''
    });
    /* 饮食：早些的天记录少一餐，避免看起来像模板 */
    for (var i = 0; i < diets.length; i += 1) {
      if (back > 6 && i === 3) continue;
      var clock = ['08', '12', '18', '15'][i];
      C.controllers.diet.create({
        mealType: diets[i][0],
        content: diets[i][1],
        note: '',
        tabooTags: [],
        recordedAt: back === 0 ? todayAt(i * 3) : day + 'T' + clock + ':' + (10 + back % 35)
      });
    }
    /* 症状：隔天一条 */
    if (back % 2 === 0) {
      var target = [d1, d2, d3][symSeed % 3];
      C.controllers.symptom.create({
        diseaseId: target.id,
        severity: [2, 3, 2, 4, 3][symSeed % 5],
        description: syms[symSeed % 5],
        recordedAt: back === 0 ? todayAt(1) : day + 'T' + (14 + symSeed % 5) + ':' + (10 + symSeed * 7 % 40)
      });
      symSeed += 1;
    }
    /* 花园逐日推进：先记账（拿水滴），再结算当天，再浇水一次。
       直接跳到今天再结算会连续衰减 14 天，水分必然见底变成枯萎。 */
    C.controllers.garden.onLogCreated();
    C.controllers.garden.settle(day);
    try { C.controllers.garden.water(); } catch (e) { /* 当天水滴不够就跳过 */ }
  }

  /* 今日打卡：三种药，已服两种 */
  var taken = {};
  taken[m1.id] = true; taken[m2.id] = true; taken[m3.id] = false;
  C.controllers.checkin.save(today, C.controllers.medicine.listActive(), taken);
  C.controllers.garden.onCheckinDone();
  try { C.controllers.garden.water(); } catch (e) {}

  var g = C.controllers.garden.getView();
  return {
    diseases: C.controllers.disease.list().length,
    medicines: C.controllers.medicine.list().length,
    symptoms: C.controllers.symptom.list().length,
    diets: C.controllers.diet.list().length,
    sleeps: C.controllers.sleep.list().length,
    garden: g ? { status: g.status, moisture: g.moisture, growth: g.growth } : null,
    index: C.controllers.index.calcDaily(today)
  };
})()`);
console.log('演示数据：', JSON.stringify(seeded));

/*
 * 顺手把同一批数据导出成备份文件，供验收时「设置 → 导入 JSON」一键载入。
 * 与截图同源的好处：报告里的画面与用户点开看到的画面不会漂移。
 * 直接用设置页导出用的同一套结构，不另造格式。
 */
const backup = await run(`(function(){
  var data = {};
  CHealth.constants.KEY_ORDER.forEach(function (key) { data[key] = CHealth.storage.read(key); });
  return JSON.stringify({ app: 'CHealth', version: '1.0.0', exportedAt: new Date().toISOString(), keys: data }, null, 2);
})()`);
const demoPath = path.join(ROOT, 'tools', 'demo-data.json');
fs.writeFileSync(demoPath, backup, 'utf8');
console.log('演示备份：', demoPath, (Buffer.byteLength(backup) / 1024).toFixed(1) + ' KB');

/* 造数只写了存储，首屏是在造数前渲染的；先跳到别处再回来，让首页按新数据重挂 */
await go('about');

/* ---------- 桌面九页 ---------- */
await viewport(1440, 1000);
for (const r of ROUTES) {
  await go(r);
  await shot('web-' + r);
  console.log('web-' + r);
}

/* ---------- 移动九页 ---------- */
await viewport(390, 844);
for (const r of ROUTES) {
  await go(r);
  await shot('mobile-' + r);
  console.log('mobile-' + r);
}

/* ---------- 云朵蓝两页 ---------- */
await viewport(1440, 1000);
await run(`CHealth.app.applyTheme('blue')`);
for (const r of ['home', 'settings']) {
  await go(r);
  await shot('blue-' + r);
  console.log('blue-' + r);
}
await run(`CHealth.app.applyTheme('green')`);

/* ---------- 拼图 ---------- */
const FONT = '"Microsoft YaHei", "PingFang SC", "Noto Sans SC", sans-serif';

function boardHtml({ title, sub, cols, cellW, cellH, items, width }) {
  const cells = items.map(([img, name, desc]) => `
    <figure class="cell">
      <img src="../../screenshots/report/${img}" width="${cellW}" height="${cellH}" alt="${name}">
      <figcaption><b>${name}</b><span>${desc}</span></figcaption>
    </figure>`).join('');
  return `<!doctype html><meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; width: ${width}px; background: #fff;
         font-family: ${FONT}; -webkit-font-smoothing: antialiased; }
  .cap { padding: 16px 0 3px; text-align: center; font-size: 16px; font-weight: 700; color: #0F172A; }
  .sub { padding-bottom: 14px; text-align: center; font-size: 12px; color: #64748B; }
  .grid { display: grid; grid-template-columns: repeat(${cols}, ${cellW}px);
          gap: 16px 16px; padding: 0 28px 26px; justify-content: center; }
  .cell { margin: 0; border: 1px solid #E2E8F0; border-radius: 9px; overflow: hidden; background: #fff; }
  .cell img { display: block; width: ${cellW}px; height: ${cellH}px; object-fit: cover; object-position: top left; }
  figcaption { padding: 6px 9px 7px; }
  figcaption b { display: block; font-size: 12px; color: #0F172A; }
  figcaption span { display: block; margin-top: 2px; font-size: 9.5px; color: #64748B; line-height: 1.4; }
</style>
<div class="cap">${title}</div>
<div class="sub">${sub}</div>
<div class="grid">${cells}</div>`;
}

async function renderBoard(html, name, width) {
  const file = path.join(OUT, '_' + name + '.html');
  fs.writeFileSync(file, html, 'utf8');
  const t = await send('Target.createTarget', { url: 'about:blank' });
  const s = await send('Target.attachToTarget', { targetId: t.targetId, flatten: true });
  const c = (m, p) => send(m, p, s.sessionId);
  await c('Page.enable');
  await c('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 2, mobile: false });
  await c('Page.navigate', { url: 'file:///' + file.replace(/\\/g, '/') });
  await sleep(700);
  const probe = await c('Runtime.evaluate', { expression: 'Math.ceil(document.body.getBoundingClientRect().height)', returnByValue: true });
  const h = probe.result.value;
  await c('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: 2, mobile: false });
  await sleep(250);
  const { data } = await c('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  await send('Target.closeTarget', { targetId: t.targetId });
  console.log(name, width + ' x ' + h);
}

await renderBoard(boardHtml({
  title: '图 R-1  九个页面总览（晨雾绿主题，1440 px）',
  sub: '首页 / 症状 / 饮食 / 睡眠 / 慢病 / 药品 / 历史与趋势 / 设置 / 关于',
  cols: 3, cellW: 228, cellH: 158, width: 760,
  items: ROUTES.map((r) => ['web-' + r + '.png', LABEL[r][0], LABEL[r][1]]),
}), 'fig-r-1-web-screens', 760);

await renderBoard(boardHtml({
  title: '图 R-2  移动端四页（390 px）',
  sub: '底部 Tab + 中央快速记录键；触控目标 44 px，正文对比度 ≥4.5:1',
  cols: 4, cellW: 172, cellH: 372, width: 760,
  items: ['home', 'symptom', 'diet', 'sleep'].map((r) => ['mobile-' + r + '.png', LABEL[r][0], LABEL[r][1]]),
}), 'fig-r-2-mobile-screens', 760);

if (errors.length) {
  console.log('JS 异常 ' + errors.length + ' 条：');
  errors.slice(0, 5).forEach((e) => console.log('  ' + e.slice(0, 160)));
} else {
  console.log('无 JS 异常');
}

await send('Browser.close').catch(() => {});
edge.kill();

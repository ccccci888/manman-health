/*
 * 验收最新一批改动：
 *   1 数据确实落盘（localStorage 九个键 + 刷新后还在）
 *   2 药品用量/频次改为选择式标签
 *   3 设置页三个品种图标换成插画
 *   4 关于页没有课程作业字样
 *   5 睡眠页有卡皮巴拉睡觉插画
 *   6 饮食保存后右侧今日餐次同步
 *   7 饮食页有卡皮巴拉吃饭插画
 *
 * 用法：node tools/tests/probe-fixes.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9385;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-fixes-'));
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

const URL = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
await call('Page.navigate', { url: URL });
await sleep(1600);

/* 干净起点 */
await run(`localStorage.clear()`);
await call('Page.reload');
await sleep(1600);

/* ---------------- 1 数据保存到本地 ---------------- */
console.log('\n[1] 数据落盘');
check('默认已建九个键', await run(`Object.keys(localStorage).filter(function(k){return k.indexOf('chealth.')===0;}).length`), 9);
check('存储前缀是 chealth.', await run(`Object.keys(localStorage).every(function(k){return k.indexOf('chealth.')===0;})`), true);

/* ---------------- 2 药品表单结构化 ---------------- */
console.log('\n[2] 药品用量与频次');
await run(`location.hash = '#/medicine'`);
await sleep(500);
await run(`(function(){
  var btn = Array.prototype.filter.call(document.querySelectorAll('button'), function(b){ return b.textContent.trim() === '手动新增'; })[0];
  btn.click();
})()`);
await sleep(400);
check('弹窗已打开', await run(`!!document.querySelector('.modal')`), true);
check('数量输入存在', await run(`!!document.querySelector('.modal input[name="doseAmount"]')`), true);
check('单位是下拉框', await run(`(document.querySelector('.modal [name="doseUnit"]')||{}).tagName`), 'SELECT');
check('单位选项数', await run(`document.querySelectorAll('.modal [name="doseUnit"] option').length`), 14);
check('单位含 粒/包/mg', await run(`(function(){
  var t = Array.prototype.map.call(document.querySelectorAll('.modal [name="doseUnit"] option'), function(o){return o.value;});
  return ['粒','包','mg'].every(function(u){return t.indexOf(u)>-1;});
})()`), true);
check('次数输入存在', await run(`!!document.querySelector('.modal input[name="timesPerDay"]')`), true);
check('次数有加减按钮', await run(`document.querySelectorAll('.modal .stepper__btn').length`), 2);
check('时机标签三个', await run(`Array.prototype.map.call(document.querySelectorAll('.modal [data-timing]'), function(b){return b.textContent;})`), ['饭前', '随餐', '饭后']);
check('时机默认未选', await run(`document.querySelectorAll('.modal [data-timing][aria-pressed="true"]').length`), 0);

/* 填表：1 粒，每天 3 次，饭后 */
await run(`(function(){
  var m = document.querySelector('.modal');
  m.querySelector('[name="name"]').value = '奥美拉唑肠溶胶囊';
  m.querySelector('[name="name"]').dispatchEvent(new Event('input', { bubbles: true }));
  m.querySelector('[name="doseAmount"]').value = '1';
  m.querySelector('[name="doseAmount"]').dispatchEvent(new Event('input', { bubbles: true }));
  m.querySelector('[name="doseUnit"]').value = '粒';
  m.querySelector('[name="doseUnit"]').dispatchEvent(new Event('change', { bubbles: true }));
  m.querySelector('[name="timesPerDay"]').value = '3';
  m.querySelector('[name="timesPerDay"]').dispatchEvent(new Event('input', { bubbles: true }));
  m.querySelector('[data-timing="after"]').click();
})()`);
await sleep(200);
check('预览句正确', await run(`(document.querySelector('.modal .dose-preview')||{}).textContent`), '1 粒 / 次 · 每日 3 次，饭后');

/* 步进器 */
await run(`document.querySelectorAll('.modal .stepper__btn')[1].click()`);
check('加一后是 4 次', await run(`document.querySelector('.modal [name="timesPerDay"]').value`), '4');
await run(`document.querySelectorAll('.modal .stepper__btn')[0].click()`);
check('减一后回到 3 次', await run(`document.querySelector('.modal [name="timesPerDay"]').value`), '3');

await run(`(function(){
  var btn = Array.prototype.filter.call(document.querySelectorAll('.modal__actions button'), function(b){ return b.textContent.trim() === '保存'; })[0];
  btn.click();
})()`);
await sleep(500);

const saved = await run(`JSON.stringify(CHealth.controllers.medicine.list()[0])`);
const med = JSON.parse(saved);
check('药品已保存', med.name, '奥美拉唑肠溶胶囊');
check('结构化数量', med.doseAmount, '1');
check('结构化单位', med.doseUnit, '粒');
check('结构化次数', med.timesPerDay, '3');
check('结构化时机', med.timing, 'after');
check('展示文本 dosage', med.dosage, '1 粒 / 次');
check('展示文本 frequency', med.frequency, '每日 3 次，饭后');
check('卡片上用的是展示文本', await run(`document.querySelector('.medicine-card__dosage').textContent`), '1 粒 / 次');

/* 校验：数量为空要被拦下 */
await run(`(function(){
  var btn = Array.prototype.filter.call(document.querySelectorAll('button'), function(b){ return b.textContent.trim() === '手动新增'; })[0];
  btn.click();
})()`);
await sleep(350);
await run(`(function(){
  var m = document.querySelector('.modal');
  m.querySelector('[name="name"]').value = '测试药品';
  m.querySelector('[name="doseAmount"]').value = '';
  m.querySelector('[name="timesPerDay"]').value = '1';
  var btn = Array.prototype.filter.call(m.querySelectorAll('.modal__actions button'), function(b){ return b.textContent.trim() === '保存'; })[0];
  btn.click();
})()`);
await sleep(300);
check('空数量被拦下', await run(`(document.querySelector('.modal [data-error="doseAmount"]')||{}).textContent.length > 0`), true);
check('错误药品未入库', await run(`CHealth.controllers.medicine.list().length`), 1);
await run(`document.querySelector('.modal__close').click()`);
await sleep(250);

/* 旧数据兼容：自由文本仍然读得懂 */
check('旧用量解析', await run(`JSON.stringify(CHealth.entities.medicine.parseLegacyDosage('20mg / 次'))`), '{"amount":"20","unit":"mg"}');
check('旧用量解析（片）', await run(`JSON.stringify(CHealth.entities.medicine.parseLegacyDosage('1 片 / 次'))`), '{"amount":"1","unit":"片"}');
check('旧频次解析', await run(`JSON.stringify(CHealth.entities.medicine.parseLegacyFrequency('每日 3 次，餐后'))`), '{"times":"3","timing":"after"}');
check('旧频次解析（早餐前）', await run(`JSON.stringify(CHealth.entities.medicine.parseLegacyFrequency('每日 1 次，早餐前'))`), '{"times":"1","timing":"before"}');
check('解析不出来就返回 null', await run(`String(CHealth.entities.medicine.parseLegacyDosage('按需'))`), 'null');

/* ---------------- 3 设置页品种图标 ---------------- */
console.log('\n[3] 设置页品种图标');
await run(`location.hash = '#/settings'`);
await sleep(700);
check('五个品种按钮', await run(`document.querySelectorAll('.plant-picker__item').length`), 5);
check('三个品种用 img', await run(`(function(){
  var keys = ['pothos','mint','daisy'];
  return keys.every(function(k){
    var item = document.querySelector('.plant-picker__item[data-plant="' + k + '"]');
    return item && item.querySelector('img.plant-picker__img');
  });
})()`), true);
check('三张图路径正确', await run(`(function(){
  return ['pothos','mint','daisy'].map(function(k){
    var img = document.querySelector('.plant-picker__item[data-plant="' + k + '"] img');
    return img ? img.getAttribute('src') : '';
  });
})()`), ['assets/plants/pothos-icon.webp', 'assets/plants/mint-icon.webp', 'assets/plants/daisy-icon.webp']);
await sleep(600);
check('三张图都解码出像素', await run(`(function(){
  return ['pothos','mint','daisy'].every(function(k){
    var img = document.querySelector('.plant-picker__item[data-plant="' + k + '"] img');
    return img && img.naturalWidth > 0;
  });
})()`), true);
check('向日葵仍用插画', await run(`!!document.querySelector('.plant-picker__item[data-plant="sunflower"] img')`), true);

/* ---------------- 4 关于页去掉课程作业 ---------------- */
console.log('\n[4] 关于页');
await run(`location.hash = '#/about'`);
await sleep(600);
const aboutText = await run(`document.querySelector('[data-view="about"] .view__desc').textContent + ' ' + document.querySelector('[data-view="about"] [data-view-body]').textContent`);
check('不含「课程」', aboutText.indexOf('课程'), -1);
check('不含「作业」', aboutText.indexOf('作业'), -1);
check('不含「验收标准」', aboutText.indexOf('验收标准'), -1);
check('仍保留免责声明', await run(`document.body.textContent.indexOf('医疗免责声明') > -1`), true);

/* ---------------- 6 饮食保存后右侧同步 ---------------- */
console.log('\n[6] 饮食保存后右侧餐次');
await run(`location.hash = '#/diet'`);
await sleep(600);
check('饮食页有卡皮巴拉吃饭', await run(`(function(){
  var img = document.querySelector('[data-view="diet"] .record-aside__img');
  return img ? img.getAttribute('src') : 'no img';
})()`), 'assets/mascot/capybara-meal.webp');
await sleep(400);
check('吃饭插画已解码', await run(`(function(){
  var img = document.querySelector('[data-view="diet"] .record-aside__img');
  return img ? img.naturalWidth > 0 : false;
})()`), true);
check('初始无徽标', await run(`document.querySelectorAll('.meal-rhythm__count:not([hidden])').length`), 0);
check('初始摘要为「还没写」', await run(`document.querySelector('[data-summary-content]').textContent`), '还没写');

await run(`(function(){
  document.querySelector('[data-meal="breakfast"]').click();
  var c = document.querySelector('[name="content"]');
  c.value = '燕麦粥和鸡蛋';
  c.dispatchEvent(new Event('input', { bubbles: true }));
})()`);
await sleep(200);
check('填写时摘要跟着走', await run(`document.querySelector('[data-summary-content]').textContent`), '燕麦粥和鸡蛋');
check('填写时提示是「正在填写」', await run(`document.querySelector('[data-summary-mode]').textContent`), '正在填写这一餐');

await run(`document.querySelector('.record-form').querySelector('[type="submit"]').click()`);
await sleep(600);

check('保存后表单已清空', await run(`document.querySelector('[name="content"]').value`), '');
check('保存后右侧显示刚存的内容', await run(`document.querySelector('[data-summary-content]').textContent`), '燕麦粥和鸡蛋');
check('保存后提示变成最近一餐', await run(`document.querySelector('[data-summary-mode]').textContent.indexOf('最近') > -1`), true);
check('保存后餐次显示这一餐', await run(`document.querySelector('[data-summary-meal]').textContent`), '早餐');
check('早餐出现计数徽标', await run(`(function(){
  var b = document.querySelector('[data-rhythm="breakfast"] [data-count]');
  return b && !b.hidden ? b.textContent : 'no badge';
})()`), '1');
check('早餐高亮', await run(`document.querySelector('[data-rhythm="breakfast"]').classList.contains('is-active')`), true);
check('午餐未高亮', await run(`document.querySelector('[data-rhythm="lunch"]').classList.contains('is-active')`), false);
check('记录真的写进存储', await run(`CHealth.controllers.diet.listByDate(CHealth.utils.date.todayKey()).length`), 1);

/* 再记一条午餐，徽标应变成各自 1 */
await run(`(function(){
  document.querySelector('[data-meal="lunch"]').click();
  var c = document.querySelector('[name="content"]');
  c.value = '青菜面';
  c.dispatchEvent(new Event('input', { bubbles: true }));
  document.querySelector('.record-form').querySelector('[type="submit"]').click();
})()`);
await sleep(600);
check('午餐也有徽标', await run(`(function(){
  var b = document.querySelector('[data-rhythm="lunch"] [data-count]');
  return b && !b.hidden ? b.textContent : 'no badge';
})()`), '1');
check('两条记录都在', await run(`CHealth.controllers.diet.listByDate(CHealth.utils.date.todayKey()).length`), 2);
check('摘要显示最新一条', await run(`document.querySelector('[data-summary-content]').textContent`), '青菜面');

/* ---------------- 5 睡眠页插画 ---------------- */
console.log('\n[5] 睡眠页插画');
await run(`location.hash = '#/sleep'`);
await sleep(700);
check('睡眠页有卡皮巴拉睡觉', await run(`(function(){
  var img = document.querySelector('[data-view="sleep"] .record-aside__img');
  return img ? img.getAttribute('src') : 'no img';
})()`), 'assets/mascot/capybara-sleep.webp');
await sleep(500);
check('睡觉插画已解码', await run(`(function(){
  var img = document.querySelector('[data-view="sleep"] .record-aside__img');
  return img ? img.naturalWidth > 0 : false;
})()`), true);

/* ---------------- 1 刷新后仍在 ---------------- */
console.log('\n[1b] 刷新后数据还在');
await call('Page.reload');
await sleep(1800);
check('刷新后药品还在', await run(`CHealth.controllers.medicine.list().length`), 1);
check('刷新后饮食还在', await run(`CHealth.controllers.diet.listByDate(CHealth.utils.date.todayKey()).length`), 2);
check('刷新后药品结构没丢', await run(`JSON.stringify({a:CHealth.controllers.medicine.list()[0].doseAmount,u:CHealth.controllers.medicine.list()[0].doseUnit})`), '{"a":"1","u":"粒"}');
check('刷新后仍在本地存储', await run(`localStorage.getItem('chealth.medicines') ? 'yes' : 'no'`), 'yes');

console.log(`\n--- ${pass} 通过，${fails.length} 失败 ---`);
if (fails.length) console.log('失败项：' + fails.join(' / '));

ws.close();
edge.kill();
process.exit(fails.length ? 1 : 0);

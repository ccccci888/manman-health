/*
 * 验收「卡皮小医生」这一批改动：
 *   1 右下角浮动按钮存在，面板默认收起，点开有问候与四个快捷问句
 *   2 没填接口时状态是「本地回答」，回答只用当日记录里的数字
 *   3 意图分得开：睡眠、症状、花园、诊断边界各自答对
 *   4 确认远程数据范围后才启用，远程请求从新会话开始
 *   5 接口连不上时回落本地，并在气泡下留一行说明
 *   6 导出的备份里不含密钥；存储仍是九个键
 *
 * 用法：node tools/tests/probe-assistant.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './_browser.mjs';

const PORT = 9396;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-assistant-'));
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
  throw new Error('没有拿到 devtools 地址');
}

const ws = new WebSocket(await wsUrl());
await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
let id = 1;
const pending = new Map();
ws.onmessage = (event) => {
  const data = JSON.parse(event.data);
  if (!data.id || !pending.has(data.id)) return;
  const task = pending.get(data.id);
  pending.delete(data.id);
  if (data.error) task.reject(new Error(JSON.stringify(data.error)));
  else task.resolve(data.result);
};
function send(method, params = {}, sessionId) {
  return new Promise((resolve, reject) => {
    const next = id++;
    pending.set(next, { resolve, reject });
    ws.send(JSON.stringify({ id: next, method, params, sessionId }));
  });
}

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (method, params) => send(method, params, sessionId);
await call('Page.enable');
await call('Runtime.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });

async function run(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text + ' ' + JSON.stringify(result.exceptionDetails.exception));
  return result.result.value;
}

const URL_APP = 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/'));
await call('Page.navigate', { url: URL_APP });
await waitForApp(call);
await run(`localStorage.clear()`);
await call('Page.reload');
await waitForApp(call);
await sleep(700);

console.log('\n1 浮动按钮与开关');
check('浮动按钮在页面上', await run(`!!document.querySelector('.assistant-fab')`), true);
check('面板默认收起', await run(`document.querySelector('.assistant').hidden`), true);
check('按钮带展开状态', await run(`document.querySelector('.assistant-fab').getAttribute('aria-expanded')`), 'false');

await run(`document.querySelector('.assistant-fab').click()`);
await sleep(300);
check('点击后面板打开', await run(`!document.querySelector('.assistant').hidden`), true);
check('问候语不是空的', await run(`document.querySelector('.assistant__msg--bot .assistant__text').textContent.length > 8`), true);
check('四个快捷问句', await run(`document.querySelectorAll('.assistant__chip').length`), 4);
check('消息区是 aria-live', await run(`document.querySelector('.assistant__log').getAttribute('aria-live')`), 'polite');
check('默认显示本地回答', await run(`document.querySelector('.assistant__status').textContent`), '本地回答');

console.log('\n2 本地回答');
await run(`[...document.querySelectorAll('.assistant__chip')].find(function(b){return b.textContent==='今天怎么样';}).click()`);
await sleep(900);
check('快捷问句变成了用户气泡', await run(`document.querySelectorAll('.assistant__msg--user').length`), 1);
check('总览回答提到今天', await run(`/今天/.test([...document.querySelectorAll('.assistant__msg--bot .assistant__text')].pop().textContent)`), true);

async function ask(text) {
  const before = await run(`document.querySelectorAll('.assistant__msg--bot').length`);
  await run(`(function(){
    var input = document.querySelector('.assistant__input');
    input.value = ${JSON.stringify(text)};
    document.querySelector('.assistant__compose').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  })()`);
  for (let i = 0; i < 40; i += 1) {
    await sleep(200);
    const now = await run(`document.querySelectorAll('.assistant__msg--bot').length`);
    const typing = await run(`document.querySelectorAll('.assistant__typing').length`);
    if (now > before && !typing) break;
  }
  return run(`[...document.querySelectorAll('.assistant__msg--bot .assistant__text')].pop().textContent`);
}

const sleepAnswer = await ask('睡得够不够');
check('空库时说明还没记睡眠', /还没记睡眠/.test(sleepAnswer), true);
const allergyAnswer = await ask('我有点头晕，严重吗');
check('诊断边界：不替用户判断', /不能替你判断/.test(allergyAnswer), true);
check('诊断边界：给出就医提示', /医院|120/.test(allergyAnswer), true);
const gardenAnswer = await ask('花园该浇水吗');
check('花园回答点名品种', /向日葵|绿萝|多肉|薄荷|雏菊/.test(gardenAnswer), true);
const foodAnswer = await ask('今天吃了什么');
check('饮食意图落到饮食', /饮食|还没记/.test(foodAnswer), true);
check('跨日睡眠保存成功', await run(`(function(){
  var C = CHealth;
  var today = C.utils.date.todayKey();
  var yesterday = C.utils.date.addDays(today, -1);
  return C.controllers.sleep.create({ bedTime: yesterday + 'T17:00', wakeTime: today + 'T00:00', rating: 4 }).valid;
})()`), true);
check('快捷睡眠问句读到昨夜七小时', /昨晚睡了 7 小时/.test(await ask('睡得够不够')), true);
check('「昨晚睡得怎么样」走睡眠意图', /昨晚睡了 7 小时/.test(await ask('昨晚睡得怎么样')), true);
check('昨夜记录没有算入今日指数', await run(`CHealth.controllers.assistant.facts().index.dims.sleep`), 0);

console.log('\n3 接口配置');
await run(`(function(){
  window.__remote = [];
  window.fetch = function (url, options) {
    window.__remote.push({ url: url, redirect: options.redirect, body: JSON.parse(options.body) });
    if (window.__offline) return Promise.reject(new Error('测试接口失联'));
    return Promise.resolve({ ok: true, json: function () {
      return Promise.resolve({ choices: [{ message: { content: '模拟接口已返回回答' } }] });
    } });
  };
  CHealth.controllers.settings.save({ assistant: { baseUrl: 'https://old.example.invalid/v1', apiKey: 'legacy' } });
})()`);
await ask('仅在本地的旧问题');
check('旧接口配置未确认时不发请求', await run(`window.__remote.length`), 0);
await run(`document.querySelectorAll('.assistant__icon-btn')[0].click()`);
await sleep(200);
check('设置区展开', await run(`!document.querySelector('.assistant__config').hidden`), true);
await run(`(function(){
  document.querySelector('#assistant-base').value = 'http://example.invalid/v1';
  document.querySelector('#assistant-key').value = 'sk-test-local';
  document.querySelector('#assistant-model').value = 'demo-model';
})()`);
await run(`[...document.querySelectorAll('.assistant__config-actions button')].find(function(b){return b.textContent==='保存';}).click()`);
check('HTTP 接口未启用', await run(`!document.querySelector('.modal') && !CHealth.controllers.assistant.isRemote()`), true);
const saveConfig = `[...document.querySelectorAll('.assistant__config-actions button')].find(function(b){return b.textContent==='保存';}).click()`;
await run(`document.querySelector('#assistant-base').value = 'https://example.invalid/v1/'; ${saveConfig}`);
check('确认框写明去向、健康摘要和会话', await run(`(function(){var text=document.querySelector('.modal__desc').textContent; return /example\.invalid/.test(text) && /健康摘要/.test(text) && /会话/.test(text);})()`), true);
await run(`document.querySelector('.modal__actions button').click()`);
check('取消保持本地模式', await run(`!CHealth.controllers.assistant.isRemote()`), true);
await run(saveConfig);
await run(`[...document.querySelectorAll('.modal__actions button')].find(b=>b.textContent==='同意并开启').click()`);
await sleep(400);
check('状态切成已配置模型', await run(`document.querySelector('.assistant__status').textContent`), '已配置模型');
check('配置落进 settings', await run(`(JSON.parse(localStorage.getItem('chealth.settings')).assistant || {}).model`), 'demo-model');
check('存储仍是九个键', await run(`Object.keys(localStorage).filter(function(k){return k.indexOf('chealth.')===0;}).length`), 9);
check('开启后清空原本地会话', await run(`document.querySelectorAll('.assistant__msg--user').length`), 0);
check('远程成功回答', await ask('第一个远程问题'), '模拟接口已返回回答');
check('首个请求只有当前问题和摘要', await run(`window.__remote[0].body.messages.map(m=>m.role)`), ['system', 'user']);
check('远程摘要按昨夜取数', await run(`window.__remote[0].body.messages[0].content.includes('昨夜睡眠：420 分钟')`), true);
check('请求只去确认的地址且拒绝重定向', await run(`(function(){var req=window.__remote[0]; return [req.url,req.redirect];})()`), ['https://example.invalid/v1/chat/completions', 'error']);
await ask('第二个远程问题');
check('后续请求只带同一远程会话的消息', await run(`window.__remote[1].body.messages.slice(1).map(m=>m.content)`), ['第一个远程问题', '模拟接口已返回回答', '第二个远程问题']);

console.log('\n4 接口不通时回落');
await run(`window.__offline = true`);
const fallback = await ask('今天怎么样');
check('回落回答仍可用', fallback.length > 8, true);
check('留一行说明来源', await run(`!!document.querySelector('.assistant__note')`), true);

console.log('\n5 导出不含密钥');
await run(`(function(){
  window.__backup = null;
  var originalUrl = URL.createObjectURL;
  URL.createObjectURL = function (blob) {
    blob.text().then(function (text) { window.__backup = text; });
    return originalUrl.call(URL, blob);
  };
  /* 拦掉下载动作，避免 about:blob 链接把页面顶走 */
  HTMLAnchorElement.prototype.click = function () {};
  location.hash = '#/settings';
})()`);
await sleep(900);
await run(`[...document.querySelectorAll('[data-view="settings"] button')].find(function(b){return b.textContent.indexOf('导出') >= 0;}).click()`);
await sleep(700);
check('备份里没有密钥', await run(`window.__backup ? window.__backup.indexOf('sk-test-local') === -1 : 'no-backup'`), true);
check('备份排除整个接口配置', await run(`!('assistant' in JSON.parse(window.__backup).keys['chealth.settings'])`), true);

console.log('\n6 关闭与清理');
await run(`document.querySelector('.assistant-fab').click()`);
await sleep(300);
await run(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
await sleep(300);
check('Esc 收起面板', await run(`document.querySelector('.assistant').hidden`), true);

await run(`document.querySelector('.assistant-fab').click()`);
await sleep(200);
await run(`document.querySelectorAll('.assistant__icon-btn')[0].click()`);
await sleep(200);
await run(`[...document.querySelectorAll('.assistant__config-actions button')].find(function(b){return b.textContent==='清除';}).click()`);
await sleep(300);
check('清除后回到本地回答', await run(`document.querySelector('.assistant__status').textContent`), '本地回答');
check('设置里的密钥已空', await run(`(JSON.parse(localStorage.getItem('chealth.settings')).assistant || {}).apiKey`), '');

console.log('\n---');
console.log(`通过 ${pass} 项，失败 ${fails.length} 项`);
if (fails.length) console.log('失败项：' + fails.join('、'));

ws.close();
edge.kill();
process.exit(fails.length ? 1 : 0);

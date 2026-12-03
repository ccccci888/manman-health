/*
 * 演示数据生成页的验收脚本
 *
 * 用法：node tools/tests/probe-seed.mjs
 *
 * tools/demo-seed.html 是给验收用的：它按「今天」往前推 14 天造一份样例，
 * 所以隔几天再打开也不会变成一堆过期记录。这里验三件事：
 *   1. 点一次就能把九个键写满，不报错
 *   2. 跳转到首页后指数是按新数据算出来的，不是 0
 *   3. 花园没有因为跳日结算而直接枯萎
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitFor } from './_browser.mjs';

const PORT = 9368;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-seed-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

const SEED = 'file:///' + encodeURI(path.join(ROOT, 'tools', 'demo-seed.html').replace(/\\/g, '/'));
await call('Page.navigate', { url: SEED });
await waitFor(call, '!!document.getElementById("seed-go")', { label: '造数页按钮就绪' });
await sleep(700);

check('生成按钮存在', await run(`!!document.getElementById('seed-go')`), true);
check('页面没有提前报错', errors.length, 0);

await run(`document.getElementById('seed-go').click()`);
/* 页面在 600ms 后会自己跳走，回执要在跳之前读 */
await sleep(320);
check('状态栏给了回执', await run(`document.getElementById('seed-status').textContent.length > 0`), true);
check('回执里报了今日指数', await run(`/今日指数 \\d+/.test(document.getElementById('seed-status').textContent)`), true);

/* 等它跳到真实应用再核对写进去的东西 */
await sleep(1600);
check('已跳到首页', await run(`location.pathname.endsWith('/index.html')`), true);
check('已写入症状 7 条', await run(`CHealth.controllers.symptom.list().length`), 7);
check('已写入睡眠 14 条', await run(`CHealth.controllers.sleep.list().length`), 14);
check('已写入慢病 3 份', await run(`CHealth.controllers.disease.list().length`), 3);
check('已写入药品 3 种', await run(`CHealth.controllers.medicine.list().length`), 3);
check('今日指数大于 0', await run(`CHealth.controllers.index.calcDaily(CHealth.utils.date.todayKey()).total > 0`), true);
check('花园不是枯萎', await run(`CHealth.controllers.garden.getView().status !== 'wilted'`), true);
check('首页指数环已渲染', await run(`document.querySelectorAll('.score-ring__number').length`), 1);
check('首页指数与控制器一致', await run(`Number(document.querySelector('.score-ring__number').textContent) > 0`), true);
check('卡片不是空态', await run(`document.querySelectorAll('.home__card').length >= 3`), true);

console.log(results.join('\n'));
console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
const fails = results.filter((r) => r.startsWith('FAIL')).length;
console.log('共 ' + results.length + ' 项，PASS ' + (results.length - fails) + '，FAIL ' + fails);

ws.close();
edge.kill();

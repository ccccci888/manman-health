/*
 * 对线上发布地址截一张首页与设置页，用来核对部署后的真实效果
 *
 * 用法：TARGET_URL="https://xxx" node tools/tests/shot-online.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './_browser.mjs';

const PORT = 9381;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'screenshots', 'online');
const TARGET = process.env.TARGET_URL;
if (!TARGET) {
  console.error('缺少 TARGET_URL 环境变量');
  process.exit(1);
}
fs.mkdirSync(OUT, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-online-'));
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
  throw new Error('no devtools');
}
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1; const pending = new Map(); const errors = [];
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) {
    const p = pending.get(d.id); pending.delete(d.id);
    d.error ? p.reject(new Error(JSON.stringify(d.error))) : p.resolve(d.result);
  } else if (d.method === 'Runtime.exceptionThrown') {
    errors.push(d.params.exceptionDetails.text);
  }
};
function send(method, params = {}, sessionId) { const id = nextId += 1; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); }); }
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (m, p) => send(m, p, sessionId);
await call('Page.enable'); await call('Runtime.enable');
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text);
  return res.result.value;
}
async function shot(name) {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  console.log('截图', name);
}

await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url: TARGET });
await waitFor(call, 'document.readyState === "complete"', { label: '线上页面加载完成' });
await sleep(2800);

/* 等页面上所有图片真正解码完再断言，否则会读到 naturalWidth = 0 的假失败 */
await run(`(function () {
  var list = Array.prototype.slice.call(document.images);
  return Promise.all(list.map(function (img) {
    if (img.complete) return Promise.resolve();
    return new Promise(function (resolve) { img.onload = resolve; img.onerror = resolve; });
  }));
})()`);
await sleep(400);

console.log('标题        :', await run('document.title'));
console.log('构建标记    :', await run(`document.documentElement.getAttribute('data-build') || '（无，说明拿到的是旧 HTML）'`));
console.log('首页已渲染  :', await run(`!!document.querySelector('.home')`));
console.log('卡皮巴拉加载:', await run(`(function(){var i=document.querySelector('.home__mascot');return i? i.naturalWidth>0 : false})()`));
console.log('植物插画加载:', await run(`(function(){var i=document.querySelector('.garden-scene img');return i? i.naturalWidth>0 : false})()`));
console.log('毛玻璃生效  :', await run(`(function(){var s=getComputedStyle(document.querySelector('.home__card'));return s.backdropFilter!=='none' && s.backdropFilter.indexOf('blur')>=0})()`));

await shot('online-home');

await run(`location.hash = '#/settings'`);
await sleep(900);
console.log('设置页渲染  :', await run(`!!document.querySelector('.app-card')`));
await shot('online-settings');

/* 症状页：线上也要能取到新加的卡皮巴拉插画（dist 里漏了就会 404） */
await run(`(function () {
  if (CHealth.controllers.disease.listActive().length) return 'had';
  CHealth.controllers.disease.create({ name: '慢性胃炎' });
  return 'seeded';
})()`);
await run(`location.hash = '#/symptom'`);
await sleep(1200);
await run(`(function () {
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  if (!img || img.complete) return null;
  return new Promise(function (resolve) { img.onload = resolve; img.onerror = resolve; });
})()`);
console.log('症状页渲染  :', await run(`!!document.querySelector('[data-view="symptom"] .record-aside__art')`));
console.log('症状插画加载:', await run(`(function(){
  var img = document.querySelector('[data-view="symptom"] .record-aside__img');
  return img ? img.getAttribute('src') + ' → ' + (img.naturalWidth > 0) : 'no img';
})()`));
await shot('online-symptom');

await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await run(`location.hash = '#/home'`);
await sleep(900);
await shot('online-home-mobile');

console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');
ws.close(); edge.kill();

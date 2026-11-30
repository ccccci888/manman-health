/*
 * 截药品表单（桌面 + 移动），用于人工确认「用量 / 次数 / 时机」控件的观感。
 *
 * 用法：node tools/tests/shot-medicine.mjs
 * 产物：screenshots/report/medicine-form.png、screenshots/report/mobile-medicine-form.png
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9389;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const OUT = path.join(ROOT, 'screenshots', 'report');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-medshot-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
async function wsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try { const r = await fetch(`http://127.0.0.1:${PORT}/json/version`); const j = await r.json(); if (j.webSocketDebuggerUrl) return j.webSocketDebuggerUrl; } catch {}
    await sleep(250);
  }
  throw new Error('no devtools');
}
const ws = new WebSocket(await wsUrl());
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let nextId = 1; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.reject(new Error(JSON.stringify(d.error))) : p.resolve(d.result); } };
function send(method, params = {}, sessionId) { const id = (nextId += 1); return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); }); }
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (m, p) => send(m, p, sessionId);
await call('Page.enable'); await call('Runtime.enable');
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description || ''));
  return res.result.value;
}
async function shot(name) {
  const { data } = await call('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(data, 'base64'));
  console.log(name);
}

await call('Page.navigate', { url: 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/')) });
await sleep(1500);
await run(`localStorage.clear()`);
await call('Page.reload');
await sleep(1500);

async function openForm() {
  await run(`location.hash = '#/medicine'`);
  await sleep(500);
  await run(`(function(){
    var btn = Array.prototype.filter.call(document.querySelectorAll('button'), function(b){ return b.textContent.trim() === '手动新增'; })[0];
    btn.click();
  })()`);
  await sleep(400);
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
  await sleep(300);
}

await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false });
await openForm();
await shot('medicine-form');

/* 关掉弹窗，接着截移动端 */
await run(`document.querySelector('.modal__close').click()`);
await sleep(300);
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await sleep(500);
await openForm();
await shot('mobile-medicine-form');

console.log('无 JS 异常');
ws.close(); edge.kill();

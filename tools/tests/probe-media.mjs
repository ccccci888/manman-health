import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9364;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-media-'));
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
    errors.push(data.params.exceptionDetails.text);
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
  if (res.exceptionDetails) throw new Error(res.exceptionDetails.text + ' :: ' + (res.exceptionDetails.exception?.description || '') + ' :: ' + expression.slice(0, 160));
  return res.result.value;
}

await call('Page.navigate', { url: fileUrl });
await sleep(1200);
console.log('页面就绪：', await run('typeof window.CHealth'));

/* ---------- 图片压缩 ---------- */
const media = await run(`(function(){
  var C = CHealth;
  function makeFile(width, height, noise, type) {
    var canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    var ctx = canvas.getContext('2d');
    var gradient = ctx.createLinearGradient(0, 0, width, height);
    gradient.addColorStop(0, '#dfe8dd');
    gradient.addColorStop(1, '#8fa9b8');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, width, height);
    if (noise) {
      for (var i = 0; i < 4000; i += 1) {
        ctx.fillStyle = 'rgba(' + (i * 37 % 255) + ',' + (i * 91 % 255) + ',' + (i * 53 % 255) + ',0.85)';
        ctx.fillRect(i * 13 % width, i * 29 % height, 6, 6);
      }
    }
    var dataUrl = canvas.toDataURL(type || 'image/jpeg', 1.0);
    var bin = atob(dataUrl.split(',')[1]);
    var bytes = new Uint8Array(bin.length);
    for (var j = 0; j < bin.length; j += 1) bytes[j] = bin.charCodeAt(j);
    return new File([bytes], 'shot.' + (type === 'image/png' ? 'png' : 'jpg'), { type: type || 'image/jpeg' });
  }
  var cases = [
    { name: '1200×900 高熵 JPEG', file: makeFile(1200, 900, true) },
    { name: '2400×1600 平滑 JPEG', file: makeFile(2400, 1600, false) },
    { name: '1920×1080 高熵 PNG', file: makeFile(1920, 1080, true, 'image/png') }
  ];
  var out = [];
  var chain = Promise.resolve();
  cases.forEach(function (item) {
    chain = chain.then(function () {
      var t0 = performance.now();
      return C.controllers.medicine.compress(item.file).then(function (data) {
        out.push({
          name: item.name,
          srcKb: Math.round(item.file.size / 1024),
          outKb: Math.round(C.entities.medicine.imageBytes(data) / 1024),
          ms: Math.round(performance.now() - t0)
        });
      }).catch(function (err) {
        out.push({ name: item.name, srcKb: Math.round(item.file.size / 1024), error: err.message });
      });
    });
  });
  return chain.then(function () { return out; });
})()`);
media.forEach(function (m) {
  console.log(`图片 ${m.name}：原图 ${m.srcKb} KB → ${m.error ? '失败 ' + m.error : m.outKb + ' KB，耗时 ' + m.ms + ' ms'}`);
});

/* ---------- 超限写入回滚 ---------- */
const rollback = await run(`(function(){
  var C = CHealth;
  var K = C.storage.KEYS.SYMPTOM_LOGS;
  var before = JSON.stringify(C.storage.read(K));
  var fat = [];
  for (var i = 0; i < 60000; i += 1) fat.push({ id: 'x_' + i, diseaseId: 'd', severity: 3, description: '拉满容量的一次写入测试', recordedAt: '2026-10-01T10:00' });
  var ok = true, message = null;
  try { C.storage.write(K, fat); } catch (e) { ok = false; message = (C.storage.lastError() || e).message || String(e); }
  var after = JSON.stringify(C.storage.read(K));
  var u = C.storage.usage();
  return { writeOk: ok, keptOld: before === after, error: message, bytes: u.bytes, text: C.storage.formatBytes(u.bytes) };
})()`);
console.log(`超限写入（60000 条 / 约 ${(60000 * 125 / 1024 / 1024).toFixed(1)} MB）：写入成功 ${rollback.writeOk}，旧数据保持 ${rollback.keptOld}，占用 ${rollback.text}，原因 ${rollback.error}`);

/* ---------- 损坏 JSON 自愈 ---------- */
const heal = await run(`(function(){
  var C = CHealth;
  var K = C.storage.KEYS.DIET_LOGS;
  localStorage.setItem(K, '{ 这不是 JSON');
  var healed = C.storage.read(K);
  var recovered = C.storage.recoveredKeys();
  return { isArray: Array.isArray(healed), length: healed.length, recovered: recovered.indexOf(K) >= 0 };
})()`);
console.log(`损坏 JSON：读回数组 ${heal.isArray}，长度 ${heal.length}，已登记自愈 ${heal.recovered}`);

console.log('---');
console.log('JS 异常：', errors.length ? errors.join(' | ') : '无');

ws.close();
edge.kill();

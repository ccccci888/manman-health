/*
 * 把品牌标记渲染成 .ico，供桌面快捷方式用。
 * .ico 直接内嵌 PNG（Vista 起支持），省掉 BMP 那套调色板；
 * 只做 256×256 一档，Windows 会自动缩。
 *
 * 用法：node tools/build-icon.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './tests/_browser.mjs';

const PORT = 9400;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE = path.join(ROOT, 'assets/brand/brand-mark.webp');
const TARGET = path.join(ROOT, 'assets/brand/brand-mark.ico');
const SIZE = 256;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-icon-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`,
  '--no-first-run', '--disable-gpu', '--allow-file-access-from-files', 'about:blank'], { stdio: 'ignore' });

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
  data.error ? task.reject(new Error(JSON.stringify(data.error))) : task.resolve(data.result);
};
const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const next = id++;
  pending.set(next, { resolve, reject });
  ws.send(JSON.stringify({ id: next, method, params, sessionId }));
});

const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (method, params) => send(method, params, sessionId);
await call('Page.enable');
await call('Runtime.enable');

async function run(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

await call('Page.navigate', { url: 'file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/')) });
await waitForApp(call);

const src = 'file:///' + encodeURI(SOURCE.replace(/\\/g, '/'));
const dataUrl = await run(`(function(){
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement('canvas');
      canvas.width = ${SIZE};
      canvas.height = ${SIZE};
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFEFB';
      ctx.fillRect(0, 0, ${SIZE}, ${SIZE});
      ctx.drawImage(img, 0, 0, ${SIZE}, ${SIZE});
      resolve(canvas.toDataURL('image/png'));
    };
    img.onerror = function () { reject(new Error('读不到品牌标记')); };
    img.src = ${JSON.stringify(src)};
  });
})()`);

const png = Buffer.from(String(dataUrl).replace(/^data:image\/png;base64,/, ''), 'base64');

/* ICONDIR + 一条 ICONDIRENTRY + PNG 本体 */
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(1, 4);

const entry = Buffer.alloc(16);
entry.writeUInt8(0, 0);   /* 0 表示 256 */
entry.writeUInt8(0, 1);
entry.writeUInt8(0, 2);
entry.writeUInt8(0, 3);
entry.writeUInt16LE(1, 4);
entry.writeUInt16LE(32, 6);
entry.writeUInt32LE(png.length, 8);
entry.writeUInt32LE(22, 12);

fs.writeFileSync(TARGET, Buffer.concat([header, entry, png]));
console.log('已写出 ' + path.relative(ROOT, TARGET) + '  ' + Math.round(fs.statSync(TARGET).size / 1024) + ' KB');

ws.close();
edge.kill();

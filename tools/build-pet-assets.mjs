/*
 * 把 assets/mascot 的四张 WebP 转成桌宠用的 PNG。
 *
 * 桌宠窗口用分层窗口（per-pixel alpha）贴图，所以这里必须保留透明通道，
 * 而且要沿 alpha 包围盒裁紧：图里空出来的透明边会被算进窗口尺寸，
 * 让桌宠看着比实际大一圈，拖动和点击的手感都不对。
 *
 * 四张统一缩放到同一高度，底部对齐后人物大小才一致。
 *
 * 用法：node tools/build-pet-assets.mjs
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './tests/_browser.mjs';

const PORT = 9399;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'pet/assets');
const TARGET_H = 240;   // 成品高度。桌宠按 132 CSS px 显示，150% 屏即 198 物理像素，
                        // 留到 240 是为了两种缩放比下都是缩小取样，不会有放大糊边
const ALPHA_MIN = 8;    // 低于这个当作全透明，避免压缩噪点撑大包围盒

const NAMES = ['capybara-doctor', 'capybara-meal', 'capybara-sleep', 'capybara-symptom'];
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-pet-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(OUT, { recursive: true });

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

for (const name of NAMES) {
  const src = 'file:///' + encodeURI(path.join(ROOT, 'assets/mascot', name + '.webp').replace(/\\/g, '/'));
  const out = await run(`(function(){
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var probe = document.createElement('canvas');
        probe.width = img.width;
        probe.height = img.height;
        var pctx = probe.getContext('2d');
        pctx.drawImage(img, 0, 0);
        var data = pctx.getImageData(0, 0, img.width, img.height).data;
        var minX = img.width, minY = img.height, maxX = -1, maxY = -1;
        for (var y = 0; y < img.height; y += 1) {
          for (var x = 0; x < img.width; x += 1) {
            if (data[(y * img.width + x) * 4 + 3] > ${ALPHA_MIN}) {
              if (x < minX) minX = x;
              if (x > maxX) maxX = x;
              if (y < minY) minY = y;
              if (y > maxY) maxY = y;
            }
          }
        }
        if (maxX < 0) { reject(new Error('整张图都是透明的：' + ${JSON.stringify(name)})); return; }
        var bw = maxX - minX + 1;
        var bh = maxY - minY + 1;
        var scale = ${TARGET_H} / bh;
        var w = Math.max(1, Math.round(bw * scale));
        var h = ${TARGET_H};
        var canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        var ctx = canvas.getContext('2d');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, minX, minY, bw, bh, 0, 0, w, h);
        resolve({ url: canvas.toDataURL('image/png'), w: w, h: h, box: [minX, minY, bw, bh] });
      };
      img.onerror = function () { reject(new Error('读不到 ' + ${JSON.stringify(src)})); };
      img.src = ${JSON.stringify(src)};
    });
  })()`);
  const base64 = String(out.url).replace(/^data:image\/png;base64,/, '');
  const file = path.join(OUT, name + '.png');
  fs.writeFileSync(file, Buffer.from(base64, 'base64'));
  console.log(`${name}.png  ${out.w}x${out.h}  (原包围盒 ${out.box.join(',')})  ${Math.round(fs.statSync(file).size / 1024)} KB`);
}

ws.close();
edge.kill();
console.log('完成，输出目录 ' + path.relative(ROOT, OUT));

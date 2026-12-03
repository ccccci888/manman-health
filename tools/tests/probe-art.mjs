import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitForApp } from './_browser.mjs';

const PORT = 9379;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-dbg-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const edge = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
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
let nextId = 1; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.reject(new Error(JSON.stringify(d.error))) : p.resolve(d.result); } };
function send(method, params = {}, sessionId) { const id = nextId += 1; return new Promise((resolve, reject) => { pending.set(id, { resolve, reject }); ws.send(JSON.stringify({ id, method, params, sessionId })); }); }
const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
const call = (m, p) => send(m, p, sessionId);
await call('Page.enable'); await call('Runtime.enable');
async function run(expression) {
  const res = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (res.exceptionDetails) return 'ERR: ' + res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description || '');
  return res.result.value;
}
await call('Page.navigate', {
  url: process.env.TARGET_URL || ('file:///' + encodeURI(path.join(ROOT, 'index.html').replace(/\\/g, '/')))
});
await waitForApp(call);
await sleep(2500);

console.log('plantType 默认      :', await run(`CHealth.controllers.garden.getView().plantType`));
console.log('stage / condition   :', await run(`JSON.stringify({stage:CHealth.controllers.garden.getView().stage, condition:CHealth.controllers.garden.getView().condition})`));
console.log('artSrc 直调         :', await run(`CHealth.views.plant.describe('sunflower','seed','healthy')`));
console.log('scene 里 img 数     :', await run(`document.querySelectorAll('.garden-scene img').length`));
console.log('scene 里 svg 数     :', await run(`document.querySelectorAll('.garden-scene svg').length`));
console.log('img 的 src          :', await run(`(document.querySelector('.garden-scene img')||{}).src`));
console.log('img naturalWidth    :', await run(`(function(){var i=document.querySelector('.garden-scene img');return i?i.naturalWidth:'no img'})()`));
console.log('plantSprite 返回标签:', await run(`CHealth.views.plantSprite('sunflower','seed','healthy').tagName`));
console.log('plantSprite 的 src  :', await run(`CHealth.views.plantSprite('sunflower','seed','healthy').getAttribute('src')`));
console.log('artSrc 函数体存在   :', await run(`typeof CHealth.views.plantSprite`));

ws.close(); edge.kill();

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { EDGE, waitFor } from './_browser.mjs';

const PORT = 9335;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-test-'));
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
    errors.push(data.params.exceptionDetails.text + ' ' + (data.params.exceptionDetails.exception?.description || ''));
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

async function open(file) {
  await call('Page.navigate', { url: 'file:///' + encodeURI(path.join(ROOT, file).replace(/\\/g, '/')) });
  await waitFor(call, 'document.readyState === "complete" && document.body.children.length > 0', { label: '预览页加载完成' });
await sleep(800);
}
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

await open('tools/settings-preview.html');

check('初始主题', await run('document.documentElement.dataset.theme'), 'green');
check('主题卡选中数', await run('document.querySelectorAll(\'[data-theme-set][aria-pressed="true"]\').length'), 1);
await run('document.querySelector(\'[data-theme-set="blue"]\').click()');
check('切换到云朵蓝', await run('document.documentElement.dataset.theme'), 'blue');
check('摘要同步主题', await run('document.querySelector("[data-summary-theme]").textContent'), '云朵蓝');
check('主题卡唯一选中', await run('[...document.querySelectorAll(\'[data-theme-set]\')].filter(e=>e.getAttribute("aria-pressed")==="true").length'), 1);

await run('document.querySelector(\'[data-switch="motion"]\').click()');
check('减弱动效', await run('document.documentElement.dataset.motion'), 'reduced');
check('开关 aria-checked', await run('document.querySelector(\'[data-switch="motion"]\').getAttribute("aria-checked")'), 'true');
await run('document.querySelector(\'[data-switch="glass"]\').click()');
check('关闭毛玻璃', await run('document.documentElement.dataset.glass'), 'off');
check('毛玻璃降级生效', await run('getComputedStyle(document.querySelector(".settings-card")).backdropFilter'), 'none');

check('目标初始', await run('document.querySelector("[data-target-text]").textContent'), '7 小时 30 分');
await run('document.querySelector(\'[data-target-step="0.5"]\').click()');
check('加半小时', await run('document.querySelector("[data-target-text]").textContent'), '8 小时');
await run('document.querySelector(\'[data-target-step="-0.5"]\').click()');
await run('document.querySelector(\'[data-target-step="-0.5"]\').click()');
check('减一小时', await run('document.querySelector("[data-target-text]").textContent'), '7 小时');
check('快捷 chip 同步', await run('document.querySelector(\'[data-target-quick="7"]\').getAttribute("aria-pressed")'), 'true');
check('滑杆最小值边界', await run('(function(){var r=document.querySelector("[data-target-range]");r.value="0.5";r.dispatchEvent(new Event("input"));return document.querySelector("[data-target-text]").textContent})()'), '30 分钟');
check('下限按钮禁用', await run('document.querySelector(\'[data-target-step="-0.5"]\').disabled'), true);
await run('document.querySelector(\'[data-target-quick="8.5"]\').click()');
check('快捷 8.5', await run('document.querySelector("[data-target-text]").textContent'), '8 小时 30 分');

check('植物初始', await run('document.querySelector("[data-summary-plant]").textContent'), '绿萝');
await run('document.querySelector(\'[data-plant="mint"]\').click()');
check('换薄荷', await run('document.querySelector("[data-summary-plant]").textContent'), '薄荷');
check('植物单选', await run('[...document.querySelectorAll("[data-plant]")].filter(e=>e.getAttribute("aria-pressed")==="true").length'), 1);
check('当前品种文案', await run('document.querySelector("[data-plant-current]").textContent'), '当前：薄荷');

const storageBefore = await run('document.querySelector("[data-summary-storage]").textContent');
check('存储有数值', /\d/.test(storageBefore), true);
check('九个键列全', await run('document.querySelectorAll("[data-storage-keys] li").length'), 9);

await run('document.querySelector("[data-clear-open]").click()');
check('弹窗打开', await run('document.querySelector("[data-clear-modal]").hidden'), false);
check('确认按钮初始禁用', await run('document.querySelector("[data-clear-confirm]").disabled'), true);
await run('(function(){var i=document.querySelector("[data-clear-input]");i.value="删除";i.dispatchEvent(new Event("input"));})()');
check('输入删除后可用', await run('document.querySelector("[data-clear-confirm]").disabled'), false);
await run('document.querySelector("[data-clear-confirm]").click()');
await sleep(120);
check('弹窗关闭', await run('document.querySelector("[data-clear-modal]").hidden'), true);
check('清空后占用', await run('document.querySelector("[data-summary-storage]").textContent'), '0 B');
check('清空后占比', await run('document.querySelector("[data-storage-percent]").textContent'), '0.00%');
check('清空后计数', await run('document.querySelector("[data-storage-keys] li span").textContent'), '已移除 · 0 B');

/* 再次打开后按 Esc 关闭 */
await run('document.querySelector("[data-clear-open]").click()');
await sleep(80);
await call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
await sleep(120);
check('Esc 关闭弹窗', await run('document.querySelector("[data-clear-modal]").hidden'), true);

/* 移动端外壳：快速记录面板 */
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
await sleep(200);
await run('document.querySelector("[data-sheet-open]").click()');
check('移动面板打开', await run('document.querySelector("[data-sheet]").hidden'), false);
await run('document.querySelector("[data-sheet-close]").click()');
check('移动面板关闭', await run('document.querySelector("[data-sheet]").hidden'), true);

/* 关于页 */
await call('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
await open('tools/about-preview.html');
check('关于页默认主题', await run('document.documentElement.dataset.theme'), 'green');
await run('document.querySelector("[data-theme-toggle]").click()');
check('关于页换主题', await run('document.documentElement.dataset.theme'), 'blue');
check('免责声明条数', await run('document.querySelectorAll(".about-disclaimer__list li").length'), 5);
check('功能条目', await run('document.querySelectorAll(".about-feature").length'), 8);

console.log(results.join('\n'));
console.log('\nJS 异常：' + (errors.length ? errors.join(' | ') : '无'));
ws.close();
edge.kill();
await sleep(300);
try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}

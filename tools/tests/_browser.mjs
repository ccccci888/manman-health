/*
 * 定位本机可用的 Chromium 内核浏览器。
 *
 * 17 个验收脚本原本各自写死 Windows 的 Edge 路径，
 * 换到 macOS / Linux / CI 上第一行就 ENOENT。这里统一探测：
 *   1. 环境变量 EDGE_BIN（显式指定，CI 与自定义安装位置用这个）
 *   2. 各平台常见安装路径
 *   3. PATH 里的可执行名
 * 找不到时打印可操作的提示并退出，而不是甩一段 spawn 栈。
 *
 * 用法：
 *   import { EDGE, BROWSER_NAME } from './_browser.mjs';
 *   spawn(EDGE, ['--headless=new', ...]);
 */
import fs from 'node:fs';
import { execFileSync, spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';

const CANDIDATES = {
  win32: [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    `${process.env.LOCALAPPDATA || ''}/Microsoft/Edge/Application/msedge.exe`,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    `${process.env.LOCALAPPDATA || ''}/Google/Chrome/Application/chrome.exe`
  ],
  darwin: [
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    `${process.env.HOME || ''}/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge`,
    `${process.env.HOME || ''}/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`
  ],
  linux: [
    '/usr/bin/microsoft-edge',
    '/usr/bin/microsoft-edge-stable',
    '/usr/bin/google-chrome',
    '/usr/bin/google-chrome-stable',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ]
};

const isFile = (p) => {
  if (!p) return false;
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
};

function fromPath(names) {
  const query = process.platform === 'win32' ? 'where' : 'which';
  for (const name of names) {
    try {
      const out = execFileSync(query, [name], { stdio: ['ignore', 'pipe', 'ignore'] })
        .toString()
        .split(/\r?\n/)
        .map((s) => s.trim())
        .find(isFile);
      if (out) return out;
    } catch {
      /* 没装或不在 PATH，继续找下一个 */
    }
  }
  return null;
}

function resolve() {
  const explicit = process.env.EDGE_BIN || process.env.CHROME_BIN;
  if (explicit) {
    if (isFile(explicit)) return explicit;
    console.error(`EDGE_BIN 指向的文件不存在：${explicit}`);
    process.exit(1);
  }

  const local = (CANDIDATES[process.platform] || []).find(isFile);
  if (local) return local;

  const names = process.platform === 'win32'
    ? ['msedge.exe', 'chrome.exe']
    : ['microsoft-edge', 'google-chrome', 'chromium'];
  const onPath = fromPath(names);
  if (onPath) return onPath;

  console.error([
    '',
    '没有找到可用的 Chromium 内核浏览器（Edge / Chrome / Chromium 之一）。',
    '这些脚本靠 DevTools 协议驱动无头浏览器，必须先装一个。',
    '',
    '装好后重试；装在非默认位置时用环境变量指定：',
    '  Windows   set EDGE_BIN=C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '  macOS     export EDGE_BIN="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"',
    '  Linux     export EDGE_BIN=/usr/bin/google-chrome',
    ''
  ].join('\n'));
  process.exit(1);
}

export const EDGE = resolve();
export const BROWSER_NAME = /edge/i.test(EDGE)
  ? 'Edge'
  : /chrom/i.test(EDGE) && !/chrome/i.test(EDGE)
    ? 'Chromium'
    : 'Chrome';

/*
 * 导航后的就绪等待。
 *
 * 早先各脚本用 sleep(700~1600) 硬等，本机够用，但 CI 的 runner 上 Edge 冷启动
 * 加上新建 profile 的扫描，两秒还没把 47 个脚本跑完，于是求值时 CHealth 未定义。
 * 这里改成轮询，等不到就报超时，把「环境慢」和「页面确实坏了」区分开。
 */
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

/* 从浏览器自身的启动输出取临时端口，连接已打开的页面，避开首个 Page.navigate。 */
export async function withBrowserPage(url, test) {
  const temp = path.resolve(os.tmpdir());
  const profile = fs.mkdtempSync(path.join(temp, 'chealth-cdp-'));
  const edge = spawn(EDGE, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-gpu', url
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const pending = new Map();
  const errors = [];
  let socket;
  let nextId = 0;
  let port;
  let stderr = '';
  let failure;

  function disconnect(error) {
    failure ??= error;
    for (const [id, request] of pending) {
      clearTimeout(request.timer);
      request.reject(new Error(`${request.method}：${failure.message}`));
      pending.delete(id);
    }
  }

  edge.stderr.on('data', (chunk) => {
    stderr = (stderr + chunk.toString()).slice(-8192);
    port ??= stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/)?.[1];
  });
  edge.once('error', disconnect);
  const stopped = new Promise((resolve) => {
    edge.once('close', (code, signal) => {
      disconnect(new Error(`浏览器已退出（${signal ?? code}）`));
      resolve();
    });
  });

  try {
    let endpoint;
    const deadline = Date.now() + 25000;
    while (!endpoint && Date.now() < deadline) {
      if (failure) throw failure;
      if (port) {
        try {
          const response = await fetch(`http://127.0.0.1:${port}/json/list`, {
            signal: AbortSignal.timeout(750)
          });
          const pages = await response.json();
          endpoint = pages.find((page) => page.type === 'page' &&
            page.url.split('#', 1)[0] === url.split('#', 1)[0])?.webSocketDebuggerUrl;
        } catch {
          // DevTools 启动期间，端口可用和页面登记有先后。
        }
      }
      if (!endpoint) await sleepMs(150);
    }
    if (!endpoint) throw new Error(`等待浏览器测试页超时（端口：${port ?? '未就绪'}）`);

    socket = new WebSocket(endpoint);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('连接页面 DevTools 超时')), 5000);
      socket.addEventListener('open', () => { clearTimeout(timer); resolve(); }, { once: true });
      socket.addEventListener('error', () => {
        clearTimeout(timer);
        const error = new Error('页面 DevTools WebSocket 连接错误');
        disconnect(error);
        reject(error);
      }, { once: true });
      socket.addEventListener('close', () => {
        clearTimeout(timer);
        const error = new Error('页面 DevTools WebSocket 已关闭');
        disconnect(error);
        reject(error);
      }, { once: true });
    });

    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        clearTimeout(request.timer);
        if (message.error) request.reject(new Error(`${request.method}：${message.error.message}`));
        else request.resolve(message.result);
      } else if (message.method === 'Runtime.exceptionThrown') {
        const details = message.params.exceptionDetails;
        errors.push(details.exception?.description || details.text);
      } else if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') {
        errors.push(message.params.entry.text);
      }
    });

    function call(method, params = {}) {
      if (failure) return Promise.reject(failure);
      const id = ++nextId;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`DevTools 命令无响应：${method}（10 秒）`));
        }, 10000);
        pending.set(id, { method, timer, resolve, reject });
        try {
          socket.send(JSON.stringify({ id, method, params }));
        } catch (err) {
          disconnect(err);
        }
      });
    }

    return await test(call, errors);
  } finally {
    socket?.close();
    edge.kill();
    edge.stderr.destroy();
    await stopped;
    // 只清理本次 mkdtemp 创建的临时 profile。
    if (path.dirname(profile) === temp && !fs.lstatSync(profile, { throwIfNoEntry: false })?.isSymbolicLink()) {
      await fs.promises.rm(profile, { recursive: true, force: true, maxRetries: 4 }).catch(() => {});
    }
  }
}

export async function waitFor(call, expression, { timeoutMs = 20000, label = expression } = {}) {
  const deadline = Date.now() + timeoutMs;
  let last;
  while (Date.now() < deadline) {
    try {
      const res = await call('Runtime.evaluate', { expression, returnByValue: true });
      if (res && res.result && res.result.value) return true;
      last = res && res.result ? res.result.value : res;
    } catch (err) {
      last = err.message;
    }
    await sleepMs(150);
  }
  throw new Error(`等待超时（${timeoutMs}ms）：${label}，最后一次求值 = ${JSON.stringify(last)}`);
}

/* 等应用本体可用：CHealth 存在且控制器层已挂上（main.js 是最后一个脚本） */
export function waitForApp(call, opts = {}) {
  return waitFor(call, 'typeof CHealth !== "undefined" && !!CHealth.controllers', {
    label: 'CHealth 就绪',
    ...opts
  });
}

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
import { execFileSync } from 'node:child_process';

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

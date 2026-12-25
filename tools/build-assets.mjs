/*
 * 把 plantsfigures/ 里的原始素材处理成网页可用的小图
 *
 * 用法：node tools/build-assets.mjs            # 处理全部
 *       node tools/build-assets.mjs brand      # 只处理文件名或产物路径含该关键字的条目
 *
 * 原图是 AI 生成的 2048px PNG、每张 1.5–3.9MB、白底、右下角带「豆包AI生成」水印，
 * 直接放进页面会有三个问题：体积大、白底在奶油色画布上是一块白斑、带水印。
 *
 * 这里做四步，全部在浏览器 canvas 里完成，不需要装任何 Python/Node 图像库：
 *   1. 按裁切线把水印排除在画布之外（不涂改任何原始像素，见 WM_CROP_Y）
 *   2. 从四条边做洪水填充，把与背景色相近的连通区域转成透明。
 *      用「连通」而不是「全局白色键控」是关键：花盆、花瓣里的白被深色描边包住，
 *      与图边不连通，因此不会被误删。
 *   3. 按 alpha 裁出内容包围盒，留 3% 边距
 *   4. 等比缩放到目标边长，导出 WebP（带 alpha，同样内容约为 PNG 的 1/6）
 *
 * 产物：
 *   assets/mascot/capybara-{doctor,symptom,meal,sleep}.webp
 *   assets/plants/{sunflower,succulent,pothos,mint,daisy}-{seed,sprout,bud,bloom,sick,wilted}.webp
 *   assets/plants/{pothos,mint,daisy}-icon.webp   # 设置页品种选择器图标
 *   assets/brand/brand-mark.webp        # 侧栏与关于页的品牌标记
 *
 * 口渴（thirsty）不单独出图：沿用当前阶段图，由 CSS 降饱和表现，见 plant-scene.js。
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import os from 'node:os';
import { fileURLToPath } from 'node:url';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 9375;
const DEBUG_PORT = 9376;

/*
 * 水印裁切线：源图 2048×2048，「豆包AI生成」固定在 y ∈ [0.946, 0.979] 的右下角。
 * 实测 20 张素材的主体底边最高到 0.918（卡皮巴拉医生，椅子下沿），
 * 取 0.94 作裁切线，下留 2.2% 给主体、上留 0.6% 给水印，两头都不贴边。
 * 输出包围盒的下沿被压在这条线上，水印因此从不进画布——
 * 相比「用背景色把水印矩形填掉」，这个做法不改动任何原始像素：水印是被排除在画布外，
 * 而不是被一块颜色盖住。两者的产物尺寸一致（水印本就在内容包围盒之外），差别在过程可审计。
 * 若某张图主体真的越线，脚本会打印告警像素数而不是静默切掉。
 */
const WM_CROP_Y = 0.94;
/* 水印右边界约在 0.823，取 0.79 作为「这侧只可能是水印」的判定线 */
const WM_GUARD_X = 0.79;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-assets-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* 文件名里带中文与空格，全部走 encodeURI 交给浏览器取 */
const JOBS = [
  { src: '卡皮巴拉医生卡通形象设计 (4).png', out: 'assets/mascot/capybara-doctor.webp', size: 760 },
  { src: '向日葵发芽.png', out: 'assets/plants/sunflower-seed.webp', size: 560 },
  { src: '向日葵生长.png', out: 'assets/plants/sunflower-sprout.webp', size: 560 },
  { src: '向日葵花苞.png', out: 'assets/plants/sunflower-bud.webp', size: 560 },
  { src: '向日葵开花.png', out: 'assets/plants/sunflower-bloom.webp', size: 560 },
  { src: '向日葵生病.png', out: 'assets/plants/sunflower-sick.webp', size: 560 },
  { src: '向日葵枯萎.png', out: 'assets/plants/sunflower-wilted.webp', size: 560 },
  { src: '多肉发芽.png', out: 'assets/plants/succulent-seed.webp', size: 560 },
  { src: '多肉生长.png', out: 'assets/plants/succulent-sprout.webp', size: 560 },
  { src: '多肉第三阶段.png', out: 'assets/plants/succulent-bud.webp', size: 560 },
  { src: '多肉完成态.png', out: 'assets/plants/succulent-bloom.webp', size: 560 },
  { src: '多肉生病.png', out: 'assets/plants/succulent-sick.webp', size: 560 },
  { src: '多肉枯萎.png', out: 'assets/plants/succulent-wilted.webp', size: 560 },

  /* 绿萝与薄荷：已补齐六形态手绘图，与向日葵/多肉一样进花园（成熟态复用同图的 .png） */
  { src: '绿萝发芽.png', out: 'assets/plants/pothos-seed.webp', size: 560 },
  { src: '绿萝生长.png', out: 'assets/plants/pothos-sprout.webp', size: 560 },
  { src: '绿萝第三阶段.png', out: 'assets/plants/pothos-bud.webp', size: 560 },
  { src: '绿萝成熟.png', out: 'assets/plants/pothos-bloom.webp', size: 560 },
  { src: '绿萝生病.png', out: 'assets/plants/pothos-sick.webp', size: 560 },
  { src: '绿萝枯萎.png', out: 'assets/plants/pothos-wilted.webp', size: 560 },
  { src: '薄荷发芽.png', out: 'assets/plants/mint-seed.webp', size: 560 },
  { src: '薄荷生长.png', out: 'assets/plants/mint-sprout.webp', size: 560 },
  { src: '薄荷第三阶段.png', out: 'assets/plants/mint-bud.webp', size: 560 },
  { src: '薄荷.png', out: 'assets/plants/mint-bloom.webp', size: 560 },
  { src: '薄荷生病.png', out: 'assets/plants/mint-sick.webp', size: 560 },
  { src: '薄荷枯萎.png', out: 'assets/plants/mint-wilted.webp', size: 560 },

  /* 雏菊：已补齐六形态（最终形态为三朵盛开 = bloom，开花为单朵初开 = bud） */
  { src: '雏菊发芽.png', out: 'assets/plants/daisy-seed.webp', size: 560 },
  { src: '雏菊生长.png', out: 'assets/plants/daisy-sprout.webp', size: 560 },
  { src: '雏菊开花.png', out: 'assets/plants/daisy-bud.webp', size: 560 },
  { src: '雏菊最终形态.png', out: 'assets/plants/daisy-bloom.webp', size: 560 },
  { src: '雏菊生病.png', out: 'assets/plants/daisy-sick.webp', size: 560 },
  { src: '雏菊枯萎.png', out: 'assets/plants/daisy-wilted.webp', size: 560 },

  /* 三个品种的选择器图标：绿萝/薄荷/雏菊的成熟态图各自同时供花园 bloom 用 */
  { src: '绿萝.png', out: 'assets/plants/pothos-icon.webp', size: 400 },
  { src: '薄荷.png', out: 'assets/plants/mint-icon.webp', size: 400 },
  { src: '雏菊开花.png', out: 'assets/plants/daisy-icon.webp', size: 400 },

  /* 场景陪伴形象：症状、饮食与睡眠页的侧栏插画 */
  { src: '卡皮巴拉记录症状.png', out: 'assets/mascot/capybara-symptom.webp', size: 640 },
  { src: '卡皮巴拉吃饭.png', out: 'assets/mascot/capybara-meal.webp', size: 640 },
  { src: '卡皮巴拉睡觉.png', out: 'assets/mascot/capybara-sleep.webp', size: 640 },

  /*
   * 品牌标记：头顶橘子的卡皮巴拉。原图是竖构图（橘子在上、身体在下），
   * 整只缩进 32px 圆形后脸只剩十几像素，认不出是什么。
   * 所以给一个正方形裁切框，只取「橘子 + 整张脸」，左右各留 5% 余量，
   * 圆形容器裁角时切不到主体。
   */
  { src: '慢慢健康logo.jpg', out: 'assets/brand/brand-mark.webp', size: 256, crop: [0.21, 0.11, 0.79, 0.69] }
];

/* ---- 同源静态服务：canvas 读 file:// 图片会被 CORS 污染，走 http 才能 getImageData ---- */
const server = http.createServer((req, res) => {
  const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!file.startsWith(ROOT) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const edge = spawn(
  EDGE,
  ['--headless=new', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`,
   '--no-first-run', '--no-default-browser-check', '--disable-gpu', 'about:blank'],
  { stdio: 'ignore' }
);

async function wsUrl() {
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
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
ws.onmessage = (msg) => {
  const data = JSON.parse(msg.data);
  if (data.id && pending.has(data.id)) {
    const { resolve, reject } = pending.get(data.id);
    pending.delete(data.id);
    if (data.error) reject(new Error(JSON.stringify(data.error)));
    else resolve(data.result);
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
/* 空白页即可，但 origin 必须与图片一致 */
await call('Page.navigate', { url: `http://127.0.0.1:${PORT}/plantsfigures/` });
await sleep(700);

async function run(expression) {
  const res = await call('Runtime.evaluate', {
    expression, returnByValue: true, awaitPromise: true, timeout: 120000
  });
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.text + ' ' + (res.exceptionDetails.exception?.description || ''));
  }
  return res.result.value;
}

/* 处理函数注入一次，之后逐张调用 */
await run(`window.__process = function (url, maxSide, crop) {
  return new Promise(function (resolve, reject) {
    var img = new Image();
    img.onload = function () {
      try {
        var W = img.naturalWidth, H = img.naturalHeight;
        var canvas = document.createElement('canvas');
        canvas.width = W; canvas.height = H;
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        var data = ctx.getImageData(0, 0, W, H);
        var px = data.data;

        /* 背景色：取上边缘一条带的中位亮度色，避开可能的主体 */
        function at(x, y) { var i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; }
        var samples = [];
        for (var sx = 0; sx < W; sx += Math.max(1, Math.floor(W / 60))) {
          samples.push(at(sx, 0)); samples.push(at(sx, H - 1));
        }
        for (var sy = 0; sy < H; sy += Math.max(1, Math.floor(H / 60))) {
          samples.push(at(0, sy)); samples.push(at(W - 1, sy));
        }
        samples.sort(function (a, b) { return (a[0] + a[1] + a[2]) - (b[0] + b[1] + b[2]); });
        var bg = samples[Math.floor(samples.length / 2)];

        /* 1. 水印：只画一条裁切线，不覆盖像素。输出包围盒下沿压在线上，水印永不进画布 */
        var wmLine = Math.floor(H * ${WM_CROP_Y});
        var guardX = Math.floor(W * ${WM_GUARD_X});

        /* 2. 洪水填充去背：只从四条边出发，容差内与背景色相近的连通像素转透明 */
        var TOL = 34;
        function closeToBg(i) {
          return Math.abs(px[i] - bg[0]) <= TOL &&
                 Math.abs(px[i + 1] - bg[1]) <= TOL &&
                 Math.abs(px[i + 2] - bg[2]) <= TOL;
        }
        var seen = new Uint8Array(W * H);
        var stack = [];
        function push(x, y) {
          if (x < 0 || y < 0 || x >= W || y >= H) return;
          var p = y * W + x;
          if (seen[p]) return;
          if (!closeToBg(p * 4)) return;
          seen[p] = 1;
          stack.push(p);
        }
        for (var x = 0; x < W; x += 1) { push(x, 0); push(x, H - 1); }
        for (var y = 0; y < H; y += 1) { push(0, y); push(W - 1, y); }
        while (stack.length) {
          var p = stack.pop();
          px[p * 4 + 3] = 0;
          var pxX = p % W, pxY = (p - pxX) / W;
          push(pxX + 1, pxY); push(pxX - 1, pxY);
          push(pxX, pxY + 1); push(pxX, pxY - 1);
        }

        /* 边缘抗锯齿残留的白边：把贴着透明区、且仍接近背景色的像素再吃掉两轮 */
        for (var round = 0; round < 2; round += 1) {
          var kill = [];
          for (var yy = 1; yy < H - 1; yy += 1) {
            for (var xx = 1; xx < W - 1; xx += 1) {
              var q = yy * W + xx;
              if (px[q * 4 + 3] === 0) continue;
              if (!closeToBg(q * 4)) continue;
              if (px[(q - 1) * 4 + 3] === 0 || px[(q + 1) * 4 + 3] === 0 ||
                  px[(q - W) * 4 + 3] === 0 || px[(q + W) * 4 + 3] === 0) {
                kill.push(q);
              }
            }
          }
          for (var k = 0; k < kill.length; k += 1) px[kill[k] * 4 + 3] = 0;
          if (!kill.length) break;
        }

        /* 3. 内容包围盒：只扫到裁切线，线下区域不参与构图 */
        var minX = W, minY = H, maxX = -1, maxY = -1;
        for (var y2 = 0; y2 < wmLine; y2 += 1) {
          for (var x2 = 0; x2 < W; x2 += 1) {
            if (px[(y2 * W + x2) * 4 + 3] > 10) {
              if (x2 < minX) minX = x2;
              if (x2 > maxX) maxX = x2;
              if (y2 < minY) minY = y2;
              if (y2 > maxY) maxY = y2;
            }
          }
        }
        if (maxX < 0) { reject(new Error('整图都被当成背景了')); return; }

        /* 裁切线是否误伤主体：只看左侧安全区，右侧那块本来就是水印 */
        var clipped = 0;
        for (var y3 = wmLine; y3 < H; y3 += 1) {
          for (var x3 = 0; x3 < guardX; x3 += 1) {
            if (px[(y3 * W + x3) * 4 + 3] > 10) clipped += 1;
          }
        }

        if (crop) {
          /* 给定裁切框时按比例取，不再自动留边——框本身就是构图的一部分 */
          minX = Math.max(0, Math.round(W * crop[0]));
          minY = Math.max(0, Math.round(H * crop[1]));
          maxX = Math.min(W - 1, Math.round(W * crop[2]) - 1);
          maxY = Math.min(wmLine - 1, Math.round(H * crop[3]) - 1);
        } else {
          var padX = Math.round((maxX - minX) * 0.03), padY = Math.round((maxY - minY) * 0.03);
          minX = Math.max(0, minX - padX); minY = Math.max(0, minY - padY);
          maxX = Math.min(W - 1, maxX + padX); maxY = Math.min(wmLine - 1, maxY + padY);
        }
        var cw = maxX - minX + 1, ch = maxY - minY + 1;

        /* 4. 缩放导出 */
        var scale = Math.min(1, maxSide / Math.max(cw, ch));
        var out = document.createElement('canvas');
        out.width = Math.round(cw * scale);
        out.height = Math.round(ch * scale);
        var octx = out.getContext('2d');
        octx.imageSmoothingQuality = 'high';
        var tmp = document.createElement('canvas');
        tmp.width = W; tmp.height = H;
        tmp.getContext('2d').putImageData(data, 0, 0);
        octx.drawImage(tmp, minX, minY, cw, ch, 0, 0, out.width, out.height);
        resolve({
          dataUrl: out.toDataURL('image/webp', 0.88),
          source: [W, H],
          bg: bg,
          box: [cw, ch],
          out: [out.width, out.height],
          clipped: clipped
        });
      } catch (err) { reject(err); }
    };
    img.onerror = function () { reject(new Error('图片加载失败 ' + url)); };
    img.src = url;
  });
}; true`);

/* 关键字过滤：改一张图不必把 20 张都重跑一遍 */
const keywords = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const SELECTED = keywords.length
  ? JOBS.filter((job) => keywords.some((k) => job.src.includes(k) || job.out.includes(k)))
  : JOBS;
if (!SELECTED.length) {
  console.log('没有匹配的素材，关键字：' + keywords.join(' '));
  ws.close(); edge.kill(); server.close();
  process.exit(1);
}

const report = [];
for (const job of SELECTED) {
  const url = `http://127.0.0.1:${PORT}/plantsfigures/${encodeURIComponent(job.src)}`;
  const cropArg = job.crop ? JSON.stringify(job.crop) : 'null';
  const result = await run(`window.__process(${JSON.stringify(url)}, ${job.size}, ${cropArg})`);
  const buffer = Buffer.from(result.dataUrl.split(',')[1], 'base64');
  const target = path.join(ROOT, job.out);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, buffer);
  const line = `${job.out.padEnd(44)} ${result.source.join('x')} → ${result.out.join('x')}  ${(buffer.length / 1024).toFixed(1)} KB  bg=rgb(${result.bg.join(',')})`;
  report.push(line);
  console.log(line);
  if (result.clipped > 0) {
    console.log(`   注意：裁切线（y=${WM_CROP_Y}）下方仍有 ${result.clipped} px 主体像素，请复核该图构图`);
  }
}

const total = JOBS.reduce((sum, job) => sum + fs.statSync(path.join(ROOT, job.out)).size, 0);
console.log('---');
console.log(`本次 ${SELECTED.length} 张；assets 全量 ${JOBS.length} 张，合计 ${(total / 1024).toFixed(0)} KB（原素材约 35 MB）`);

ws.close();
edge.kill();
server.close();

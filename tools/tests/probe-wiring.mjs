/*
 * 守卫 index.html 的登记表。
 *
 * 这个项目没有构建步骤，47 个脚本与 13 份样式全靠 index.html 手工登记。
 * 漏登记的表现是「样式或脚本整段不生效，且控制台不报错」，人工检查很难发现。
 * 这里做五件事：
 *   1 每个 js 文件都被引用，且只引用一次
 *   2 每条引用都能落到真实文件
 *   3 脚本顺序符合分层：config → utils → entities → valueObjects → data
 *     → storage → controllers → views → router → main
 *   4 每份 css 都被引用，tokens.css 排在最前
 *   5 引用一律是相对路径，且带 ?v= 版本戳（bump-version 的守卫）
 *
 * 不需要浏览器，任何平台都能跑：
 *   node tools/tests/probe-wiring.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' → ' + detail : ''}`);
}

const stripQuery = (u) => u.split('?')[0];

const scriptRefs = [...html.matchAll(/<script[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]);
const cssRefs = [...html.matchAll(/<link[^>]*\shref="([^"]+)"[^>]*>/g)]
  .map((m) => m[1])
  .filter((h) => stripQuery(h).endsWith('.css'));

const listFiles = (dir) => {
  const out = [];
  const walk = (d) => {
    for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else out.push(path.relative(ROOT, full).replace(/\\/g, '/'));
    }
  };
  walk(path.join(ROOT, dir));
  return out.sort();
};

const jsFiles = listFiles('js');
const cssFiles = listFiles('css');
const jsTargets = scriptRefs.map(stripQuery);

/* 1 登记完整：文件都在，且没有重复引用 */
const unreferenced = jsFiles.filter((f) => !jsTargets.includes(f));
check('js 文件全部登记', unreferenced.length === 0, unreferenced.length ? '漏登 ' + unreferenced.join(', ') : `${jsFiles.length} 个`);

const dupes = jsTargets.filter((t, i) => jsTargets.indexOf(t) !== i);
check('js 无重复引用', dupes.length === 0, dupes.length ? [...new Set(dupes)].join(', ') : '47 条');

/* 2 引用有效：每条都指向真实文件 */
const missing = jsTargets.filter((t) => !fs.existsSync(path.join(ROOT, t)));
check('js 引用均可解析', missing.length === 0, missing.length ? '找不到 ' + missing.join(', ') : '0 条失效');

const missingCss = cssRefs.map(stripQuery).filter((t) => !fs.existsSync(path.join(ROOT, t)));
check('css 引用均可解析', missingCss.length === 0, missingCss.length ? '找不到 ' + missingCss.join(', ') : `${cssRefs.length} 份`);

const cssUnref = cssFiles.filter((f) => !cssRefs.map(stripQuery).includes(f));
check('css 全部登记', cssUnref.length === 0, cssUnref.length ? '漏登 ' + cssUnref.join(', ') : `${cssFiles.length} 份`);

/* 3 分层顺序
 *
 * 检查两件事：同一层的文件必须连续（不能有人把新文件追加到末尾乱插），
 * 层与层之间必须有固定先后。
 *
 * 这里的层序是 index.html 的实际写法，不是设计文档 9.x 的抽象列表：
 * storage 排在实体之前（C02 加载期只读 C.constants，实体对它的引用都在调用期），
 * data 排在控制器之后（medicine-library 同样只被调用期使用）。
 * 两处都不构成加载期依赖，若日后按文档顺序重排 index.html，
 * 把 PHASES 一起改掉即可。
 */
const PHASES = ['config', 'utils', 'storage', 'entities', 'valueObjects', 'controllers', 'data', 'views', 'router'];
const phaseOf = (p) => {
  const m = /^js\/([^/]+)\//.exec(p);
  if (!m) return p === 'js/main.js' ? PHASES.length : null;
  return PHASES.indexOf(m[1]);
};

const orderIssues = [];
let seenPhase = -1;
const closedPhases = new Set();
for (const p of jsTargets) {
  const phase = phaseOf(p);
  if (phase === null || phase === -1) {
    orderIssues.push(`未知所属层：${p}`);
    continue;
  }
  if (phase < seenPhase) orderIssues.push(`${p} 出现在 ${PHASES[phase]} 层之前，但该层已结束`);
  else if (phase > seenPhase) {
    if (seenPhase >= 0) closedPhases.add(seenPhase);
    seenPhase = phase;
  }
  if (closedPhases.has(phase)) orderIssues.push(`${p} 与同层的其他文件不相邻`);
}
check('脚本按层成组且顺序正确', orderIssues.length === 0, orderIssues.slice(0, 3).join('；') || `main.js 收尾：${jsTargets[jsTargets.length - 1] === 'js/main.js'}`);

/* 4 样式顺序：tokens 必须最先，app.css 必须最后 */
const cssOrder = cssRefs.map(stripQuery);
check('tokens.css 最先加载', cssOrder[0] === 'css/tokens.css', cssOrder[0]);
check('app.css 最后加载', cssOrder[cssOrder.length - 1] === 'css/app.css', cssOrder[cssOrder.length - 1]);

/* 5 路径与版本戳 */
const absolute = [...scriptRefs, ...cssRefs].filter((u) => /^(\/|[a-z]+:)/i.test(u));
check('引用均为相对路径', absolute.length === 0, absolute.join(', ') || '0 条绝对路径');

const noStamp = [...scriptRefs, ...cssRefs].filter((u) => !/[?&]v=/.test(u));
check('引用均带版本戳', noStamp.length === 0, noStamp.length ? '缺 ?v= 的 ' + noStamp.length + ' 条，先跑 tools/bump-version.py' : `${scriptRefs.length + cssRefs.length} 条`);

const fail = results.filter((r) => !r.ok).length;
console.log(`\n共 ${results.length} 项，PASS ${results.length - fail}，FAIL ${fail}`);
process.exit(fail ? 1 : 0);

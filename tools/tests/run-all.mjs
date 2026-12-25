/*
 * 顺序跑一遍验收脚本，输出一张总账。
 *
 * 脚本散在 README 与 06-acceptance 两处，且只有 3 个会返回非零退出码，
 * 其余都以 process.exit(0) 收尾，光看退出码会把失败当成功。这里统一判定：
 *   退出码非零                          → 失败
 *   输出含「FAIL 数：N」「FAIL N」「FAIL 合计 N 项」且 N > 0 → 失败
 *   输出含行首 FAIL                      → 失败
 *   其余                                → 通过
 *
 * 用法：
 *   node tools/tests/run-all.mjs              断言脚本（默认清单）
 *   node tools/tests/run-all.mjs --all        连出图脚本一起跑
 *   node tools/tests/run-all.mjs --only a,b   只跑指定脚本（不带 .mjs）
 *   node tools/tests/run-all.mjs --list       只看清单
 *   node tools/tests/run-all.mjs --quiet      不打印脚本明细，只出总账
 *
 * 退出码：全部通过为 0，否则为 1。
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');

/* 默认清单：全是不需要外部参数、可无人值守跑完的脚本，快的在前、慢的在后 */
const ASSERT = [
  'probe-wiring',
  'probe-value-objects',
  'probe-import',
  'probe-quota-ui',
  'probe-art',
  'test-settings',
  'test-views2',
  'probe-fixes',
  'probe-symptom',
  'probe-sleep-limit',
  'probe-media',
  'probe-seed',
  'test-garden',
  'probe-plant-gallery',
  'probe-assistant',
  'probe-nfr',
  'test-matrix'
];

/* 出图脚本：会写 screenshots/，CI 里默认不跑 */
const SHOTS = ['shot-report', 'shot-medicine', 'shot-online'];

const argv = process.argv.slice(2);
const has = (flag) => argv.includes(flag);
const valueOf = (flag) => {
  const i = argv.indexOf(flag);
  return i === -1 ? null : argv[i + 1] || null;
};

let queue = has('--all') ? [...ASSERT, ...SHOTS] : [...ASSERT];
const only = valueOf('--only');
if (only) queue = only.split(',').map((s) => s.trim()).filter(Boolean);

if (has('--list')) {
  console.log('断言脚本：');
  for (const n of ASSERT) console.log('  ' + n);
  console.log('出图脚本：');
  for (const n of SHOTS) console.log('  ' + n);
  process.exit(0);
}

const TIMEOUT_MS = Number(valueOf('--timeout') || 900) * 1000;
const quiet = has('--quiet');

function judge(code, out) {
  if (code !== 0) return { ok: false, why: `退出码 ${code}` };

  const counted = out.match(/FAIL\s*数：\s*(\d+)/)
    || out.match(/PASS\s*\d+，FAIL\s*(\d+)/)
    || out.match(/FAIL\s*合计\s*(\d+)\s*项/);
  if (counted) {
    return Number(counted[1]) === 0
      ? { ok: true, why: 'FAIL 0' }
      : { ok: false, why: `FAIL ${counted[1]}` };
  }
  if (/^\s*FAIL\b/m.test(out)) return { ok: false, why: '输出含 FAIL 行' };
  return { ok: true, why: '无失败项' };
}

function digest(out) {
  const lines = out.trim().split(/\r?\n/).reverse();
  const hit = lines.find((l) => /^(共 |FAIL 数|PASS 全矩阵|FAIL 合计|浏览器|EDGE)/.test(l.trim()));
  return (hit || lines[0] || '').trim().slice(0, 80);
}

/* 失败时留下证据：优先取第一条 FAIL 行，其次取异常行，都没有就取末尾三行 */
function sampleOf(out) {
  const failLine = (out.match(/^\s*FAIL\b.*$/m) || [])[0];
  if (failLine) return failLine.trim();
  const errLine = (out.match(/^.*(?:ReferenceError|TypeError|SyntaxError|Error:).*$/m) || [])[0];
  if (errLine) return errLine.trim();
  return out.trim().split(/\r?\n/).slice(-3).join(' / ').trim();
}

const rows = [];
const started = Date.now();

for (const name of queue) {
  const file = path.join(HERE, name + '.mjs');
  if (!fs.existsSync(file)) {
    rows.push({ name, ok: false, why: '脚本不存在', sec: '—', note: '' });
    console.log(`\n=== ${name} ===\n  脚本不存在：${file}`);
    continue;
  }

  if (!quiet) console.log(`\n=== ${name} ===`);
  const t0 = Date.now();
  const res = spawnSync(process.execPath, [file], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
    env: process.env
  });
  const sec = ((Date.now() - t0) / 1000).toFixed(1);

  const out = `${res.stdout || ''}${res.stderr || ''}`;
  if (!quiet) process.stdout.write(out.endsWith('\n') ? out : out + '\n');

  const timedOut = res.error && res.error.code === 'ETIMEDOUT';
  const verdict = timedOut
    ? { ok: false, why: `超时 ${TIMEOUT_MS / 1000}s` }
    : judge(res.status === null ? -1 : res.status, out);

  rows.push({ name, ok: verdict.ok, why: verdict.why, sec, note: digest(out), sample: sampleOf(out) });
  console.log(`--- ${name}：${verdict.ok ? 'PASS' : 'FAIL'}（${verdict.why}，${sec}s）`);
}

const fails = rows.filter((r) => !r.ok);
const total = ((Date.now() - started) / 1000).toFixed(0);

console.log('\n' + '='.repeat(64));
console.log('脚本'.padEnd(24) + '结果'.padEnd(8) + '耗时'.padEnd(9) + '摘要');
console.log('-'.repeat(64));
for (const r of rows) {
  console.log(r.name.padEnd(24) + (r.ok ? 'PASS' : 'FAIL').padEnd(8) + (r.sec + 's').padEnd(9) + r.note);
}
console.log('-'.repeat(64));
console.log(`共 ${rows.length} 个脚本，通过 ${rows.length - fails.length}，失败 ${fails.length}，耗时 ${total}s`);
if (fails.length) console.log('失败：' + fails.map((r) => r.name).join(', '));

/* GitHub Actions 里把总账写进任务页 */
const inActions = !!process.env.GITHUB_ACTIONS;
const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath) {
  const lines = [
    `## 验收脚本：通过 ${rows.length - fails.length} / ${rows.length}`,
    '',
    '| 脚本 | 结果 | 耗时 | 摘要 |',
    '|---|---|---|---|'
  ];
  for (const r of rows) lines.push(`| \`${r.name}\` | ${r.ok ? 'PASS' : '**FAIL**'} | ${r.sec}s | ${r.note.replace(/\|/g, '\\|')} |`);
  if (fails.length) lines.push('', '失败：' + fails.map((r) => '`' + r.name + '`').join('、'));
  fs.appendFileSync(summaryPath, lines.join('\n') + '\n');
}

/* 失败原因写成注解：GitHub 的作业日志要仓库权限才读得到，注解是公开可读的 */
if (inActions && fails.length) {
  for (const r of fails) {
    const detail = `${r.why}｜${r.sample || r.note}`.replace(/%/g, '%25').replace(/\r?\n/g, ' ').slice(0, 800);
    console.log(`::error title=脚本失败：${r.name}::${detail}`);
  }
}

process.exit(fails.length ? 1 : 0);

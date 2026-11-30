const fs = require('fs');
const path = 'D:/Person/学习/面向对象分析与设计/项目/docs/04-design.md';
const text = fs.readFileSync(path, 'utf8');
const lines = text.split(/\r?\n/);
let inCode = false;
let block = [];
let blockStart = 0;
let issues = 0;

function cells(line) {
  const parts = line.split(/(?<!\\)\|/);
  return parts.length - 2;
}

for (let i = 0; i < lines.length; i++) {
  const line = lines[i];
  if (/^```/.test(line)) {
    inCode = !inCode;
    continue;
  }
  if (inCode) continue;
  if (/^\|/.test(line)) {
    if (block.length === 0) blockStart = i + 1;
    block.push({ line: i + 1, cells: cells(line), text: line });
  } else if (block.length > 0) {
    const expected = block[0].cells;
    for (const row of block) {
      if (row.cells !== expected) {
        console.log(`Table at line ${blockStart}: row ${row.line} has ${row.cells} cells, expected ${expected}`);
        console.log('  ' + row.text);
        issues++;
      }
    }
    block = [];
  }
}
if (block.length > 0) {
  const expected = block[0].cells;
  for (const row of block) {
    if (row.cells !== expected) {
      console.log(`Table at line ${blockStart}: row ${row.line} has ${row.cells} cells, expected ${expected}`);
      console.log('  ' + row.text);
      issues++;
    }
  }
}
console.log(issues === 0 ? 'All markdown table blocks have consistent column counts.' : `Issues: ${issues}`);

const jsonMatches = [...text.matchAll(/```json\r?\n([\s\S]*?)\r?\n```/g)];
let jsonOk = 0;
jsonMatches.forEach((m, idx) => {
  try {
    JSON.parse(m[1]);
    jsonOk++;
  } catch (e) {
    console.log(`JSON block ${idx + 1}: FAIL - ${e.message}`);
  }
});
console.log(`JSON blocks: ${jsonMatches.length}, parsed: ${jsonOk}`);

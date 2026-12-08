// tests/check.js —— 四柱排盘回归测试
// 用法：node tests/check.js
// 依赖 tests/cases.json（由 tools/gen_reference.py 生成）
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
require(path.join(root, 'assets', 'solarterms.js'));
require(path.join(root, 'assets', 'bazi.js'));
const Bazi = globalThis.Bazi;

const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'cases.json'), 'utf8'));

function run(cases, boundary) {
  const bad = [];
  for (const c of cases) {
    let got;
    try {
      const ch = Bazi.chart({ y: c.y, m: c.m, d: c.d, h: c.h, mi: c.mi, dayBoundary: boundary });
      got = [ch.pillars.year.text, ch.pillars.month.text, ch.pillars.day.text, ch.pillars.hour.text];
    } catch (e) {
      got = ['ERR', 'ERR', 'ERR', 'ERR'];
    }
    const want = [c.year, c.month, c.day, c.time];
    const diff = [];
    ['year', 'month', 'day', 'hour'].forEach((k, i) => {
      if (got[i] !== want[i]) diff.push(`${k} 得 ${got[i]} 应 ${want[i]}`);
    });
    if (diff.length) bad.push(`${c.y}-${c.m}-${c.d} ${c.h}:${String(c.mi).padStart(2, '0')}  ${diff.join(' / ')}`);
  }
  return bad;
}

let total = 0, failed = 0;
for (const [key, boundary] of [['sect2', 'midnight'], ['sect1', 'zi']]) {
  const cases = data[key] || [];
  const bad = run(cases, boundary);
  total += cases.length;
  failed += bad.length;
  console.log(`${key} (dayBoundary=${boundary})：${cases.length - bad.length}/${cases.length} 一致`);
  bad.slice(0, 10).forEach(t => console.log('  ✗', t));
}

console.log(`\n合计 ${total - failed}/${total} 四柱完全一致`);
process.exit(failed ? 1 : 0);
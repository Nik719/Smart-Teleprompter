// Reads the app's debug log and reports tick delay and corrections per call.
// Usage: npm run latency [-- path\to\debug.log]
import fs from 'fs';
import path from 'path';

const file = process.argv[2] || path.join(process.env.APPDATA || '', 'Smart Teleprompter Lite', 'debug.log');
if (!fs.existsSync(file)) {
  console.log(`No debug log at ${file}. Turn on the debug log in Settings and run a call first.`);
  process.exit(0);
}

const calls = [];
let cur = null;
for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
  const [ts, ...rest] = line.split(' ');
  const msg = rest.join(' ');
  if (msg.startsWith('call start')) {
    cur = { start: ts, points: Number((msg.match(/points=(\d+)/) || [])[1] || 0), voice: 0, manual: 0, unticks: 0, skips: 0, delays: [] };
    calls.push(cur);
  } else if (!cur) continue;
  else if (msg.startsWith('tick ')) {
    if (msg.includes('by=voice')) cur.voice++;
    else cur.manual++;
    const d = msg.match(/delay_ms=(\d+)/);
    if (d) cur.delays.push(Number(d[1]));
    const s = msg.match(/skipped=(\d+)/);
    if (s) cur.skips += Number(s[1]);
  } else if (msg.startsWith('untick')) cur.unticks++;
  else if (msg.startsWith('call end')) cur = null;
}

const q = (a, p) => (a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * p))] : null);
const all = calls.flatMap((c) => c.delays);
console.log(`\n${calls.length} calls in ${file}\n`);
console.log('Started'.padEnd(26) + 'Points  Voice  Manual  Unticks  Skips  Median delay');
for (const c of calls) {
  console.log(`${c.start.slice(0, 19).padEnd(26)}${String(c.points).padEnd(8)}${String(c.voice).padEnd(7)}${String(c.manual).padEnd(8)}${String(c.unticks).padEnd(9)}${String(c.skips).padEnd(7)}${q(c.delays, 0.5) ?? '-'} ms`);
}
if (all.length) {
  const ok = q(all, 0.9) < 2000;
  console.log(`\nTick delay after speech ends: median ${q(all, 0.5)} ms, 90th percentile ${q(all, 0.9)} ms, max ${Math.max(...all)} ms`);
  console.log(`${ok ? 'PASS' : 'FAIL'} target: under 2000 ms`);
}
console.log('\nManual ticks suggest missed points; unticks right after a voice tick suggest false ticks.');

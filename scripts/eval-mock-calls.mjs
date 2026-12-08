// Runs the scripted mock calls through the same matching code the app uses and scores them
// against the PRD success metrics. Usage: npm run eval [-- --sensitivity=high] [-- --verbose]

import { makePoint, startLive } from '../src/lib/session.js';
import { SpeechTracker } from '../src/lib/tracker.js';
import { createRequire } from 'module';
import os from 'os';
import path from 'path';

const arg = (name, def) => (process.argv.find((a) => a.startsWith(`--${name}=`)) || '').split('=')[1] || def;
const sensitivity = arg('sensitivity', 'medium');
const verbose = process.argv.includes('--verbose');
const useMeaning = process.argv.includes('--meaning');
const set = arg('set', 'mock');
const calls = (await import(set === 'paraphrase' ? './paraphrase-calls.mjs' : './mock-calls.mjs')).default;
import { MEANING } from '../src/lib/meaning.js';
if (arg('min')) MEANING[sensitivity].min = Number(arg('min'));
if (arg('margin')) MEANING[sensitivity].margin = Number(arg('margin'));
let embed = null;
if (useMeaning) {
  const { embed: e } = createRequire(import.meta.url)('../electron/embedder.js');
  const cacheDir = path.join(process.env.APPDATA || os.homedir(), 'Smart Teleprompter', 'models');
  embed = (texts) => e(texts, cacheDir);
}
const MS_PER_WORD = 380; // typical speaking pace
const INTERIM_EVERY = 3; // Deepgram sends an interim result every few words

let said = 0, correct = 0, falseTicks = 0, skipsPlanned = 0, skipsFlagged = 0;
const perCall = [];
const latencies = [];

for (const call of calls) {
  const points = call.points.map((t) => makePoint(t));
  let live = startLive(points);
  const tracker = new SpeechTracker();
  let t = 0;
  let callFalse = 0, callCorrect = 0, callSaid = 0;
  const notes = [];

  for (const line of call.script) {
    const words = line.say.split(/\s+/);
    const tickedHere = [];
    const lineStart = t;
    for (let i = 1; i <= words.length; i++) {
      t += MS_PER_WORD;
      const isFinal = i === words.length;
      if (!isFinal && i % INTERIM_EVERY !== 0) continue;
      const ev = { text: words.slice(0, i).join(' '), isFinal, at: t };
      let res = tracker.handle(ev, points, live, sensitivity);
      if (res.ticked === null && isFinal && embed) {
        res = await tracker.handleMeaning(ev, points, live, sensitivity, embed);
        if (res.ticked !== null) res.matched = [`meaning ${res.score}`];
      }
      live = res.live;
      if (res.ticked !== null) tickedHere.push({ idx: res.ticked, at: t, matched: res.matched });
    }
    const end = t;
    t += 600; // pause between sentences
    if (line.covers !== undefined && line.covers !== null) callSaid++;
    for (const tk of tickedHere) {
      if (tk.idx === line.covers) {
        callCorrect++;
        latencies.push(Math.max(0, tk.at - end));
      } else {
        callFalse++;
        notes.push(`FALSE tick #${tk.idx + 1} on: "${line.say}" (${tk.matched.join(', ')})`);
      }
    }
    if (line.covers != null && !tickedHere.some((x) => x.idx === line.covers)) {
      const already = live.status[points[line.covers].id] === 'covered' && !tickedHere.length;
      if (!already) notes.push(`MISSED #${line.covers + 1} "${call.points[line.covers]}" on: "${line.say}"`);
    }
    if (verbose) notes.push(`  ${lineStart}ms "${line.say}" -> ${tickedHere.map((x) => '#' + (x.idx + 1)).join(' ') || '-'}`);
  }

  for (const s of call.skips || []) {
    skipsPlanned++;
    if (live.status[points[s].id] === 'skipped') skipsFlagged++;
    else notes.push(`SKIP NOT FLAGGED #${s + 1} (status ${live.status[points[s].id]})`);
  }
  said += callSaid;
  correct += callCorrect;
  falseTicks += callFalse;
  perCall.push({ title: call.title, ticks: `${callCorrect}/${callSaid}`, false: callFalse, notes });
}

const pct = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : 100);
const median = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)] : 0);
const results = [
  ['Correct ticks', `${pct(correct, said)}% (${correct}/${said})`, '>= 90%', pct(correct, said) >= 90],
  ['False ticks per call', `${(falseTicks / calls.length).toFixed(2)} (${falseTicks} total)`, '< 1', falseTicks / calls.length < 1],
  ['Skip detection', `${pct(skipsFlagged, skipsPlanned)}% (${skipsFlagged}/${skipsPlanned})`, '100%', skipsFlagged === skipsPlanned],
  ['Tick delay after sentence (matching only)', `median ${median(latencies)} ms, max ${Math.max(0, ...latencies)} ms`, '< 2000 ms incl. speech-to-text', Math.max(0, ...latencies) < 1000],
];

console.log(`\nMock calls: ${calls.length}, sensitivity: ${sensitivity}\n`);
for (const c of perCall) {
  console.log(`${c.title}: ${c.ticks} ticked, ${c.false} false`);
  c.notes.forEach((n) => console.log('   ' + n));
}
console.log('\nMetric'.padEnd(46) + 'Result'.padEnd(34) + 'Target');
for (const [m, r, target, ok] of results) console.log(`${ok ? 'PASS' : 'FAIL'} ${m.padEnd(40)} ${r.padEnd(33)} ${target}`);
process.exitCode = results.every((r) => r[3]) ? 0 : 1;

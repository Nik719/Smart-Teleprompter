// Speaks the mock calls with Windows text-to-speech, streams the audio to Deepgram in real time
// through the app's own connection code, and scores ticks like a live call.
// Usage: npm run speech-check [-- --calls=3]   (needs DEEPGRAM_API_KEY in .env; uses Deepgram credit)
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFileSync } from 'child_process';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import calls from './mock-calls.mjs';
import { makePoint, startLive, summary } from '../src/lib/session.js';
import { SpeechTracker } from '../src/lib/tracker.js';

const require = createRequire(import.meta.url);
const { DeepgramStream } = require('../electron/deepgram.js');
const { WhisperStream } = require('../electron/whisper.js');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const env = Object.fromEntries(
  (fs.existsSync(path.join(root, '.env')) ? fs.readFileSync(path.join(root, '.env'), 'utf8') : '')
    .split(/\r?\n/).map((l) => l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/i)).filter(Boolean).map((m) => [m[1], m[2]]),
);
const key = process.env.DEEPGRAM_API_KEY || env.DEEPGRAM_API_KEY;


const arg = (n, d) => (process.argv.find((a) => a.startsWith(`--${n}=`)) || '').split('=')[1] || d;
const count = Number(arg('calls', calls.length));
const sensitivity = arg('sensitivity', 'medium');
const engine = arg('engine', 'deepgram'); // deepgram | whisper
const whisperSize = arg('whisper', 'base');
if (engine === 'deepgram' && !key) { console.error('No DEEPGRAM_API_KEY in .env'); process.exit(1); }
const modelDir = path.join(process.env.APPDATA || os.homedir(), 'Smart Teleprompter', 'models');
const CHUNK = 3200; // 100 ms of 16 kHz 16-bit mono
const GAP_MS = 900;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function pcmFromWav(file) {
  const b = fs.readFileSync(file);
  let i = 12;
  while (i < b.length) {
    const id = b.toString('ascii', i, i + 4);
    const size = b.readUInt32LE(i + 4);
    if (id === 'data') return b.subarray(i + 8, i + 8 + size);
    i += 8 + size;
  }
  throw new Error('no data chunk in ' + file);
}

async function runCall(call) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'st-tts-'));
  const linesFile = path.join(dir, 'lines.txt');
  fs.writeFileSync(linesFile, call.script.map((l) => l.say).join('\n'), 'utf8');
  execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(root, 'scripts', 'tts.ps1'), linesFile, dir]);
  const audio = call.script.map((_, i) => pcmFromWav(path.join(dir, `${String(i).padStart(3, '0')}.wav`)));

  const points = call.points.map((t) => makePoint(t));
  let live = startLive(points);
  const tracker = new SpeechTracker();
  const ticks = [];
  const lines = []; // wall-clock start/end of each spoken line
  let ready;
  const opened = new Promise((r) => (ready = r));
  const handlers = {
    onStatus: (st) => { if (st.state === 'listening') ready(); if (st.state === 'error') console.error(st.message); },
    log: (l) => { if (l.startsWith('whisper ') && process.argv.includes('--verbose')) console.log('   ' + l); },
    onTranscript: (t) => {
      const res = tracker.handle(t, points, live, sensitivity);
      live = res.live;
      if (res.ticked !== null) ticks.push({ idx: res.ticked, at: Date.now(), spokenEnd: t.spokenEnd, text: res.recent, matched: res.matched });
    },
  };
  const dg = engine === 'whisper'
    ? new WhisperStream({ cacheDir: modelDir, size: whisperSize, ...handlers })
    : new DeepgramStream({ getKey: () => key, ...handlers });
  dg.start([...new Set(points.flatMap((p) => p.keywords))]);
  await Promise.race([opened, sleep(engine === 'whisper' ? 300000 : 10000)]);

  // Pace audio against an absolute clock so Deepgram's audio time matches wall-clock time.
  const silence = Buffer.alloc(CHUNK);
  const t0 = Date.now();
  let n = 0;
  const sendChunk = async (buf) => {
    dg.send(buf);
    n++;
    const wait = t0 + n * 100 - Date.now();
    if (wait > 0) await sleep(wait);
  };
  for (const pcm of audio) {
    const start = t0 + n * 100;
    for (let o = 0; o < pcm.length; o += CHUNK) await sendChunk(pcm.subarray(o, o + CHUNK));
    lines.push({ start, end: t0 + n * 100 });
    for (let k = 0; k < GAP_MS / 100; k++) await sendChunk(silence);
  }
  for (let k = 0; k < 25; k++) await sendChunk(silence);
  if (dg.queue && dg.queue.then) await dg.queue; // let offline transcription finish
  dg.stop();
  fs.rmSync(dir, { recursive: true, force: true });

  // Attribute each tick to the line being spoken when the matched words ended.
  const lineAt = (ts) => {
    let idx = 0;
    lines.forEach((l, i) => { if (ts >= l.start) idx = i; });
    return idx;
  };
  let correct = 0, falseT = 0;
  const delays = [];
  const notes = [];
  const saidIdx = call.script.map((l) => l.covers).filter((c) => c != null);
  for (const tk of ticks) {
    const li = lineAt(tk.spokenEnd || tk.at);
    const line = call.script[li];
    if (line.covers === tk.idx) {
      correct++;
      // Delay from the end of the spoken words that matched (or the line end, if earlier) to the tick.
      delays.push(Math.max(0, tk.at - Math.min(lines[li].end, tk.spokenEnd || lines[li].end)));
    } else {
      falseT++;
      notes.push(`FALSE #${tk.idx + 1} during "${line.say}" (${tk.matched.join(', ')})`);
    }
  }
  for (const c of saidIdx) {
    if (!ticks.some((t) => t.idx === c)) notes.push(`MISSED #${c + 1} "${call.points[c]}"`);
  }
  const s = summary(points, live);
  let skipsOk = 0;
  for (const k of call.skips || []) {
    if (s.skipped.some((p) => p.id === points[k].id)) skipsOk++;
    else notes.push(`SKIP NOT FLAGGED #${k + 1}`);
  }
  return { title: call.title, said: saidIdx.length, correct, falseT, delays, skips: (call.skips || []).length, skipsOk, notes };
}

const results = [];
for (const call of calls.slice(0, count)) {
  process.stdout.write(`Speaking "${call.title}"… `);
  const r = await runCall(call);
  results.push(r);
  console.log(`${r.correct}/${r.said} ticked, ${r.falseT} false`);
  r.notes.forEach((n) => console.log('   ' + n));
}

const sum = (k) => results.reduce((a, r) => a + r[k], 0);
const delays = results.flatMap((r) => r.delays).sort((a, b) => a - b);
const q = (p) => (delays.length ? delays[Math.min(delays.length - 1, Math.floor(delays.length * p))] : 0);
const correctPct = Math.round((sum('correct') / sum('said')) * 1000) / 10;
const rows = [
  ['Correct ticks', `${correctPct}% (${sum('correct')}/${sum('said')})`, '>= 90%', correctPct >= 90],
  ['False ticks per call', (sum('falseT') / results.length).toFixed(2), '< 1', sum('falseT') / results.length < 1],
  ['Skip detection', `${sum('skipsOk')}/${sum('skips')}`, '100%', sum('skipsOk') === sum('skips')],
  // PRD: under 2 s with Deepgram (R7), under 3 s offline with Whisper (R17).
  ['Tick delay after sentence ends', `median ${q(0.5)} ms, p90 ${q(0.9)} ms, max ${delays.at(-1) ?? 0} ms`, engine === 'whisper' ? '< 3000 ms' : '< 2000 ms', q(0.9) < (engine === 'whisper' ? 3000 : 2000)],
];
console.log(`\nSpoken mock calls: ${results.length}, sensitivity ${sensitivity}, ${engine === 'whisper' ? 'Whisper ' + whisperSize + '.en (offline)' : 'Deepgram Nova-3'}\n`);
for (const [m, r, t, ok] of rows) console.log(`${ok ? 'PASS' : 'FAIL'} ${m.padEnd(32)} ${r.padEnd(40)} ${t}`);

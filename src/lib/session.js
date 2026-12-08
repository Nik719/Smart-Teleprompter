// Pure state logic for a live call: point statuses, current point, skip detection, undo.
import { suggestKeywords } from './matcher.js';

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export function makePoint(text, keywords) {
  return { id: uid(), text: text.trim(), keywords: keywords || suggestKeywords(text) };
}

export function pointsFromText(text) {
  return String(text)
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•▪◦·‣–—]|\d+[.)]|\[[ xX]?\])\s+/, '').trim())
    .filter(Boolean)
    .map((l) => makePoint(l));
}

/** Live state for a session's points. status: open | covered | skipped */
export function startLive(points) {
  const live = {
    status: Object.fromEntries(points.map((p) => [p.id, 'open'])),
    coveredAt: {},
    coveredBy: {},
    currentId: points[0] ? points[0].id : null,
    history: [],
    startedAt: Date.now(),
  };
  return live;
}

/** Keep live state in step with edits made during the call. */
export function syncLive(live, points) {
  const status = {};
  for (const p of points) status[p.id] = live.status[p.id] || 'open';
  let currentId = live.currentId;
  if (!points.some((p) => p.id === currentId) || status[currentId] === 'covered') {
    currentId = firstOpen(points, status, 0);
  }
  return { ...live, status, currentId };
}

function firstOpen(points, status, from) {
  for (let i = Math.max(0, from); i < points.length; i++) if (status[points[i].id] === 'open') return points[i].id;
  return null;
}

export function currentIndex(points, live) {
  return points.findIndex((p) => p.id === live.currentId);
}

/** Points checked against speech: the current point, the next 2 open points, and any skipped points. */
export function candidates(points, live, lookAhead = 2) {
  const out = [];
  const cur = currentIndex(points, live);
  if (cur >= 0 && live.status[points[cur].id] !== 'covered') out.push(cur);
  let n = 0;
  for (let i = cur + 1; cur >= 0 && i < points.length && n < lookAhead; i++) {
    if (live.status[points[i].id] === 'open') {
      out.push(i);
      n++;
    }
  }
  points.forEach((p, i) => {
    if (live.status[p.id] === 'skipped' && !out.includes(i)) out.push(i);
  });
  return out;
}

/** Look-ahead points: open points after the current one. Ticking them marks earlier points skipped. */
export function strictTargets(points, live) {
  const cur = currentIndex(points, live);
  return new Set(points.map((p, i) => i).filter((i) => i > cur && live.status[points[i].id] === 'open'));
}

function snapshot(live) {
  const { history, ...rest } = live;
  return JSON.parse(JSON.stringify(rest));
}

export function tick(points, live, idx, by = 'manual', at = Date.now()) {
  const p = points[idx];
  if (!p || live.status[p.id] === 'covered') return live;
  const status = { ...live.status, [p.id]: 'covered' };
  const skippedNow = [];
  // Covering a later point while earlier ones are open marks them skipped (amber, pinned).
  for (let i = 0; i < idx; i++) {
    if (status[points[i].id] === 'open') {
      status[points[i].id] = 'skipped';
      skippedNow.push(points[i].id);
    }
  }
  const curIdx = currentIndex(points, live);
  const from = idx >= curIdx ? idx + 1 : curIdx;
  let currentId = firstOpen(points, status, from) || firstOpen(points, status, 0);
  return {
    ...live,
    status,
    coveredAt: { ...live.coveredAt, [p.id]: at },
    coveredBy: { ...live.coveredBy, [p.id]: by },
    currentId,
    history: [...live.history, snapshot(live)].slice(-50),
    lastSkipped: skippedNow,
  };
}

export function untickLast(live) {
  if (!live.history.length) return live;
  const prev = live.history[live.history.length - 1];
  return { ...prev, history: live.history.slice(0, -1) };
}

/** Move the current point with hotkeys. Steps over covered points. */
export function move(points, live, dir) {
  const cur = currentIndex(points, live);
  for (let i = cur + dir; i >= 0 && i < points.length; i += dir) {
    if (live.status[points[i].id] !== 'covered') return { ...live, currentId: points[i].id };
  }
  return live;
}

export function summary(points, live) {
  const by = (s) => points.filter((p) => live.status[p.id] === s);
  return { covered: by('covered'), skipped: by('skipped'), untouched: by('open') };
}

export function summaryText(title, points, live) {
  const s = summary(points, live);
  const list = (arr) => (arr.length ? arr.map((p) => `- ${p.text}`).join('\n') : '- none');
  return [
    `${title || 'Call'} summary (${s.covered.length} of ${points.length} covered)`,
    '',
    `Covered (${s.covered.length}):`,
    list(s.covered),
    '',
    `Skipped (${s.skipped.length}):`,
    list(s.skipped),
    '',
    `Not reached (${s.untouched.length}):`,
    list(s.untouched),
  ].join('\n');
}

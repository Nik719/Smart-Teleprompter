// Keyword + fuzzy matching of recent speech against points.
// Explainable on purpose: every tick can be traced to the keywords that hit.

const STOPWORDS = new Set(`a about above after again against all also am an and any are aren't as at be because been
before being below between both but by can can't cannot could couldn't did didn't do does doesn't doing don't down
during each few for from further get got had hadn't has hasn't have haven't having he her here hers herself him himself
his how i i'm if in into is isn't it it's its itself just let's like me more most much my myself need no nor not now of
off on once only or other ought our ours ourselves out over own really same she should shouldn't so some such than
that that's the their theirs them themselves then there there's these they they're this those through to too under
until up us very was wasn't we we're were weren't what what's when where which while who whom why will with won't
would wouldn't you you're your yours yourself yourselves ask tell talk say discuss mention know think going want
please okay ok yeah um uh well maybe kind sort lot thing things way something anything everything
toward towards currently current use using used usually today right actually still already generally
show explain walk mention cover`.split(/\s+/));

export function tokenize(text) {
  return (String(text).toLowerCase().match(/[a-z0-9][a-z0-9'’-]*/g) || [])
    .map((w) => w.replace(/[’']/g, "'").replace(/^-+|-+$/g, ''))
    .flatMap((w) => (w.includes('-') ? w.split('-') : [w]))
    .filter(Boolean);
}

export function stem(word) {
  let w = word.replace(/'s$/, '').replace(/'/g, '');
  if (w.length > 4 && w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.length > 5 && w.endsWith('ing')) w = w.slice(0, -3);
  else if (w.length > 4 && w.endsWith('ed')) w = w.slice(0, -2);
  else if (w.length > 4 && w.endsWith('es') && /(ss|sh|ch|x|z)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us')) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith('ly')) w = w.slice(0, -2);
  if (w.length > 3 && w.endsWith('e')) w = w.slice(0, -1); // price/pricing -> pric
  return w;
}

export function isStopword(word) {
  return STOPWORDS.has(word);
}

/** Suggest 2 to 5 keywords for a point, kept in the order they appear. */
export function suggestKeywords(text, max = 5) {
  const tokens = tokenize(text);
  const seen = new Set();
  const candidates = [];
  tokens.forEach((t, i) => {
    if (isStopword(t) || t.length < 3 || /^\d$/.test(t)) return;
    const s = stem(t);
    if (seen.has(s)) return;
    seen.add(s);
    candidates.push({ t, i, score: t.length + (/\d/.test(t) ? 3 : 0) });
  });
  if (candidates.length < 2) {
    // Fall back to short non-stopwords so every point has something to match.
    tokens.forEach((t, i) => {
      const s = stem(t);
      if (!seen.has(s) && !isStopword(t)) {
        seen.add(s);
        candidates.push({ t, i, score: 0 });
      }
    });
  }
  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .sort((a, b) => a.i - b.i)
    .map((c) => c.t);
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

export function similar(a, b) {
  if (a === b) return true;
  const len = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) < 4) return false; // short words must match exactly
  if (len >= 6 && (a.startsWith(b) || b.startsWith(a)) && Math.min(a.length, b.length) >= 5) return true;
  const allowed = len >= 8 ? 2 : 1;
  return levenshtein(a, b) <= allowed;
}

/** A keyword (one or more words) hits if each of its words appears in the speech. */
export function keywordHit(keyword, speechStems) {
  const parts = tokenize(keyword).filter((w) => !isStopword(w)).map(stem);
  if (!parts.length) return false;
  return parts.every((p) => speechStems.some((s) => similar(p, s)));
}

export const SENSITIVITY = {
  high: { label: 'High (1 keyword)', required: () => 1 },
  medium: { label: 'Medium (2 keywords)', required: (n) => Math.min(2, n) },
  low: { label: 'Low (most keywords)', required: (n) => (n <= 2 ? n : Math.max(2, Math.ceil(n * 0.6))) },
};

export function requiredHits(keywordCount, sensitivity = 'medium') {
  return (SENSITIVITY[sensitivity] || SENSITIVITY.medium).required(keywordCount);
}

/** Word positions in the speech where a keyword is heard (position of its first word). */
function keywordPositions(keyword, speechStems) {
  const parts = tokenize(keyword).filter((w) => !isStopword(w)).map(stem);
  if (!parts.length) return [];
  const firstHits = [];
  speechStems.forEach((s, i) => {
    if (similar(parts[0], s)) firstHits.push(i);
  });
  if (parts.length === 1) return firstHits;
  // Other words of a phrase must be close by.
  return firstHits.filter((i) => parts.slice(1).every((p) => speechStems.some((s, j) => Math.abs(j - i) <= 4 && similar(p, s))));
}

// Keywords must be heard close together (in one sentence or so), not scattered over 12 seconds.
export const PROXIMITY = 6; // content words, stopwords excluded

/** Largest set of distinct keywords heard within PROXIMITY content words of each other. */
function bestCluster(hits) {
  // hits: [{ kw, pos }]
  const sorted = [...hits].sort((a, b) => a.pos - b.pos);
  let best = [];
  for (let i = 0; i < sorted.length; i++) {
    const set = new Set();
    for (let j = i; j < sorted.length && sorted[j].pos - sorted[i].pos <= PROXIMITY; j++) set.add(sorted[j].kw);
    if (set.size > best.length) best = [...set];
  }
  return best;
}

/**
 * Score one point. `strict` is used for points ahead of the current one: ticking those marks
 * earlier points as skipped, so they need one keyword more (or all of them).
 */
export function scorePoint(point, speechStems, sensitivity = 'medium', strict = false) {
  const keywords = (point.keywords && point.keywords.length ? point.keywords : suggestKeywords(point.text)).filter(Boolean);
  const hits = keywords.flatMap((kw) => keywordPositions(kw, speechStems).map((pos) => ({ kw, pos })));
  const matched = bestCluster(hits);
  let required = requiredHits(keywords.length, sensitivity);
  if (strict) required = Math.min(keywords.length, required + 1);
  return { matched, hits: matched.length, required, ok: keywords.length > 0 && matched.length >= required };
}

/**
 * Pick the point the recent speech covers, among the candidate indices.
 * `strict` is a Set of candidate indices that need a stronger match (look-ahead points).
 * Returns { index, matched } or null. Prefers the most complete match, then the earliest point.
 */
export function findMatch(points, candidateIdx, speechText, sensitivity = 'medium', strict = new Set()) {
  const stems = tokenize(speechText).filter((w) => !isStopword(w)).map(stem);
  if (!stems.length) return null;
  let best = null;
  for (const idx of candidateIdx) {
    const p = points[idx];
    if (!p) continue;
    const s = scorePoint(p, stems, sensitivity, strict.has(idx));
    if (!s.ok) continue;
    const ratio = s.hits / Math.max(1, (p.keywords || []).length || s.hits);
    if (!best || ratio > best.ratio + 1e-9) best = { index: idx, matched: s.matched, ratio };
  }
  return best && { index: best.index, matched: best.matched };
}

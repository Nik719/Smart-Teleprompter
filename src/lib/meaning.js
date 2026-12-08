// Matching by meaning (R16): ticks a point when a finished sentence means the same thing,
// even with no shared keywords. Used only when keyword matching found nothing.

export const MEANING = {
  // Tuned for all-MiniLM-L6-v2 on the paraphrase mock calls (npm run eval -- --set=paraphrase --meaning).
  // min: lowest cosine similarity; margin: how far ahead of the next-best point the best one must be.
  high: { min: 0.3, margin: 0.06 },
  medium: { min: 0.35, margin: 0.08 },
  low: { min: 0.42, margin: 0.1 },
};
const STRICT_EXTRA = 0.05; // points ahead of the current one

const cos = (a, b) => {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i] * b[i];
  return s;
};

/**
 * embed(texts) -> Promise<number[][]>. Compares the sentence with every point (for the margin),
 * but only ticks a candidate. Returns { index, score } or null.
 */
export async function meaningMatch({ points, candidateIdx, strict = new Set(), sentence, embed, sensitivity = 'medium' }) {
  const words = sentence.trim().split(/\s+/).filter(Boolean);
  if (words.length < 4 || !points.length) return null; // too short to judge
  const vecs = await embed([sentence, ...points.map((p) => p.text)]);
  const s = vecs.slice(1).map((v) => cos(vecs[0], v));
  const order = s.map((x, i) => i).sort((a, b) => s[b] - s[a]);
  const best = order[0];
  const second = order.length > 1 ? s[order[1]] : 0;
  const cfg = MEANING[sensitivity] || MEANING.medium;
  const min = cfg.min + (strict.has(best) ? STRICT_EXTRA : 0);
  if (!candidateIdx.includes(best) || s[best] < min || s[best] - second < cfg.margin) return null;
  return { index: best, score: Math.round(s[best] * 100) / 100 };
}

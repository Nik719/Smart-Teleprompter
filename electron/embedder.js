// Local sentence embeddings for matching by meaning (R16). Runs on this PC; the model
// (all-MiniLM-L6-v2, about 23 MB) is downloaded once from Hugging Face and cached.
const MODEL = 'Xenova/all-MiniLM-L6-v2';

let extractor = null;
let loading = null;
const cache = new Map();

async function load(cacheDir) {
  if (extractor) return extractor;
  if (!loading) {
    loading = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (cacheDir) env.cacheDir = cacheDir;
      extractor = await pipeline('feature-extraction', MODEL, { dtype: 'q8' });
      return extractor;
    })().catch((err) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}

/** Returns one normalized vector (array of numbers) per text. */
async function embed(texts, cacheDir) {
  const fe = await load(cacheDir);
  const out = [];
  for (const t of texts) {
    const key = String(t).trim().toLowerCase();
    if (!cache.has(key)) {
      const res = await fe(key, { pooling: 'mean', normalize: true });
      if (cache.size > 2000) cache.clear();
      cache.set(key, Array.from(res.data));
    }
    out.push(cache.get(key));
  }
  return out;
}

module.exports = { embed, load, MODEL };

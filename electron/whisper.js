// Offline speech-to-text (R17): Whisper running on this PC via transformers.js (ONNX).
// Same interface as DeepgramStream. Splits mic audio into sentences with a simple
// voice-activity detector and transcribes each one when you pause.
const SAMPLE_RATE = 16000;
const FRAME = 1600; // 100 ms
const SPEECH_RMS = 0.012; // frame energy that counts as speech
const END_SILENCE_FRAMES = 4; // 400 ms pause ends a sentence
const MAX_SEGMENT_FRAMES = 80; // cut long monologues every 8 s
const PRE_ROLL_FRAMES = 3;

const MODELS = {
  tiny: 'Xenova/whisper-tiny.en',
  base: 'Xenova/whisper-base.en',
};

let asr = null;
let loading = null;
let loadedName = null;

async function loadWhisper(cacheDir, size = 'base') {
  const name = MODELS[size] || MODELS.base;
  if (asr && loadedName === name) return asr;
  if (!loading || loadedName !== name) {
    loadedName = name;
    loading = (async () => {
      const { pipeline, env } = await import('@huggingface/transformers');
      if (cacheDir) env.cacheDir = cacheDir;
      asr = await pipeline('automatic-speech-recognition', name, { dtype: 'q8' });
      return asr;
    })().catch((err) => {
      loading = null;
      asr = null;
      throw err;
    });
  }
  return loading;
}

class WhisperStream {
  constructor({ cacheDir, size, onTranscript, onStatus, log }) {
    this.cacheDir = cacheDir;
    this.size = size || 'base';
    this.onTranscript = onTranscript;
    this.onStatus = onStatus || (() => {});
    this.log = log || (() => {});
    this.active = false;
    this.reset();
    this.queue = Promise.resolve();
  }

  reset() {
    this.pending = new Float32Array(0);
    this.preRoll = [];
    this.segment = [];
    this.silent = 0;
    this.inSpeech = false;
    this.audioMs = 0; // audio clock, for measuring delay
    this.startedAt = Date.now();
  }

  async start() {
    this.active = true;
    this.reset();
    this.onStatus({ state: 'connecting', message: 'Loading offline speech model…' });
    try {
      await loadWhisper(this.cacheDir, this.size);
      if (this.active) this.onStatus({ state: 'listening', engine: 'whisper' });
    } catch (err) {
      this.log('whisper load failed ' + err.message);
      if (this.active) this.onStatus({ state: 'error', message: 'Offline speech model unavailable. It downloads once (about 80 MB) the first time you are online.' });
    }
  }

  /** chunk: ArrayBuffer/Buffer of 16-bit PCM, 16 kHz mono */
  send(chunk) {
    if (!this.active) return;
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    const n = Math.floor(buf.length / 2);
    const f = new Float32Array(this.pending.length + n);
    f.set(this.pending);
    for (let i = 0; i < n; i++) f[this.pending.length + i] = buf.readInt16LE(i * 2) / 32768;
    let off = 0;
    while (f.length - off >= FRAME) {
      this.frame(f.subarray(off, off + FRAME));
      off += FRAME;
    }
    this.pending = f.slice(off);
  }

  frame(fr) {
    if (this.audioMs === 0) this.startedAt = Date.now() - 100; // audio clock starts with the first chunk
    this.audioMs += 100;
    let sum = 0;
    for (let i = 0; i < fr.length; i++) sum += fr[i] * fr[i];
    const speech = Math.sqrt(sum / fr.length) > SPEECH_RMS;
    const copy = Float32Array.from(fr);
    if (!this.inSpeech) {
      this.preRoll.push(copy);
      if (this.preRoll.length > PRE_ROLL_FRAMES) this.preRoll.shift();
      if (speech) {
        this.inSpeech = true;
        this.segment = [...this.preRoll];
        this.preRoll = [];
        this.silent = 0;
      }
      return;
    }
    this.segment.push(copy);
    this.silent = speech ? 0 : this.silent + 1;
    if (this.silent >= END_SILENCE_FRAMES || this.segment.length >= MAX_SEGMENT_FRAMES) {
      const frames = this.segment.slice(0, this.segment.length - Math.min(this.silent, END_SILENCE_FRAMES - 1));
      const endAudioMs = this.audioMs - this.silent * 100;
      this.inSpeech = this.silent < END_SILENCE_FRAMES; // long monologue continues
      this.segment = [];
      this.silent = 0;
      this.transcribe(frames, endAudioMs);
    }
  }

  transcribe(frames, endAudioMs) {
    if (frames.length < 4) return; // under 0.4 s: a click or a breath
    const audio = new Float32Array(frames.length * FRAME);
    frames.forEach((fr, i) => audio.set(fr, i * FRAME));
    const spokenEnd = this.startedAt + endAudioMs;
    this.queue = this.queue.then(async () => {
      if (!this.active || !asr) return;
      try {
        const t0 = Date.now();
        const out = await asr(audio, { sampling_rate: SAMPLE_RATE });
        const text = String((out && out.text) || '').replace(/\[[^\]]*\]|\([^)]*\)/g, '').trim();
        this.log(`whisper ${frames.length * 100} ms audio in ${Date.now() - t0} ms`);
        if (text && this.active) this.onTranscript({ text, isFinal: true, at: Date.now(), spokenEnd, engine: 'whisper' });
      } catch (err) {
        this.log('whisper error ' + err.message);
      }
    });
  }

  stop() {
    this.active = false;
    this.reset();
  }
}

module.exports = { WhisperStream, loadWhisper, MODELS };

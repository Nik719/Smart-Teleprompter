import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';
const { SpeechRouter } = createRequire(import.meta.url)('../electron/speech-router.js');

function make(settings = { sttEngine: 'auto' }) {
  const statuses = [];
  const texts = [];
  const r = new SpeechRouter({ getKey: () => 'k', getSettings: () => settings, cacheDir: '', onTranscript: (t) => texts.push(t), onStatus: (s) => statuses.push(s), log: () => {} });
  r.dg.start = () => {};
  r.dg.send = () => {};
  r.dg.stop = () => {};
  r.whisper.start = function () { this.active = true; };
  r.whisper.stop = function () { this.active = false; };
  return { r, statuses, texts };
}

describe('speech router', () => {
  it('switches to Whisper when Deepgram drops and back when it reconnects', () => {
    const { r, statuses, texts } = make();
    r.start([]);
    r.onDeepgram({ state: 'listening' });
    expect(r.whisperOn).toBe(false);
    r.onDeepgram({ state: 'offline', message: 'lost' });
    expect(r.whisperOn).toBe(true);
    r.onWhisper({ state: 'listening' });
    expect(statuses.at(-1).state).toBe('local');
    r.dg.onTranscript({ text: 'from deepgram', isFinal: true });
    r.whisper.onTranscript({ text: 'from whisper', isFinal: true });
    expect(texts.map((t) => t.text)).toEqual(['from whisper']);
    r.onDeepgram({ state: 'listening' });
    expect(r.whisperOn).toBe(false);
    expect(statuses.at(-1).state).toBe('listening');
  });
  it('uses Whisper only when set to offline', () => {
    const { r } = make({ sttEngine: 'whisper' });
    r.start([]);
    expect(r.whisperOn).toBe(true);
  });
  it('never falls back when set to Deepgram only', () => {
    const { r, statuses } = make({ sttEngine: 'deepgram' });
    r.start([]);
    r.onDeepgram({ state: 'offline' });
    expect(r.whisperOn).toBe(false);
    expect(statuses.at(-1).state).toBe('offline');
  });
});

// Picks the speech-to-text engine. In "auto" mode Deepgram (cloud) is used, and Whisper
// (on this PC) takes over whenever Deepgram can't listen: no internet, no key, or a
// dropped connection. Deepgram keeps reconnecting in the background and takes back over.
const { DeepgramStream } = require('./deepgram');
const { WhisperStream } = require('./whisper');

class SpeechRouter {
  constructor({ getKey, getSettings, cacheDir, onTranscript, onStatus, log }) {
    this.getSettings = getSettings;
    this.onStatus = onStatus;
    this.log = log;
    this.mode = 'auto';
    this.dgState = 'off';
    this.whisperOn = false;
    this.dg = new DeepgramStream({
      getKey,
      log,
      onTranscript: (t) => {
        if (!this.whisperOn) onTranscript({ ...t, engine: 'deepgram' });
      },
      onStatus: (s) => this.onDeepgram(s),
    });
    this.whisper = new WhisperStream({
      cacheDir,
      log,
      onTranscript: (t) => {
        if (this.whisperOn) onTranscript(t);
      },
      onStatus: (s) => this.onWhisper(s),
    });
  }

  start(keyterms) {
    const s = this.getSettings();
    this.mode = s.sttEngine || 'auto';
    this.whisper.size = s.whisperModel || 'base';
    if (this.mode === 'whisper') return this.startWhisper();
    this.dg.start(keyterms);
  }

  startWhisper() {
    if (this.whisperOn) return;
    this.whisperOn = true;
    this.log('whisper on');
    this.whisper.start();
  }

  stopWhisper() {
    if (!this.whisperOn) return;
    this.whisperOn = false;
    this.whisper.stop();
    this.log('whisper off');
  }

  onDeepgram(s) {
    this.dgState = s.state;
    if (this.mode !== 'auto') return this.onStatus(s);
    if (s.state === 'listening') {
      this.stopWhisper();
      return this.onStatus(s);
    }
    if (s.state === 'offline' || s.state === 'error') {
      this.startWhisper();
      return; // Whisper reports its own status
    }
    if (s.state === 'off' && !this.whisperOn) return this.onStatus(s);
    if (s.state === 'connecting' && !this.whisperOn) return this.onStatus(s);
  }

  onWhisper(s) {
    if (!this.whisperOn) return;
    if (this.mode === 'auto' && s.state === 'listening') {
      return this.onStatus({ state: 'local', engine: 'whisper', message: 'No connection to Deepgram. Using offline speech on this PC.' });
    }
    if (this.mode === 'auto' && s.state === 'error') {
      return this.onStatus({ state: 'offline', message: 'No connection, and the offline speech model is not downloaded yet.' });
    }
    this.onStatus({ ...s, engine: 'whisper' });
  }

  send(chunk) {
    this.dg.send(chunk);
    if (this.whisperOn) this.whisper.send(chunk);
  }

  stop() {
    this.stopWhisper();
    this.dg.stop();
    this.onStatus({ state: 'off' });
  }
}

module.exports = { SpeechRouter };

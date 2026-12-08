// Streams mic audio (sent from the renderer) to Deepgram Nova-3 over WebSocket.
// The API key never leaves the main process.
const WebSocket = require('ws');

class DeepgramStream {
  constructor({ getKey, onTranscript, onStatus, log }) {
    this.getKey = getKey;
    this.onTranscript = onTranscript;
    this.onStatus = onStatus;
    this.log = log;
    this.ws = null;
    this.wanted = false;
    this.keyterms = [];
    this.retry = 0;
    this.retryTimer = null;
    this.keepAlive = null;
    this.queue = [];
  }

  url() {
    const p = new URLSearchParams({
      model: 'nova-3',
      language: 'en',
      smart_format: 'true',
      punctuate: 'true',
      interim_results: 'true',
      endpointing: '300',
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
    });
    for (const k of this.keyterms.slice(0, 50)) p.append('keyterm', k);
    return 'wss://api.deepgram.com/v1/listen?' + p.toString();
  }

  start(keyterms = []) {
    this.keyterms = keyterms;
    this.wanted = true;
    this.retry = 0;
    this.connect();
  }

  connect() {
    clearTimeout(this.retryTimer);
    const key = this.getKey();
    if (!key) {
      this.onStatus({ state: 'error', message: 'Add your Deepgram API key in Settings.' });
      this.wanted = false;
      return;
    }
    this.onStatus({ state: 'connecting' });
    const ws = new WebSocket(this.url(), { headers: { Authorization: `Token ${key}` } });
    this.ws = ws;

    ws.on('open', () => {
      this.retry = 0;
      // Map Deepgram's audio clock to wall-clock time, for measuring tick delay after speech ends.
      // Queued chunks are ~100 ms each and were captured before now.
      this.audioBase = Date.now() - this.queue.length * 100;
      this.onStatus({ state: 'listening' });
      this.log('deepgram open');
      for (const chunk of this.queue.splice(0)) ws.send(chunk);
      clearInterval(this.keepAlive);
      this.keepAlive = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'KeepAlive' }));
      }, 8000);
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (msg.type !== 'Results') return;
      const alt = msg.channel && msg.channel.alternatives && msg.channel.alternatives[0];
      if (!alt || !alt.transcript) return;
      const spokenEnd = this.audioBase && typeof msg.start === 'number'
        ? Math.round(this.audioBase + (msg.start + (msg.duration || 0)) * 1000)
        : null;
      this.onTranscript({ text: alt.transcript, isFinal: !!msg.is_final, at: Date.now(), spokenEnd });
    });

    ws.on('unexpected-response', (_req, res) => {
      const auth = res.statusCode === 401 || res.statusCode === 403;
      this.log(`deepgram http ${res.statusCode}`);
      if (auth) {
        this.wanted = false;
        this.onStatus({ state: 'error', message: 'Deepgram rejected the API key. Check it in Settings.' });
      }
    });

    ws.on('error', (err) => this.log('deepgram error ' + err.message));

    ws.on('close', (code) => {
      clearInterval(this.keepAlive);
      if (this.ws === ws) this.ws = null;
      this.log('deepgram close ' + code);
      if (!this.wanted) {
        this.onStatus({ state: 'off' });
        return;
      }
      // Offline fallback: show banner, keep manual controls, reconnect with backoff.
      const delay = Math.min(15000, 1000 * 2 ** this.retry++);
      this.onStatus({ state: 'offline', message: `Connection lost. Reconnecting in ${Math.round(delay / 1000)}s…` });
      this.retryTimer = setTimeout(() => this.wanted && this.connect(), delay);
    });
  }

  send(chunk) {
    if (!this.wanted) return;
    const buf = Buffer.from(chunk);
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(buf);
    else if (this.queue.length < 50) this.queue.push(buf); // ~5s of audio while (re)connecting
  }

  stop() {
    this.wanted = false;
    this.queue = [];
    clearTimeout(this.retryTimer);
    clearInterval(this.keepAlive);
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: 'CloseStream' }));
        this.ws.close();
      } catch {
        /* ignore */
      }
    }
    this.ws = null;
    this.onStatus({ state: 'off' });
  }
}

module.exports = { DeepgramStream };

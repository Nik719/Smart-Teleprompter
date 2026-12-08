// Captures only the selected microphone (never system audio) as 16 kHz mono 16-bit PCM.
const WORKLET = `
class PcmWriter extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Int16Array(1600); this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      const s = Math.max(-1, Math.min(1, ch[i]));
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff;
      if (this.n === this.buf.length) {
        this.port.postMessage(this.buf.buffer.slice(0));
        this.n = 0;
      }
    }
    return true;
  }
}
registerProcessor('pcm-writer', PcmWriter);
`;

export async function listMics() {
  try {
    const s = await navigator.mediaDevices.getUserMedia({ audio: true });
    s.getTracks().forEach((t) => t.stop());
  } catch {
    /* labels stay hidden without permission */
  }
  const devices = await navigator.mediaDevices.enumerateDevices();
  return devices.filter((d) => d.kind === 'audioinput');
}

export async function startMic(deviceId, onChunk, onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: deviceId && deviceId !== 'default' ? { exact: deviceId } : undefined,
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });
  const ctx = new AudioContext({ sampleRate: 16000 });
  const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
  await ctx.audioWorklet.addModule(url);
  URL.revokeObjectURL(url);
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'pcm-writer');
  node.port.onmessage = (e) => {
    onChunk(e.data);
    if (onLevel) {
      const a = new Int16Array(e.data);
      let peak = 0;
      for (let i = 0; i < a.length; i += 8) peak = Math.max(peak, Math.abs(a[i]));
      onLevel(peak / 0x8000);
    }
  };
  src.connect(node);
  // Not connected to the speakers: nothing is played back.
  return async () => {
    src.disconnect();
    node.disconnect();
    stream.getTracks().forEach((t) => t.stop());
    await ctx.close();
  };
}

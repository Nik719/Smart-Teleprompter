// Keeps the last few seconds of speech and runs matching. Shared by the app and the mock-call tests.
import { findMatch } from './matcher.js';
import { candidates, strictTargets, tick } from './session.js';

export const SPEECH_WINDOW_MS = 12000;

export class SpeechTracker {
  constructor(windowMs = SPEECH_WINDOW_MS) {
    this.windowMs = windowMs;
    this.reset();
  }

  reset() {
    this.finals = [];
    this.interim = '';
    this.consumed = '';
  }

  /** Add a transcript event; returns the recent speech text. */
  push({ text, isFinal, at }) {
    // Drop the part of an utterance that already produced a tick.
    if (this.consumed && text.startsWith(this.consumed)) text = text.slice(this.consumed.length);
    if (isFinal) {
      this.finals.push({ text, at });
      this.interim = '';
      this.consumed = '';
    } else {
      this.interim = text;
    }
    const cutoff = at - this.windowMs;
    this.finals = this.finals.filter((f) => f.at >= cutoff);
    return this.recent();
  }

  recent() {
    return [...this.finals.map((f) => f.text), this.interim].join(' ').trim();
  }

  /** Clear speech that produced a tick so it can't tick another point. */
  consume(event) {
    this.finals = [];
    if (!event.isFinal) this.consumed = event.text;
    this.interim = '';
  }

  /**
   * Feed one transcript event and tick a point if the speech matches. The app does the same steps.
   * Returns { live, ticked: index|null, matched, recent }.
   */
  handle(event, points, live, sensitivity) {
    const recent = this.push(event);
    const m = findMatch(points, candidates(points, live), recent, sensitivity, strictTargets(points, live));
    if (!m) return { live, ticked: null, recent };
    this.consume(event);
    return { live: tick(points, live, m.index, 'voice', event.at), ticked: m.index, matched: m.matched, recent };
  }
}

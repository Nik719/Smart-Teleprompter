// Keeps the last few seconds of speech and runs matching. Shared by the app and the mock-call tests.
import { findMatch } from './matcher.js';
import { meaningMatch } from './meaning.js';
import { candidates, strictTargets, tick, currentIndex } from './session.js';

export function meaningTargets(points, live) {
  const out = [];
  const cur = currentIndex(points, live);
  if (cur >= 0 && live.status[points[cur].id] !== 'covered') out.push(cur);
  points.forEach((p, i) => live.status[p.id] === 'skipped' && i !== cur && out.push(i));
  return out;
}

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

  /**
   * Matching by meaning, for a finished sentence that keywords did not tick.
   * Returns { live, ticked: index|null, score }.
   */
  async handleMeaning(event, points, live, sensitivity, embed) {
    if (!event.isFinal || !embed) return { live, ticked: null };
    const m = await meaningMatch({
      points,
      // Meaning is fuzzier than keywords, so it never jumps ahead: only the current point,
      // or a skipped point you come back to, can be ticked this way.
      candidateIdx: meaningTargets(points, live),
      sentence: event.text,
      embed,
      sensitivity,
    });
    if (!m) return { live, ticked: null };
    this.finals = [];
    return { live: tick(points, live, m.index, 'meaning', event.at), ticked: m.index, score: m.score };
  }
}

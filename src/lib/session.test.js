import { describe, it, expect } from 'vitest';
import { pointsFromText, startLive, tick, untickLast, move, candidates, summary, syncLive, makePoint } from './session.js';

const points = pointsFromText('1. Budget\n- Decision makers\n* Timeline\n\nTools\nSuccess metrics\nPricing concerns');

describe('session', () => {
  it('turns 6 pasted lines into 6 points, stripping bullets', () => {
    expect(points.map((p) => p.text)).toEqual(['Budget', 'Decision makers', 'Timeline', 'Tools', 'Success metrics', 'Pricing concerns']);
  });
  it('moves to the next open point after a tick', () => {
    let live = startLive(points);
    live = tick(points, live, 0, 'voice');
    expect(live.currentId).toBe(points[1].id);
  });
  it('marks skipped points when a later one is covered', () => {
    let live = startLive(points);
    live = tick(points, live, 2, 'voice');
    expect(live.status[points[0].id]).toBe('skipped');
    expect(live.status[points[1].id]).toBe('skipped');
    expect(live.currentId).toBe(points[3].id);
    // skipped points stay checkable by voice
    expect(candidates(points, live)).toEqual([3, 4, 5, 0, 1]);
    live = tick(points, live, 0, 'voice');
    expect(live.status[points[0].id]).toBe('covered');
    expect(live.currentId).toBe(points[3].id);
  });
  it('only checks the current point and the next 2', () => {
    expect(candidates(points, startLive(points))).toEqual([0, 1, 2]);
  });
  it('undoes the last tick including skips', () => {
    let live = startLive(points);
    live = tick(points, live, 2);
    live = untickLast(live);
    expect(Object.values(live.status).every((s) => s === 'open')).toBe(true);
    expect(live.currentId).toBe(points[0].id);
  });
  it('moves next and previous over covered points', () => {
    let live = startLive(points);
    live = tick(points, live, 1);
    live = move(points, live, -1);
    expect(live.currentId).toBe(points[0].id);
    live = move(points, live, 1);
    expect(live.currentId).toBe(points[2].id);
  });
  it('summarises covered, skipped and untouched', () => {
    let live = startLive(points);
    live = tick(points, live, 1);
    const s = summary(points, live);
    expect([s.covered.length, s.skipped.length, s.untouched.length]).toEqual([1, 1, 4]);
  });
  it('keeps status when points are edited during the call', () => {
    let live = tick(points, startLive(points), 0);
    const edited = [...points, makePoint('New point')];
    live = syncLive(live, edited);
    expect(live.status[points[0].id]).toBe('covered');
    expect(live.status[edited[6].id]).toBe('open');
  });
});

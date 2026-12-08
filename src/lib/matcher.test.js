import { describe, it, expect } from 'vitest';
import { suggestKeywords, findMatch, keywordHit, tokenize, stem } from './matcher.js';

const pts = [
  'What is your budget for this project?',
  'Who are the decision makers on your team?',
  'What timeline are you working towards?',
  'Which tools do you currently use for invoicing?',
  'How do you measure success after launch?',
  'Any concerns about pricing or contracts?',
].map((text, i) => ({ id: String(i), text, keywords: suggestKeywords(text) }));

describe('suggestKeywords', () => {
  it('gives 2 to 5 keywords for each point', () => {
    for (const p of pts) {
      expect(p.keywords.length).toBeGreaterThanOrEqual(2);
      expect(p.keywords.length).toBeLessThanOrEqual(5);
    }
  });
  it('drops stopwords', () => {
    expect(suggestKeywords('What is your budget for this project?')).toEqual(['budget', 'project']);
  });
});

describe('matching', () => {
  it('stems plurals and verb forms', () => {
    expect(stem('pricing')).toBe(stem('prices'));
    expect(keywordHit('timeline', tokenize('what timelines are we looking at').map(stem))).toBe(true);
  });
  it('ticks the point being said', () => {
    expect(findMatch(pts, [0, 1, 2], 'so roughly what budget do you have set aside for the project', 'medium').index).toBe(0);
  });
  it('needs 2 keyword hits at medium, 1 at high', () => {
    expect(findMatch(pts, [0, 1, 2], 'tell me about the budget', 'medium')).toBeNull();
    expect(findMatch(pts, [0, 1, 2], 'tell me about the budget', 'high').index).toBe(0);
  });
  it('tolerates small speech-to-text errors', () => {
    expect(findMatch(pts, [3, 4, 5], 'which tool do you use for invoices today', 'medium').index).toBe(3);
  });
  it('can tick a look-ahead point (which marks earlier ones skipped elsewhere)', () => {
    expect(findMatch(pts, [0, 1, 2], 'what timeline are you working toward', 'medium').index).toBe(2);
  });
  it('ignores points outside the candidate set', () => {
    expect(findMatch(pts, [0, 1, 2], 'any concerns about pricing or the contract', 'medium')).toBeNull();
  });
  it('does not tick on small talk', () => {
    const chatter = 'hi how are you doing today, great weather, can you hear me okay, let me share my screen';
    expect(findMatch(pts, [0, 1, 2, 3, 4, 5], chatter, 'medium')).toBeNull();
  });
});

describe('tuning from mock calls', () => {
  it('needs keywords close together, not scattered across sentences', () => {
    const p = [{ id: 'a', text: 'Three causes of alert fatigue', keywords: ['three', 'causes', 'alert', 'fatigue'] }];
    expect(findMatch(p, [0], 'a story from three in the morning. nobody noticed for an hour because we had become numb to the pager alerts', 'medium')).toBeNull();
    expect(findMatch(p, [0], 'there are three main causes of alert fatigue', 'medium').index).toBe(0);
  });
  it('asks look-ahead points for one more keyword', () => {
    const p = [{ id: 'a', text: 'How is adoption going?', keywords: ['adoption', 'going'] }, { id: 'b', text: 'Any open support tickets?', keywords: ['open', 'support', 'tickets'] }];
    expect(findMatch(p, [0, 1], 'i saw a support ticket come in yesterday', 'medium', new Set([1]))).toBeNull();
    expect(findMatch(p, [0, 1], 'i saw a support ticket come in yesterday', 'medium')).not.toBeNull();
  });
});

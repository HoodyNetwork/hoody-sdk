// The eval set itself: 100 different situations, each one a real doubt or a tool the Hub does not know, each answerable.
import { describe, expect, it } from 'vitest';
import { GROUPS } from '../activities';
import { questionOf, sentTitle } from '../wire';
import raw from './cases.json';
import { cases, judged, knownOf, reachable } from './cases';

const CASES = cases();

describe('the 100 situations', () => {
  it('are 100, each with its own name and with groups this Hub has', () => {
    expect(CASES).toHaveLength(100);
    expect(new Set(CASES.map((c) => c.id)).size).toBe(100);
    for (const c of raw) for (const g of c.ok) expect(GROUPS, `${c.id}: ${g}`).toContain(g);
    // Nearly every group is wanted somewhere.
    expect(new Set(CASES.flatMap((c) => c.ok)).size).toBeGreaterThanOrEqual(12);
  });
  it('can each be answered right: a fitting phrase is offered, or "none of these" is right', () => {
    for (const c of CASES) expect(c.none === true || reachable(c).length > 0, c.id).toBe(true);
  });
  it('have titles that go out as they are, and requests within the agent\'s limits', () => {
    for (const c of CASES) {
      expect(sentTitle(c.title), c.id).toBe(c.title);
      const q = questionOf(knownOf(c), true);
      expect(Object.keys(q.questions.activity!.criteria).length, c.id).toBeLessThanOrEqual(255);
    }
  });
  it('are judged by group', () => {
    const c = CASES.find((x) => x.id === 'write-01')!;
    expect([judged(c, 'writing_text'), judged(c, 'building_game'), judged(c, null)]).toEqual(['right', 'wrong', 'none']);
    expect(judged(CASES.find((x) => x.id === 'other-07')!, null)).toBe('right');
  });
});

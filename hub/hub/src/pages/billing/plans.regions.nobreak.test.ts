// Vitest: the Compare table gives each location a line of its own: the flag and its name in one piece that never breaks
// between words, and no separator, so no line starts with a bare name or ends in a "·".
import { afterEach, describe, expect, it, vi } from 'vitest';
import { regionLine } from './parts/PlansCompare';
import type { PlanRegion } from './plans-regions';
import type * as Kit from '@kit';

const dir = vi.hoisted(() => ({ now: 'ltr' as 'ltr' | 'rtl' }));
vi.mock('@kit', async (importOriginal) => ({ ...(await importOriginal<typeof Kit>()), hubDir: () => dir.now }));
afterEach(() => {
  dir.now = 'ltr';
});

const R = (id: string, country: string, name: string): PlanRegion => ({ id, country, name });

describe('regionLine', () => {
  const lines = [R('sg', 'SG', 'Singapore'), R('ny', 'US', 'New York, United States'), R('de', 'DE', 'Frankfurt, Germany')].map(regionLine);
  it('keeps every location whole, its flag first and no separator', () => {
    expect(lines.map((l) => l.replace(/\u00a0/g, ' '))).toEqual(['🇸🇬\u2002\u2060Singapore', '🇺🇸\u2002\u2060New York, United States', '🇩🇪\u2002\u2060Frankfurt, Germany']);
    for (const l of lines) expect(l).not.toContain('·');
  });
  it('has no ordinary space and no en space without its joiner: nothing in a line lets it break', () => {
    for (const l of lines) {
      expect(l).not.toMatch(/ /);
      expect(l).not.toMatch(/\u2002(?!\u2060)/);
    }
  });
  it('a location with no country code has no flag and no stray space', () => {
    expect(regionLine(R('x', '', 'Somewhere'))).toBe('Somewhere');
  });
  it('right to left, a mark keeps the flag out of the name\'s Latin run, so it stands before it', () => {
    dir.now = 'rtl';
    expect(regionLine(R('de', 'DE', 'Frankfurt'))).toBe('🇩🇪\u2002\u2060\u200fFrankfurt');
    expect(regionLine(R('x', '', 'Somewhere'))).toBe('Somewhere');
  });
});

describe('a plan whose locations cannot be read', () => {
  it('a failed read is "not readable right now"; one the Hub refused itself (an access key without the right) says that, and never points at the checkout', async () => {
    const { planRegions } = await import('./plans-regions');
    const strings = (await import('./strings.en.json')).default as Record<string, string>;
    const failed = { isPending: false, isError: true, data: undefined };
    expect(planRegions(failed)).toEqual({ state: 'unknown' });
    expect(planRegions(failed, true)).toEqual({ state: 'refused' });
    // Refused is about a failed read only: a list that was read is the list.
    expect(planRegions({ isPending: false, isError: false, data: [] }, true)).toEqual({ state: 'list', regions: [] });
    expect(strings['plans.regionsRefused']).not.toMatch(/checkout/i);
  });
});

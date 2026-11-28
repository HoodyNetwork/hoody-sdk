// Vitest: picker names sort by the Hub's language, never the browser's default locale.
import { describe, expect, it, vi } from 'vitest';

const hub = { locale: 'en' };
vi.mock('@kit/pure', async (orig) => ({ ...(await orig<Record<string, unknown>>()), hubLocale: () => hub.locale }));

const { sortedViews } = await import('./pickers');

describe('picker order follows hubLocale()', () => {
  it('Swedish puts Ö after Z; English keeps it with O', () => {
    const list = [{ name: 'Zeta' }, { name: 'Öst' }, { name: 'Omega' }];
    hub.locale = 'en';
    expect(sortedViews(list).map((x) => x.name)).toEqual(['Omega', 'Öst', 'Zeta']);
    hub.locale = 'sv';
    expect(sortedViews(list).map((x) => x.name)).toEqual(['Omega', 'Zeta', 'Öst']);
  });
});

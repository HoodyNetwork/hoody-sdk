// Vitest: the order a name typed alone is checked under the endings on sale (the endings the name suggests, then the
// popular ones, then the rest: cheapest first year first, a renewal that jumps last), the names typed alone taking
// turns behind the full names typed, and how far a search got. Also the Cheapest first year order (every ending on
// sale by its first-year price as charged).
import { describe, expect, it } from 'vitest';
import { CHECK_MAX, FIND_AUTO, FIND_BATCH, POPULAR_ENDINGS, cheapestEndings, findQueue, firstBatches, liveOffers, namesOf, nextOfferEnd, parseTlds, popularEndings, rankByFirstYear, rankEndings, renewJumps, turnsAnswered, type Tld } from './logic';
import strings from './strings.en.json';

/** A catalogue as the API sends it: each ending with its first-year price (and renewal, and a running discount). */
function catalogue(rows: readonly { tld: string; register?: number | null; renew?: number; discount?: number; rank?: unknown }[]): Tld[] {
  const items = rows.map((r) => ({
    tld: r.tld, modes: ['own_name'], currency: 'USD', register_cents: r.register === undefined ? 1000 : r.register, renew_cents: r.renew ?? r.register ?? 1000,
    post_expiry_renew_cents: 1000, restore_cents: 9999,
    first_year_discount: r.discount === undefined ? null : { register_cents: r.discount, list_register_cents: r.register ?? 1000, ends_at: '2027-06-01T00:00:00.000Z' },
    grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false,
    ...(r.rank !== undefined ? { popularity_rank: r.rank } : {}),
  }));
  const parsed = parseTlds({ items });
  if (!parsed) throw new Error('catalogue did not parse');
  return parsed;
}

describe('the endings a name typed alone is checked under, most likely first', () => {
  it('the endings the name suggests come first (at least 3 letters, at its start or end, the longest first)', () => {
    const tlds = catalogue([{ tld: 'com' }, { tld: 'hosting' }, { tld: 'host' }, { tld: 'agent' }, { tld: 'ai' }, { tld: 'shop' }]);
    expect(rankEndings('agenthosting', tlds).slice(0, 3)).toEqual(['hosting', 'agent', 'com']);
    expect(rankEndings('hostingco', tlds).slice(0, 2)).toEqual(['hosting', 'host']);
    expect(rankEndings('myshop', tlds)[0]).toBe('shop');
    // A two-letter ending is never a suggestion, even at the name's end ("ai" in "domainai"): it waits its popular turn.
    expect(rankEndings('domainai', tlds).indexOf('ai')).toBeGreaterThan(rankEndings('domainai', tlds).indexOf('com'));
  });

  it('then the popular endings, in their order', () => {
    const tlds = catalogue([{ tld: 'zz', register: 100 }, { tld: 'dev' }, { tld: 'net' }, { tld: 'com' }, { tld: 'io' }]);
    expect(rankEndings('ada', tlds)).toEqual(['com', 'net', 'io', 'dev', 'zz']);
    expect(POPULAR_ENDINGS.slice(0, 7)).toEqual(['com', 'net', 'org', 'io', 'ai', 'si', 'dev']);
  });

  it('si, once on sale, comes right after ai', () => {
    const tlds = catalogue([{ tld: 'dev' }, { tld: 'si' }, { tld: 'zz', register: 100 }, { tld: 'ai' }, { tld: 'com' }]);
    expect(rankEndings('ada', tlds)).toEqual(['com', 'ai', 'si', 'dev', 'zz']);
    expect(rankEndings('ada', catalogue([{ tld: 'dev' }, { tld: 'si', register: null }, { tld: 'ai' }]))).toEqual(['ai', 'dev']);
  });

  it('then the rest: cheapest first year first (a running discount counted), then by name; a renewal that jumps last', () => {
    const tlds = catalogue([
      { tld: 'pricey', register: 5000 },
      { tld: 'cheap', register: 900 },
      { tld: 'sale', register: 4000, renew: 900, discount: 500 },
      { tld: 'jumpy', register: 200, renew: 3000 },
      { tld: 'alpha', register: 900 },
    ]);
    expect(rankEndings('ada', tlds)).toEqual(['sale', 'alpha', 'cheap', 'pricey', 'jumpy']);
  });

  it('the catalogue\'s own ranking replaces POPULAR_ENDINGS when it ranks any ending; the endings the name suggests still come first', () => {
    const tlds = catalogue([
      { tld: 'com', rank: 3 }, { tld: 'dev', rank: 1 }, { tld: 'net' }, { tld: 'shop', rank: 2 }, { tld: 'zz', register: 100 }, { tld: 'io', rank: 2 },
    ]);
    // Ranked (1, then 2 by name, then 3), then the rest by price: net (a popular ending of the page, unranked here) is not lifted.
    expect(rankEndings('ada', tlds)).toEqual(['dev', 'io', 'shop', 'com', 'zz', 'net']);
    expect(rankEndings('myshop', tlds)).toEqual(['shop', 'dev', 'io', 'com', 'zz', 'net']);
    expect(parseTlds({ items: [] })).toEqual([]);
  });

  it('no rank anywhere (an older API), or ranks that are not whole numbers from 1: POPULAR_ENDINGS, and the rows stay readable', () => {
    const order = ['zz', 'net', 'com', 'dev'];
    expect(rankEndings('ada', catalogue(order.map((tld) => ({ tld }))))).toEqual(['com', 'net', 'dev', 'zz']);
    for (const bad of [0, -1, 1.5, '1', null]) {
      const tlds = catalogue(order.map((tld) => ({ tld, rank: bad })));
      expect(tlds.every((r) => r.popularityRank === null), String(bad)).toBe(true);
      expect(rankEndings('ada', tlds), String(bad)).toEqual(['com', 'net', 'dev', 'zz']);
    }
  });

  it('the popular strip: the catalogue\'s ranked endings (as many as the page shows) when it ranks any, else the page\'s own list', () => {
    const strip = ['com', 'net', 'org'];
    const ranked = catalogue([{ tld: 'net' }, { tld: 'dev', rank: 2 }, { tld: 'app', rank: 1 }, { tld: 'io', rank: 2 }, { tld: 'shop', rank: 9 }]);
    expect(popularEndings(ranked, strip)).toEqual(['app', 'dev', 'io']);
    expect(popularEndings(catalogue([{ tld: 'net' }, { tld: 'dev' }]), strip)).toEqual(strip);
    expect(popularEndings(undefined, strip)).toEqual(strip);
  });

  it('the popular strip counts only endings on sale: an unpriced ranked ending is skipped, and alone it leaves the page\'s list', () => {
    const six = ['com', 'net', 'org', 'dev', 'app', 'ai'];
    expect(popularEndings(catalogue([{ tld: 'zz', register: null, rank: 1 }, { tld: 'net' }]), six)).toEqual(six);
    const seven = catalogue([
      { tld: 'Zz', register: null, rank: 1 }, { tld: 'COM', rank: 2 }, { tld: 'net', rank: 3 }, { tld: 'org', rank: 4 },
      { tld: 'io', rank: 5 }, { tld: 'ai', rank: 6 }, { tld: 'dev', rank: 7 },
    ]);
    expect(popularEndings(seven, six)).toEqual(['com', 'net', 'org', 'io', 'ai', 'dev']);
  });

  it('an ending with no register price is never offered', () => {
    expect(rankEndings('ada', catalogue([{ tld: 'com' }, { tld: 'dead', register: null }]))).toEqual(['com']);
  });
});

describe('the queue of a search', () => {
  const twelve = catalogue(['com', 'net', 'org', 'io', 'ai', 'dev', 'app', 'co', 'xyz', 'me', 'tech', 'site'].map((tld) => ({ tld })));

  it('full names typed come first and are never cut; the names typed alone then take turns', () => {
    const q = findQueue(namesOf('ada byron example.dev'), twelve);
    expect(q.names.slice(0, 5)).toEqual(['example.dev', 'ada.com', 'byron.com', 'ada.net', 'byron.net']);
    expect(q.names).toHaveLength(1 + 2 * 12);
    expect(q.bare).toBe(2);
    expect(q.endings).toBe(12);
  });

  it('a name already in the queue is not repeated', () => {
    const q = findQueue(namesOf('ada.net ada'), twelve);
    expect(q.names.filter((n) => n === 'ada.net')).toHaveLength(1);
    expect(q.names[0]).toBe('ada.net');
  });

  it('with no ending on sale a name typed alone is left out and said so; the full names still go', () => {
    expect(findQueue(namesOf('ada example.dev'), [])).toMatchObject({ names: ['example.dev'], noEndings: true });
    expect(findQueue(namesOf('ada'), [])).toMatchObject({ names: [], noEndings: true });
  });

  it('the first batches: one request of FIND_BATCH names (the most one check takes), full names typed first', () => {
    expect([FIND_AUTO, FIND_BATCH, CHECK_MAX]).toEqual([10, 10, 10]);
    expect(firstBatches(findQueue(['ada'], twelve))).toEqual([['ada.com', 'ada.net', 'ada.org', 'ada.io', 'ada.ai', 'ada.dev', 'ada.app', 'ada.co', 'ada.xyz', 'ada.me']]);
    const nine = Array.from({ length: 9 }, (_, i) => `n${i}.com`);
    expect(firstBatches(findQueue([...nine, 'ada'], twelve))).toEqual([[...nine, 'ada.com']]);
    const ten = Array.from({ length: 10 }, (_, i) => `n${i}.com`);
    expect(firstBatches(findQueue(ten, twelve))).toEqual([ten]);
    expect(firstBatches(findQueue(['ada.com'], twelve))).toEqual([['ada.com']]);
  });

  it('how far the names typed alone got: the turns whose names have all answered, from the first', () => {
    const q = findQueue(namesOf('ada byron'), twelve);
    expect(turnsAnswered(q, new Set(['ada.com']))).toBe(0);
    expect(turnsAnswered(q, new Set(['ada.com', 'byron.com', 'ada.net']))).toBe(1);
    expect(turnsAnswered(q, new Set(['ada.com', 'byron.com', 'ada.net', 'byron.net']))).toBe(2);
    // A gap does not stop the count: turns 1 and 3 complete, turn 2 not.
    expect(turnsAnswered(q, new Set(['ada.com', 'byron.com', 'ada.org', 'byron.org']))).toBe(2);
  });

  it('a turn a full name typed already stands for counts only once that name is checked; no name typed alone counts 0', () => {
    const q = findQueue(namesOf('ada.com ada'), twelve);
    expect(q.names[0]).toBe('ada.com');
    expect(turnsAnswered(q, new Set())).toBe(0);
    expect(turnsAnswered(q, new Set(['ada.com']))).toBe(1);
    expect(turnsAnswered(q, new Set(['ada.com', 'ada.net']))).toBe(2);
    expect(turnsAnswered(findQueue(namesOf('ada.com byron.dev'), twelve), new Set(['ada.com', 'byron.dev']))).toBe(0);
  });
});

describe('Cheapest first year: every ending on sale, the lowest first year first', () => {
  const shop = catalogue([
    { tld: 'com', register: 1899, rank: 1 },
    { tld: 'hosting', register: 3000 },
    { tld: 'xyz', register: 1499, renew: 1499, discount: 199 },
    { tld: 'jumpy', register: 300, renew: 3000 },
    { tld: 'beta', register: 900 },
    { tld: 'alpha', register: 900 },
    { tld: 'free', register: 0, renew: 1000 },
    { tld: 'dead', register: null },
  ]);

  it('ranks by the first year as charged (a discount counted, 0 first), ties by name, the unpriced left out', () => {
    expect(rankByFirstYear(shop)).toEqual(['free', 'xyz', 'jumpy', 'alpha', 'beta', 'com', 'hosting']);
    expect(rankByFirstYear(undefined)).toEqual([]);
  });

  it('includes the popular, the suggested and the dear-renewal endings; the renewal never moves an ending', () => {
    // "myhosting" would put hosting first under Suggested; the popular com would come next. Here neither is lifted.
    expect(rankEndings('myhosting', shop).slice(0, 2)).toEqual(['hosting', 'com']);
    const q = findQueue(['myhosting'], shop, 'cheapest');
    expect(q.names).toEqual(['free', 'xyz', 'jumpy', 'alpha', 'beta', 'com', 'hosting'].map((e) => `myhosting.${e}`));
    expect(q.endings).toBe(7);
  });

  it('each ending once, whatever its case (the first record of it)', () => {
    const twice = catalogue([{ tld: 'Zz', register: 500 }, { tld: 'zz', register: 100 }, { tld: 'aa', register: 300 }]);
    expect(rankByFirstYear(twice)).toEqual(['aa', 'zz']);
  });

  it('equal prices by name in plain character order, across the batch line', () => {
    // Twelve endings at one price, in the catalogue from "el" down to "ea".
    const flat = catalogue(Array.from({ length: 12 }, (_, i) => ({ tld: `e${String.fromCharCode(108 - i)}`, register: 1000 })));
    const q = findQueue(['ada'], flat, 'cheapest');
    expect(firstBatches(q)).toEqual([['ea', 'eb', 'ec', 'ed', 'ee', 'ef', 'eg', 'eh', 'ei', 'ej'].map((e) => `ada.${e}`)]);
    expect(q.names.slice(10)).toEqual(['ada.ek', 'ada.el']);
  });

  it('full names first and as typed; several names typed alone share the turns; a name typed in full counts once', () => {
    const q = findQueue(namesOf('ada byron example.dev ada.xyz'), shop, 'cheapest');
    expect(q.names.slice(0, 6)).toEqual(['example.dev', 'ada.xyz', 'ada.free', 'byron.free', 'byron.xyz', 'ada.jumpy']);
    expect(q.names.filter((n) => n === 'ada.xyz')).toHaveLength(1);
    expect(q.turnNames[1]).toEqual(['ada.xyz', 'byron.xyz']);
    expect(turnsAnswered(q, new Set(['ada.free', 'byron.free', 'ada.xyz', 'byron.xyz']))).toBe(2);
  });

  it('Suggested is unchanged by the choice (the default), and full names only make the same queue under either', () => {
    expect(findQueue(['ada'], shop)).toEqual(findQueue(['ada'], shop, 'suggested'));
    expect(findQueue(['ada.com', 'b.dev'], shop, 'cheapest')).toEqual(findQueue(['ada.com', 'b.dev'], shop));
    expect(findQueue(['ada'], [], 'cheapest')).toMatchObject({ names: [], noEndings: true });
  });

  it('a free first year that renews at a price is warned (and leads the low-priced row); free both years is not', () => {
    expect(renewJumps(0, 1000)).toBe(true);
    expect(renewJumps(0, 0)).toBe(false);
    expect(renewJumps(500, 1000)).toBe(true);
    expect(renewJumps(500, 999)).toBe(false);
    expect(renewJumps(0, null)).toBe(false);
    expect(cheapestEndings(shop, [], 10)[0]!.tld).toBe('free');
  });

  it('an offer past its end ranks by the list price; the next end is when the offers are read again', () => {
    const at = Date.parse('2026-12-21T12:00:00.000Z');
    const ends = (iso: string) => ({ registerCents: 99, listRegisterCents: 3000, endsAt: iso });
    const rows = catalogue([{ tld: 'over', register: 3000 }, { tld: 'soon', register: 3000 }, { tld: 'mid', register: 1000 }])
      .map((r) => (r.tld === 'over' ? { ...r, discount: ends('2026-12-21T11:00:00.000Z') } : r.tld === 'soon' ? { ...r, discount: ends('2026-12-21T13:00:00.000Z') } : r));
    expect(rankByFirstYear(rows)).toEqual(['over', 'soon', 'mid']);
    const live = liveOffers(rows, at);
    expect(rankByFirstYear(live)).toEqual(['soon', 'mid', 'over']);
    expect(live.find((r) => r.tld === 'soon')).toBe(rows.find((r) => r.tld === 'soon'));
    expect(nextOfferEnd(rows, at)).toBe(Date.parse('2026-12-21T13:00:00.000Z'));
    expect(rankByFirstYear(liveOffers(rows, Date.parse('2026-12-21T13:00:00.000Z')))).toEqual(['mid', 'over', 'soon']);
    expect(nextOfferEnd(rows, Date.parse('2026-12-21T13:00:00.000Z'))).toBeNull();
  });
});

describe('the words under the results', () => {
  it('say how many endings, in the order the ranking really has (no popularity claim), and stay short', () => {
    for (const key of ['find.more_one', 'find.more_other', 'find.moreEach_one', 'find.moreEach_other'] as const) {
      expect(strings[key]).toContain('{{count}} of {{total}} endings');
      expect(strings[key]).toContain('closest matches');
      expect(strings[key]).not.toContain('most popular');
      // The button's own words (Check more endings, the page's button for the next endings).
      expect(strings[key]).toContain(strings['find.checkMore']);
    }
    // Several names typed alone may be one ending apart: the shared count is "at least".
    expect(strings['find.moreEach_other']).toContain('at least');
    expect(strings['find.allChecked']).toContain('Every ending on offer');
    // One name typed alone: the completion note names it (also beside full names typed with it).
    expect(strings['find.allCheckedName']).toContain('Every ending on offer was checked for {{name}}');
    expect(strings['find.someUnchecked']).not.toContain(strings['find.checkMore']);
    expect(strings['find.checking']).toBe('Checking…');
    for (const key of ['find.more_other', 'find.moreEach_other', 'find.allChecked', 'find.paused', 'find.someUnchecked', 'find.checking'] as const) {
      expect(strings[key].length).toBeLessThanOrEqual(150);
    }
    // Also with the longest name a name typed alone can be (63 letters).
    expect(strings['find.allCheckedName'].replace('{{name}}', 'a'.repeat(63)).length).toBeLessThanOrEqual(150);
  });
});

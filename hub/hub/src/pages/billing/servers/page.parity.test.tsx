// Vitest: the market facts and orders the Servers page keeps. Every language says what happens to the computers after the
// term; the market's own order (featured, then cheapest) holds whatever order the rails arrive in; pressing Load more in
// the window of orders while a poll is out starts no second poll.
import { afterEach, describe, expect, it } from 'vitest';
import { commerce } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import orders from '../parts/orders/strings.en.json';
import { listings, pollReads } from './fixtures';
import { featuredOrder, orderCents } from './logic';
import page from '../page';

describe('the hold after the term', () => {
  it('every language says that the computers stop after 24 hours, but not where the hold is one day', () => {
    const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
    expect(Object.keys(files)).toHaveLength(12);
    for (const [file, words] of Object.entries(files)) {
      const held = Object.entries(words).filter(([k]) => k.startsWith('term.hold'));
      expect(held.length, file).toBeGreaterThan(1);
      for (const [k, text] of held) expect({ file, k, stops: text.includes('24') }).toEqual({ file, k, stops: !/(_zero|_one|\.none)$/.test(k) });
    }
  });
});

describe('the list order (featured, then cheapest)', () => {
  it('buyable before not for sale, in stock before pre-orders; in each, featured first, then the cheapest From price', () => {
    const sorted = featuredOrder(listings);
    const group = (l: (typeof listings)[number]) => (l.terms.length > 0 ? 0 : 2) + (l.kind === 'stock' ? 0 : 1);
    expect(sorted.map(group)).toEqual([...sorted.map(group)].sort((a, b) => a - b));
    expect(sorted[0]!.featured).toBe(true);
    let compared = 0;
    for (let i = 1; i < sorted.length; i += 1) {
      const [a, b] = [sorted[i - 1]!, sorted[i]!];
      if (group(a) !== group(b) || a.featured !== b.featured) continue;
      expect(orderCents(a) ?? Number.MAX_SAFE_INTEGER).toBeLessThanOrEqual(orderCents(b) ?? Number.MAX_SAFE_INTEGER);
      compared += 1;
    }
    // The sample market has many neighbors of the same group: the price rule is really exercised, not skipped.
    expect(compared).toBeGreaterThanOrEqual(5);
    // A cheaper server listed later still comes first, and the featured one stays on top whatever it costs.
    const [feat, cheap, dear] = [{ ...listings[0]!, featured: true, terms: [{ ...listings[0]!.terms[0]!, days: 30, priceCents: 90000, feeCents: 0, totalCents: 90000, sale: false }] }, { ...listings[1]!, featured: false, terms: [{ ...listings[1]!.terms[0]!, days: 30, priceCents: 1000, feeCents: 0, totalCents: 1000, sale: false }] }, { ...listings[2]!, featured: false, terms: [{ ...listings[2]!.terms[0]!, days: 30, priceCents: 5000, feeCents: 0, totalCents: 5000, sale: false }] }];
    expect(featuredOrder([dear, cheap, feat]).map((l) => l.id)).toEqual([feat.id, cheap.id, dear.id]);
    // Whatever order the rails arrive in: a pre-order listed before an in-stock server still sorts after it.
    const [o, st, u] = [listings.find((l) => l.id === 'o01')!, listings.find((l) => l.id === 'l02')!, listings.find((l) => l.id === 'u01')!];
    expect(featuredOrder([u, o, st]).map((l) => l.id)).toEqual(['l02', 'o01', 'u01']);
  });
});

describe('orders past what the walk reads at once', () => {
  // Core's walk reads RES.maxAuto pages of RES.page at once (5 x 200 live); one page here, so 450 rows need Load more.
  const { maxAuto: auto, intervalMs: interval } = commerce.RES;
  afterEach(() => {
    commerce.RES.maxAuto = auto;
    commerce.RES.intervalMs = interval;
  });
  const T = { timeout: 8000 };
  const loaded = (n: number) => orders.read.replace('{{n}}', String(n)).replace('{{all}}', '450');

  it('a Load more landing while a poll cycle is out starts no second cycle', async () => {
    commerce.RES.maxAuto = 1;
    commerce.RES.intervalMs = 100;
    pollReads.length = 0;
    // With a computer: for who has none the page reads the setup state too, and that reads the orders once more.
    await renderPage(page, { path: '/billing?view=plans&order=all', state: 'servers-res-poll-slow', shell: { realms: [], realmId: 'all', computers: [{ id: 'c1', name: 'atlas' }] } });
    const d = await screen.findByRole('dialog', { name: new RegExp(orders.title) }, T);
    await within(d).findByText(loaded(200), undefined, T);
    // The first cycle's page-0 read is out (it answers after 12 s: past the rest of the test even under load, under core's 20 s read bound).
    await waitFor(() => expect(pollReads.filter((o) => o === 0)).toHaveLength(2), T);
    await userEvent.click(within(d).getByRole('button', { name: orders.more }));
    await within(d).findByText(loaded(400), undefined, T);
    // Several intervals pass with the cycle still out: no other cycle reads page 0.
    await new Promise((r) => setTimeout(r, 800));
    expect(pollReads.filter((o) => o === 0)).toHaveLength(2);
  }, 40_000);
});

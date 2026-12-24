// Vitest: Find a domain's "More low-priced endings" row under the popular strip (Suggested). It lists the endings with
// the lowest first year (a running discount counted), cheapest first, and skips the popular ones; one that renews at
// twice the first year or more is among them, its card saying so with a warning. It is hidden while the catalogue loads
// or when it cannot be read, as the popular strip is.
// Under Cheapest first year an empty box shows one "Cheapest endings" row instead: the first endings that choice checks.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { resetFixtureServer } from './fixtures';
import { cheapestEndings, type Tld } from './logic';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const tld = (name: string, register: number | null, renew: number, discount?: number): Tld => ({
  tld: name, registerCents: register, renewCents: renew, discount: discount === undefined ? null : { registerCents: discount },
} as unknown as Tld);

describe('cheapestEndings', () => {
  const catalogue = [
    tld('com', 1000, 1000),
    tld('aa', 900, 900),
    tld('bb', 800, 800, 500),
    tld('hh', 800, 800, 300),
    tld('cc', 300, 300),
    tld('dd', 200, 900),
    tld('ee', null, 100),
    tld('ff', 500, 500),
  ];

  it('lists the lowest first year first (a discount counted, then by name), a dear renewal included, skipping the shown', () => {
    expect(cheapestEndings(catalogue, ['com'], 6).map((r) => r.tld)).toEqual(['dd', 'cc', 'hh', 'bb', 'ff', 'aa']);
  });

  it('keeps at most `count` and leaves out every shown ending, whatever its case', () => {
    expect(cheapestEndings(catalogue, ['CC', 'dd'], 2).map((r) => r.tld)).toEqual(['hh', 'bb']);
    expect(cheapestEndings(undefined, [], 6)).toEqual([]);
  });
});

const answer = (items: unknown[]): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data: { items } } });
const broken: FixtureAnswer = { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } };
const row = (name: string, register: number, renew = register, rank?: number) => ({
  tld: name, register_cents: register, renew_cents: renew, ...(rank !== undefined ? { popularity_rank: rank } : {}),
});
/** Two ranked popular endings (one the cheapest of all), seven others and one that renews dear. */
const CATALOGUE = [
  row('com', 100, 100, 1), row('net', 2000, 2000, 2),
  row('aa', 900), row('bb', 300), row('cc', 500), row('dd', 700), row('ee', 400), row('ff', 600), row('gg', 800),
  row('jump', 150, 1000),
];
/** The cards drawn under a heading, in order: right after it, or after the row it shares with See all prices. */
const cardsUnder = (heading: string): Element[] => {
  const at = screen.getByText(heading);
  const own = [...(at.nextElementSibling?.children ?? [])];
  return own.length > 0 && own.every((c) => /^\.[a-z]+/.test(c.textContent ?? '')) ? own : [...(at.parentElement?.nextElementSibling?.children ?? [])];
};
const endingsUnder = (heading: string): string[] => cardsUnder(heading).map((card) => card.textContent?.match(/^\.[a-z]+/)?.[0] ?? '');

describe('Find a domain: the "More low-priced endings" row (Suggested)', () => {
  it('shows six cards of the cheapest first years in price order, never a popular ending; a dear renewal is said with a warning', async () => {
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(screen.getByText(strings['find.moreLowPrices'])).toBeTruthy());
    expect(endingsUnder(strings['find.moreLowPrices'])).toEqual(['.jump', '.bb', '.ee', '.cc', '.ff', '.dd']);
    // .jump: $1.50 the first year, $10.00 after. Its card says so and warns; .bb renews at its price and does neither.
    const [jump, bb] = cardsUnder(strings['find.moreLowPrices']);
    expect(jump!.textContent).toContain(strings['price.renewsAt'].replace('{{price}}', '$10.00'));
    expect(jump!.querySelector('[class*="warn"]')).not.toBeNull();
    expect(bb!.querySelector('[class*="warn"]')).toBeNull();
    // Suggested is the choice a page opens with; "Cheapest endings" is the other choice's heading only.
    expect(screen.getByRole('radio', { name: strings['find.endings.suggested'] })).toBeChecked();
    expect(screen.queryByText(strings['find.cheapest'])).toBeNull();
  });

  it('each ending is a kit card (the look\'s corner and cut, its line drawn), and its "Lowest here" mark may wrap in a narrow card', async () => {
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await screen.findByText(strings['find.popular']);
    await waitFor(() => expect(screen.getByText(strings['find.moreLowPrices'])).toBeTruthy());
    const cards = [...cardsUnder(strings['find.popular']), ...cardsUnder(strings['find.moreLowPrices'])];
    expect(cards.length).toBeGreaterThanOrEqual(7); // the popular row (at least .com) and the six others
    for (const card of cards) {
      expect(card.hasAttribute('data-card-cut')).toBe(true);
      expect(card.querySelector('[data-card-edge]')).not.toBeNull();
    }
    const marks = screen.getAllByText(strings['price.lowestPopular']);
    expect(marks.length).toBeGreaterThan(0);
    for (const mark of marks) expect(mark.closest('[data-hx-tag]')?.className).toMatch(/tagWrap/);
  });

  it('Cheapest first year: one row of the six lowest first years, popular endings and dear renewals included and said', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await screen.findByText(strings['find.popular']);
    await user.click(screen.getByRole('radio', { name: strings['find.endings.cheapest'] }));
    await screen.findByText(strings['find.cheapest']);
    expect(endingsUnder(strings['find.cheapest'])).toEqual(['.com', '.jump', '.bb', '.ee', '.cc', '.ff']);
    expect(screen.queryByText(strings['find.popular'])).toBeNull();
    expect(screen.queryByText(strings['find.moreLowPrices'])).toBeNull();
    // .jump: $1.50 the first year, $10.00 after: its card says the renewal and warns of it (tip: twice or more).
    const jump = cardsUnder(strings['find.cheapest'])[1]!;
    expect(jump.textContent).toContain(strings['price.renewsAt'].replace('{{price}}', '$10.00'));
    expect(jump.querySelector('[class*="warn"]')).not.toBeNull();
    expect(cardsUnder(strings['find.cheapest'])[0]!.querySelector('[class*="warn"]')).toBeNull();
    // Nothing was checked: the choice only changes what an empty box shows.
    expect(screen.queryByText(strings['find.results'])).toBeNull();
    // Back to Suggested: the two rows again.
    await user.click(screen.getByRole('radio', { name: strings['find.endings.suggested'] }));
    await screen.findByText(strings['find.moreLowPrices']);
    expect(endingsUnder(strings['find.moreLowPrices'])).toEqual(['.jump', '.bb', '.ee', '.cc', '.ff', '.dd']);
  });

  it('is hidden while the catalogue is loading', async () => {
    const never = new Promise<FixtureAnswer>(() => {});
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => never)] });
    await screen.findByText(strings['find.lead']);
    expect(screen.queryByText(strings['find.popular'])).toBeNull();
    expect(screen.queryByText(strings['find.moreLowPrices'])).toBeNull();
  });

  it('is hidden when the catalogue cannot be read', async () => {
    let asked = 0;
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => { asked += 1; return broken; })] });
    await screen.findByText(strings['find.lead']);
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.queryByText(strings['find.popular'])).toBeNull();
    expect(screen.queryByText(strings['find.moreLowPrices'])).toBeNull();
  }, 30_000);
});

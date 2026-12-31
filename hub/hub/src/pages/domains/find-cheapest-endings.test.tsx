// Vitest: the endings on Find a domain. cheapestEndings lists the lowest first years (a running discount counted). On the
// web the whole price list stands under the field: popular endings first, one press sorts by first year, and an ending that
// renews at twice the first year or more warns. Which endings a bare name is checked with is chosen behind the filter sign.
// (The terminal keeps its choice under the field: find-cheapest.term.test.tsx.)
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
describe('Find a domain on the web: every ending with its prices, below the field', () => {
  const list = () => screen.findByRole('button', { name: /^\.com\b/ });
  const rows = () => [...document.querySelectorAll<HTMLElement>('#domains-endings li > button')];
  const shown = (): string[] => rows().flatMap((r) => r.textContent?.match(/^\.[a-z]+/)?.[0] ?? []);
  const rowOf = (name: string): HTMLElement => rows().find((r) => r.textContent?.startsWith(name))!;

  it('lists the popular endings first; a dear renewal stands beside its first year with a warning', async () => {
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await list();
    await waitFor(() => expect(shown()).toHaveLength(CATALOGUE.length));
    expect(shown().slice(0, 2)).toEqual(['.com', '.net']);
    // .jump: $1.50 the first year, $10.00 after, so it warns; .bb renews at its price and does not.
    expect(rowOf('.jump').textContent).toContain('$1.50');
    expect(rowOf('.jump').textContent).toContain('$10.00');
    expect(rowOf('.jump')).toHaveTextContent(strings['price.renewJump']);
    expect(rowOf('.bb')).not.toHaveTextContent(strings['price.renewJump']);
  });

  it('Cheapest first year puts the lowest first year on top, popular or not', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    await list();
    await user.click(await screen.findByRole('button', { name: strings['find.endings.now'].replace('{{which}}', strings['find.endings.suggested']) }));
    await user.click(await screen.findByRole('menuitemradio', { name: strings['find.endings.cheapest'] }));
    await waitFor(() => expect(shown().slice(0, 6)).toEqual(['.com', '.jump', '.bb', '.ee', '.cc', '.ff']));
  });

  it('the endings a bare name is checked with are chosen behind the filter sign, and choosing checks nothing', async () => {
    const user = userEvent.setup();
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => answer(CATALOGUE))] });
    const choice = () => screen.findByRole('menuitemradio', { name: strings['find.endings.cheapest'] });
    // The button says which ones are chosen now.
    const now = (which: 'suggested' | 'cheapest') => screen.findByRole('button', { name: strings['find.endings.now'].replace('{{which}}', strings[`find.endings.${which}`]) });
    await user.click(await now('suggested'));
    expect(await choice()).toHaveAttribute('aria-checked', 'false');
    await user.click(await choice());
    await user.click(await now('cheapest'));
    expect(await choice()).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByText(strings['find.results'])).toBeNull();
  });
});

describe('Find a domain without a catalogue', () => {
  it('is hidden while the catalogue is loading', async () => {
    const never = new Promise<FixtureAnswer>(() => {});
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => never)] });
    await screen.findByText(strings['find.lead']);
    expect(screen.queryByText(strings['prices.popular'])).toBeNull();
    expect(screen.queryByText(strings['prices.empty.title'])).toBeNull();
  });

  it('says nothing of prices when the catalogue cannot be read, never that there are none', async () => {
    let asked = 0;
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => { asked += 1; return broken; })] });
    await screen.findByText(strings['find.lead']);
    await waitFor(() => expect(asked).toBeGreaterThan(0));
    await new Promise((r) => setTimeout(r, 1500));
    expect(screen.queryByText(strings['prices.popular'])).toBeNull();
    expect(screen.queryByText(strings['prices.empty.title'])).toBeNull();
  }, 30_000);
});

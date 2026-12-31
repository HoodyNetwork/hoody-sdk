// Vitest: Find a domain with names typed without their ending, counted request by request. A search checks up to ten
// names a request (FIND_BATCH), one request after another and never two at once (also while a search is replaced, read
// again, checked twice, or a purchase's read-back runs): the first FIND_AUTO names by themselves, then one batch per Load
// more. A name being checked shows at once as "Checking…"; a refused batch stops the search (its names "Not checked
// yet", the batch behind it never sent) until Try again; a batch that couldn't be checked at all pauses it. A name typed
// alone before the endings are read is never sent as typed; with no ending on sale it is not sent at all. Endings to
// check: Suggested (the default) or Cheapest first year (every ending on sale by its first-year price, lowest first); a
// change starts one new check of a name typed alone and sends nothing otherwise; Check, Enter or Refresh pressed again
// while the same check is out sends nothing, and neither does an edit that leaves the names as they were.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { localSetting, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { bump } from '@core/ctx';
import { buyReads, invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

/** The checks the page has out at once, as the page itself sees them: a check leaves when it answers or the page aborts
 *  it (the fixture answers every request, aborted or not, so only the page's side can tell). */
const live = vi.hoisted(() => ({ out: 0, most: 0, aborted: 0, checks: 0, unabortable: 0 }));
vi.mock('@core', async (orig) => {
  const core = (await orig()) as Record<string, unknown> & { api: (route: unknown, input?: unknown) => Promise<unknown> };
  return {
    ...core,
    api: (route: unknown, input?: { signal?: AbortSignal; abortFetch?: boolean; query?: { names?: string } }) => {
      const p = core.api(route, input);
      if (typeof input?.query?.names !== 'string') return p;
      live.checks += 1;
      live.out += 1;
      live.most = Math.max(live.most, live.out);
      let done = false;
      const leave = () => {
        if (done) return;
        done = true;
        live.out -= 1;
      };
      // An abort only ends the request when the call lets it reach the fetch (abortFetch); without it the request
      // keeps running, and so it stays out here.
      if (input.abortFetch === true && input.signal) {
        input.signal.addEventListener('abort', () => {
          live.aborted += 1;
          leave();
        }, { once: true });
      } else live.unabortable += 1;
      return p.finally(leave);
    },
  };
});

beforeEach(() => {
  Object.assign(live, { out: 0, most: 0, aborted: 0, checks: 0, unabortable: 0 });
});
afterEach(() => {
  cleanup();
  resetFixtureServer();
  // Every check the page sent could be aborted at the fetch.
  expect(live.unabortable).toBe(0);
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const broken: FixtureAnswer = { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } };
const limited: FixtureAnswer = { status: 429, body: { statusCode: 429, error: 'RATE_LIMIT_EXCEEDED', message: 'slow down' }, headers: { 'retry-after': '30' } };
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const tld = (t: string) => ({
  tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1000, renew_cents: 1000, post_expiry_renew_cents: 1000, restore_cents: 9999,
  first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false,
});
/** Thirty-two endings on sale, all at one price, in the catalogue's order. */
const ENDINGS = [
  'com', 'net', 'org', 'dev', 'app', 'io', 'shop', 'xyz', 'me', 'cc', 'tv', 'blog', 'ai', 'co', 'tech', 'site', 'zz', 'qq',
  'si', 'online', 'store', 'cloud', 'info', 'bb', 'dd', 'ee', 'ff', 'gg', 'hh', 'jj', 'kk', 'll',
];
/** The order a name typed alone goes under them: the popular endings in their order, then the rest by name. */
const RANKED = [
  'com', 'net', 'org', 'io', 'ai', 'si', 'dev', 'app', 'co', 'xyz', 'online', 'me', 'tech', 'site', 'store', 'cloud', 'shop', 'blog', 'info',
  'bb', 'cc', 'dd', 'ee', 'ff', 'gg', 'hh', 'jj', 'kk', 'll', 'qq', 'tv', 'zz',
];
const TOTAL = RANKED.length;
const catalogue = ok({ items: ENDINGS.map(tld) });
/** The table's Load more, named for what it does on this page. */
const LOAD_MORE = strings['find.checkMore'];
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const under = (label: string, from: number, to: number) => RANKED.slice(from, to).map((e) => `${label}.${e}`);
const down = (names: readonly string[]) => ok({ items: names.map((name) => ({ name, status: 'temporarily_unavailable', price: null, modes: [] })) });

/** Every check that reaches the API (its names, and its number taken as it arrives), answered after a short wait.
 *  `answer` may change an answer by the request's number. */
function checks(answer?: (names: string[], n: number) => FixtureAnswer | undefined | Promise<FixtureAnswer | undefined>) {
  const sent: string[][] = [];
  const rule = reply(routes.check, async (req: FixtureRequest) => {
    const names = String(req.query.names ?? '').split(',').filter(Boolean);
    sent.push(names);
    const n = sent.length;
    await pause(40);
    const own = await answer?.(names, n);
    return own ?? ok({ items: names.map((name) => ({ name, status: 'available', price: null, modes: ['own_name'] })) });
  });
  return { sent, rule };
}

async function typeAndCheck(names: string, user = userEvent.setup()) {
  const box = await screen.findByRole('textbox', { name: strings['find.names'] }, { timeout: 20000 });
  await user.clear(box);
  await user.type(box, names);
  await user.click(screen.getByRole('button', { name: strings['find.check'] }));
  return user;
}
const ready = () => screen.findByText(strings['find.lead'], undefined, { timeout: 20000 });
const rowNames = () => [...document.querySelectorAll('tbody tr')].map((tr) => tr.querySelector('bdi')?.textContent?.trim() ?? tr.querySelector('td')?.textContent?.trim() ?? '').filter(Boolean);
const open = async (rules: unknown[]) => {
  await renderPage(page, { path: '/domains/new', rules: rules as never });
  await ready();
};
/** "Checked under N of 32 endings…": the note while Load more is offered. */
const checkedUnder = (count: number, total = TOTAL) => screen.findByText(say('find.more_other', { count, total }), undefined, { timeout: 10000 });
/** "ada" checked, then Load more pressed until `batches` batches of ten are in. */
async function loadAda(batches: number) {
  const user = await typeAndCheck('ada');
  await checkedUnder(10);
  for (let b = 2; b <= batches; b++) {
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await checkedUnder(10 * b);
  }
  return user;
}

describe('a name typed without its ending, counted request by request', () => {
  it('one name over thirty-two endings: one request of ten by itself; one Load more adds exactly ten names and leaves Load more', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    await pause(300);
    expect(c.sent).toEqual([under('ada', 0, 10)]);
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await checkedUnder(20);
    await pause(300);
    expect(c.sent).toHaveLength(2);
    expect(c.sent[1]).toEqual(under('ada', 10, 20));
    // The earlier rows stay, ten more are added, and Load more is still offered for the rest.
    expect(rowNames()).toHaveLength(20);
    expect(screen.getByRole('button', { name: LOAD_MORE })).toBeTruthy();
    expect(live.most).toBe(1);
  }, 60_000);

  it('never two requests at once: a replaced search, Refresh, the same names twice and a purchase read-back', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    // Replaced while its first batch is out: the old request is aborted, nothing more of it is sent.
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    await typeAndCheck('byron', user);
    expect(live.aborted).toBe(1);
    release();
    await checkedUnder(10);
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await checkedUnder(20);
    await pause(200);
    expect(c.sent.flat().filter((n) => n.startsWith('ada.'))).toEqual(under('ada', 0, 10));
    // Refresh: the batches asked are read again one after another.
    const before = c.sent.length;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(c.sent.length).toBe(before + 2), { timeout: 10000 });
    // The same names checked twice in a row: one run at a time.
    await typeAndCheck('byron', user);
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await pause(400);
    // A purchase's read-back (as the checkout runs it) sends no check of its own.
    const settled = c.sent.length;
    await act(async () => {
      await invalidate(buyReads);
    });
    await pause(300);
    expect(c.sent.length).toBe(settled);
    expect(live.most).toBe(1);
  }, 60_000);

  it('names being checked show at once as "Checking…", and get their answers in place', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    await typeAndCheck('ada');
    await waitFor(() => expect(screen.getAllByText(strings['find.checking'])).toHaveLength(10), { timeout: 10000 });
    expect(c.sent).toHaveLength(1);
    release();
    await waitFor(() => expect(screen.getAllByText(strings['check.status.available']).length).toBeGreaterThanOrEqual(10), { timeout: 10000 });
  }, 60_000);

  it('a refused batch with another behind it: the one behind is never sent, its names read "Not checked yet"; Try again recovers', async () => {
    let refuse = false;
    const c = checks((names) => (refuse && names[0] === 'ada.online' ? limited : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(3);
    refuse = true;
    const before = c.sent.length;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    expect(await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 })).toBeTruthy();
    await pause(400);
    expect(c.sent.slice(before)).toEqual([under('ada', 0, 10), under('ada', 10, 20)]);
    expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0);
    expect(screen.getAllByText(strings['check.status.unchecked'])).toHaveLength(10);
    expect(screen.queryByRole('button', { name: LOAD_MORE })).toBeNull();
    expect(screen.queryByText(/Check more endings/)).toBeNull();
    refuse = false;
    await user.click(screen.getByRole('button', { name: strings.tryAgain }));
    await waitFor(() => expect(c.sent.slice(before)).toHaveLength(4), { timeout: 10000 });
    expect(c.sent.slice(before)[2]).toEqual(under('ada', 10, 20));
    expect(c.sent.slice(before)[3]).toEqual(under('ada', 20, 30));
    await waitFor(() => expect(screen.getAllByText(strings['check.status.available'])).toHaveLength(30), { timeout: 10000 });
    expect(screen.queryByRole('button', { name: strings.tryAgain })).toBeNull();
    expect(live.most).toBe(1);
  }, 60_000);

  it('a batch that could not be checked at all pauses the search; one Carry on click carries on with exactly one request', async () => {
    const c = checks((names, n) => (n === 1 ? down(names) : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 })).toBeTruthy();
    await pause(300);
    expect(c.sent).toHaveLength(1);
    // While paused the pause's own button carries on (Load more stays away, and no words name it).
    expect(screen.queryByRole('button', { name: LOAD_MORE })).toBeNull();
    expect(screen.queryByText(/Check more endings/)).toBeNull();
    await user.click(screen.getByRole('button', { name: strings['find.carryOn'] }));
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    await pause(300);
    expect(c.sent).toHaveLength(2);
    expect(c.sent[1]).toEqual(under('ada', 10, 20));
    expect(screen.queryByText(strings['find.paused'])).toBeNull();
  }, 60_000);

  it('a refresh of thirty loaded names that pauses at once: each Carry on click releases exactly one held batch, two quick clicks too', async () => {
    let refreshing = false;
    let hold = false;
    const releases: (() => void)[] = [];
    const c = checks(async (names) => {
      if (hold) await new Promise<void>((r) => { releases.push(r); });
      return refreshing && names[0] === 'ada.com' ? down(names) : undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(3);
    refreshing = true;
    const before = c.sent.length;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 });
    await pause(300);
    expect(c.sent).toHaveLength(before + 1);
    // Two clicks while the batch the first one releases is still out release that one batch only; the pause stays (one
    // more is held), and Load more never shows.
    hold = true;
    const carry = screen.getByRole('button', { name: strings['find.carryOn'] });
    await user.click(carry);
    await waitFor(() => expect(releases).toHaveLength(1), { timeout: 10000 });
    await user.click(carry);
    expect(screen.getByText(strings['find.paused'])).toBeTruthy();
    expect(screen.queryByRole('button', { name: LOAD_MORE })).toBeNull();
    expect(screen.queryByText(/Check more endings/)).toBeNull();
    hold = false;
    releases[0]!();
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
    await pause(400);
    expect(c.sent.slice(before)).toEqual([under('ada', 0, 10), under('ada', 10, 20)]);
    await user.click(screen.getByRole('button', { name: strings['find.carryOn'] }));
    await waitFor(() => expect(c.sent).toHaveLength(before + 3), { timeout: 10000 });
    await pause(400);
    expect(c.sent).toHaveLength(before + 3);
    expect(c.sent.at(-1)).toEqual(under('ada', 20, 30));
    expect(screen.queryByText(strings['find.paused'])).toBeNull();
  }, 60_000);

  it('a paused refresh of a search whose every name already shows offers Carry on, never words about Load more', async () => {
    let refreshing = false;
    const c = checks((names) => (refreshing && names[0] === 'ada.com' ? down(names) : undefined));
    await open([reply(routes.tlds, () => ok({ items: RANKED.slice(0, 15).map(tld) })), c.rule]);
    const user = await typeAndCheck('ada');
    await screen.findByText(say('find.more_other', { count: 10, total: 15 }), undefined, { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    // Every name answered (fifteen rows Available) before the refresh.
    await waitFor(() => expect(screen.getAllByText(strings['check.status.available'])).toHaveLength(15), { timeout: 10000 });
    refreshing = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 });
    expect(rowNames()).toHaveLength(15);
    expect(screen.queryByText(/Check more endings/)).toBeNull();
    expect(c.sent).toHaveLength(3);
    await user.click(screen.getByRole('button', { name: strings['find.carryOn'] }));
    await waitFor(() => expect(c.sent).toHaveLength(4), { timeout: 10000 });
    expect(c.sent[3]).toEqual(under('ada', 10, 15));
  }, 60_000);

  it('a refused refresh never shows the earlier answers as current: those names read "Not checked yet", with no price', async () => {
    let refuse = false;
    const c = checks((names) => (refuse && names[0] === 'ada.com' ? limited : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(2);
    refuse = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    for (const name of under('ada', 0, 10)) {
      const row = screen.getByText(name).closest('tr') as HTMLElement;
      expect(within(row).getByText(strings['check.status.unchecked'])).toBeTruthy();
      expect(within(row).queryByRole('button', { name: strings['buy.ctaNoPrice'] })).toBeNull();
    }
  }, 60_000);

  it('a refused second batch of a name over thirty-two endings: Load more and its words go away', async () => {
    const c = checks((_names, n) => (n === 2 ? limited : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    await pause(300);
    expect(c.sent).toHaveLength(2);
    expect(screen.queryByRole('button', { name: LOAD_MORE })).toBeNull();
    expect(screen.queryByText(/Check more endings/)).toBeNull();
  }, 60_000);

  it('a refused batch stays unchecked through a later refresh that stops before it', async () => {
    let refuse: string | null = null;
    const c = checks((names) => (refuse !== null && names[0] === refuse ? limited : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(2);
    // First refresh: the second batch is refused.
    refuse = 'ada.online';
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    // Second refresh: the first batch is refused, so the second is never asked again.
    refuse = 'ada.com';
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(c.sent.at(-1)?.[0]).toBe('ada.com'), { timeout: 10000 });
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    await pause(200);
    // Nothing of either refused batch reads Available or offers a price (no answer came back for them), and every row
    // shown before stays, "Not checked yet" (the band stands alone only for a search that never had an answer).
    expect(screen.queryByText(strings['check.status.available'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['buy.ctaNoPrice'] })).toBeNull();
    expect(rowNames()).toHaveLength(20);
    expect(screen.getAllByText(strings['check.status.unchecked'])).toHaveLength(20);
  }, 60_000);

  it('a batch refused on one refresh keeps its rows, "Not checked yet", while a later refresh pauses before it', async () => {
    let refuse = false;
    let pauseFirst = false;
    const c = checks((names) => (refuse && names[0] === 'ada.online' ? limited : pauseFirst && names[0] === 'ada.com' ? down(names) : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(3);
    refuse = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    refuse = false;
    pauseFirst = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 });
    await pause(200);
    // All thirty names still show: the refused batch's names as "Not checked yet" until their next request starts.
    expect(rowNames()).toHaveLength(30);
    for (const name of under('ada', 10, 20)) {
      const row = screen.getByText(name).closest('tr') as HTMLElement;
      expect(within(row).getByText(strings['check.status.unchecked'])).toBeTruthy();
      expect(within(row).queryByRole('button', { name: strings['buy.ctaNoPrice'] })).toBeNull();
    }
    expect(screen.getByText('ada.cc')).toBeTruthy();
  }, 60_000);

  it('a batch with no name it could check pauses the search, also when its answers mix "not checked yet" and "couldn\'t check now"', async () => {
    for (const kind of ['unchecked', 'mixed'] as const) {
      const c = checks((names, n) => (n === 1 ? ok({ items: names.map((name, i) => ({ name, status: kind === 'mixed' && i % 2 ? 'temporarily_unavailable' : 'unchecked', price: null, modes: [] })) }) : undefined));
      await open([reply(routes.tlds, () => catalogue), c.rule]);
      await typeAndCheck('ada');
      await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 });
      await pause(400);
      expect(c.sent, kind).toHaveLength(1);
      cleanup();
      resetFixtureServer();
    }
  }, 60_000);

  it('an open checkout whose name checks again as Taken offers no purchase, and nothing is registered', async () => {
    let taken = false;
    let hold = false;
    let registers = 0;
    const releases: (() => void)[] = [];
    const c = checks(async (names) => {
      if (hold) await new Promise<void>((r) => { releases.push(r); });
      return ok({ items: names.map((name) => (taken && name === 'ada.shop'
        ? { name, status: 'taken', price: null, modes: [] }
        : { name, status: 'available', price: null, modes: ['own_name'] })) });
    });
    const register = reply(routes.register, () => { registers += 1; return ok({}); });
    await open([reply(routes.tlds, () => catalogue), c.rule, register]);
    const user = await loadAda(2);
    // Refresh with its first batch held: ada.shop (second batch) still offers its earlier price, and is opened.
    hold = true;
    taken = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(releases).toHaveLength(1), { timeout: 10000 });
    const row = screen.getByText('ada.shop').closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: strings['buy.ctaNoPrice'] }));
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada.shop' }, { timeout: 20000 });
    const agree = within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) as HTMLInputElement;
    await user.click(agree);
    const buy = () => within(dialog).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!;
    await waitFor(() => expect(isOff(buy())).toBe(false), { timeout: 10000 });
    // The re-check reaches ada.shop: Taken now. The form stays (the box still ticked), Buy is off.
    hold = false;
    releases[0]!();
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.gone']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(agree.checked).toBe(true);
    expect(isOff(buy())).toBe(true);
    await user.click(buy());
    await pause(300);
    expect(registers).toBe(0);
  }, 60_000);

  it('an open checkout closes when the account, realm or generation changes', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    const row = screen.getByText('ada.dev').closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: strings['buy.ctaNoPrice'] }));
    await screen.findByRole('dialog', { name: 'Buy ada.dev' }, { timeout: 20000 });
    await act(async () => {
      bump('switch');
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada.dev' })).toBeNull(), { timeout: 10000 });
  }, 60_000);

  it('an answer that leaves out a name asked is a refused check, never a success', async () => {
    const c = checks((names, n) => (n === 1 ? ok({ items: names.slice(1).map((name) => ({ name, status: 'available', price: null, modes: ['own_name'] })) }) : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    await typeAndCheck('ada');
    expect(await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 })).toBeTruthy();
    await pause(300);
    // Nothing it answered is shown as checked, and nothing more is sent.
    expect(c.sent).toHaveLength(1);
    expect(screen.queryByText(strings['check.status.available'])).toBeNull();
  }, 60_000);

  it('names answered "not checked yet" are never called every ending checked', async () => {
    const c = checks((names) => ok({ items: names.map((name) => ({ name, status: 'unchecked', price: null, modes: [] })) }));
    await open([reply(routes.tlds, () => ok({ items: ['com', 'net', 'org', 'dev'].map(tld) })), c.rule]);
    await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.someUnchecked'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(strings['find.allChecked'])).toBeNull();
    expect(screen.queryByText(say('find.allCheckedName', { name: 'ada' }))).toBeNull();
  }, 60_000);

  it('every ending checked: the note names the one name typed alone (also beside a full name), or says "each" for several', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => ok({ items: ['com', 'net', 'org', 'dev'].map(tld) })), c.rule]);
    const user = await typeAndCheck('ada byron.dev');
    expect(await screen.findByText(say('find.allCheckedName', { name: 'ada' }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(c.sent).toEqual([['byron.dev', 'ada.com', 'ada.net', 'ada.org', 'ada.dev']]);
    await typeAndCheck('ada byron', user);
    expect(await screen.findByText(strings['find.allChecked'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(say('find.allCheckedName', { name: 'ada' }))).toBeNull();
  }, 60_000);

  it('one name: a gap does not stop the count of endings checked', async () => {
    const c = checks((names) => ok({ items: names.map((name) => (name === 'ada.net'
      ? { name, status: 'temporarily_unavailable', price: null, modes: [] }
      : { name, status: 'available', price: null, modes: ['own_name'] })) }));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    await typeAndCheck('ada');
    expect(await checkedUnder(9)).toBeTruthy();
  }, 60_000);

  it('a checkout opened while its row waits to be checked again stays open, with what was chosen in it', async () => {
    let hold = false;
    const releases: (() => void)[] = [];
    const c = checks(async () => {
      if (hold) await new Promise<void>((r) => { releases.push(r); });
      return undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await loadAda(2);
    // Refresh: the first batch is out again (held), ada.shop (second batch) waits with its earlier answer.
    hold = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(releases).toHaveLength(1), { timeout: 10000 });
    const row = screen.getByText('ada.shop').closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: strings['buy.ctaNoPrice'] }));
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada.shop' }, { timeout: 20000 });
    const agree = within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) as HTMLInputElement;
    await user.click(agree);
    expect(agree.checked).toBe(true);
    // The first batch answers: ada.shop's batch goes out now ("Checking…"); the checkout stays, with its choice.
    releases[0]!();
    await waitFor(() => expect(releases).toHaveLength(2), { timeout: 10000 });
    expect(document.body.contains(dialog)).toBe(true);
    expect(agree.checked).toBe(true);
    hold = false;
    releases[1]!();
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
    expect(document.body.contains(dialog)).toBe(true);
    expect(agree.checked).toBe(true);
  }, 60_000);

  it('the same names checked again after a pause read the paused batch again, and the pause clears when it answers', async () => {
    let isDown = true;
    const c = checks((names) => (isDown ? down(names) : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(c.sent).toHaveLength(1);
    isDown = false;
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await checkedUnder(10);
    expect(c.sent[1]).toEqual(under('ada', 0, 10));
    expect(screen.queryByText(strings['find.paused'])).toBeNull();
  }, 60_000);

  it('names that could not be checked are never called "every ending checked"', async () => {
    const c = checks((names) => down(names));
    await open([reply(routes.tlds, () => ok({ items: ['com', 'net', 'org', 'dev'].map(tld) })), c.rule]);
    await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.someUnchecked'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(strings['find.allChecked'])).toBeNull();
    expect(screen.queryByText(say('find.allCheckedName', { name: 'ada' }))).toBeNull();
  }, 60_000);

  it('two names take turns and the note says "at least" for each; one name beside a full name gets the one-name words', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada byron');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent.flat()).toEqual(RANKED.slice(0, 5).flatMap((e) => [`ada.${e}`, `byron.${e}`]));
    expect(await screen.findByText(say('find.moreEach_other', { count: 5, total: TOTAL }), undefined, { timeout: 10000 })).toBeTruthy();
    await typeAndCheck('ada byron.dev', user);
    expect(await checkedUnder(9)).toBeTruthy();
  }, 60_000);

  it('the same expanded names typed differently are a new search: every name typed is checked', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    const nine = under('ada', 0, 9);
    await typeAndCheck([...nine, 'ada'].join(' '), user);
    await waitFor(() => expect(c.sent.slice(1).flat()).toEqual(expect.arrayContaining(nine)), { timeout: 10000 });
  }, 60_000);

  it('available names come first, the rest in the search order', async () => {
    const c = checks((names) => ok({ items: names.map((name) => (name === 'ada.org'
      ? { name, status: 'available', price: null, modes: ['own_name'] }
      : { name, status: 'taken', price: null, modes: [] })) }));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    await typeAndCheck('ada');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
    const names = rowNames();
    expect(names[0]).toContain('ada.org');
    expect(names.slice(1).map((n) => n.replace(/^.*?(ada\.\w+).*$/, '$1'))).toEqual(['com', 'net', 'io', 'ai', 'si', 'dev', 'app', 'co', 'xyz'].map((e) => `ada.${e}`));
    expect(within(screen.getByRole('table')).queryByText(strings['find.checking'])).toBeNull();
  }, 60_000);

  it('Available only shows the names that can be bought; Check more endings still checks the next endings', async () => {
    const c = checks((names) => ok({ items: names.map((name) => (name === 'ada.org' || name === 'ada.online'
      ? { name, status: 'available', price: null, modes: ['own_name'] }
      : { name, status: 'taken', price: null, modes: [] })) }));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    expect(rowNames()).toHaveLength(10);
    await user.click(await screen.findByRole('radio', { name: strings['find.filter.availableOnly'] }));
    await waitFor(() => expect(rowNames()).toHaveLength(1));
    expect(rowNames()[0]).toContain('ada.org');
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await checkedUnder(20);
    expect(c.sent[1]).toEqual(under('ada', 10, 20));
    await waitFor(() => expect(rowNames()).toHaveLength(2));
    expect(rowNames().join(' ')).toContain('ada.online');
    await user.click(screen.getByRole('radio', { name: strings['find.filter.all'] }));
    await waitFor(() => expect(rowNames()).toHaveLength(20));
  }, 60_000);

  it('Available only with nothing available says so: still checking, then none so far (with Check more endings)', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (names, n) => {
      if (n === 1) await held;
      return ok({ items: names.map((name) => ({ name, status: 'taken', price: null, modes: [] })) });
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await waitFor(() => expect(screen.getAllByText(strings['find.checking'])).toHaveLength(10), { timeout: 10000 });
    await user.click(await screen.findByRole('radio', { name: strings['find.filter.availableOnly'] }));
    expect(await screen.findByText(strings['find.availableNone.checking'], undefined, { timeout: 10000 })).toBeTruthy();
    release();
    expect(await screen.findByText(strings['find.availableNone.title'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByText(strings['find.availableNone.more'])).toBeTruthy();
    expect(screen.queryByText(strings['find.availableNone.checking'])).toBeNull();
  }, 60_000);

  it('Available only with no definite answer says so, never "none available"', async () => {
    const c = checks((names) => down(names));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await screen.findByText(strings['find.paused'], undefined, { timeout: 10000 });
    await user.click(await screen.findByRole('radio', { name: strings['find.filter.availableOnly'] }));
    expect(await screen.findByText(strings['find.availableNone.unsure'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(strings['find.availableNone.title'])).toBeNull();
  }, 60_000);

  it('Available only while the last endings are out: the names shown stay, with a note that more may join them', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (names, n) => {
      if (n === 2) await held;
      return ok({ items: names.map((name) => (name === 'ada.com'
        ? { name, status: 'available', price: null, modes: ['own_name'] }
        : { name, status: 'taken', price: null, modes: [] })) });
    });
    await open([reply(routes.tlds, () => ok({ items: RANKED.slice(0, 15).map(tld) })), c.rule]);
    const user = await typeAndCheck('ada');
    await screen.findByText(say('find.more_other', { count: 10, total: 15 }), undefined, { timeout: 10000 });
    await user.click(await screen.findByRole('radio', { name: strings['find.filter.availableOnly'] }));
    await waitFor(() => expect(rowNames()).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    expect(await screen.findByText(strings['find.stillChecking'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(rowNames()).toHaveLength(1);
    release();
    await waitFor(() => expect(screen.queryByText(strings['find.stillChecking'])).toBeNull(), { timeout: 10000 });
  }, 60_000);

  it('a full name only: checked as typed in one request, with no note about endings', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    await typeAndCheck('ada.dev');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(['ada.dev']);
    expect(await screen.findByText(strings['find.recheck'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByRole('button', { name: LOAD_MORE })).toBeNull();
  }, 60_000);

  it('no ending on sale: a name typed alone is never sent; alone it is refused at the field, beside a full name the full name is checked', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => ok({ items: [] })), c.rule]);
    await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.noEndings'], undefined, { timeout: 10000 })).toBeTruthy();
    await pause(300);
    expect(c.sent).toHaveLength(0);
    await typeAndCheck('ada ada.dev');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(['ada.dev']);
    expect(await screen.findByText(strings['find.noEndings'], undefined, { timeout: 10000 })).toBeTruthy();
  }, 60_000);
});

describe('a name typed alone before the endings are read', () => {
  it('waits for them, then checks under the endings, never the name as typed', async () => {
    const c = checks();
    let release: (a: FixtureAnswer) => void = () => {};
    const later = new Promise<FixtureAnswer>((r) => { release = r; });
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => later), c.rule] });
    await typeAndCheck('ada');
    await pause(300);
    expect(c.sent).toHaveLength(0);
    release(catalogue);
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(under('ada', 0, 10));
    expect(c.sent.flat()).not.toContain('ada');
  }, 60_000);

  it('a search replaced while the endings load ends at once: its request is aborted, and only the new search is sent', async () => {
    let release: (a: FixtureAnswer) => void = () => {};
    const later = new Promise<FixtureAnswer>((r) => { release = r; });
    let firstOut: () => void = () => {};
    const firstHeld = new Promise<void>((r) => { firstOut = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await firstHeld;
      return undefined;
    });
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => later), c.rule] });
    // Five full names: checked at once (no ending needed), their request held out.
    const five = ['a1.com', 'a2.com', 'a3.com', 'a4.com', 'a5.com'];
    const user = await typeAndCheck(five.join(' '));
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(five);
    // A name typed alone now waits for the endings: the five-name search ends here, its request aborted.
    await typeAndCheck('ada', user);
    expect(live.aborted).toBe(1);
    firstOut();
    await pause(300);
    expect(c.sent).toHaveLength(1);
    expect(screen.queryByText('a1.com')).toBeNull();
    release(catalogue);
    await waitFor(() => expect(c.sent.slice(1)).toEqual([under('ada', 0, 10)]), { timeout: 10000 });
    expect(live.most).toBe(1);
  }, 60_000);

  it('a name waiting for the endings is dropped when the account, realm or generation changes', async () => {
    const c = checks();
    let release: (a: FixtureAnswer) => void = () => {};
    const later = new Promise<FixtureAnswer>((r) => { release = r; });
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => later), c.rule] });
    await typeAndCheck('ada');
    await act(async () => {
      bump('switch');
    });
    release(catalogue);
    await pause(500);
    expect(c.sent).toHaveLength(0);
  }, 60_000);

  it('the endings cannot be read: says so with Try again, sends nothing; Try again reads them and runs the check', async () => {
    const c = checks();
    let up = false;
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => (up ? catalogue : broken)), c.rule] });
    await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.endingsFailed'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(c.sent).toHaveLength(0);
    up = true;
    const user = userEvent.setup();
    // The price list under the field could not be read either and has its own; the first is the band's.
    await user.click(screen.getAllByRole('button', { name: strings.tryAgain })[0]!);
    await waitFor(() => expect(c.sent.length).toBeGreaterThanOrEqual(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(under('ada', 0, 10));
    await waitFor(() => expect(screen.queryByText(strings['find.endingsFailed'])).toBeNull());
  }, 60_000);
});

/** Fourteen endings at their own prices (four with a first-year discount, one of them a popular ending). */
const priced = (t: string, register: number, renew = register, discount?: number) => ({
  ...tld(t), register_cents: register, renew_cents: renew,
  first_year_discount: discount === undefined ? null : { register_cents: discount, list_register_cents: register, ends_at: '2099-06-01T00:00:00.000Z' },
});
const PRICED = ok({ items: [
  priced('com', 1899), priced('net', 1999), priced('org', 1799), priced('dev', 1699), priced('xyz', 1499, 1499, 199),
  priced('shop', 3999, 3999, 299), priced('cc', 1599), priced('me', 2299), priced('tech', 4999, 4999, 799), priced('site', 2999),
  priced('page', 1299), priced('ai', 6999), priced('blog', 2799), priced('tv', 3799),
] });
/** Their order under Cheapest first year: the first year as charged, lowest first. */
const CHEAP = ['xyz', 'shop', 'tech', 'page', 'cc', 'dev', 'org', 'com', 'net', 'me', 'blog', 'site', 'tv', 'ai'];
const cheap = (label: string, from: number, to: number) => CHEAP.slice(from, to).map((e) => `${label}.${e}`);
/** The choice stands behind the "Endings: …" button under the field: open it and give one of its two. */
type Endings = 'find.endings.suggested' | 'find.endings.cheapest';
const choice = async (key: Endings) => {
  await userEvent.click(await screen.findByRole('button', { name: /^Endings/ }));
  return screen.findByRole('menuitemradio', { name: new RegExp(`^${strings[key]}`) }, { timeout: 10000 });
};
const shut = async () => {
  await userEvent.keyboard('{Escape}');
  await waitFor(() => expect(screen.queryByRole('menuitemradio')).toBeNull());
};
const choose = async (key: Endings) => {
  await userEvent.click(await choice(key));
  await waitFor(() => expect(screen.queryByRole('menuitemradio')).toBeNull());
};
const expectChosen = async (key: Endings) => {
  expect(await choice(key)).toHaveAttribute('aria-checked', 'true');
  await shut();
};
const expectOff = async (key: Endings, off: boolean) => {
  const row = await choice(key);
  if (off) {
    expect(row).toHaveAttribute('aria-disabled', 'true');
    // Both entries are off for the same reason: the menu says it once above them, and each entry is described by it.
    expect(row).toHaveAccessibleDescription(strings['find.endings.fullOnly']);
  } else expect(row).not.toHaveAttribute('aria-disabled', 'true');
  await shut();
};

describe('Endings to check: Suggested or Cheapest first year', () => {
  it('opens on Suggested; a change with an empty box sends nothing; Cheapest checks the ten lowest first years in one request, then the rest', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await expectChosen('find.endings.suggested');
    await choose('find.endings.cheapest');
    await expectChosen('find.endings.cheapest');
    await pause(700);
    expect(c.sent).toHaveLength(0);
    await typeAndCheck('ada', user);
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    expect(c.sent).toEqual([cheap('ada', 0, 10)]);
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await screen.findByText(say('find.allCheckedName', { name: 'ada' }), undefined, { timeout: 10000 });
    expect(c.sent).toEqual([cheap('ada', 0, 10), cheap('ada', 10, 14)]);
    expect(live.most).toBe(1);
  }, 60_000);

  it('a change with a name typed alone ends that search and starts one new check; the choice already made sends nothing', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]![0]).toBe('ada.com');
    await screen.findByText(say('find.more_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    await choose('find.endings.cheapest');
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    expect(c.sent[1]).toEqual(cheap('ada', 0, 10));
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    await choose('find.endings.cheapest');
    await pause(800);
    expect(c.sent).toHaveLength(2);
    // Back to Suggested: one check again, in the suggested order.
    await choose('find.endings.suggested');
    await waitFor(() => expect(c.sent).toHaveLength(3), { timeout: 10000 });
    expect(c.sent[2]).toEqual(c.sent[0]);
    expect(live.most).toBe(1);
  }, 60_000);

  it('a change while a check is out aborts it and sends the new one only after it, never two at once', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    await choose('find.endings.cheapest');
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    expect(live.aborted).toBe(1);
    expect(c.sent[1]).toEqual(cheap('ada', 0, 10));
    release();
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    expect(live.most).toBe(1);
  }, 60_000);

  it('full domains only: the choice is off and says they are checked as typed; a name typed alone turns it on again', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada.dev bo.page');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(['ada.dev', 'bo.page']);
    await expectOff('find.endings.cheapest', true);
    await typeAndCheck('ada.dev bo', user);
    await expectOff('find.endings.cheapest', false);
  }, 60_000);

  it('while the check is out one line says how many names go together; Check pressed again (or Enter) sends nothing', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    expect(await screen.findByText(say('find.checkBatch_other', { count: 10 }), undefined, { timeout: 10000 })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), '{Enter}');
    await pause(700);
    expect(c.sent).toHaveLength(1);
    expect(live.aborted).toBe(0);
    release();
    await screen.findByText(say('find.more_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    expect(screen.queryByText(say('find.checkBatch_other', { count: 10 }))).toBeNull();
    // Answered, the same Check reads them again (one request).
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    expect(c.sent[1]).toEqual(c.sent[0]);
  }, 60_000);

  it('results under Cheapest first year: available names by the first year they answer with, then available without a price, then the rest', async () => {
    const price = (register: number, discount?: number) => ({
      register_cents: register, renew_cents: register, currency: 'USD',
      first_year_discount: discount === undefined ? null : { register_cents: discount, list_register_cents: register, ends_at: '2099-06-01T00:00:00.000Z' },
    });
    const answers: Record<string, unknown> = {
      'ada.page': { status: 'available', price: price(1299, 99) },
      'ada.com': { status: 'available', price: price(1899) },
      'ada.shop': { status: 'available', price: price(3999, 299) },
      'ada.tech': { status: 'available', price: null },
    };
    const c = checks((names) => ok({ items: names.map((name) => ({ name, modes: ['own_name'], ...(answers[name] as object ?? { status: 'taken', price: null, modes: [] }) })) }));
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await choose('find.endings.cheapest');
    await typeAndCheck('ada', user);
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    const order = rowNames().map((n) => n.replace(/^.*?(ada\.\w+).*$/, '$1'));
    expect(order).toEqual(['ada.page', 'ada.shop', 'ada.com', 'ada.tech', 'ada.xyz', 'ada.cc', 'ada.dev', 'ada.org', 'ada.net', 'ada.me']);
  }, 60_000);

  it('a sort picked in View options (by name) gives way to the new choice\'s own order when the choice changes', async () => {
    const c = checks((names) => ok({ items: names.map((name) => ({ name, status: 'available', modes: ['own_name'], price: { register_cents: name === 'ada.page' ? 99 : 1999, renew_cents: 1999, currency: 'USD', first_year_discount: null } })) }));
    await renderPage(page, { path: '/domains/new?sort=name', rules: [reply(routes.tlds, () => PRICED), c.rule] as never });
    await ready();
    const user = await typeAndCheck('ada');
    await screen.findByText(say('find.more_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    const names = () => rowNames().map((n) => n.replace(/^.*?(ada\.\w+).*$/, '$1'));
    // By name, as the address asks.
    expect(names()).toEqual([...names()].sort());
    await choose('find.endings.cheapest');
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    // The lowest first year first (.page at $0.99), then the others in the order they were checked.
    expect(names()).toEqual(['ada.page', ...cheap('ada', 0, 10).filter((n) => n !== 'ada.page')]);
  }, 60_000);

  it('a sort left in the address gives way to a choice made with an empty box: the search opens by price', async () => {
    const c = checks((names) => ok({ items: names.map((name) => ({ name, status: 'available', modes: ['own_name'], price: { register_cents: name === 'ada.page' ? 99 : 1999, renew_cents: 1999, currency: 'USD', first_year_discount: null } })) }));
    await renderPage(page, { path: '/domains/new?sort=name', rules: [reply(routes.tlds, () => PRICED), c.rule] as never });
    await ready();
    const user = userEvent.setup();
    await choose('find.endings.cheapest');
    await pause(500);
    expect(c.sent).toHaveLength(0);
    await typeAndCheck('ada', user);
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    const names = rowNames().map((n) => n.replace(/^.*?(ada\.\w+).*$/, '$1'));
    expect(names).toEqual(['ada.page', ...cheap('ada', 0, 10).filter((n) => n !== 'ada.page')]);
  }, 60_000);

  it('Refresh while the check is out keeps it (nothing sent, nothing aborted); answered, Refresh reads it again', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    await screen.findByText(say('find.checkBatch_other', { count: 10 }), undefined, { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await pause(500);
    expect(c.sent).toHaveLength(1);
    expect(live.aborted).toBe(0);
    release();
    await screen.findByText(say('find.more_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    expect(c.sent[1]).toEqual(c.sent[0]);
    expect(live.most).toBe(1);
  }, 60_000);

  it('an edit that leaves the names as they were (a space, a capital) keeps the search shown and sends nothing', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    const note = say('find.more_other', { count: 10, total: 14 });
    await screen.findByText(note, undefined, { timeout: 10000 });
    const box = screen.getByRole('textbox', { name: strings['find.names'] });
    await user.type(box, ' ');
    await user.type(box, 'A', { initialSelectionStart: 0, initialSelectionEnd: 1 });
    expect(box).toHaveValue('Ada ');
    await pause(700);
    expect(c.sent).toHaveLength(1);
    expect(screen.getByText(note)).toBeTruthy();
  }, 60_000);

  it('a longer least term shows beside a renewal not known yet, which says so (never a zero)', async () => {
    const LEAST = ok({ items: [priced('com', 1899), { ...priced('page', 1299), min_years: 2 }] });
    const c = checks((names) => ok({ items: names.map((name) => ({ name, status: 'available', modes: ['own_name'], price: { register_cents: 1299, renew_cents: null, currency: 'USD', first_year_discount: null } })) }));
    await open([reply(routes.tlds, () => LEAST), c.rule]);
    await typeAndCheck('ada.page');
    expect(await screen.findByText(say('find.minimum_other', { count: 2 }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.getByText(strings['price.renewUnknown'])).toBeTruthy();
  }, 60_000);

  it('the endings cannot be read: a name typed alone says so without Check too; replaced, only the new name is checked', async () => {
    const c = checks();
    let up = false;
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => (up ? catalogue : broken)), c.rule] });
    const user = await typeAndCheck('ada');
    expect(await screen.findByText(strings['find.endingsFailed'], undefined, { timeout: 20000 })).toBeTruthy();
    const box = screen.getByRole('textbox', { name: strings['find.names'] });
    await user.clear(box);
    await user.type(box, 'byron');
    expect(await screen.findByText(strings['find.endingsFailed'], undefined, { timeout: 10000 })).toBeTruthy();
    await pause(600);
    expect(c.sent).toHaveLength(0);
    up = true;
    await user.click(screen.getAllByRole('button', { name: strings.tryAgain })[0]!);
    await waitFor(() => expect(c.sent.length).toBeGreaterThanOrEqual(1), { timeout: 10000 });
    await pause(600);
    expect(c.sent).toEqual([under('byron', 0, 10)]);
  }, 60_000);

  it('a full name typed while the endings cannot be read is checked after the pause, as typed (it needs none)', async () => {
    const c = checks();
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => broken), c.rule] });
    const box = await screen.findByRole('textbox', { name: strings['find.names'] }, { timeout: 20000 });
    await userEvent.setup().type(box, 'ada.dev');
    await waitFor(() => expect(c.sent).toEqual([['ada.dev']]), { timeout: 10000 });
    expect(screen.queryByText(strings['find.endingsFailed'])).toBeNull();
  }, 60_000);

  it('another account, realm or generation drops the search shown; the names left in the box are not sent again', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await choose('find.endings.cheapest');
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), 'ada');
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    expect(c.sent).toHaveLength(1);
    await act(async () => {
      bump('switch');
    });
    await pause(900);
    expect(c.sent).toHaveLength(1);
    await expectChosen('find.endings.suggested');
  }, 60_000);

  it('too many names: the choice stays on, and a change keeps the field\'s message and sends nothing', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const many = say('find.problem.many', { max: 10 });
    const user = await typeAndCheck(Array.from({ length: 11 }, (_, i) => `n${i}`).join(' '));
    expect(await screen.findByText(many, undefined, { timeout: 10000 })).toBeTruthy();
    await choose('find.endings.cheapest');
    await pause(700);
    expect(screen.getByText(many)).toBeTruthy();
    expect(c.sent).toHaveLength(0);
    await typeAndCheck(Array.from({ length: 11 }, (_, i) => `n${i}.com`).join(' '), user);
    expect(await screen.findByText(many, undefined, { timeout: 10000 })).toBeTruthy();
    await expectOff('find.endings.suggested', false);
    expect(c.sent).toHaveLength(0);
  }, 60_000);

  it('no ending on sale, a name typed alone beside a full one: the line says why it was left out, also while the full name is out', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([reply(routes.tlds, () => ok({ items: [] })), c.rule]);
    await typeAndCheck('ada ada.dev');
    await waitFor(() => expect(c.sent).toEqual([['ada.dev']]), { timeout: 10000 });
    expect(await screen.findByText(strings['find.noEndings'], undefined, { timeout: 10000 })).toBeTruthy();
    expect(screen.queryByText(say('find.checkBatch_one', { count: 1 }))).toBeNull();
    release();
  }, 60_000);

  it('Check more endings pressed from the keyboard for the last endings hands the focus to Results', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = await typeAndCheck('ada');
    await screen.findByText(say('find.more_other', { count: 10, total: 14 }), undefined, { timeout: 10000 });
    screen.getByRole('button', { name: LOAD_MORE }).focus();
    await user.keyboard('{Enter}');
    await screen.findByText(say('find.allCheckedName', { name: 'ada' }), undefined, { timeout: 10000 });
    expect(c.sent).toHaveLength(2);
    expect(document.activeElement).toBe(screen.getByRole('heading', { name: strings['find.results'] }));
  }, 60_000);

  it('Check more endings pressed from the keyboard and refused: Results takes the focus; so does Try again when its band goes', async () => {
    const c = checks((_names, n) => (n === 2 ? broken : undefined));
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    screen.getByRole('button', { name: LOAD_MORE }).focus();
    await user.keyboard('{Enter}');
    const heading = () => screen.getByRole('heading', { name: strings['find.results'] });
    await waitFor(() => expect(screen.getByRole('button', { name: strings.tryAgain })).toBeTruthy(), { timeout: 10000 });
    await waitFor(() => expect(document.activeElement).toBe(heading()), { timeout: 5000 });
    screen.getByRole('button', { name: strings.tryAgain }).focus();
    await user.keyboard('{Enter}');
    await checkedUnder(20);
    expect(document.activeElement).toBe(heading());
    expect(c.sent).toHaveLength(3);
  }, 60_000);

  it('with the renewal column hidden, an answer without a first-year price still shows its renewal and its least term', async () => {
    const prefs = localSetting('hub.v3.table.domains-results');
    try {
      const LEAST = ok({ items: [priced('com', 1899), { ...priced('page', 1299), min_years: 2 }] });
      const c = checks((names) => ok({ items: names.map((name) => ({ name, status: 'available', modes: ['own_name'], price: { register_cents: null, renew_cents: 1499, currency: 'USD', first_year_discount: null } })) }));
      await open([reply(routes.tlds, () => LEAST), c.rule]);
      // The results table reads its remembered view when it first shows (after the page started afresh).
      prefs.set(JSON.stringify({ hidden: ['then'] }));
      await typeAndCheck('ada.page');
      expect(await screen.findByText(say('find.minimum_other', { count: 2 }), undefined, { timeout: 10000 })).toBeTruthy();
      expect(screen.queryByText(strings['price.thenLabel'])).toBeNull();
      expect(screen.getByText(say('price.renewsAt', { price: '$14.99' }))).toBeTruthy();
      expect(screen.getAllByText(strings.notYet).length).toBeGreaterThan(0);
    } finally {
      prefs.set(null);
    }
  }, 60_000);

  /** The fourteen endings, and .zz on offer at $0.01 (list price the dearest) until `ms` after the catalogue is served. */
  const endingSoon = (ms: number) => {
    let served = 0;
    const rule = reply(routes.tlds, () => {
      served = Date.now();
      const zz = { ...priced('zz', 9999), first_year_discount: { register_cents: 1, list_register_cents: 9999, ends_at: new Date(served + ms).toISOString() } };
      return ok({ items: [...(PRICED.body as { data: { items: unknown[] } }).data.items, zz] });
    });
    return { rule, endsIn: () => Math.max(0, served + ms - Date.now()) };
  };

  it('an offer that ends while the page is open: the next search ranks by the list price', async () => {
    const soon = endingSoon(8000);
    const c = checks();
    await open([soon.rule, c.rule]);
    const user = userEvent.setup();
    await choose('find.endings.cheapest');
    // Until then .zz is the cheapest first year (the next test); the price list keeps it, at its list price.
    await pause(soon.endsIn() + 300);
    await typeAndCheck('ada', user);
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(cheap('ada', 0, 10));
  }, 60_000);

  it('Check pressed again while the check is out keeps it even when the ranking changed since (an offer ended)', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const soon = endingSoon(8000);
    const c = checks(async (_names, n) => {
      if (n === 1) await held;
      return undefined;
    });
    await open([soon.rule, c.rule]);
    const user = userEvent.setup();
    await choose('find.endings.cheapest');
    await typeAndCheck('ada', user);
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
    expect(c.sent[0]![0]).toBe('ada.zz');
    await pause(soon.endsIn() + 300);
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await pause(700);
    expect(c.sent).toHaveLength(1);
    expect(live.aborted).toBe(0);
    release();
    await screen.findByText(say('find.cheapMore_other', { count: 10, total: 15 }), undefined, { timeout: 10000 });
  }, 60_000);

  it('a price link (Add funds return) whose name is taken now is used up: the link and its checkout choices leave the address; a new name is checked after the pause', async () => {
    const c = checks((names) => (names.includes('ada.com') ? ok({ items: [{ name: 'ada.com', status: 'taken', price: null, modes: [] }] }) : undefined));
    const r = await renderPage(page, { path: '/domains/new?quote=ada.com&co=3-0-w0-personal-0001', rules: [reply(routes.tlds, () => catalogue), c.rule] as never });
    await ready();
    await waitFor(() => expect(c.sent).toEqual([['ada.com']]), { timeout: 10000 });
    expect((await screen.findAllByText(strings['check.status.taken'], undefined, { timeout: 10000 })).length).toBeGreaterThan(0);
    await waitFor(() => expect(r.router.state.location.search).toEqual({}), { timeout: 10000 });
    // Its answer stays shown.
    expect(screen.getAllByText(strings['check.status.taken']).length).toBeGreaterThan(0);
    const box = screen.getByRole('textbox', { name: strings['find.names'] });
    const user = userEvent.setup();
    await user.clear(box);
    await user.type(box, 'byron');
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    expect(c.sent[1]).toEqual(under('byron', 0, 10));
  }, 60_000);

  it('a name half typed ("my-") is not sent by itself; Check still sends it as typed', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), 'my-');
    await pause(700);
    expect(c.sent).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: strings['find.check'] }));
    await waitFor(() => expect(c.sent).toEqual([['my-']]), { timeout: 10000 });
  }, 60_000);

  it('eleven names typed and never sent: a change of the choice says why nothing is checked', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), Array.from({ length: 11 }, (_, i) => `n${i}`).join(' '));
    await choose('find.endings.cheapest');
    expect(await screen.findByText(say('find.problem.many', { max: 10 }), undefined, { timeout: 10000 })).toBeTruthy();
    await pause(700);
    expect(c.sent).toHaveLength(0);
    // Eleven full names, never sent: the same.
    await choose('find.endings.suggested');
    const box = screen.getByRole('textbox', { name: strings['find.names'] });
    await user.clear(box);
    await user.type(box, Array.from({ length: 11 }, (_, i) => `n${i}.com`).join(' '));
    await choose('find.endings.cheapest');
    expect(await screen.findByText(say('find.problem.many', { max: 10 }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(c.sent).toHaveLength(0);
  }, 60_000);

  it('Check more endings pressed from the keyboard, then the focus moved on: a refusal later leaves the focus where the person put it', async () => {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 2) {
        await held;
        return broken;
      }
      return undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    screen.getByRole('button', { name: LOAD_MORE }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    // A click on the page (nothing focusable there): the focus goes to the page itself, where the person put it.
    await user.click(document.body);
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: strings.tryAgain })).toBeTruthy(), { timeout: 10000 });
    await pause(300);
    expect(document.activeElement).not.toBe(screen.getByRole('heading', { name: strings['find.results'] }));
  }, 60_000);

  /** "ada" checked, Check more endings pressed with Enter, its batch held until `release`, then refused. */
  async function keyedMoreHeld() {
    let release: () => void = () => {};
    const held = new Promise<void>((r) => { release = r; });
    const c = checks(async (_names, n) => {
      if (n === 2) {
        await held;
        return broken;
      }
      return undefined;
    });
    await open([reply(routes.tlds, () => catalogue), c.rule]);
    const user = await typeAndCheck('ada');
    await checkedUnder(10);
    screen.getByRole('button', { name: LOAD_MORE }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    return { user, release: () => release() };
  }

  it('Check more endings pressed from the keyboard, then the focus left it by the keyboard (no pointer): a refusal later leaves the focus on the page', async () => {
    const { release } = await keyedMoreHeld();
    const more = screen.getByRole('button', { name: LOAD_MORE });
    expect(document.activeElement).toBe(more);
    act(() => more.blur());
    expect(document.activeElement).toBe(document.body);
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: strings.tryAgain })).toBeTruthy(), { timeout: 10000 });
    await pause(300);
    expect(document.activeElement).toBe(document.body);
  }, 60_000);

  it('Check more endings pressed from the keyboard, then the window lost the focus (the button kept it): the refusal still hands the focus to Results', async () => {
    const { release } = await keyedMoreHeld();
    const more = screen.getByRole('button', { name: LOAD_MORE });
    // As a browser does when the person switches windows: the button is told it lost the focus, and still holds it.
    act(() => {
      more.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    await pause(50);
    expect(document.activeElement).toBe(more);
    release();
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: strings['find.results'] })), { timeout: 10000 });
  }, 60_000);

  it('Check more endings pressed from the keyboard, then a checkout opened and closed from the keyboard: a refusal later leaves the focus where the checkout returned it', async () => {
    const { user, release } = await keyedMoreHeld();
    const row = screen.getByText('ada.com').closest('tr') as HTMLElement;
    const price = within(row).getByRole('button', { name: strings['buy.ctaNoPrice'] });
    price.focus();
    await user.keyboard('{Enter}');
    await screen.findByRole('dialog', { name: 'Buy ada.com' }, { timeout: 20000 });
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada.com' })).toBeNull(), { timeout: 10000 });
    await waitFor(() => expect(document.activeElement).toBe(price), { timeout: 5000 });
    release();
    await waitFor(() => expect(screen.getByRole('button', { name: strings.tryAgain })).toBeTruthy(), { timeout: 10000 });
    await pause(300);
    expect(document.activeElement).toBe(price);
  }, 60_000);

  /** The choices an Add funds return carries: three years, no auto-renew, no privacy, a saved contact. */
  const CO = '3-0-w0-personal-0001';
  const autoRenew = (dialog: HTMLElement) => within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.renewal.auto'].split('{{')[0]}`) }) as HTMLInputElement;
  /** A price return (Add funds) for ada.com refused; Find a domain opened again and byron.dev checked; then Back (the
   *  return's address, its choices included, over the byron.dev answers) and Buy in the row of byron.dev. */
  async function priceOverRefusedReturn() {
    const c = checks((names) => (names.includes('ada.com') ? broken : undefined));
    const r = await renderPage(page, { path: `/domains/new?quote=ada.com&co=${CO}`, rules: [reply(routes.tlds, () => catalogue), c.rule] as never });
    await ready();
    await waitFor(() => expect(c.sent).toEqual([['ada.com']]), { timeout: 10000 });
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    // The refused link keeps its choices (Try again may still open its checkout).
    expect(r.router.state.location.search).toEqual({ quote: 'ada.com', co: CO });
    await act(async () => {
      await r.router.navigate({ href: '/domains/new' } as never);
    });
    const user = await typeAndCheck('byron.dev');
    const price = () => within(screen.getByText('byron.dev').closest('tr') as HTMLElement).getByRole('button', { name: strings['buy.ctaNoPrice'] });
    await waitFor(() => expect(price()).toBeTruthy(), { timeout: 10000 });
    await act(async () => {
      r.router.history.back();
    });
    await waitFor(() => expect(r.router.state.location.search).toEqual({ quote: 'ada.com', co: CO }), { timeout: 10000 });
    await user.click(price());
    const dialog = await screen.findByRole('dialog', { name: 'Buy byron.dev' }, { timeout: 20000 });
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    return { r, user, dialog };
  }

  it('a refused price return brought back by Back over another search: another name\'s checkout opens with its own defaults; closing it brings the return back with its choices', async () => {
    const { r, user, dialog } = await priceOverRefusedReturn();
    expect(r.router.state.location.search).toEqual({ quote: 'byron.dev' });
    // The defaults (auto-renew on), never the return's choices (off).
    expect(autoRenew(dialog).checked).toBe(true);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy byron.dev' })).toBeNull(), { timeout: 10000 });
    await waitFor(() => expect(r.router.state.location.search).toEqual({ quote: 'ada.com', co: CO }), { timeout: 10000 });
  }, 60_000);

  it('a checkout opened over a refused price return: the order it places opens, though closing it brought the return back', async () => {
    const { r, user, dialog } = await priceOverRefusedReturn();
    await user.click(within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }));
    const buy = () => within(dialog).getAllByRole('button', { name: /^Buy \S+ for/ }).at(-1)!;
    await waitFor(() => expect(isOff(buy())).toBe(false), { timeout: 10000 });
    await user.click(buy());
    await waitFor(() => expect(r.router.state.location.pathname).toMatch(/^\/domains\/(orders\/|byron\.dev)/), { timeout: 20000 });
  }, 60_000);

  it('a second price link on one visit carrying the same choices for another name: its checkout takes them', async () => {
    const c = checks((names) => (names.includes('ada.com') ? broken : undefined));
    const r = await renderPage(page, { path: `/domains/new?quote=ada.com&co=${CO}`, rules: [reply(routes.tlds, () => catalogue), c.rule] as never });
    await ready();
    await waitFor(() => expect(c.sent).toEqual([['ada.com']]), { timeout: 10000 });
    await screen.findByRole('button', { name: strings.tryAgain }, { timeout: 10000 });
    await act(async () => {
      await r.router.navigate({ href: '/domains/new' } as never);
    });
    await typeAndCheck('byron.dev');
    await waitFor(() => expect(within(screen.getByText('byron.dev').closest('tr') as HTMLElement).getByRole('button', { name: strings['buy.ctaNoPrice'] })).toBeTruthy(), { timeout: 10000 });
    await act(async () => {
      await r.router.navigate({ href: `/domains/new?quote=byron.dev&co=${CO}` } as never);
    });
    const dialog = await screen.findByRole('dialog', { name: 'Buy byron.dev' }, { timeout: 20000 });
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    expect(autoRenew(dialog).checked).toBe(false);
  }, 60_000);

  it('checkout choices with an empty price link (`?quote=`) leave the address', async () => {
    const c = checks();
    const r = await renderPage(page, { path: `/domains/new?quote=&co=${CO}`, rules: [reply(routes.tlds, () => catalogue), c.rule] as never });
    await ready();
    await waitFor(() => expect((r.router.state.location.search as Record<string, string | undefined>).co).toBeUndefined(), { timeout: 10000 });
    expect(c.sent).toHaveLength(0);
  }, 60_000);

  it('a name typed alone waiting for the endings keeps the field free: replaced by a full name, only that name is checked', async () => {
    const c = checks();
    let release: (a: FixtureAnswer) => void = () => {};
    const later = new Promise<FixtureAnswer>((r) => { release = r; });
    await renderPage(page, { path: '/domains/new', rules: [reply(routes.tlds, () => later), c.rule] });
    const user = await typeAndCheck('ada');
    const box = screen.getByRole('textbox', { name: strings['find.names'] });
    expect(box).not.toBeDisabled();
    await user.clear(box);
    await user.type(box, 'byron.dev');
    await waitFor(() => expect(c.sent).toEqual([['byron.dev']]), { timeout: 10000 });
    release(catalogue);
    await pause(700);
    expect(c.sent).toEqual([['byron.dev']]);
  }, 60_000);

  it('a name half typed beside a name alone: nothing is checked until it is whole', async () => {
    const c = checks();
    await open([reply(routes.tlds, () => PRICED), c.rule]);
    const user = userEvent.setup();
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), 'ada my-');
    await choose('find.endings.cheapest');
    await pause(700);
    expect(c.sent).toHaveLength(0);
    await user.type(screen.getByRole('textbox', { name: strings['find.names'] }), 'shop');
    await waitFor(() => expect(c.sent).toHaveLength(1), { timeout: 10000 });
  }, 60_000);
});

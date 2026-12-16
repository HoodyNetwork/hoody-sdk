// Vitest: Find a domain with names typed without their ending, counted request by request. A search checks up to ten
// names a request (FIND_BATCH), one request after another and never two at once (also while a search is replaced, read
// again, checked twice, or a purchase's read-back runs): the first FIND_AUTO names by themselves, then one batch per Load
// more. A name being checked shows at once as "Checking…"; a refused batch stops the search (its names "Not checked
// yet", the batch behind it never sent) until Try again; a batch that couldn't be checked at all pauses it. A name typed
// alone before the endings are read is never sent as typed; with no ending on sale it is not sent at all.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { reply, type FixtureAnswer, type FixtureRequest } from '@core';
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
const ready = () => screen.findByText(strings['find.subtitle'], undefined, { timeout: 20000 });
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
      expect(within(row).queryByRole('button', { name: strings['find.seePrice'] })).toBeNull();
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
    expect(screen.queryByRole('button', { name: strings['find.seePrice'] })).toBeNull();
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
      expect(within(row).queryByRole('button', { name: strings['find.seePrice'] })).toBeNull();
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
    await user.click(within(row).getByRole('button', { name: strings['find.seePrice'] }));
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada.shop' }, { timeout: 20000 });
    const agree = within(dialog).getByRole('checkbox', { name: new RegExp(`^${strings['buy.agree'].slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`) }) as HTMLInputElement;
    await user.click(agree);
    const buy = () => within(dialog).getAllByRole('button', { name: /^Buy for/ }).at(-1)!;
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
    await user.click(within(row).getByRole('button', { name: strings['find.seePrice'] }));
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
    await user.click(within(row).getByRole('button', { name: strings['find.seePrice'] }));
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
    await user.click(screen.getByRole('button', { name: strings.tryAgain }));
    await waitFor(() => expect(c.sent.length).toBeGreaterThanOrEqual(1), { timeout: 10000 });
    expect(c.sent[0]).toEqual(under('ada', 0, 10));
    await waitFor(() => expect(screen.queryByText(strings['find.endingsFailed'])).toBeNull());
  }, 60_000);
});

// Vitest: a checkout opened from Find a domain while its name is checked again. What it offers comes from the name's
// last answer (an answer it never had is "not known", also after a held order of the name stops being tracked); a name
// taken or not known invites no top-up; a refused re-check is checked again from inside the checkout, keeping its
// form. And the check runner itself: Load more pressed twice before it draws, or while a request is out, releases one
// batch only.
import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderHook, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, bootFixtureCore, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { useCheckRun } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';
import lostAnswer from '@kit/states/lostAnswer.strings.en.json';
import states from '@kit/states/strings.en.json';
import kit from '@kit/strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
});

const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const limited: FixtureAnswer = { status: 429, body: { statusCode: 429, error: 'RATE_LIMIT_EXCEEDED', message: 'slow down' }, headers: { 'retry-after': '30' } };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const named = (text: string) => new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const AGREE = named(strings['buy.agree'].slice(0, 30));
const lastButton = (scope: HTMLElement, name: string | RegExp) => within(scope).getAllByRole('button', { name }).at(-1)!;
const buyButton = (dialog: HTMLElement) => lastButton(dialog, /^Buy \S+ for/);
/** Stop tracking stands in the "..." menu of the held order's bar, and asks first. */
async function stopTracking(dialog: HTMLElement, user: ReturnType<typeof userEvent.setup>) {
  await user.click(await within(dialog).findByRole('button', { name: lostAnswer.more }));
  await user.click(await screen.findByRole('menuitem', { name: states['err.stopTracking'] }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: kit['held.dismissGo'] }));
}
const priced = (name: string) => ({ name, status: 'available', price: { register_cents: 1899, renew_cents: 1899, currency: 'USD', first_year_discount: null }, modes: ['own_name'] });
const taken = (name: string) => ({ name, status: 'taken', price: null, modes: [] });
/** The table's Load more, named for what it does on this page. */
const LOAD_MORE = strings['find.checkMore'];

/** Every check that reaches the API, answered by `answer` (each name Available by default); `hold` keeps the next ones
 *  out until released. */
function checks(answer: (name: string, names: string[]) => unknown = priced) {
  const sent: string[][] = [];
  const releases: (() => void)[] = [];
  // `refuse`: true refuses with 429; an answer refuses with that answer.
  const s = { hold: false, refuse: null as ((names: string[]) => boolean | FixtureAnswer) | null };
  const rule = reply(routes.check, async (req: FixtureRequest) => {
    const names = String(req.query.names ?? '').split(',').filter(Boolean);
    sent.push(names);
    if (s.hold) await new Promise<void>((r) => { releases.push(r); });
    await pause(20);
    const refusal = s.refuse?.(names);
    if (refusal) return refusal === true ? limited : refusal;
    return ok({ items: names.map((n) => answer(n, names)) });
  });
  return { sent, releases, s, rule };
}

async function typeAndCheck(names: string, user = userEvent.setup()) {
  const box = await screen.findByRole('textbox', { name: strings['find.names'] }, { timeout: 20000 });
  await user.clear(box);
  await user.type(box, names);
  await user.click(screen.getByRole('button', { name: strings['find.check'] }));
  return user;
}
/** "ada" checked over the page's own endings, and its second batch loaded: the first name of that batch, to open while
 *  the first batch is read again. */
async function twoBatches(c: ReturnType<typeof checks>, state?: string, more: unknown[] = []) {
  await renderPage(page, { path: '/domains/new', rules: [c.rule, ...more] as never, ...(state ? { state } : {}) });
  const user = await typeAndCheck('ada');
  await screen.findByRole('button', { name: LOAD_MORE }, { timeout: 20000 });
  // Load more is busy while the first batch is out: pressed once it has answered.
  await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
  await user.click(screen.getByRole('button', { name: LOAD_MORE }));
  await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
  await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
  return { user, name: c.sent[1]![0]! };
}
/** Thirty-two endings on sale, one price, and a quote for any name. */
const tldRow = (t: string) => ({
  tld: t, modes: ['own_name'], currency: 'USD', register_cents: 1899, renew_cents: 1899, post_expiry_renew_cents: 1899, restore_cents: 9999,
  first_year_discount: null, grace_days: 40, redemption_days: 30, min_years: 1, max_years: 10, https_only: false,
});
const ENDINGS = Array.from({ length: 32 }, (_, i) => `e${String.fromCharCode(97 + Math.floor(i / 26))}${String.fromCharCode(97 + (i % 26))}`);
const anyQuote = reply(routes.quote, (req: FixtureRequest) => ok({
  name: String(req.query.name ?? ''), action: 'register', years: 1, total_cents: 1899, renewal_charge_cents: 1899, currency: 'USD',
  new_expires_at: new Date(Date.now() + 365 * 86_400_000).toISOString(), grace: false, https_only: false, first_year_discount: null, wallet_coverage: 'covers_term',
}));
/** "ada" over thirty-two endings with three batches of ten loaded (two names left in the queue): the batches as sent. */
async function threeBatches(c: ReturnType<typeof checks>) {
  await renderPage(page, { path: '/domains/new', rules: [c.rule, reply(routes.tlds, () => ok({ items: ENDINGS.map(tldRow) })), anyQuote] as never });
  const user = await typeAndCheck('ada');
  for (const n of [2, 3]) {
    await screen.findByRole('button', { name: LOAD_MORE }, { timeout: 20000 });
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
    await user.click(screen.getByRole('button', { name: LOAD_MORE }));
    await waitFor(() => expect(c.sent).toHaveLength(n), { timeout: 10000 });
    await waitFor(() => expect(screen.queryAllByText(strings['find.checking'])).toHaveLength(0), { timeout: 10000 });
  }
  return { user, batches: c.sent.map((b) => [...b]) };
}
/** Refresh with the first batch held out, then the price of `name` (its batch waits with its earlier answer). */
async function openWhileRechecked(c: ReturnType<typeof checks>, user: ReturnType<typeof userEvent.setup>, name: string) {
  c.s.hold = true;
  const before = c.releases.length;
  await user.click(screen.getByRole('button', { name: /Refresh/ }));
  await waitFor(() => expect(c.releases).toHaveLength(before + 1), { timeout: 10000 });
  const row = screen.getByText(name).closest('tr') as HTMLElement;
  await user.click(within(row).getByRole('button', { name: strings['buy.ctaNoPrice'] }));
  const dialog = await screen.findByRole('dialog', { name: `Buy ${name}` }, { timeout: 20000 });
  await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
  return dialog;
}

describe('a checkout follows the name\'s last answer', () => {
  it('Stop tracking a held order while its name is checked again: the checkout offers no purchase from an answer it never had', async () => {
    let status: 'available' | 'taken' = 'available';
    let registers = 0;
    const c = checks((n) => (status === 'available' ? priced(n) : taken(n)));
    const register = reply(routes.register, () => {
      registers += 1;
      return answers.pending5xx(502);
    });
    await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [c.rule, register] as never });
    const first = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await within(first).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(first).getByRole('checkbox', { name: AGREE }));
    await user.click(buyButton(first));
    await within(first).findByText(strings['held.buy']);
    expect(registers).toBe(1);
    // Closed, the name checked again: Taken now (the order may have taken it).
    status = 'taken';
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull());
    await user.click(lastButton(document.body, strings['find.check']));
    await screen.findByText(strings['check.status.taken'], undefined, { timeout: 10000 });
    // Read again with the check held out; the held order is reviewed meanwhile, then no longer tracked.
    c.s.hold = true;
    await user.click(screen.getByRole('button', { name: /Refresh/ }));
    await waitFor(() => expect(c.releases).toHaveLength(1), { timeout: 10000 });
    const row = screen.getByText('ada-studio.com').closest('tr') as HTMLElement;
    await user.click(within(row).getByRole('button', { name: strings['find.reviewHeld'] }));
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    await stopTracking(dialog, user);
    await waitFor(() => expect(within(dialog).queryByText(strings['held.buy'])).toBeNull(), { timeout: 10000 });
    // The checkout stays, from the last answer (Taken): no new purchase, whatever is ticked.
    await within(dialog).findByText('You pay now', undefined, { timeout: 20000 });
    const agree = within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement;
    if (!agree.checked) await user.click(agree);
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.gone']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(isOff(buyButton(dialog))).toBe(true);
    await user.click(buyButton(dialog));
    await pause(300);
    expect(registers).toBe(1);
    c.s.hold = false;
    c.releases.forEach((r) => r());
  }, 60_000);

  it('a short wallet whose name checks again as Taken: no Add funds link, no invitation, no Check balance again', async () => {
    let gone: string | null = null;
    const c = checks((n) => (n === gone ? taken(n) : priced(n)));
    const { user, name } = await twoBatches(c, 'walletShort');
    const dialog = await openWhileRechecked(c, user, name);
    // Available (its last answer): the short wallet's own row invites a top-up (Add funds, Check again).
    await within(dialog).findByRole('link', { name: strings['buy.addFunds'] }, { timeout: 10000 });
    expect(within(dialog).getByRole('button', { name: strings['buy.checkBalance'] })).toBeTruthy();
    // The re-check reaches it: Taken.
    gone = name;
    c.s.hold = false;
    c.releases[0]!();
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.gone']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(within(dialog).getByText(strings['quote.coversNot'])).toBeTruthy();
    expect(within(dialog).queryByRole('link', { name: strings['buy.addFunds'] })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: strings['buy.checkBalance'] })).toBeNull();
    expect([...dialog.querySelectorAll('a[href]')].map((a) => a.getAttribute('href') ?? '').filter((h) => h.includes('funds'))).toEqual([]);
  }, 60_000);

  it('a refused re-check: Check again inside the checkout checks the name again and keeps the form', async () => {
    const c = checks();
    const { user, name } = await twoBatches(c);
    const dialog = await openWhileRechecked(c, user, name);
    const agree = within(dialog).getByRole('checkbox', { name: AGREE }) as HTMLInputElement;
    await user.click(agree);
    await waitFor(() => expect(isOff(buyButton(dialog))).toBe(false), { timeout: 10000 });
    // Its batch is refused when its turn comes.
    c.s.refuse = (names) => names.includes(name);
    c.s.hold = false;
    c.releases[0]!();
    const again = await within(dialog).findByRole('button', { name: strings['buy.recheckGo'] }, { timeout: 10000 });
    expect(within(dialog).getAllByText(strings['buy.off.recheck']).length).toBeGreaterThan(0);
    expect(isOff(buyButton(dialog))).toBe(true);
    const sent = c.sent.length;
    c.s.refuse = null;
    await user.click(again);
    await waitFor(() => expect(c.sent.length).toBe(sent + 1), { timeout: 10000 });
    expect(c.sent.at(-1)).toContain(name);
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: strings['buy.recheckGo'] })).toBeNull(), { timeout: 10000 });
    expect(document.body.contains(dialog)).toBe(true);
    expect(agree.checked).toBe(true);
    await waitFor(() => expect(isOff(buyButton(dialog))).toBe(false), { timeout: 10000 });
  }, 60_000);

  for (const later of ['refused', 'paused'] as const) {
    it(`Check again checks the open name's own batch, not a later batch that was ${later}`, async () => {
      let unsure: string | null = null;
      let downFrom: string | null = null;
      const c = checks((n, names) => (n === unsure || names[0] === downFrom ? { name: n, status: 'temporarily_unavailable', price: null, modes: [] } : priced(n)));
      const { user, batches } = await threeBatches(c);
      const name = batches[1]![0]!;
      const dialog = await openWhileRechecked(c, user, name);
      // The re-check answers the open name "couldn't check now", and the batch after it is refused or pauses the search.
      unsure = name;
      if (later === 'refused') c.s.refuse = (names) => names[0] === batches[2]![0];
      else downFrom = batches[2]![0]!;
      c.s.hold = false;
      c.releases[0]!();
      const again = await within(dialog).findByRole('button', { name: strings['buy.recheckGo'] }, { timeout: 10000 });
      await waitFor(() => expect(c.sent.at(-1)).toEqual(batches[2]), { timeout: 10000 });
      await pause(200);
      const sent = c.sent.length;
      unsure = null;
      c.s.refuse = null;
      downFrom = null;
      await user.click(again);
      await waitFor(() => expect(c.sent.length).toBe(sent + 1), { timeout: 10000 });
      expect(c.sent.at(-1)).toEqual(batches[1]);
      await waitFor(() => expect(within(dialog).queryByRole('button', { name: strings['buy.recheckGo'] })).toBeNull(), { timeout: 10000 });
      await pause(300);
      // Exactly one request, and the checkout is still open.
      expect(c.sent.length).toBe(sent + 1);
      expect(document.body.contains(dialog)).toBe(true);
    }, 60_000);
  }

  it('a later batch and the open name\'s re-check both refused: the band says the re-check\'s refusal, the one Try again answers first', async () => {
    let unsure: string | null = null;
    const c = checks((n) => (n === unsure ? { name: n, status: 'temporarily_unavailable', price: null, modes: [] } : priced(n)));
    const { user, batches } = await threeBatches(c);
    const name = batches[1]![0]!;
    const dialog = await openWhileRechecked(c, user, name);
    const broken: FixtureAnswer = { status: 500, body: { statusCode: 500, error: 'Internal Server Error', message: 'down' } };
    const unavailable: FixtureAnswer = { status: 503, body: { statusCode: 503, error: 'DOMAINS_TEMPORARILY_UNAVAILABLE', message: 'later' } };
    unsure = name;
    c.s.refuse = (names) => (names[0] === batches[2]![0] ? broken : false);
    c.s.hold = false;
    c.releases[0]!();
    const again = await within(dialog).findByRole('button', { name: strings['buy.recheckGo'] }, { timeout: 10000 });
    await screen.findByText(strings['find.failed'], undefined, { timeout: 10000 });
    // The re-check of the open name's batch is refused too, otherwise.
    c.s.refuse = (names) => (names[0] === batches[2]![0] ? broken : names[0] === batches[1]![0] ? unavailable : false);
    const sent = c.sent.length;
    await user.click(again);
    await waitFor(() => expect(c.sent.length).toBe(sent + 1), { timeout: 10000 });
    await screen.findByText(strings['find.down'], undefined, { timeout: 10000 });
    expect(screen.queryByText(strings['find.failed'])).toBeNull();
  }, 60_000);

  it('a held order\'s checkout opened over a different search, then no longer tracked: no Check again (it would send nothing)', async () => {
    let registers = 0;
    const c = checks();
    const register = reply(routes.register, () => {
      registers += 1;
      return answers.pending5xx(502);
    });
    const r = await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules: [c.rule, register] as never });
    const first = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const user = userEvent.setup();
    await within(first).findByText('You pay now', undefined, { timeout: 20000 });
    await user.click(within(first).getByRole('checkbox', { name: AGREE }));
    await user.click(buyButton(first));
    await within(first).findByText(strings['held.buy']);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Buy ada-studio.com' })).toBeNull());
    // Another search, without the held name; then the held order's checkout opened by its link.
    await typeAndCheck('other-name.com', user);
    await screen.findByText('other-name.com', undefined, { timeout: 10000 });
    await r.router.navigate({ href: '/domains/new?quote=ada-studio.com' } as never);
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    await stopTracking(dialog, user);
    await waitFor(() => expect(within(dialog).queryByText(strings['held.buy'])).toBeNull(), { timeout: 10000 });
    // Not known (no answer in this search), Buy off with its reason, and no Check again that would send nothing.
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.recheck']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(within(dialog).queryByRole('button', { name: strings['buy.recheckGo'] })).toBeNull();
    expect(isOff(buyButton(dialog))).toBe(true);
    expect(registers).toBe(1);
  }, 60_000);

  it('a short-wallet refusal kept on screen asks for no top-up once the name checks as Taken', async () => {
    let gone: string | null = null;
    const c = checks((n) => (n === gone ? taken(n) : priced(n)));
    const register = reply(routes.register, () => ({ status: 400, body: { statusCode: 400, error: 'INSUFFICIENT_BALANCE', message: 'INSUFFICIENT_BALANCE' } }));
    const { user, name } = await twoBatches(c, undefined, [register]);
    const dialog = await openWhileRechecked(c, user, name);
    await user.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await waitFor(() => expect(isOff(buyButton(dialog))).toBe(false), { timeout: 10000 });
    await user.click(buyButton(dialog));
    expect(await within(dialog).findByText(strings['refusal.INSUFFICIENT_BALANCE'], undefined, { timeout: 10000 })).toBeTruthy();
    gone = name;
    c.s.hold = false;
    c.releases[0]!();
    await waitFor(() => expect(within(dialog).getAllByText(strings['buy.off.gone']).length).toBeGreaterThan(0), { timeout: 10000 });
    expect(within(dialog).getByText(strings['buy.walletShortRefused'])).toBeTruthy();
    expect(within(dialog).queryByText(strings['refusal.INSUFFICIENT_BALANCE'])).toBeNull();
    expect(within(dialog).queryByText(/Add funds/)).toBeNull();
  }, 60_000);
});

describe('the check runner releases one batch per Load more', () => {
  it('more() twice before the page draws, and again while its request is out: exactly one more request', async () => {
    const c = checks();
    bootFixtureCore({ rules: [c.rule] });
    const queue = Array.from({ length: 30 }, (_, i) => `n${i}.com`);
    const h = renderHook(() => useCheckRun());
    act(() => h.result.current.start(1, queue, [queue.slice(0, 10)]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done']), { timeout: 10000 });
    expect(c.sent).toHaveLength(1);
    c.s.hold = true;
    // Two presses in one update, before anything is drawn: one batch.
    act(() => {
      h.result.current.more(10);
      h.result.current.more(10);
    });
    expect(h.result.current.run.batches).toHaveLength(2);
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    // Pressed again while that request is out: nothing more.
    act(() => h.result.current.more(10));
    expect(h.result.current.run.batches).toHaveLength(2);
    c.s.hold = false;
    c.releases.forEach((r) => r());
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done', 'done']), { timeout: 10000 });
    await pause(200);
    expect(c.sent).toEqual([queue.slice(0, 10), queue.slice(10, 20)]);
    h.unmount();
  }, 30_000);
});

describe('the check runner: a batch checked again by itself (recheck) stays apart from the search\'s order', () => {
  const queue = Array.from({ length: 30 }, (_, i) => `n${i}.com`);
  const [b0, b1, b2] = [queue.slice(0, 10), queue.slice(10, 20), queue.slice(20, 30)];
  /** Batches answered by their first name: refused, all "couldn't check now", all "not checked yet", or Available. */
  function runner() {
    const refuse = new Set<string>();
    const down = new Set<string>();
    const unsure = new Set<string>();
    const c = checks((n, names) => (down.has(names[0]!) ? { name: n, status: 'temporarily_unavailable', price: null, modes: [] }
      : unsure.has(names[0]!) ? { name: n, status: 'unchecked', price: null, modes: [] } : priced(n)));
    c.s.refuse = (names) => refuse.has(names[0]!);
    bootFixtureCore({ rules: [c.rule] });
    const h = renderHook(() => useCheckRun());
    return { c, h, refuse, down, unsure };
  }
  const settled = (h: ReturnType<typeof runner>['h']) => !h.result.current.busy && h.result.current.run.target?.state !== 'waiting';

  it('a later batch refused, its re-check answers "not checked yet", then Try again: the refused batch is sent, nothing stalls', async () => {
    const { c, h, refuse, unsure } = runner();
    refuse.add('n20.com');
    act(() => h.result.current.start(1, queue, [b0, b1, b2]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']), { timeout: 10000 });
    unsure.add('n10.com');
    act(() => h.result.current.recheck('n10.com'));
    await waitFor(() => expect(c.sent).toHaveLength(4), { timeout: 10000 });
    await waitFor(() => expect(settled(h)).toBe(true), { timeout: 10000 });
    expect(c.sent[3]).toEqual(b1);
    expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']);
    refuse.clear();
    act(() => h.result.current.retry());
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done', 'done', 'done']), { timeout: 10000 });
    await pause(200);
    expect(c.sent).toEqual([b0, b1, b2, b1, b2]);
    h.unmount();
  }, 30_000);

  it('a re-check refused, then Check again of the same name: that batch alone again, never the other refused one', async () => {
    const { c, h, refuse } = runner();
    refuse.add('n20.com');
    act(() => h.result.current.start(1, queue, [b0, b1, b2]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']), { timeout: 10000 });
    refuse.add('n10.com');
    act(() => h.result.current.recheck('n10.com'));
    await waitFor(() => expect(h.result.current.run.target?.state).toBe('failed'), { timeout: 10000 });
    expect(h.result.current.run.answers.has('n10.com')).toBe(false);
    refuse.delete('n10.com');
    act(() => h.result.current.recheck('n10.com'));
    await waitFor(() => expect(c.sent).toHaveLength(5), { timeout: 10000 });
    await waitFor(() => expect(h.result.current.run.target).toBeNull(), { timeout: 10000 });
    await pause(200);
    expect(c.sent).toEqual([b0, b1, b2, b1, b1]);
    expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']);
    expect(h.result.current.run.answers.get('n10.com')?.status).toBe('available');
    h.unmount();
  }, 30_000);

  it('behind a pause, a re-check of a later held batch refused, then Try again: that batch alone again; Carry on still works', async () => {
    const { c, h, refuse, down } = runner();
    down.add('n0.com');
    act(() => h.result.current.start(1, queue, [b0, b1, b2]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['down', 'held', 'held']), { timeout: 10000 });
    refuse.add('n20.com');
    act(() => h.result.current.recheck('n20.com'));
    await waitFor(() => expect(h.result.current.run.target?.state).toBe('failed'), { timeout: 10000 });
    refuse.clear();
    act(() => h.result.current.retry());
    await waitFor(() => expect(c.sent).toHaveLength(3), { timeout: 10000 });
    await waitFor(() => expect(h.result.current.run.target).toBeNull(), { timeout: 10000 });
    expect(c.sent).toEqual([b0, b2, b2]);
    expect(h.result.current.run.states).toEqual(['down', 'held', 'held']);
    act(() => h.result.current.more(10));
    await waitFor(() => expect(c.sent).toHaveLength(4), { timeout: 10000 });
    expect(c.sent[3]).toEqual(b1);
    h.unmount();
  }, 30_000);

  it('an order batch and a re-check both refused: Try again twice before anything draws releases the re-check\'s batch only', async () => {
    const { c, h, refuse } = runner();
    refuse.add('n20.com');
    act(() => h.result.current.start(1, queue, [b0, b1, b2]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']), { timeout: 10000 });
    refuse.add('n10.com');
    act(() => h.result.current.recheck('n10.com'));
    await waitFor(() => expect(h.result.current.run.target?.state).toBe('failed'), { timeout: 10000 });
    c.s.hold = true;
    act(() => {
      h.result.current.retry();
      h.result.current.retry();
    });
    // The re-check's batch is released (and goes out); the order's refused batch stays refused.
    expect(['waiting', 'pending']).toContain(h.result.current.run.target?.state);
    expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']);
    await waitFor(() => expect(c.sent).toHaveLength(5), { timeout: 10000 });
    expect(c.sent[4]).toEqual(b1);
    c.s.hold = false;
    c.releases.forEach((r) => r());
    await waitFor(() => expect(h.result.current.run.target?.state).toBe('failed'), { timeout: 10000 });
    await pause(200);
    expect(c.sent).toHaveLength(5);
    expect(h.result.current.run.states).toEqual(['done', 'done', 'failed']);
    h.unmount();
  }, 30_000);

  it('the first batch refused and the next waiting behind it: a re-check of a name in the next one sends that batch only', async () => {
    const { c, h, refuse } = runner();
    refuse.add('n0.com');
    act(() => h.result.current.start(1, queue, [b0, b1]));
    await waitFor(() => expect(h.result.current.run.states).toEqual(['failed', 'waiting']), { timeout: 10000 });
    act(() => h.result.current.recheck('n10.com'));
    await waitFor(() => expect(c.sent).toHaveLength(2), { timeout: 10000 });
    await waitFor(() => expect(h.result.current.run.target).toBeNull(), { timeout: 10000 });
    await pause(200);
    expect(c.sent).toEqual([b0, b1]);
    expect(h.result.current.run.states).toEqual(['failed', 'waiting']);
    expect(h.result.current.run.error).not.toBeNull();
    h.unmount();
  }, 30_000);
});

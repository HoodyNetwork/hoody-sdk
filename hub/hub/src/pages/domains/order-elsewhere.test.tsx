// Vitest: one order of a domain at a time, whichever tab or panel pressed. A purchase and a renewal, each: while one is
// out from another tab, or from this page before it was loaded again, nothing more is sent and the button says why; a
// press made before this tab heard of it is refused unsent; its answer opens the domain, or gives the button back.
// (Two presses in one panel: buy-renew-orders.test.tsx "in one moment".)
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act, cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, type FixtureAnswer, type FixtureRequest } from '@core';
import { CHANGE_STORE_KEY, SENDING_STALE_MS, readChanges, writeChanges, type StoredChange } from '@core/change-store';
import * as C from '@core/changes';
import { invalidate } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import buyStrings from './parts/buy.strings.en.json';
import { routes } from './routes';
import strings from './strings.en.json';

// Core's memory and what it stored: an order of one test stays out for good (its answer never comes).
const forget = () => {
  C.resetChanges();
  writeChanges([]);
};
beforeEach(forget);
afterEach(() => {
  cleanup();
  resetFixtureServer();
  forget();
});

const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();
const ok = (data: unknown): FixtureAnswer => ({ status: 200, body: { statusCode: 200, message: 'OK', data } });
const none: FixtureAnswer = { status: 404, body: { statusCode: 404, error: 'DOMAIN_NOT_FOUND', message: 'x' } };
const NEVER: FixtureAnswer = { status: 202, body: {}, delayMs: 3_600_000 };
const AGREE = new RegExp(`^${strings['buy.agree'].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);
const EXPIRES = Date.now() + 65 * DAY;
const row = (name: string, expires: number) => ({
  id: `d0${name.length.toString(16).padStart(22, '0')}`, name, tld: name.split('.')[1], https_only: false, status: 'active', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: 'ada@example.com', country: 'CA' }, created_at: iso(Date.now()), registered_at: iso(expires - 365 * DAY),
  expires_at: iso(expires), transfer_lock: true, nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'verified', deadline_at: null, email_masked: 'a**@example.com' },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: iso(expires - 35 * DAY), charge_cents: 1699, will_renew: true, wallet_coverage: 'covers_term', years: 1 },
  dns: { zone_version: 8, etag: 'zone:v8', publish_status: 'published', published_at: iso(Date.now() - DAY) }, point: null, mail: null,
});

const KINDS = [
  {
    what: 'a purchase', route: routes.register, path: '/domains/new?quote=ada-studio.com', idle: '/domains/new', title: 'Buy ada-studio.com', button: 'Buy ada-studio.com for $18.99', again: strings['buy.again'], agree: true,
    before: none, after: ok(row('ada-studio.com', Date.now() + 365 * DAY)),
  },
  {
    what: 'a renewal', route: routes.renew, path: '/domains/ada.dev?renewal=now', idle: '/domains', title: 'Renew ada.dev', button: 'Renew for $16.99', again: strings['renew.again'], agree: false,
    before: ok(row('ada.dev', EXPIRES)), after: ok(row('ada.dev', Date.parse(iso(EXPIRES).replace(/^\d{4}/, (y) => String(Number(y) + 1))))),
  },
] as const;

// Another browser, or someone else with this account: no lock of this browser reaches there. Hoody refuses the second
// purchase, and the panel says whose the name is.
describe('refused as not available', () => {
  const REFUSED: FixtureAnswer = { status: 409, body: { statusCode: 409, error: 'DOMAIN_NOT_AVAILABLE', message: 'x' } };
  const mine = { ...row('ada-studio.com', Date.now() + 365 * DAY) };
  it.each([
    ['this account has it', ok(mine), buyStrings.mine, true],
    ['this account is registering it', ok({ ...mine, status: 'pending', registered_at: null, expires_at: null }), buyStrings.mineSoon, true],
    ['its earlier try here failed', ok({ ...mine, status: 'failed' }), strings['refusal.DOMAIN_NOT_AVAILABLE'], false],
    ['no row here: someone else has it', none, strings['refusal.DOMAIN_NOT_AVAILABLE'], false],
  ] as const)('%s', async (_name, after, says, opens) => {
    let sent = 0;
    const rules = [
      reply(routes.register, () => { sent += 1; return REFUSED; }),
      reply(routes.domain, () => (sent > 0 ? after : none)),
    ];
    const r = await renderPage(page, { path: '/domains/new?quote=ada-studio.com', rules });
    const dialog = await screen.findByRole('dialog', { name: 'Buy ada-studio.com' }, { timeout: 20000 });
    const buy = (await within(dialog).findAllByRole('button', { name: 'Buy ada-studio.com for $18.99' }, { timeout: 20000 })).at(-1)!;
    await userEvent.click(within(dialog).getByRole('checkbox', { name: AGREE }));
    await userEvent.click(buy);
    expect((await within(dialog).findAllByText(says.replace('{{name}}', 'ada-studio.com'), undefined, { timeout: 20000 })).length).toBeGreaterThan(0);
    expect(sent).toBe(1);
    // One reason: a name that is theirs is not "not available any more" beside it.
    expect(within(dialog).queryByText(strings['buy.off.gone'])).toBeNull();
    if (!opens) return expect(within(dialog).queryByRole('button', { name: buyStrings.open })).toBeNull();
    expect(isOff(within(dialog).getAllByRole('button', { name: 'Buy ada-studio.com for $18.99' }).at(-1)!)).toBe(true);
    await userEvent.click(within(dialog).getByRole('button', { name: buyStrings.open }));
    await waitFor(() => expect(r.router.state.location.pathname).toBe('/domains/ada-studio.com'), { timeout: 20000 });
  }, 60_000);
});

describe.each(KINDS)('$what', (kind) => {
  /** The answers of one tab: every order it sends is counted; the first `lost` lose their answer, the others are never
   *  answered. The domain reads as `made` says. */
  function tab(lost = 0) {
    const t = { sent: 0, reads: 0, made: false };
    const rules = [
      reply(kind.route, () => { t.sent += 1; return t.sent <= lost ? answers.pending5xx(502) : NEVER; }),
      reply(routes.domain, (_req: FixtureRequest) => { t.reads += 1; return t.made ? kind.after : kind.before; }),
    ];
    return { t, rules };
  }
  const button = (dialog: HTMLElement) => within(dialog).getAllByRole('button', { name: kind.button }).at(-1)!;
  /** The panel, its choices made, the button read with its price. */
  async function ready(): Promise<HTMLElement> {
    const dialog = await screen.findByRole('dialog', { name: kind.title }, { timeout: 20000 });
    await within(dialog).findAllByRole('button', { name: kind.button }, { timeout: 20000 });
    if (kind.agree) {
      const box = within(dialog).getByRole('checkbox', { name: AGREE });
      await waitFor(() => expect(isOff(box)).toBe(false));
      await userEvent.click(box);
    }
    return dialog;
  }
  /** Another tab opens the panel and presses; its order stays out. What it left in this browser's store. */
  async function outElsewhere(): Promise<readonly StoredChange[]> {
    const a = tab();
    await renderPage(page, { path: kind.path, rules: a.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    await userEvent.click(button(dialog));
    await waitFor(() => expect(a.t.sent).toBe(1));
    const left = readChanges() ?? [];
    expect(left.some((r) => r.sending)).toBe(true);
    cleanup();
    forget();
    C.reloadChangesForTests();
    return left;
  }
  /** Every state of the panel's button from here on, until the answer is asked for: true where it was on. */
  function watch(dialog: HTMLElement): () => boolean[] {
    const seen: boolean[] = [];
    const look = new MutationObserver(() => {
      if (!dialog.isConnected) return;
      const go = within(dialog).queryAllByRole('button', { name: kind.button }).at(-1);
      if (go) seen.push(!isOff(go));
    });
    look.observe(document.body, { subtree: true, childList: true, attributes: true });
    return () => {
      look.disconnect();
      return seen;
    };
  }
  const heard = () => window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY }));
  /** This page loaded while that order is out: its panel is opened after the load. */
  async function loadedAgain(more: ReturnType<typeof reply>[] = []) {
    const left = await outElsewhere();
    const b = tab();
    const r = await renderPage(page, { path: kind.idle, rules: [...more, ...b.rules] });
    await act(async () => {
      writeChanges(left);
      C.reloadChangesForTests();
      await r.router.navigate({ href: kind.path } as never);
    });
    return { b, r, dialog: await ready() };
  }

  it('the page loaded again while the order is out: the button is off and says why, and nothing is sent', async () => {
    const { b, dialog } = await loadedAgain();
    expect((await within(dialog).findAllByText(buyStrings.out)).length).toBeGreaterThan(0);
    expect(isOff(button(dialog))).toBe(true);
    await userEvent.click(button(dialog));
    button(dialog).focus();
    await userEvent.keyboard('{Enter}{Enter}');
    await new Promise((res) => setTimeout(res, 300));
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('it was made: the panel closes by itself, and nothing is sent', async () => {
    const { b, dialog } = await loadedAgain();
    await within(dialog).findAllByText(buyStrings.out);
    b.t.made = true;
    await act(async () => { writeChanges([]); heard(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull(), { timeout: 20000 });
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('it was refused: the button is back, and a new press sends one order', async () => {
    const { b, dialog } = await loadedAgain();
    await within(dialog).findAllByText(buyStrings.out);
    await act(async () => { writeChanges([]); heard(); });
    await waitFor(() => expect(isOff(button(dialog))).toBe(false), { timeout: 20000 });
    expect(within(dialog).queryByText(buyStrings.out)).toBeNull();
    await userEvent.click(button(dialog));
    await waitFor(() => expect(b.t.sent).toBe(1));
  }, 60_000);

  it('its answer was lost: the panel says it may have gone through, with Check again, and no new order', async () => {
    const { b, dialog } = await loadedAgain();
    await within(dialog).findAllByText(buyStrings.out);
    await act(async () => {
      writeChanges((readChanges() ?? []).map(({ sending: _s, ...r }) => ({ ...r, pending: true, at: Date.now() })));
      heard();
    });
    expect(await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 })).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: kind.button })).toBeNull();
    expect(b.t.sent).toBe(0);
  }, 60_000);

  /** The sending tab closed or crashed: its last sign of life in the store gets as old as core lets it be. */
  const died = async () => {
    await act(async () => {
      writeChanges((readChanges() ?? []).map((r) => (r.sending ? { ...r, t: r.t + 1, sending: { ...r.sending, at: Date.now() - SENDING_STALE_MS + 300 } } : r)));
      heard();
    });
  };

  it('the sending tab died: two minutes after its last sign of life the panel reads the domain by itself, and offers Check again', async () => {
    expect(SENDING_STALE_MS).toBe(120_000);
    const { b, dialog } = await loadedAgain();
    await within(dialog).findAllByText(buyStrings.out);
    await died();
    expect(within(dialog).queryByRole('button', { name: 'Check again' })).toBeNull();
    const reads = b.t.reads;
    // No event, no press: only the time passes.
    expect(await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 })).toBeTruthy();
    await waitFor(() => expect(b.t.reads).toBeGreaterThan(reads));
    expect(within(dialog).queryByText(buyStrings.out)).toBeNull();
    // What stands in the button's place is on: the same order can be sent again.
    expect(isOff(within(dialog).getAllByRole('button', { name: kind.again }).at(-1)!)).toBe(false);
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('the sending tab died and the order was made: the panel closes by itself', async () => {
    const { b, dialog } = await loadedAgain();
    await within(dialog).findAllByText(buyStrings.out);
    b.t.made = true;
    await died();
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull(), { timeout: 20000 });
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('out in another account of this browser: nothing waits here, and the press sends one order', async () => {
    const left = await outElsewhere();
    const b = tab();
    await renderPage(page, { path: kind.path, rules: b.rules });
    const dialog = await ready();
    await act(async () => {
      // A record's id starts with its account.
      writeChanges(left.map((r) => ({ ...r, id: r.id.replace(/^[^\u0001]*/, 'another-account') })));
      heard();
    });
    expect(within(dialog).queryByText(buyStrings.out)).toBeNull();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    await userEvent.click(button(dialog));
    await waitFor(() => expect(b.t.sent).toBe(1));
  }, 60_000);

  it('two tabs open, the other pressed a moment ago and this one has not heard: the press here is not sent', async () => {
    const left = await outElsewhere();
    const b = tab();
    await renderPage(page, { path: kind.path, rules: b.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    // Stored, no event: this tab still offers the button.
    writeChanges(left);
    expect(isOff(button(dialog))).toBe(false);
    await userEvent.click(button(dialog));
    expect(await within(dialog).findByText(strings['refusal.BUSY'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(b.t.sent).toBe(0);
    // That order is refused: "wait for its answer" goes with it, and the button is back.
    await act(async () => heard());
    expect((await within(dialog).findAllByText(buyStrings.out)).length).toBeGreaterThan(0);
    await act(async () => { writeChanges([]); heard(); });
    await waitFor(() => expect(within(dialog).queryByText(strings['refusal.BUSY'])).toBeNull(), { timeout: 20000 });
    await waitFor(() => expect(isOff(button(dialog))).toBe(false), { timeout: 20000 });
  }, 60_000);

  // An order whose answer was lost is held, in every tab of this browser. It may be repeated (the same key: one charge),
  // by one tab at a time, and never beside a new order.
  const againOf = (dialog: HTMLElement) => within(dialog).getAllByRole('button', { name: kind.again }).at(-1)!;
  /** Presses "Send … again" and confirms it. */
  async function repeat(dialog: HTMLElement) {
    await waitFor(() => expect(isOff(againOf(dialog))).toBe(false), { timeout: 20000 });
    await userEvent.click(againOf(dialog));
    await userEvent.click(await screen.findByRole('button', { name: strings['buy.againGo'] }, { timeout: 20000 }));
  }
  /** Another tab's order lost its answer (`first`), and that tab repeated it: the repeat is out (`both`). */
  async function repeatedElsewhere(): Promise<{ first: readonly StoredChange[]; both: readonly StoredChange[] }> {
    const a = tab(1);
    await renderPage(page, { path: kind.path, rules: a.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    await userEvent.click(button(dialog));
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    const first = readChanges() ?? [];
    expect(first.filter((r) => r.sending)).toHaveLength(0);
    await repeat(dialog);
    await waitFor(() => expect(a.t.sent).toBe(2));
    const both = readChanges() ?? [];
    expect(both.filter((r) => r.sending)).toHaveLength(1);
    cleanup();
    forget();
    C.reloadChangesForTests();
    return { first, both };
  }
  /** This tab, with that held order in its panel. */
  async function heldHere(first: readonly StoredChange[]) {
    const b = tab();
    const r = await renderPage(page, { path: kind.idle, rules: b.rules });
    await act(async () => {
      writeChanges(first);
      C.reloadChangesForTests();
      await r.router.navigate({ href: kind.path } as never);
    });
    const dialog = await screen.findByRole('dialog', { name: kind.title }, { timeout: 20000 });
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    return { b, dialog };
  }

  it('a held order repeated in another tab: nothing here sends it, or stops tracking it, until that answer', async () => {
    const { first, both } = await repeatedElsewhere();
    const { b, dialog } = await heldHere(first);
    await waitFor(() => expect(isOff(againOf(dialog))).toBe(false), { timeout: 20000 });
    await act(async () => { writeChanges(both); heard(); });
    expect((await within(dialog).findAllByText(buyStrings.out)).length).toBeGreaterThan(0);
    expect(isOff(againOf(dialog))).toBe(true);
    expect(isOff(within(dialog).getByRole('button', { name: 'Stop tracking' }))).toBe(true);
    await userEvent.click(againOf(dialog));
    expect(screen.queryByRole('button', { name: strings['buy.againGo'] })).toBeNull();
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('a held order repeated in another tab a moment ago, and this one has not heard: the repeat here is not sent', async () => {
    const { first, both } = await repeatedElsewhere();
    const { b, dialog } = await heldHere(first);
    writeChanges(both);
    await repeat(dialog);
    expect(await within(dialog).findByText(strings['refusal.BUSY'], undefined, { timeout: 20000 })).toBeTruthy();
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('the order this tab sent itself, held and repeated in another tab: nothing goes from here either', async () => {
    const { both } = await repeatedElsewhere();
    const b = tab(1);
    await renderPage(page, { path: kind.path, rules: b.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    await userEvent.click(button(dialog));
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    await waitFor(() => expect(isOff(againOf(dialog))).toBe(false), { timeout: 20000 });
    // The other tab's repeat, of this tab's own key.
    const mine = readChanges() ?? [];
    const keyOf = (r: StoredChange) => (r.meta!.identity as { key: string }).key;
    const theirs = both.find((r) => r.sending)!;
    expect(keyOf(theirs)).not.toBe(keyOf(mine[0]!));
    const repeated = { ...theirs, meta: { ...theirs.meta!, identity: { ...(theirs.meta!.identity as object), key: keyOf(mine[0]!) } } };
    await act(async () => { writeChanges([...mine, repeated]); heard(); });
    expect((await within(dialog).findAllByText(buyStrings.out)).length).toBeGreaterThan(0);
    expect(isOff(againOf(dialog))).toBe(true);
    expect(b.t.sent).toBe(1);
  }, 60_000);

  it('a held order that another tab found made: the panel closes here too, and offers no new order', async () => {
    // Sent from here, so its choices and the ticked agreement still stand: nothing else keeps the button off.
    const b = tab(1);
    await renderPage(page, { path: kind.path, rules: b.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    await userEvent.click(button(dialog));
    await within(dialog).findByRole('button', { name: 'Check again' }, { timeout: 20000 });
    await waitFor(() => expect(isOff(againOf(dialog))).toBe(false), { timeout: 20000 });
    b.t.made = true;
    const seen = watch(dialog);
    await act(async () => { writeChanges([]); heard(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull(), { timeout: 20000 });
    expect(seen()).not.toContain(true);
    expect(b.t.sent).toBe(1);
  }, 60_000);

  it('a held order that another tab stopped tracking, not made: the button is back, and a press sends one order', async () => {
    const { first } = await repeatedElsewhere();
    const { b, dialog } = await heldHere(first);
    await act(async () => { writeChanges([]); heard(); });
    if (kind.agree) {
      const box = await within(dialog).findByRole('checkbox', { name: AGREE }, { timeout: 20000 });
      await waitFor(() => expect(isOff(box)).toBe(false), { timeout: 20000 });
      if (!(box as HTMLInputElement).checked) await userEvent.click(box);
    }
    await waitFor(() => expect(isOff(button(dialog))).toBe(false), { timeout: 20000 });
    await userEvent.click(button(dialog));
    await waitFor(() => expect(b.t.sent).toBe(1));
  }, 60_000);

  if (kind.agree) return;
  it('Enter three times on Renew in one moment, nothing drawn between them, sends one order', async () => {
    const b = tab();
    await renderPage(page, { path: kind.path, rules: b.rules });
    const dialog = await ready();
    await waitFor(() => expect(isOff(button(dialog))).toBe(false));
    const go = button(dialog);
    act(() => { for (let i = 0; i < 3; i += 1) go.click(); });
    await waitFor(() => expect(b.t.sent).toBe(1));
    await new Promise((res) => setTimeout(res, 300));
    expect(b.t.sent).toBe(1);
    // The panel's own memory stops the second press: none is refused.
    expect(within(dialog).queryByText(strings['refusal.BUSY'])).toBeNull();
  }, 60_000);

  it('it was accepted and is under way: the panel closes for good, and does not come back with one more year once it is through', async () => {
    let now: FixtureAnswer = kind.before;
    const { b, r, dialog } = await loadedAgain([reply(routes.domain, () => now)]);
    await within(dialog).findAllByText(buyStrings.out);
    const under = row('ada.dev', EXPIRES);
    now = ok({ ...under, renewal: { ...under.renewal, renewing: true } });
    const seen = watch(dialog);
    await act(async () => { writeChanges([]); heard(); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull(), { timeout: 20000 });
    expect(seen()).not.toContain(true);
    await waitFor(() => expect(r.router.state.location.href).not.toContain('renewal=now'), { timeout: 20000 });
    now = kind.after;
    await act(async () => { await invalidate(['domain']); });
    await new Promise((res) => setTimeout(res, 300));
    expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull();
    expect(b.t.sent).toBe(0);
  }, 60_000);

  it('it was made, and the new price is read before the domain is: the panel closes, and offers no further year', async () => {
    const next = Date.parse(iso(EXPIRES).replace(/^\d{4}/, (y) => String(Number(y) + 1)));
    let made = false;
    const price = reply(routes.quote, () => ok({
      name: 'ada.dev', action: 'renew', years: 1, total_cents: 1699, renewal_charge_cents: 1699, currency: 'USD', base_expires_at: iso(made ? next : EXPIRES),
      new_expires_at: iso((made ? next : EXPIRES) + 365 * DAY), grace: false, https_only: true, first_year_discount: null, wallet_coverage: 'covers_term',
    }));
    // The domain's own read hangs from then on.
    const domain = reply(routes.domain, () => (made ? NEVER : kind.before));
    const { b, dialog } = await loadedAgain([price, domain]);
    await within(dialog).findAllByText(buyStrings.out);
    made = true;
    await act(async () => { writeChanges([]); heard(); });
    // Taken as a mere move of the expiry, the panel would stay, with Renew on for the year after.
    await waitFor(() => expect(screen.queryByRole('dialog', { name: kind.title })).toBeNull(), { timeout: 20000 });
    expect(b.t.sent).toBe(0);
  }, 60_000);
});

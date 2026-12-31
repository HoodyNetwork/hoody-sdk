// Vitest: the Link tab says whether a link's address answers yet, from the API's own check (`propagation.address` of a
// single link's answer): "Getting your link ready…" while it spreads, "live" for two minutes after, a support line when
// it is blocked, and the created-time note only when the API cannot say.
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { ADDRESS_UNKNOWN, addressOf, linkAddressOf, linkMap, linkOf, resetLinkWritesForTests } from './data';
import { ADDRESS_FAST_FOR_MS, ADDRESS_POLL_MS, ADDRESS_POLL_SLOW_MS, JUST_LIVE_MS, NO_ANSWER_CLOCK, addressFault, addressPollMs, clockAnswer, justLive, shownAddress, type AnswerClock } from './logic';
import { jobField, openMore } from './newbot.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);
// Each test is a fresh page load: nothing the last one recorded of the link carries over.
afterEach(() => {
  vi.useRealTimers();
  resetLinkWritesForTests();
});

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const LINK = 'bu_0123456789abcdef01234567';
const AT = '2026-12-13T08:21:20.000Z';
const linkTab = (state?: string) => renderPage(page, { state, path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link` });

const PENDING = /Getting your link ready/;
const LIVE = /Your link is live/;
const FAILED = /couldn't be set up/;
const STALLED = /hit a problem. This page keeps checking/;
const FRESH = /may still be spreading/;
const CREATED = /can take about a minute/;
const LIVE_NOW = Date.UTC(2026, 10, 11, 9, 0, 0);

describe('addressOf: the wire shape of propagation.address', () => {
  // Real answers: both fields are always sent, ready_at only for ready.
  it.each([
    [{ state: 'pending', ready_at: null }, { state: 'pending', readyAt: null }],
    [{ state: 'ready', ready_at: AT }, { state: 'ready', readyAt: AT }],
    [{ state: 'failed', ready_at: null }, { state: 'failed', readyAt: null }],
    [{ state: 'none', ready_at: null }, { state: 'none', readyAt: null }],
    [{ state: 'unknown', ready_at: null }, ADDRESS_UNKNOWN],
  ])('reads %j', (address, want) => {
    expect(addressOf({ state: 'applied', address })).toEqual(want);
  });

  // One malformed row per field read, and the contradictions.
  it.each([
    ['no propagation', undefined],
    ['no address', { state: 'applied' }],
    ['the block without its own state', { address: { state: 'ready', ready_at: AT } }],
    ['the block’s state not a string', { state: 42, address: { state: 'ready', ready_at: AT } }],
    ['the block’s state one the API does not send', { state: 'done', address: { state: 'ready', ready_at: AT } }],
    ['address not an object', { state: 'applied', address: 'ready' }],
    ['state missing', { state: 'applied', address: { ready_at: null } }],
    ['state not a string', { state: 'applied', address: { state: 1, ready_at: null } }],
    ['state the Hub does not know', { state: 'applied', address: { state: 'superseded', ready_at: null } }],
    ['state in another case', { state: 'applied', address: { state: 'READY', ready_at: AT } }],
    ['ready_at missing', { state: 'applied', address: { state: 'pending' } }],
    ['ready without its time', { state: 'applied', address: { state: 'ready', ready_at: null } }],
    ['ready with a time that is no time', { state: 'applied', address: { state: 'ready', ready_at: 'soon' } }],
    ['ready_at of another type', { state: 'applied', address: { state: 'ready', ready_at: 1765614080000 } }],
    ['a time without ready', { state: 'applied', address: { state: 'pending', ready_at: AT } }],
    ['failed with a time', { state: 'applied', address: { state: 'failed', ready_at: AT } }],
    ['ready at a bare date', { state: 'applied', address: { state: 'ready', ready_at: '2026-12-13' } }],
    ['ready in another zone', { state: 'applied', address: { state: 'ready', ready_at: '2026-12-13T16:21:20.000+08:00' } }],
    ['ready on a day that does not exist', { state: 'applied', address: { state: 'ready', ready_at: '2026-02-30T08:21:20.000Z' } }],
    ['ready at an hour that does not exist', { state: 'applied', address: { state: 'ready', ready_at: '2026-12-13T24:21:20.000Z' } }],
    ['ready on a change a newer one replaced', { state: 'superseded', address: { state: 'ready', ready_at: AT } }],
  ])('%s is unknown', (_why, p) => {
    expect(addressOf(p as never)).toEqual(ADDRESS_UNKNOWN);
  });

  it('a single link answer carries it; a list row is unknown (the list sends no address state)', () => {
    expect(linkOf({ id: LINK }, { state: 'pending', address: { state: 'pending', ready_at: null } }).address).toEqual({ state: 'pending', readyAt: null });
    expect(linkOf({ id: LINK }).address).toEqual(ADDRESS_UNKNOWN);
    const list = linkMap({ data: { bot_urls: [{ id: LINK, computer_id: 'c-atlas', bot: { realm: 'a1b2c3d4e5f60718293a4b5c', id: 'chief' }, propagation: { state: 'applied', address: { state: 'ready', ready_at: AT } } }] } });
    expect(Object.values(list)[0]?.address).toEqual(ADDRESS_UNKNOWN);
  });

  it('the read of one link takes only that link’s answer', () => {
    const open = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true };
    const propagation = { state: 'applied', address: { state: 'ready', ready_at: AT } };
    const none = { address: ADDRESS_UNKNOWN, speaks: false, at: '', uid: '', applied: false, failed: false, rev: null };
    expect(linkAddressOf({ data: open, propagation }, LINK)).toEqual({ address: { state: 'ready', readyAt: AT }, speaks: true, at: '', uid: '', applied: true, failed: false, rev: null });
    expect(linkAddressOf({ data: open, propagation }, 'bu_ffffffffffffffffffffffff')).toEqual(none);
    expect(linkAddressOf({ propagation }, LINK)).toEqual(none);
    expect(linkAddressOf({ data: { ...open, id: '' }, propagation }, '')).toEqual(none);
  });

  it('the read names the Bot the link is attached to, when the answer says', () => {
    const data = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true, computer_id: 'c2', bot: { realm: 'r1', id: 'chief', uid: 'u1' } };
    const propagation = { state: 'applied', address: { state: 'ready', ready_at: AT } };
    expect(linkAddressOf({ data, propagation }, LINK)).toMatchObject({ at: 'c2~r1~chief', uid: 'u1' });
    expect(linkAddressOf({ data: { ...data, revision: 4 }, propagation }, LINK).rev).toBe(4);
    expect(linkAddressOf({ data, propagation: { ...propagation, state: 'pending' } }, LINK).applied).toBe(false);
    // A failed publication is its own fact: an address still pending may not start working by itself.
    expect(linkAddressOf({ data, propagation: { state: 'failed', address: { state: 'pending', ready_at: null } } }, LINK)).toMatchObject({ applied: false, failed: true, address: { state: 'pending' } });
    expect(linkAddressOf({ data, propagation }, LINK).failed).toBe(false);
    for (const over of [{ computer_id: '' }, { bot: null }, { bot: { realm: 'r1' } }]) expect(linkAddressOf({ data: { ...data, ...over }, propagation }, LINK).at).toBe('');
  });

  // The same answer must show the link on, open to visitors and serving, each field exactly so: else no claim.
  it.each([
    ['visitors off', { visitors_enabled: false }],
    ['turned off', { owner_enabled: false }],
    ['frozen', { status: 'frozen' }],
    ['detached', { status: 'detached' }],
    ['visitors missing', { visitors_enabled: undefined }],
    ['owner switch missing', { owner_enabled: undefined }],
    ['visitors of another type', { visitors_enabled: 'true' }],
  ])('an answer whose link is %s does not speak', (_why, over) => {
    const data = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true, ...over };
    expect(linkAddressOf({ data, propagation: { state: 'applied', address: { state: 'ready', ready_at: AT } } }, LINK).speaks).toBe(false);
  });

  it('a superseded create or change answer: its address says nothing until the link is read itself', () => {
    const data = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 };
    expect(linkOf(data, { state: 'superseded', address: { state: 'pending', ready_at: null } }).address).toEqual({ state: 'unknown', readyAt: null });
    expect(linkOf(data, { state: 'pending', address: { state: 'pending', ready_at: null } }).address).toEqual({ state: 'pending', readyAt: null });
  });

  it('a superseded answer does not speak, whatever it says about the link', () => {
    const data = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true };
    expect(linkAddressOf({ data, propagation: { state: 'superseded', address: { state: 'pending', ready_at: null } } }, LINK)).toMatchObject({ address: { state: 'pending', readyAt: null }, speaks: false, applied: false });
  });

  it('the link’s revision as sent; anything else is none', () => {
    expect(linkOf({ id: LINK, revision: 3 }).revision).toBe(3);
    for (const revision of [undefined, null, 0, -1, 1.5, '3']) expect(linkOf({ id: LINK, revision }).revision).toBeNull();
  });
});

describe('the rules: how often, which answer, how long "live"', () => {
  it('a pending address is read every 5 s for five minutes, then every 30 s; nothing else is read again', () => {
    expect(addressPollMs('pending', 0)).toBe(ADDRESS_POLL_MS);
    expect(addressPollMs('pending', ADDRESS_FAST_FOR_MS - 1)).toBe(ADDRESS_POLL_MS);
    expect(addressPollMs('pending', ADDRESS_FAST_FOR_MS)).toBe(ADDRESS_POLL_SLOW_MS);
    for (const s of ['ready', 'failed', 'none', 'unknown'] as const) expect(addressPollMs(s, 0)).toBe(false);
    // A read that failed on the way before any answer is tried again slowly.
    expect(addressPollMs('unknown', 0, true)).toBe(ADDRESS_POLL_SLOW_MS);
    expect(addressPollMs('pending', 0, true)).toBe(ADDRESS_POLL_MS);
  });

  it('a failed read: on the way (network, server) or refused (anything else)', () => {
    expect(addressFault(null)).toBeNull();
    expect(addressFault(undefined)).toBeNull();
    for (const kind of ['network', 'server', 'stale']) expect(addressFault({ kind })).toBe('transient');
    for (const kind of ['forbidden', 'not_found', 'bad_request', 'not_wired', 'missing', '']) expect(addressFault({ kind })).toBe('definite');
    expect(addressFault(new Error('x'))).toBe('definite');
  });

  it('the newest read wins once one answered, unknown included; before that, the link’s own answer; a refusal is unknown', () => {
    const fromCreate = { state: 'pending', readyAt: null } as const;
    expect(shownAddress(undefined, null, fromCreate)).toBe(fromCreate);
    expect(shownAddress(ADDRESS_UNKNOWN, null, fromCreate)).toBe(ADDRESS_UNKNOWN);
    expect(shownAddress({ state: 'ready', readyAt: AT }, null, fromCreate)).toEqual({ state: 'ready', readyAt: AT });
    expect(shownAddress({ state: 'pending', readyAt: null }, 'transient', fromCreate)).toEqual({ state: 'pending', readyAt: null });
    expect(shownAddress({ state: 'pending', readyAt: null }, 'definite', fromCreate)).toEqual(ADDRESS_UNKNOWN);
  });

  it('a link answer is open only with every field exactly so; the page’s visitor and switch defaults stay as they were', () => {
    const open = { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: true };
    expect(linkOf(open).open).toBe(true);
    for (const over of [{ visitors_enabled: false }, { owner_enabled: false }, { status: 'frozen' }, { visitors_enabled: undefined }, { owner_enabled: undefined }, { visitors_enabled: 'true' }]) {
      expect(linkOf({ ...open, ...over }).open).toBe(false);
    }
    // The visitor and switch fields keep their lenient reading for the rest of the page.
    expect(linkOf({ id: LINK, status: 'active' })).toMatchObject({ ownerEnabled: true, visitors: true, open: false });
  });

  it('"live" for two minutes after ready_at, never for another state', () => {
    const at = Date.parse(AT);
    const ready = { state: 'ready', readyAt: AT } as const;
    expect(justLive(ready, at + 1_000)).toBe(true);
    expect(justLive(ready, at + JUST_LIVE_MS - 1)).toBe(true);
    expect(justLive(ready, at + JUST_LIVE_MS)).toBe(false);
    expect(justLive(ready, at - JUST_LIVE_MS - 1)).toBe(false);
    expect(justLive({ state: 'pending', readyAt: null }, at)).toBe(false);
  });
});

describe('clockAnswer: from when an answer backs the line', () => {
  const L = 15_000;
  const step = (c: AnswerClock, now: number, o: { fetching?: boolean; upd?: number; failedAt?: number; copy?: string; limit?: number; answered?: boolean } = {}) =>
    clockAnswer(c, { copy: o.copy ?? 'a:1:0', fetching: o.fetching ?? false, answered: o.answered ?? (o.upd ?? 0) > 0, upd: o.upd ?? 0, failedAt: o.failedAt ?? 0, limit: o.limit ?? L, now });
  // A view that has the answer of 1000 (its request seen out at 900).
  const base = () => step(step(NO_ANSWER_CLOCK, 900, { fetching: true }), 1000, { upd: 1000 });

  it('a request seen out: its answer counts from then, however late it comes', () => {
    expect(base().ev).toEqual({ copy: 'a:1:0', upd: 1000, at: 900, limit: L });
    const out = step(base(), 6000, { fetching: true, upd: 1000 });
    expect(step(out, 26_000, { upd: 26_000 }).ev).toMatchObject({ upd: 26_000, at: 6000 });
  });

  it('a request never seen out: from the previous answer (a late one backs nothing), or the newest failed read before it', () => {
    expect(step(base(), 26_000, { upd: 26_000 }).ev).toMatchObject({ at: 1000 });
    expect(step(base(), 26_000, { upd: 26_000, failedAt: 21_000 }).ev).toMatchObject({ at: 21_000 });
    // A failure after the answer says nothing of when it went out.
    expect(step(base(), 26_000, { upd: 26_000, failedAt: 27_000 }).ev).toMatchObject({ at: 1000 });
  });

  it('a request first seen in the render its answer comes in went out after that answer: not its date', () => {
    expect(step(base(), 26_000, { fetching: true, upd: 26_000 }).ev).toMatchObject({ at: 1000 });
  });

  it('a sighting goes with the answer it dated: a read still out when it comes is a newer one, seen then', () => {
    const out = step(base(), 6000, { fetching: true, upd: 1000 });
    const next = step(out, 7000, { fetching: true, upd: 7000 });
    expect(next).toMatchObject({ out: 7000, ev: { upd: 7000, at: 6000 } });
    expect(step(next, 9000, { upd: 9000 }).ev).toMatchObject({ at: 7000 });
  });

  it('the first answer of a copy, unseen: its arrival; another copy does not count as the previous answer', () => {
    expect(step(NO_ANSWER_CLOCK, 5000, { upd: 5000 }).ev).toMatchObject({ at: 5000 });
    expect(step(base(), 26_000, { upd: 26_000, copy: 'a:2:0' }).ev).toMatchObject({ copy: 'a:2:0', at: 26_000 });
  });

  it('the limit is the one in force when the answer came; no answer, nothing changes', () => {
    const slow = step(base(), 6000, { upd: 6000, limit: 40_000 });
    expect(step(slow, 7000, { upd: 6000, limit: L }).ev).toMatchObject({ upd: 6000, limit: 40_000 });
    const b = base();
    expect(step(b, 3000, { upd: 1000 })).toBe(b);
    expect(step(b, 3000, { upd: 4000, answered: false }).ev).toBe(b.ev);
  });
});

describe('Link tab: the address line', () => {
  it('pending: "Getting your link ready…", and no created-time guess beside it', async () => {
    await linkTab('linkAddressPending');
    expect(await screen.findByText(PENDING, undefined, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByText(FRESH)).toBeNull();
  });

  it('blocked: the support line', async () => {
    await linkTab('linkAddressFailed');
    expect(await screen.findByText(FAILED, undefined, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByText(PENDING)).toBeNull();
  });

  it('publication failed while the address is pending: no "share it now, it starts by itself"', async () => {
    await linkTab('linkAddressStalled');
    expect(await screen.findByText(STALLED, undefined, { timeout: 10000 })).toBeInTheDocument();
    for (const re of [PENDING, FAILED, LIVE]) expect(screen.queryByText(re)).toBeNull();
  });

  it('just live: says so, with the try-again hint', async () => {
    // The fixture's address started answering 15 s before this instant (the terminal frames' clock); only the clock is moved.
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    await linkTab('linkAddressLive');
    expect(await screen.findByText(LIVE, undefined, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.queryByText(PENDING)).toBeNull();
  });

  it('live for a while: no line at all', async () => {
    vi.useFakeTimers({ now: LIVE_NOW + JUST_LIVE_MS, toFake: ['Date'] });
    await linkTab('linkAddressLive');
    await screen.findAllByText(/my-app-bot/);
    expect(screen.queryByText(LIVE)).toBeNull();
    expect(screen.queryByText(PENDING)).toBeNull();
  });

  it('a link that is off says nothing about its address, even just live', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    await linkTab('linkAddressLiveOff');
    await screen.findAllByText(/my-app-bot/);
    for (const re of [PENDING, LIVE, FAILED]) expect(screen.queryByText(re)).toBeNull();
  });

  it('the API cannot say: the created-time note as before', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-10-25T08:00:00.000Z') + 5_000, toFake: ['Date'] });
    await linkTab('linkFresh');
    expect(await screen.findByText(FRESH)).toBeInTheDocument();
    expect(screen.queryByText(PENDING)).toBeNull();
  });

  it('the newer read shows the link private (changed elsewhere): no line, even just live', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date'] });
    await linkTab('linkAddressLiveNowPrivate');
    await screen.findAllByText(/my-app-bot/);
    for (const re of [PENDING, LIVE, FAILED]) expect(screen.queryByText(re)).toBeNull();
  });

  it('the live line goes away by itself two minutes after the address started answering', async () => {
    vi.useFakeTimers({ now: LIVE_NOW, toFake: ['Date', 'setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    await linkTab('linkAddressLive');
    expect(await screen.findByText(LIVE, undefined, { timeout: 10000 })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(JUST_LIVE_MS);
    });
    expect(screen.queryByText(LIVE)).toBeNull();
  });

  it('an older link whose address answers: no line', async () => {
    await linkTab('linkAddressReadyOld');
    await screen.findAllByText(/my-app-bot/);
    for (const re of [PENDING, LIVE, FAILED, FRESH]) expect(screen.queryByText(re)).toBeNull();
  });

  it('a link read only from the list (no address read): no line', async () => {
    await linkTab();
    await screen.findAllByText(/my-app-bot/);
    for (const re of [PENDING, LIVE, FAILED, FRESH]) expect(screen.queryByText(re)).toBeNull();
  });
});

describe('New Bot: the done screen', () => {
  it('a link whose address is still spreading says "Getting your link ready…", not the one-minute note', async () => {
    await renderPage(page, { state: 'newBotLinkPending', path: '/bots?drawer=new&initial=c-atlas' });
    const dialog = await screen.findByRole('dialog', { name: strings['newBot.title'] });
    await userEvent.type(jobField(dialog), 'Read the build log');
    await openMore(dialog);
    const link = within(dialog).getByRole('switch', { name: strings['newBot.link'] });
    if (!(link as HTMLInputElement).checked) await userEvent.click(link);
    await userEvent.click(within(dialog).getByRole('button', { name: strings['newBot.create'] }));
    expect(await within(dialog).findByText(strings['newBot.done'])).toBeInTheDocument();
    expect(await within(dialog).findByText(PENDING)).toBeInTheDocument();
    expect(within(dialog).queryByText(CREATED)).toBeNull();
    // The address shows and can be copied at once.
    expect(within(dialog).getByRole('button', { name: strings['keyShare.copyAddress'] })).toBeInTheDocument();
  }, 30000);
});

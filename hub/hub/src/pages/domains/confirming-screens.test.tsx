// Vitest: a registration or renewal still open past its few minutes, as the Domain and Order screens say it. Before
// CONFIRMING_AFTER_MS the usual words; at that time one wake-up switches the band (and reads the record again): not sent
// yet, it is taking longer than usual; sent (its answer awaited or lost), it is still being confirmed with the registry.
// No 30-second clock runs, and once the time is past (or the record is no longer open) no timer is left.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, renderPage, screen } from '@app/testing';
import { reply, type FixtureAnswer } from '@core';
import { ORDER_POLL_MS } from './data';
import { resetFixtureServer } from './fixtures';
import { CONFIRMING_AFTER_MS } from './logic';
import page from './page';
import { MAX_TIMER_MS, useStillConfirming } from './parts/common';
import { routes } from './routes';
import strings from './strings.en.json';

afterEach(() => {
  cleanup();
  resetFixtureServer();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

const MIN = 60_000;
const ok = (data: unknown, status = 200): FixtureAnswer => ({ status, body: { statusCode: status, message: 'OK', data } });
const iso = (ms: number) => new Date(ms).toISOString();
const say = (key: keyof typeof strings, vars: Record<string, string | number> = {}) =>
  Object.entries(vars).reduce((s, [k, v]) => s.replaceAll(`{{${k}}}`, String(v)), strings[key] as string);
const ORDER_ID = 'e10000000000000000000777';
const DOMAIN_ID = 'd00000000000000000000777';
const NAME = 'ada-studio.com';

/** One order as the API's view sends it, placed `ago` ms before now. */
const orderView = (ago: number, o: Record<string, unknown> = {}) => ({
  id: ORDER_ID, kind: 'register', name: NAME, domain_id: DOMAIN_ID, years: 1, status: 'submitted', outcome_pending: false, total_cents: 1899, refund: null,
  created_at: iso(Date.now() - ago), completed_at: null, result_expires_at: null, ...o,
});
/** A domain still being registered, as the API's view sends it, created `ago` ms before now. */
const pendingDomain = (ago: number) => ({
  id: DOMAIN_ID, name: NAME, tld: 'com', status: 'pending', holds: [], registration_mode: 'own_name',
  registrant: { first_name: 'Ada', last_name: 'Example', organization: null, email: null, country: 'CA' },
  created_at: iso(Date.now() - ago), registered_at: null, expires_at: null, transfer_lock: true,
  nameservers: { mode: 'hoody', hosts: [] }, verification: { status: 'unverified', deadline_at: null, email_masked: null },
  renewal: { auto_renew: true, renew_lead_days: 35, renews_at: null, charge_cents: null, will_renew: false, wallet_coverage: null },
  dns: { zone_version: 1, etag: 'zone:v1', publish_status: 'published', published_at: iso(Date.now() - ago), record_types: ['A', 'CNAME', 'MX', 'TXT'] },
  point: null, mail: null, whois_privacy: { enabled: true, status: 'updating' }, transfer_out: { method: 'by_request', request: null },
});

/** Fake timers (the clock too), with every setInterval the screens make recorded. */
function clock() {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  return vi.spyOn(globalThis, 'setInterval');
}
const thirtySecondClocks = (spy: ReturnType<typeof clock>) => spy.mock.calls.filter(([, ms]) => ms === 30_000).length;
const advance = (ms: number) => act(async () => {
  await vi.advanceTimersByTimeAsync(ms);
});

describe('the Order screen of an open registration or renewal', () => {
  const cases = [
    // Submitted is recorded before the send goes out: no proof it reached the registry.
    { what: 'a registration being sent', o: { status: 'submitted' }, before: 'order.band.registering', after: 'order.band.registeringSlow' },
    { what: 'a registration accepted by the registry, its result awaited', o: { status: 'waiting_registry' }, before: 'order.band.registering', after: 'order.band.registeringConfirming' },
    { what: 'a registration not sent yet', o: { status: 'queued' }, before: 'order.band.registering', after: 'order.band.registeringSlow' },
    // An outcome being confirmed is no proof the order was sent (one held for a check before sending reads the same).
    { what: 'a registration whose outcome is being confirmed', o: { status: 'submitted', outcome_pending: true }, before: 'order.band.confirming', after: 'order.band.registeringSlow' },
    { what: 'a renewal being sent', o: { kind: 'renew', status: 'submitted' }, before: 'order.band.renewing', after: 'order.band.renewingSlow' },
    { what: 'a renewal accepted by the registry, its result awaited', o: { kind: 'renew', status: 'waiting_registry' }, before: 'order.band.renewing', after: 'order.band.renewingConfirming' },
    { what: 'a renewal not sent yet', o: { kind: 'renew', status: 'queued' }, before: 'order.band.renewing', after: 'order.band.renewingSlow' },
    { what: 'a renewal whose outcome is being confirmed', o: { kind: 'renew', status: 'submitted', outcome_pending: true }, before: 'order.band.confirming', after: 'order.band.renewingSlow' },
  ] as const;
  for (const c of cases) {
    it(`${c.what}: the usual words first, then at the time one wake-up switches them, with no 30-second clock`, async () => {
      const intervals = clock();
      const placed = orderView(10 * MIN, c.o);
      await renderPage(page, { path: `/domains/orders/${ORDER_ID}`, rules: [reply(routes.order, () => ok(placed))] });
      expect(await screen.findByText(say(c.before, { name: NAME }), undefined, { timeout: 20000 })).toBeTruthy();
      // Only an order the registry accepted names the registry, at any age.
      if (c.o.status !== 'waiting_registry') expect(screen.queryByText(/registry/)).toBeNull();
      await advance(4 * MIN);
      expect(screen.getByText(say(c.before, { name: NAME }))).toBeTruthy();
      expect(screen.queryByText(say(c.after, { name: NAME }))).toBeNull();
      await advance(MIN + 1000);
      expect(await screen.findByText(say(c.after, { name: NAME }))).toBeTruthy();
      expect(screen.queryByText(say(c.before, { name: NAME }))).toBeNull();
      if (c.o.status !== 'waiting_registry') expect(screen.queryByText(/registry/)).toBeNull();
      expect(thirtySecondClocks(intervals)).toBe(0);
      // The spy sees the screen's own intervals: the order's few minutes of polling are among them.
      expect(intervals.mock.calls.some(([, ms]) => ms === ORDER_POLL_MS)).toBe(true);
    }, 60_000);
  }

  it('an order open for hours says so at once; a finished one keeps its own words', async () => {
    const intervals = clock();
    await renderPage(page, { path: `/domains/orders/${ORDER_ID}`, rules: [reply(routes.order, () => ok(orderView(2 * 60 * MIN, { status: 'queued' })))] });
    expect(await screen.findByText(say('order.band.registeringSlow', { name: NAME }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/registry/)).toBeNull();
    expect(thirtySecondClocks(intervals)).toBe(0);
    cleanup();
    resetFixtureServer();
    await renderPage(page, { path: `/domains/orders/${ORDER_ID}`, rules: [reply(routes.order, () => ok(orderView(2 * 60 * MIN, { status: 'completed', completed_at: iso(Date.now() - 60 * MIN) })))] });
    expect(await screen.findByText(say('order.band.registered', { name: NAME }), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/longer than usual|still confirming/)).toBeNull();
  }, 60_000);

  it('the wake at the time reads the order again: an order that finished after its polling stopped shows as done', async () => {
    clock();
    let done = false;
    let reads = 0;
    const open = orderView(10 * MIN, { status: 'submitted' });
    const finished = { ...open, status: 'completed', completed_at: iso(Date.now()) };
    await renderPage(page, { path: `/domains/orders/${ORDER_ID}`, rules: [reply(routes.order, () => { reads += 1; return ok(done ? finished : open); })] });
    expect(await screen.findByText(say('order.band.registering', { name: NAME }), undefined, { timeout: 20000 })).toBeTruthy();
    // Past the few minutes of polling: nothing reads the order by itself any more.
    await advance(4 * MIN);
    done = true;
    const stopped = reads;
    await advance(30_000);
    expect(reads).toBe(stopped);
    expect(screen.getByText(say('order.band.registering', { name: NAME }))).toBeTruthy();
    // The time comes: the wake reads it again, and the finished order shows.
    await advance(MIN);
    expect(await screen.findByText(say('order.band.registered', { name: NAME }), undefined, { timeout: 10000 })).toBeTruthy();
    expect(reads).toBeGreaterThan(stopped);
    expect(screen.queryByText(/longer than usual|still confirming/)).toBeNull();
  }, 60_000);

  it('a refused registration whose refund this session may not see says only that the payment was refunded', async () => {
    // No billing: the view leaves out total_cents and refund.
    const hidden = { ...orderView(60 * MIN, { status: 'failed', failure: 'refused', completed_at: iso(Date.now() - 30 * MIN) }) } as Record<string, unknown>;
    delete hidden.total_cents;
    delete hidden.refund;
    await renderPage(page, { path: `/domains/orders/${ORDER_ID}`, rules: [reply(routes.order, () => ok(hidden))] });
    expect(await screen.findByText(say('order.band.registryRefusedNoAmount'), undefined, { timeout: 20000 })).toBeTruthy();
    expect(screen.queryByText(/wallet/)).toBeNull();
  }, 60_000);
});

describe('the Domain screen of a domain still being registered', () => {
  it('the usual words first; at the time one wake-up switches them and reads the domain again, with no 30-second clock', async () => {
    const intervals = clock();
    let reads = 0;
    const d = pendingDomain(10 * MIN);
    await renderPage(page, { path: `/domains/${NAME}`, rules: [reply(routes.domain, () => { reads += 1; return ok(d); })] });
    expect(await screen.findByText(say('domain.pendingBand', { name: NAME }), undefined, { timeout: 20000 })).toBeTruthy();
    await advance(4 * MIN);
    expect(screen.getByText(say('domain.pendingBand', { name: NAME }))).toBeTruthy();
    const before = reads;
    await advance(MIN + 1000);
    expect(await screen.findByText(say('domain.pendingBandConfirming', { name: NAME }))).toBeTruthy();
    expect(screen.queryByText(say('domain.pendingBand', { name: NAME }))).toBeNull();
    expect(reads).toBeGreaterThan(before);
    expect(thirtySecondClocks(intervals)).toBe(0);
  }, 60_000);
});

describe('the wake-up behind both screens', () => {
  it('one timer while the time is ahead; none once it has passed, and onWake called once', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const since = iso(Date.now() - 10 * MIN);
    const { result } = renderHook(() => useStillConfirming(since, true, onWake));
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      vi.advanceTimersByTime(CONFIRMING_AFTER_MS - 10 * MIN - 1);
    });
    expect(result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    act(() => {
      vi.advanceTimersByTime(60 * MIN);
    });
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('no timer for a record already past the time, one not open, or one with no time', () => {
    vi.useFakeTimers();
    const late = renderHook(() => useStillConfirming(iso(Date.now() - 2 * 60 * MIN), true));
    expect(late.result.current).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
    const closed = renderHook(() => useStillConfirming(iso(Date.now() - MIN), false));
    expect(closed.result.current).toBe(false);
    const undated = renderHook(() => useStillConfirming(null, true));
    expect(undated.result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a clock 30 days behind the order waits in steps no longer than a timer can take, never in a loop', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const ahead = 30 * 24 * 60 * MIN;
    const renders = { n: 0 };
    const since = iso(Date.now() + ahead);
    const { result } = renderHook(() => {
      renders.n += 1;
      return useStillConfirming(since, true, onWake);
    });
    const first = renders.n;
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(renders.n).toBe(first);
    expect(onWake).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    // One full step: one render, the next step set, still no wake.
    act(() => {
      vi.advanceTimersByTime(MAX_TIMER_MS);
    });
    expect(renders.n).toBe(first + 1);
    expect(result.current).toBe(false);
    expect(onWake).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      vi.advanceTimersByTime(ahead + CONFIRMING_AFTER_MS - MAX_TIMER_MS);
    });
    expect(result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a timer that fires before the time (the clock moved back) sets the next one and does not wake', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const since = iso(Date.now() - 10 * MIN);
    const { result } = renderHook(() => useStillConfirming(since, true, onWake));
    // The clock goes back 2 minutes: the timer set for 5 minutes from now fires 2 minutes early.
    vi.setSystemTime(Date.now() - 2 * MIN);
    act(() => {
      vi.advanceTimersByTime(5 * MIN);
    });
    expect(result.current).toBe(false);
    expect(onWake).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      vi.advanceTimersByTime(2 * MIN);
    });
    expect(result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a time that passes between the render and the timer being set wakes the screen at once', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const now = Date.now();
    // Due 2 ms ago; the render reads the clock 1 ms before the time, the effect after it.
    const since = iso(now - 2 - CONFIRMING_AFTER_MS);
    let firstRead = true;
    vi.spyOn(Date, 'now').mockImplementation(() => {
      if (firstRead) {
        firstRead = false;
        return now - 3;
      }
      return now;
    });
    const { result } = renderHook(() => useStillConfirming(since, true, onWake));
    expect(result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    act(() => {
      vi.advanceTimersByTime(0);
    });
    expect(result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a render after the time that comes before the timer (and clears it) still reads the record again, once', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const since = iso(Date.now() - 10 * MIN);
    const hook = renderHook(() => useStillConfirming(since, true, onWake));
    expect(hook.result.current).toBe(false);
    expect(vi.getTimerCount()).toBe(1);
    // The clock passes the time without the timer running; then the screen renders for another reason.
    vi.setSystemTime(Date.now() + 5 * MIN + 1);
    hook.rerender();
    expect(hook.result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    hook.rerender();
    act(() => {
      vi.advanceTimersByTime(60 * MIN);
    });
    expect(onWake).toHaveBeenCalledTimes(1);
  });

  it('a timer that fires a moment early, whose render already shows the time crossed, reads the record again, once', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const start = Date.now();
    let clock = start;
    vi.spyOn(Date, 'now').mockImplementation(() => clock);
    const since = iso(start - 10 * MIN);
    const at = start + 5 * MIN;
    // Every timer's work done, the clock reads the time itself: the render after the timer sees it crossed.
    const realSet = globalThis.setTimeout;
    vi.spyOn(globalThis, 'setTimeout').mockImplementation(((fn: () => void, ms?: number) => realSet(() => {
      fn();
      clock = at;
    }, ms)) as never);
    const onWake = vi.fn();
    const hook = renderHook(() => useStillConfirming(since, true, onWake));
    expect(hook.result.current).toBe(false);
    // The timer fires 1 ms before the time.
    clock = at - 1;
    act(() => {
      vi.advanceTimersByTime(5 * MIN);
    });
    expect(hook.result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a clock moved back after the wake never wakes the same record twice; a new time, or a record opened again, does', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const first = iso(Date.now() - 10 * MIN);
    const hook = renderHook(({ since, open }) => useStillConfirming(since, open, onWake), { initialProps: { since: first, open: true } });
    act(() => {
      vi.advanceTimersByTime(5 * MIN);
    });
    expect(hook.result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    // The clock goes back 2 s: the still-open record reads as short of its time again, then passes it again.
    vi.setSystemTime(Date.now() - 2_000);
    hook.rerender({ since: first, open: true });
    expect(hook.result.current).toBe(false);
    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    hook.rerender({ since: first, open: true });
    expect(hook.result.current).toBe(true);
    expect(onWake).toHaveBeenCalledTimes(1);
    // Closed and opened again before a later time: that time is owed its own refresh.
    hook.rerender({ since: first, open: false });
    const later = iso(Date.now() - 10 * MIN);
    hook.rerender({ since: later, open: true });
    act(() => {
      vi.advanceTimersByTime(5 * MIN);
    });
    expect(onWake).toHaveBeenCalledTimes(2);
  });

  it('a record already past the time when first shown is not read again by the hook', () => {
    vi.useFakeTimers();
    const onWake = vi.fn();
    const hook = renderHook(() => useStillConfirming(iso(Date.now() - 60 * MIN), true, onWake));
    hook.rerender();
    expect(hook.result.current).toBe(true);
    expect(onWake).not.toHaveBeenCalled();
  });

  it('a record that closes before the time, or a screen that goes, leaves no timer', () => {
    vi.useFakeTimers();
    const since = iso(Date.now() - MIN);
    const hook = renderHook(({ open }) => useStillConfirming(since, open), { initialProps: { open: true } });
    expect(vi.getTimerCount()).toBe(1);
    hook.rerender({ open: false });
    expect(vi.getTimerCount()).toBe(0);
    hook.rerender({ open: true });
    expect(vi.getTimerCount()).toBe(1);
    hook.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

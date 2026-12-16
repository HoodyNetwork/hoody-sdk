// Vitest on a live page: useLinkAddress reads GET /bot-urls/:id through the Hub's real request path (only the network is
// faked) and reads it again while the address is pending: every 5 s, every 30 s after five minutes (even while every
// answer is the same), never once it is not pending. A refusal ends the reads and shows unknown; a read that failed on
// the way before any answer is tried again slowly; another link reads its own address.
import { CoreQueryProvider, queryClient } from '@core';
import { boot, calls, deferred, microFlush, onFetch, type Reply } from '@core/test/env';
import { act, cleanup, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createBotFlow, linkOf, noteLinkGiven, registerTargets, resetLinkWritesForTests, useAddressLine, useBotAction, useBotLink, useLinkAddress, useNewestLink, usePanic, usePatchLink, useRepoint, type BotLink } from './data';
import { ADDRESS_FAST_FOR_MS, ADDRESS_FRESH_GRACE_MS, ADDRESS_POLL_MS, ADDRESS_POLL_SLOW_MS, JUST_LIVE_MS, SERVED_AFTER_MS } from './logic';
import { LinkReady } from './parts/LinkReady';

const R1 = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const LINK = 'bu_' + '44'.repeat(12);
const OTHER = 'bu_' + '55'.repeat(12);
const AT = '2026-12-13T08:21:20.000Z';
/** A ready_at long past: outside the two-minute "live" window, so a ready address is not read again. */
const OLD = '2026-12-12T08:21:20.000Z';

type Answer = { state: string; ready_at: string | null } | { status: number };
/** What the API answers for each link, read at each call (a test changes it between reads). */
const answers = new Map<string, Answer>();
/** Each link's revision as the API holds it. */
const revs = new Map<string, number>();
/** The Bot each link is attached to as the API holds it (computer, Bot id), in realm R1. */
const homes = new Map<string, [string, string]>();
const homeOf = (id: string) => {
  const [computer, bot] = homes.get(id) ?? ['c1', id === OTHER ? 'other' : 'chief'];
  return { computer_id: computer, bot: { realm: R1, id: bot, uid: id === OTHER ? 'u2' : 'u1' } };
};
const reply = (id: string): Reply => {
  const a = answers.get(id);
  if (!a) return { status: 404, body: { error: 'NOT_FOUND' } };
  if ('status' in a) return { status: a.status, body: { error: a.status >= 500 ? 'INTERNAL' : 'NOT_FOUND' } };
  return { status: 200, body: { data: { id, label: 'shop', url: 'https://shop.bot.example.test/', status: 'active', owner_enabled: true, visitors_enabled: true, revision: revs.get(id) ?? 1, ...homeOf(id) }, propagation: { state: 'applied', address: a } } };
};
const reads = (id = LINK) => calls.filter((c) => c.method === 'GET' && new URL(c.url, 'https://api.cloud.test').pathname.endsWith(`/bot-urls/${id}`)).length;

const flush = async () => {
  for (let i = 0; i < 8; i++) {
    vi.advanceTimersByTime(0);
    await microFlush();
  }
};
const wait = async (ms: number) =>
  act(async () => {
    vi.advanceTimersByTime(ms);
    await flush();
  });
// Time passing as in a browser: in short steps, each read taking a little while (`slowly`), so the view sees each request
// out before its answer comes (an answer counts from then: useLinkAddress `fresh`).
const STEP_MS = 100;
const walk = async (ms: number) => {
  for (let left = ms; left > 0; left -= STEP_MS) await wait(Math.min(STEP_MS, left));
};
const slowly = <T,>(r: T | Promise<T>) => new Promise<T>((res) => setTimeout(() => void Promise.resolve(r).then(res), 300));
// A change runs through core's held-change steps, some of which wait on real work (not timers): wait for its outcome in
// short real pauses, failing loudly after about 2 s.
const realSetTimeout = globalThis.setTimeout;
const until = async (cond: () => boolean, what: string) => {
  for (let i = 0; i < 400; i++) {
    await act(flush);
    if (cond()) return;
    await act(() => new Promise<void>((r) => realSetTimeout(r, 5)));
  }
  throw new Error(`never happened: ${what}`);
};
const made = (id: string, state: 'pending' | 'unknown' = 'pending', revision = 1): BotLink =>
  linkOf({ id, status: 'active', owner_enabled: true, visitors_enabled: true, revision }, { state: 'pending', address: { state, ready_at: null } });

function mount(link: BotLink | null, enabled = true) {
  return renderHook(({ l, on }: { l: BotLink | null; on: boolean }) => useLinkAddress(l, on), { wrapper: CoreQueryProvider, initialProps: { l: link, on: enabled } });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'], now: Date.parse('2026-12-13T08:20:00.000Z') });
  boot({ realm: R1 });
  queryClient.clear();
  answers.clear();
  revs.clear();
  homes.clear();
  resetLinkWritesForTests();
  onFetch((c) => reply(new URL(c.url, 'https://api.cloud.test').pathname.split('/').pop() ?? ''));
});
afterEach(() => {
  cleanup();
  queryClient.clear();
  vi.useRealTimers();
});

describe('useLinkAddress (live)', () => {
  it('a new link: pending at once from its create answer, read every 5 s, and no more once it is ready', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = mount(made(LINK));
    expect(h.result.current.address.state).toBe('pending');
    await act(flush);
    expect(reads()).toBe(1);
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(2);
    answers.set(LINK, { state: 'ready', ready_at: AT });
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(3);
    expect(h.result.current).toEqual({ address: { state: 'ready', readyAt: AT }, speaks: true, at: `c1~${R1}~chief`, uid: 'u1', applied: true, failed: false, rev: 1, known: true, fresh: true });
    // While "live" may show (two minutes after ready_at), it is read on, so a change made anywhere ends it; then no more.
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(4);
    await wait(Date.parse(AT) + JUST_LIVE_MS - Date.now() + ADDRESS_POLL_MS);
    const n = reads();
    await wait(ADDRESS_POLL_SLOW_MS * 4);
    expect(reads()).toBe(n);
  });

  it('a change made elsewhere (another tab, Delete Bot) while "live" shows: the next read ends it', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let visitors = true;
    let gone = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (gone) return { status: 404, body: { error: 'BOT_URL_NOT_FOUND' } };
        return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 1 : 2 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    for (const change of ['visitors', 'removed'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      visitors = true;
      gone = false;
      // New Bot's done screen: its create answer, no hold passed, nothing changed on this page.
      const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
      await act(flush);
      await wait(SERVED_AFTER_MS + 100);
      // "Live" stands: shown, ready, applied and past the serving wait, the newest read not overdue.
      expect(h.result.current, change).toMatchObject({ show: true, applied: true, fresh: true, address: { state: 'ready' } });
      if (change === 'visitors') visitors = false;
      else gone = true;
      const n = reads();
      await wait(ADDRESS_POLL_MS);
      expect(reads(), change).toBe(n + 1);
      const l = h.result.current;
      expect(l.show && l.address.state === 'ready' && l.applied, change).toBe(false);
    }
  });

  it('"live" needs a recent read: reads that keep failing, or one that never answers, end it after the grace', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    for (const how of ['failing', 'stalled'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      let broken = false;
      const never = deferred<Reply>();
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
          if (broken) return how === 'failing' ? slowly({ status: 503, body: { error: 'INTERNAL' } }) : never.p;
          return slowly({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } });
        }
        return { status: 503, body: { error: 'INTERNAL' } };
      });
      const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
      await act(flush);
      await walk(SERVED_AFTER_MS + 500);
      expect(h.result.current, how).toMatchObject({ show: true, applied: true, fresh: true });
      // The last read that answered went out within the last 5 s: it backs the line until 15 s after it went out.
      broken = true;
      await walk(ADDRESS_FRESH_GRACE_MS - 500);
      expect(h.result.current.fresh, how).toBe(true);
      await walk(ADDRESS_POLL_MS + 1_000);
      expect(h.result.current.fresh, how).toBe(false);
      // A read answers again: it counts again. A stalled one that answers over 15 s after it went out does not: the next does.
      if (how === 'stalled') await walk(ADDRESS_POLL_MS);
      broken = false;
      if (how === 'stalled') never.res({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } });
      await act(flush);
      expect(h.result.current.fresh, how).toBe(false);
      await walk(how === 'stalled' ? 2 * ADDRESS_POLL_MS : ADDRESS_POLL_MS + 500);
      expect(h.result.current.fresh, how).toBe(true);
    }
  });

  it('New Bot, its first reads all failing: "share it now" from the create answer lasts one quick read plus the grace from when the page got it, back once a read answers', async () => {
    const KEY = `c1~${R1}~chief`;
    answers.set(LINK, { status: 503 });
    for (const late of [0, 30_000]) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      // The page gets the create answer; the done screen draws the line `late` ms later (its key took that long).
      noteLinkGiven(LINK, 1, 0);
      await wait(late);
      const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
      await act(flush);
      expect(h.result.current, `${late}`).toMatchObject({ show: true, known: true, fresh: late === 0, address: { state: 'pending' } });
      if (late > 0) continue;
      await wait(ADDRESS_POLL_MS + ADDRESS_FRESH_GRACE_MS - 1_000);
      expect(h.result.current.fresh).toBe(true);
      await wait(1_100);
      expect(h.result.current.fresh).toBe(false);
    }
    // A copy the page got in no answer of its own (nothing recorded): nothing backs the line before a read answers.
    cleanup();
    queryClient.clear();
    resetLinkWritesForTests();
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.fresh).toBe(false);
    answers.set(LINK, { state: 'pending', ready_at: null });
    await wait(ADDRESS_POLL_SLOW_MS + 100);
    expect(h.result.current).toMatchObject({ fresh: true, address: { state: 'pending' } });
  });

  it('a read that stalls and answers late with the link as it was before a change elsewhere: as old as when it was asked, no "live"', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let visitors = true;
    let stall: ReturnType<typeof deferred<Reply>> | null = null;
    const open = { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (stall !== null) return stall.p;
        return slowly({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 1 : 2 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } });
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    await walk(SERVED_AFTER_MS + 500);
    expect(h.result.current).toMatchObject({ show: true, applied: true, fresh: true });
    // The next read reads the link open, then its answer stalls; visitors are turned off elsewhere meanwhile.
    stall = deferred<Reply>();
    const held = stall;
    await walk(ADDRESS_POLL_MS);
    visitors = false;
    await walk(ADDRESS_FRESH_GRACE_MS + 1_000);
    expect(h.result.current.fresh).toBe(false);
    // 15 s after it went out (within the last quick interval), the stalled read answers with the link as it was: it
    // backs nothing.
    await walk(ADDRESS_POLL_MS);
    stall = null;
    held.res(open);
    await act(flush);
    await act(flush);
    const l = h.result.current;
    expect(l.show && l.applied && l.fresh).toBe(false);
    // The next read shows the change.
    await walk(ADDRESS_POLL_MS + 500);
    expect(h.result.current.show).toBe(false);
  });

  it('the five-minute slowdown never brings back a pending line its last answer no longer backs', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    onFetch((c) => slowly(reply(new URL(c.url, 'https://api.cloud.test').pathname.split('/').pop() ?? '')));
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    await act(flush);
    // Answers until 4 min 40 s; then the reads fail.
    await walk(ADDRESS_FAST_FOR_MS - 20_000);
    expect(h.result.current.fresh).toBe(true);
    answers.set(LINK, { status: 503 });
    await walk(ADDRESS_POLL_MS + ADDRESS_FRESH_GRACE_MS + 1_000);
    expect(h.result.current.fresh).toBe(false);
    // Past the five-minute mark (the reads slow to 30 s): still nothing backs it.
    await walk(10_000);
    expect(h.result.current.fresh).toBe(false);
    await walk(20_000);
    expect(h.result.current.fresh).toBe(false);
    // A read answers again: it counts, for the slow pace (on to the next slow read and past it).
    answers.set(LINK, { state: 'pending', ready_at: null });
    await walk(ADDRESS_POLL_SLOW_MS + 1_000);
    expect(h.result.current.fresh).toBe(true);
    for (let i = 0; i < 4; i++) {
      await walk(ADDRESS_POLL_SLOW_MS / 4);
      expect(h.result.current.fresh, `slow read ${i}`).toBe(true);
    }
  });

  it('a link that keeps answering pending across the five-minute mark: "share it now" never lapses as the reads slow', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    onFetch((c) => slowly(reply(new URL(c.url, 'https://api.cloud.test').pathname.split('/').pop() ?? '')));
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    await act(flush);
    await walk(ADDRESS_FAST_FOR_MS - 10_000);
    for (let s = 0; s < 3 * (ADDRESS_POLL_SLOW_MS / 1_000); s++) {
      await walk(1_000);
      expect(h.result.current.fresh, `${s} s before and after the mark`).toBe(true);
    }
  });

  it('the create and change answers back "share it now" from when the page got them, line on screen or not (reads failing)', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const row = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 };
    const pending = { state: 'pending', address: { state: 'pending', ready_at: null } };
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'POST' && p.endsWith('/bot-urls')) return { status: 201, body: { data: row, propagation: pending } };
      if (c.method === 'POST' && p.includes('/keys')) return { status: 201, body: { data: { key: { id: 'bk_000000000000000000000001', name: 'default' }, secret: 'sk-1', curl: '' } } };
      if (c.method === 'POST') return { status: 201, body: { data: { id: 'chief', realm: R1, uid: 'u1' } } };
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { ...row, revision: 2, cors: true }, propagation: pending } };
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    // New Bot: the create answer.
    const created = await createBotFlow({ name: 'Chief', computerId: 'c1', model: 'hoody-ai/hoody-free', instructions: '', withLink: true, label: 'chief', yolo: true });
    expect(created.link?.id).toBe(LINK);
    const line = () => renderHook(() => useAddressLine(created.link!, KEY), { wrapper: CoreQueryProvider });
    const a = line();
    await act(flush);
    expect(a.result.current).toMatchObject({ show: true, known: true, fresh: true });
    a.unmount();
    // A change answered with no line on screen; the line drawn at once: backed. Drawn 30 s later: not.
    const p = renderHook(() => usePatchLink(LINK), { wrapper: CoreQueryProvider });
    await act(async () => {
      void p.result.current.run({ cors: true });
      await flush();
    });
    // Sent first (core may do some work before it sends), then answered.
    await until(() => calls.some((c) => c.method === 'PATCH') && !p.result.current.running && p.result.current.outcome !== 'pending', 'the change answered');
    const b = line();
    await act(flush);
    expect(b.result.current).toMatchObject({ show: true, known: true, fresh: true });
    b.unmount();
    await wait(30_000);
    const c = line();
    await act(flush);
    expect(c.result.current).toMatchObject({ show: true, fresh: false });
  });

  it('an answer that came too late to back the line does not again when the view is opened again (reads failing then)', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let stall: ReturnType<typeof deferred<Reply>> | null = null;
    let failing = false;
    const open = { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (!(c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`))) return { status: 503, body: { error: 'INTERNAL' } };
      if (failing) return slowly({ status: 503, body: { error: 'INTERNAL' } });
      return stall !== null ? stall.p : slowly(open);
    });
    const view = () => renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    const h = view();
    await act(flush);
    await walk(SERVED_AFTER_MS + 500);
    expect(h.result.current).toMatchObject({ show: true, applied: true, fresh: true });
    stall = deferred<Reply>();
    const held = stall;
    // Out over 15 s (it went out within the first quick interval of this).
    await walk(2 * ADDRESS_POLL_MS + ADDRESS_FRESH_GRACE_MS + 1_000);
    stall = null;
    failing = true;
    held.res(open);
    await act(flush);
    expect(h.result.current.fresh).toBe(false);
    // The owner leaves the Link tab and comes back: the kept answer is as old as before.
    h.unmount();
    const again = view();
    await act(flush);
    expect(again.result.current.fresh).toBe(false);
    await walk(ADDRESS_POLL_MS);
    expect(again.result.current.fresh).toBe(false);
  });

  it('a view closed while its read is out, opened again 13 s later: the read then backs the line in full (the cancelled one says nothing)', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    let stall: ReturnType<typeof deferred<Reply>> | null = null;
    onFetch((c) => (stall !== null ? stall.p : slowly(reply(new URL(c.url, 'https://api.cloud.test').pathname.split('/').pop() ?? ''))));
    const view = () => renderHook(() => useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    const h = view();
    await act(flush);
    await walk(ADDRESS_POLL_MS);
    expect(h.result.current.fresh).toBe(true);
    // The next read goes out (seen) and hangs; the owner leaves the tab while it is out.
    stall = deferred<Reply>();
    await walk(ADDRESS_POLL_MS + 500);
    h.unmount();
    stall = null;
    await walk(13_000);
    const again = view();
    await act(flush);
    await walk(1_000);
    // Backed for the full 15 s from when the new read went out, reads answering: never lapses.
    for (let s = 0; s < 20; s++) {
      expect(again.result.current.fresh, `${s} s after it was opened again`).toBe(true);
      await walk(1_000);
    }
  });

  it('renders past the five-minute mark before its timer still make the read at the mark', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    onFetch((c) => slowly(reply(new URL(c.url, 'https://api.cloud.test').pathname.split('/').pop() ?? '')));
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    await act(flush);
    await walk(ADDRESS_FAST_FOR_MS - 1_000);
    const n = reads();
    // Something else draws the view every 5 ms around the mark: one of those comes before the mark's 20 ms timer. The
    // quick reads come every 5.3 s here (5 s after each 300 ms answer): none falls in these 2 s, so the one read is the
    // read at the mark.
    for (let t = 0; t < 2_000; t += 5) {
      await wait(5);
      h.rerender();
    }
    await act(flush);
    expect(reads()).toBe(n + 1);
  });

  it('an answer on time after failed reads, its request never seen out: it counts from the last failure (clockAnswer covers the rest)', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    const open = { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
    let mode: 'slow' | 'fail' | 'now' = 'slow';
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (!(c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`))) return { status: 503, body: { error: 'INTERNAL' } };
      if (mode === 'fail') return slowly({ status: 503, body: { error: 'INTERNAL' } });
      return mode === 'now' ? open : slowly(open);
    });
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    await walk(SERVED_AFTER_MS + 500);
    expect(h.result.current).toMatchObject({ show: true, applied: true, fresh: true });
    // Reads fail for 20 s (the last good answer is old); then one goes out and answers at once, before a render sees it out.
    mode = 'fail';
    await walk(20_000);
    expect(h.result.current.fresh).toBe(false);
    mode = 'now';
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.fresh).toBe(true);
  });

  it('a ready address after more than five minutes pending is read every 5 s while "live" may show', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = mount(made(LINK));
    await act(flush);
    await wait(ADDRESS_FAST_FOR_MS + ADDRESS_POLL_SLOW_MS);
    answers.set(LINK, { state: 'ready', ready_at: new Date(Date.now()).toISOString() });
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(h.result.current.address.state).toBe('ready');
    const n = reads();
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(n + 1);
  });

  it('a link this page saw private, opened elsewhere: "live" still owes the serving wait', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let visitors = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      const data = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 2 : 1 };
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: [data], next_cursor: null } } };
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const h = renderHook(() => {
      const shown = useBotLink(KEY).link;
      return { shown, line: useAddressLine(shown ?? { ...made(LINK, 'unknown', 1), propagation: null }, KEY) };
    }, { wrapper: CoreQueryProvider });
    await act(flush);
    await until(() => h.result.current.shown?.visitors === false, 'the private link listed');
    // Visitors turned on from another device; this page's list catches up, already published.
    visitors = true;
    await act(async () => {
      await queryClient.refetchQueries({ type: 'active', predicate: (q) => !JSON.stringify(q.queryKey).includes('linkAddress') });
      await flush();
    });
    await until(() => h.result.current.shown?.revision === 2, 'the list caught up');
    await act(flush);
    expect(h.result.current.line).toMatchObject({ show: true, applied: false, address: { state: 'ready' } });
    await wait(SERVED_AFTER_MS + 100);
    expect(h.result.current.line.applied).toBe(true);
  });

  it('after five minutes of the same pending answer, the reads slow to one every 30 s', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    mount(made(LINK));
    await act(flush);
    // Step by step, so each read answers before the next is due.
    for (let i = 0; i <= ADDRESS_FAST_FOR_MS / ADDRESS_POLL_MS; i++) await wait(ADDRESS_POLL_MS);
    const at = reads();
    expect(at).toBeGreaterThan(ADDRESS_FAST_FOR_MS / ADDRESS_POLL_MS - 2);
    await wait(ADDRESS_POLL_MS * 3);
    expect(reads()).toBeLessThanOrEqual(at + 1);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBeGreaterThan(at);
    const slow = reads();
    await wait(ADDRESS_POLL_SLOW_MS);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBe(slow + 2);
  });

  it('a refusal (the link is gone) shows unknown and ends the reads', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = mount(made(LINK));
    await act(flush);
    answers.set(LINK, { status: 404 });
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.address.state).toBe('unknown');
    const n = reads();
    await wait(ADDRESS_POLL_SLOW_MS * 3);
    expect(reads()).toBe(n);
  });

  it('a read that fails on the way keeps the last answer and the reads go on', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = mount(made(LINK));
    await act(flush);
    answers.set(LINK, { status: 503 });
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.address.state).toBe('pending');
    answers.set(LINK, { state: 'ready', ready_at: AT });
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.address.state).toBe('ready');
  });

  it('a first read that fails on the way is tried again every 30 s', async () => {
    answers.set(LINK, { status: 500 });
    const h = mount(made(LINK, 'unknown'));
    await act(flush);
    expect(reads()).toBe(1);
    expect(h.result.current.address.state).toBe('unknown');
    answers.set(LINK, { state: 'pending', ready_at: null });
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(1);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBe(2);
    expect(h.result.current.address.state).toBe('pending');
  });

  it('off (or no link): nothing is read and the link’s own answer stands', async () => {
    answers.set(LINK, { state: 'ready', ready_at: AT });
    const h = mount(made(LINK), false);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBe(0);
    expect(h.result.current.address.state).toBe('pending');
    const none = mount(null);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(calls.filter((c) => /\/bot-urls\//.test(c.url))).toHaveLength(0);
    expect(none.result.current.address.state).toBe('unknown');
  });

  it('a moved link (a new revision) reads its address again; a ready answer from before the move never shows, even when the next read fails', async () => {
    answers.set(LINK, { state: 'ready', ready_at: AT });
    const h = mount(made(LINK, 'unknown', 1));
    await act(flush);
    expect(h.result.current.address.state).toBe('ready');
    // The move: the list now carries revision 2; the first read of it fails on the way.
    revs.set(LINK, 2);
    answers.set(LINK, { status: 503 });
    h.rerender({ l: made(LINK, 'unknown', 2), on: true });
    expect(h.result.current.address.state).not.toBe('ready');
    await act(flush);
    expect(h.result.current.address.state).toBe('unknown');
    const n = reads();
    // Tried again slowly, and the address spreading again shows.
    answers.set(LINK, { state: 'pending', ready_at: null });
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBe(n + 1);
    expect(h.result.current.address.state).toBe('pending');
  });

  it('a change through the page whose list read-back fails (move, visitors off, Panic, removal): the line never keeps the old claim; no other link is read', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const row = (id: string, at: string) => ({ id, computer_id: at, bot: { realm: R1, id: 'chief', uid: 'u1' }, status: 'active', owner_enabled: true, visitors_enabled: true, revision: revs.get(id) ?? 1 });
    const linkAnswer = (over: Record<string, unknown>) => ({ status: 200, body: { data: { ...row(LINK, 'c1'), revision: revs.get(LINK), ...over }, propagation: { state: 'pending', address: { state: 'pending', ready_at: null } } } });
    for (const change of ['move', 'visitors', 'panic', 'remove'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      calls.length = 0;
      revs.set(LINK, 1);
      answers.set(LINK, { state: 'ready', ready_at: AT });
      answers.set(OTHER, { state: 'ready', ready_at: OLD });
      let listFails = false;
      let listReads = 0;
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        if (c.method === 'GET' && p.endsWith('/bot-urls')) {
          listReads += 1;
          if (listFails) return { status: 503, body: { error: 'INTERNAL' } };
          return { status: 200, body: { data: { bot_urls: [row(LINK, 'c1'), { ...row(OTHER, 'c1'), bot: { realm: R1, id: 'other', uid: 'u2' } }], next_cursor: null } } };
        }
        if (c.method === 'POST' && p.endsWith(`/bot-urls/${LINK}/repoint`)) {
          revs.set(LINK, 2);
          answers.set(LINK, { state: 'pending', ready_at: null });
          return linkAnswer({ computer_id: 'c2' });
        }
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
          revs.set(LINK, 2);
          return linkAnswer({ visitors_enabled: false });
        }
        if (c.method === 'POST' && p.endsWith(`/bot-urls/${LINK}/panic`)) {
          revs.set(LINK, 2);
          return linkAnswer({ owner_enabled: false, status: 'disabled' });
        }
        if (c.method === 'DELETE' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, state: 'removed' } } };
        return reply(p.split('/').pop() ?? '');
      });
      const h = renderHook(
        () => {
          const shown = useBotLink(KEY).link;
          const other = useBotLink(`c1~${R1}~other`).link;
          return {
            line: useAddressLine(shown ?? made(LINK, 'unknown', 1), KEY),
            other: useAddressLine(other ?? made(OTHER, 'unknown', 1), `c1~${R1}~other`),
            move: useRepoint({ botKey: KEY, uid: 'u1', linkId: LINK }),
            patch: usePatchLink(LINK),
            panic: usePanic(LINK),
            remove: useBotAction({ botKey: KEY, uid: 'u1', linkId: LINK }),
          };
        },
        { wrapper: CoreQueryProvider },
      );
      await act(flush);
      await act(flush);
      expect(h.result.current.line).toMatchObject({ show: true, address: { state: 'ready', readyAt: AT } });
      const other = reads(OTHER);
      const listBefore = listReads;
      listFails = true;
      await act(async () => {
        const c = h.result.current;
        if (change === 'move') void c.move.run({ computerId: 'c2' });
        else if (change === 'visitors') void c.patch.run({ visitors_enabled: false });
        else if (change === 'panic') void c.panic.run();
        else void c.remove.run({ action: 'deleteLink' });
        await flush();
      });
      const hook = { move: 'move', visitors: 'patch', panic: 'panic', remove: 'remove' } as const;
      await until(() => listReads > listBefore && !h.result.current[hook[change]].running, `${change} answered and read back`);
      // The read-back did happen, and failed: the page still holds the link as it was before the change.
      expect(listReads, change).toBeGreaterThan(listBefore);
      expect(h.result.current.line.show, change).toBe(false);
      await wait(ADDRESS_POLL_SLOW_MS);
      expect(h.result.current.line.show, change).toBe(false);
      expect(reads(OTHER), change).toBe(other);
      expect(h.result.current.other.show, change).toBe(true);
    }
  });

  it('a move to this Bot (repoint answered, naming this Bot): the line reads the moved link’s address again at once', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p1', server_name: 'sv1' }]);
    const HERE = `c2~${R1}~chief`;
    answers.set(LINK, { state: 'ready', ready_at: AT });
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'POST' && p.endsWith(`/bot-urls/${LINK}/repoint`)) {
        revs.set(LINK, 2);
        homes.set(LINK, ['c2', 'chief']);
        answers.set(LINK, { state: 'pending', ready_at: null });
        return { status: 200, body: { data: { id: LINK, computer_id: 'c2', bot: { realm: R1, id: 'chief', uid: 'u1' }, status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: 'pending', address: { state: 'pending', ready_at: null } } } };
      }
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
      return reply(p.split('/').pop() ?? '');
    });
    const h = renderHook(() => ({ line: useAddressLine(made(LINK, 'unknown', 1), HERE), move: useRepoint({ botKey: HERE, uid: 'u1', linkId: LINK }) }), { wrapper: CoreQueryProvider });
    await act(flush);
    // Still on the other computer's Bot (its own read says so): nothing said here yet.
    expect(h.result.current.line.show).toBe(false);
    const n = reads();
    await act(async () => {
      void h.result.current.move.run({ computerId: 'c2' });
      await flush();
    });
    await until(() => reads() > n && !h.result.current.move.running, 'the move answered and the address read again');
    expect(h.result.current.line).toMatchObject({ show: true, address: { state: 'pending', readyAt: null } });
    expect(reads()).toBeGreaterThan(n);
  });

  it('the link’s own read names another Bot (moved elsewhere, the lists not caught up): the line says nothing', async () => {
    const KEY = `c1~${R1}~chief`;
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.show).toBe(true);
    homes.set(LINK, ['c2', 'chief']);
    revs.set(LINK, 2);
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.show).toBe(false);
  });

  it('at the same revision, the list’s copy wins over a change’s answer (the host’s switch raises no revision): both ways', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    for (const [answered, listed, shows] of [
      [{}, { status: 'disabled' }, false],
      [{ status: 'disabled' }, {}, true],
    ] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      revs.set(LINK, 1);
      answers.set(LINK, { state: 'ready', ready_at: AT });
      let afterChange = false;
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        const row = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: revs.get(LINK) };
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: [{ ...row, ...(afterChange ? listed : {}) }], next_cursor: null } } };
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
          revs.set(LINK, 2);
          afterChange = true;
          return { status: 200, body: { data: { ...row, revision: 2, ...answered }, propagation: { state: 'applied', address: { state: 'ready', ready_at: AT } } } };
        }
        return reply(p.split('/').pop() ?? '');
      });
      const h = renderHook(() => {
        const shown = useBotLink(KEY).link;
        return { shown, line: useAddressLine(shown ?? made(LINK, 'unknown', 1), KEY), patch: usePatchLink(LINK) };
      }, { wrapper: CoreQueryProvider });
      await act(flush);
      await act(flush);
      expect(h.result.current.line.show).toBe(true);
      await act(async () => {
        void h.result.current.patch.run({ cors: true });
        await flush();
      });
      await until(() => !h.result.current.patch.running && h.result.current.shown?.revision === 2, 'the change answered and the list read back at its revision');
      await wait(ADDRESS_POLL_MS);
      expect(h.result.current.line.show, JSON.stringify(listed)).toBe(shows);
    }
  });

  it('at the same revision, a closed list row beats New Bot’s create answer, and a closed held copy beats an open change answer', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const row = { id: LINK, ...homeOf(LINK), status: 'disabled', owner_enabled: true, visitors_enabled: true, revision: 2 };
    // New Bot: its create answer (open, revision 2) and the list's row at revision 2, disabled by the host's switch.
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: [row], next_cursor: null } } };
      return reply(p.split('/').pop() ?? '');
    });
    const d = renderHook(() => useNewestLink(made(LINK, 'pending', 2), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(d.result.current).toMatchObject({ revision: 2, open: false });
    cleanup();
    queryClient.clear();
    // A link the page holds from its computer's own list (not on the account's page), disabled at revision 2; a change
    // answered here for revision 2 as open must not reopen it.
    answers.set(LINK, { state: 'ready', ready_at: AT });
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { ...row, status: 'active' }, propagation: { state: 'applied', address: { state: 'ready', ready_at: AT } } } };
      return reply(p.split('/').pop() ?? '');
    });
    const held = linkOf({ ...row }, { state: 'applied', address: { state: 'ready', ready_at: AT } });
    const h = renderHook(() => ({ line: useAddressLine(held, KEY), patch: usePatchLink(LINK) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.line.show).toBe(false);
    await act(async () => {
      void h.result.current.patch.run({ cors: true });
      await flush();
    });
    await until(() => calls.some((c) => c.method === 'PATCH') && !h.result.current.patch.running, 'the change answered');
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.line.show).toBe(false);
  });

  it('ready DNS while the change that opened the link is still on its way to the serving host: not live yet; read on until it is', async () => {
    // A link that was private: its name is ready; visitors were just turned on and the host has not taken it yet.
    let pub = 'pending';
    const fresh = new Date(Date.now() - 20_000).toISOString();
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: pub, address: { state: 'ready', ready_at: fresh } } } };
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const h = renderHook(() => useAddressLine(made(LINK, 'unknown', 2), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, applied: false, address: { state: 'ready' } });
    const n = reads();
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(n + 1);
    pub = 'applied';
    await wait(ADDRESS_POLL_MS);
    // Applied now, but it reaches visitors about 11 s later: "live" waits that long.
    expect(h.result.current).toMatchObject({ show: true, applied: false });
    await wait(SERVED_AFTER_MS - 1_000);
    expect(h.result.current.applied).toBe(false);
    await wait(1_100);
    expect(h.result.current.applied).toBe(true);
    // Read on while "live" may show; once the two minutes after ready_at are over, no more.
    await wait(Date.parse(fresh) + JUST_LIVE_MS - Date.now() + ADDRESS_POLL_MS);
    const m = reads();
    await wait(ADDRESS_POLL_SLOW_MS * 2);
    expect(reads()).toBe(m);
  });

  it('applied at first sight (an older change): "live" at once; a change made here and applied after waits again', async () => {
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let rev = 1;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      const data = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: rev };
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
        rev = 2;
        return { status: 200, body: { data: { ...data, revision: 2 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    // The list's copy carries no publication state: the first word on it is the read's.
    const listed = { ...made(LINK, 'unknown', 1), propagation: null };
    const h = renderHook(() => ({ line: useAddressLine(listed, `c1~${R1}~chief`), patch: usePatchLink(LINK) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.line).toMatchObject({ show: true, applied: true });
    await act(async () => {
      void h.result.current.patch.run({ cors: true });
      await flush();
    });
    await until(() => calls.some((c) => c.method === 'PATCH') && !h.result.current.patch.running, 'the change answered');
    await act(flush);
    expect(h.result.current.line).toMatchObject({ show: true, applied: false });
    await wait(SERVED_AFTER_MS + 100);
    expect(h.result.current.line.applied).toBe(true);
  });

  it('publication failed while the address is pending: said as such (no "starts by itself"), read on; once it recovers, "live" after the wait', async () => {
    let pub = 'failed';
    let addr: { state: string; ready_at: string | null } = { state: 'pending', ready_at: null };
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: pub, address: addr } } };
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 2), `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, failed: true, applied: false, address: { state: 'pending' } });
    const n = reads();
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBe(n + 1);
    pub = 'applied';
    addr = { state: 'ready', ready_at: new Date(Date.now()).toISOString() };
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current).toMatchObject({ show: true, failed: false, applied: false, address: { state: 'ready' } });
    await wait(SERVED_AFTER_MS + 100);
    expect(h.result.current.applied).toBe(true);
  });

  it('a hold the page did not send itself (kept from before a reload): once let go, the read from before it never counts', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let visitors = true;
    let readsFail = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (readsFail) return { status: 503, body: { error: 'INTERNAL' } };
        return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const listed = { ...made(LINK, 'unknown', 1), propagation: null };
    const h = renderHook(({ held }: { held: boolean }) => useAddressLine(listed, KEY, 'u1', held), { wrapper: CoreQueryProvider, initialProps: { held: false } });
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, applied: true });
    const n = reads();
    h.rerender({ held: true });
    await act(flush);
    expect(h.result.current.show).toBe(false);
    // While held the address is not read at all (not even once as the hold starts).
    await wait(ADDRESS_POLL_SLOW_MS * 2);
    expect(reads()).toBe(n);
    // It went through; the link's reads fail for now.
    visitors = false;
    readsFail = true;
    h.rerender({ held: false });
    await act(flush);
    expect(h.result.current.show).toBe(false);
    await wait(ADDRESS_POLL_SLOW_MS - 1_000);
    expect(h.result.current.show).toBe(false);
    readsFail = false;
    await wait(1_100);
    expect(h.result.current.show).toBe(false);
  });

  it('a lost answer alone (no line told of the hold, as on New Bot’s screen): silent until a read made after it answers', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    let visitors = true;
    let readsFail = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
        visitors = false;
        return { status: 503, body: { error: 'INTERNAL' } };
      }
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (readsFail) return { status: 503, body: { error: 'INTERNAL' } };
        return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 1 : 2 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const listed = { ...made(LINK, 'unknown', 1), propagation: null };
    const h = renderHook(() => ({ patch: usePatchLink(LINK), line: useAddressLine(listed, KEY) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.line).toMatchObject({ show: true, applied: true });
    readsFail = true;
    await act(async () => {
      void h.result.current.patch.run({ visitors_enabled: false });
      await flush();
    });
    await until(() => h.result.current.patch.outcome === 'pending', 'the change held as may have gone through');
    await act(flush);
    expect(h.result.current.line.show).toBe(false);
    readsFail = false;
    await wait(ADDRESS_POLL_SLOW_MS + 100);
    expect(h.result.current.line.show).toBe(false);
  });

  it('a change on its way (its answer slow): nothing said until it answers and a read made after it does', async () => {
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    for (const closes of [true, false]) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      calls.length = 0;
      let visitors = true;
      const slow = deferred<Reply>();
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
          // Taken at once (and in effect on the host); its answer is slow.
          if (closes) visitors = false;
          return slow.p;
        }
        if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: closes && !visitors ? 2 : 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
        return { status: 503, body: { error: 'INTERNAL' } };
      });
      const listed = { ...made(LINK, 'unknown', 1), propagation: null };
      const h = renderHook(
        () => {
          const patch = usePatchLink(LINK);
          return { patch, line: useAddressLine(listed, KEY, 'u1', patch.running || patch.outcome === 'pending') };
        },
        { wrapper: CoreQueryProvider },
      );
      await act(flush);
      expect(h.result.current.line).toMatchObject({ show: true, applied: true });
      await act(async () => {
        void h.result.current.patch.run(closes ? { visitors_enabled: false } : { cors: true });
        await flush();
      });
      await until(() => calls.some((c) => c.method === 'PATCH') && h.result.current.patch.running, 'the change sent');
      expect(h.result.current.line.show, String(closes)).toBe(false);
      await wait(ADDRESS_POLL_SLOW_MS);
      expect(h.result.current.line.show, String(closes)).toBe(false);
      slow.res({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: !closes, revision: closes ? 2 : 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } });
      await until(() => !h.result.current.patch.running, 'the change answered');
      await wait(ADDRESS_POLL_MS);
      expect(h.result.current.line.show, String(closes)).toBe(!closes);
    }
  });

  it('the serving wait outlives the Link tab: opened again before it ends, "live" still waits for it', async () => {
    let pub = 'pending';
    const fresh = new Date(Date.now() - 20_000).toISOString();
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: pub, address: { state: 'ready', ready_at: fresh } } } };
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const listed = { ...made(LINK, 'unknown', 2), propagation: null };
    const tab = () => renderHook(() => useAddressLine(listed, `c1~${R1}~chief`), { wrapper: CoreQueryProvider });
    const h = tab();
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, applied: false });
    pub = 'applied';
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.applied).toBe(false);
    // Another tab, then back, 4 s later: the read is cached (or read again), the wait it started still runs.
    h.unmount();
    await wait(4_000);
    const k = tab();
    await act(flush);
    expect(k.result.current).toMatchObject({ show: true, applied: false });
    await wait(SERVED_AFTER_MS - 4_000 - 1_000);
    expect(k.result.current.applied).toBe(false);
    await wait(1_100);
    expect(k.result.current.applied).toBe(true);
  });

  it('Visitors turned on, the Link tab left before it answers (or its answer lost), opened again with the list caught up: "live" still owes the serving wait', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    for (const reply of ['answered', 'lost'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      calls.length = 0;
      let visitors = false;
      const slow = deferred<Reply>();
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        const data = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 2 : 1 };
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: [data], next_cursor: null } } };
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) return slow.p;
        if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
        return { status: 503, body: { error: 'INTERNAL' } };
      });
      // The Bot page keeps the list read while its Link tab comes and goes; the tab passes the list's copy (no publication
      // state; a private link's address is not read).
      const page = renderHook(() => ({ shown: useBotLink(KEY).link, patch: usePatchLink(LINK) }), { wrapper: CoreQueryProvider });
      const tab = () => renderHook(() => useAddressLine(page.result.current.shown ?? { ...made(LINK, 'unknown', 1), propagation: null }, KEY), { wrapper: CoreQueryProvider });
      await act(flush);
      const h = tab();
      await act(flush);
      await act(async () => {
        void page.result.current.patch.run({ visitors_enabled: true });
        await flush();
      });
      // Core may do some work before it sends: the change is out (its answer held) before anything else happens.
      await until(() => calls.some((c) => c.method === 'PATCH') && page.result.current.patch.running, 'the change sent');
      // Off to another tab; the change is taken, and either answers (still on its way to the host) or its answer is lost.
      h.unmount();
      visitors = true;
      if (reply === 'answered') slow.res({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: 'pending', address: { state: 'ready', ready_at: fresh } } } });
      else slow.res({ status: 503, body: { error: 'INTERNAL' } });
      await until(() => !page.result.current.patch.running, `the change ${reply}`);
      await act(async () => {
        await queryClient.refetchQueries({ type: 'active', predicate: (q) => !JSON.stringify(q.queryKey).includes('linkAddress') });
        await flush();
      });
      await until(() => page.result.current.shown?.revision === 2, 'the list caught up');
      await wait(2_000);
      // Back on the Link tab: the host has it, the first read says applied; "live" still waits.
      const k = tab();
      await act(flush);
      await act(flush);
      expect(k.result.current, reply).toMatchObject({ show: true, applied: false, address: { state: 'ready' } });
      await wait(SERVED_AFTER_MS + 100);
      expect(k.result.current.applied, reply).toBe(true);
      k.unmount();
      page.unmount();
    }
  });

  it('New Bot: a failed publication its read found stays said when the list catches up to that revision; a later revision with nothing read says no promise', async () => {
    const KEY = `c1~${R1}~chief`;
    let rows: Array<Record<string, unknown>> = [];
    let readsFail = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: rows, next_cursor: null } } };
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (readsFail) return { status: 503, body: { error: 'INTERNAL' } };
        return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: 'failed', address: { state: 'pending', ready_at: null } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const row = (revision: number) => ({ id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision });
    // The create answer (revision 1, pending); its first key raised the link to revision 2 before the list caught up.
    const h = renderHook(() => useAddressLine(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, failed: true, address: { state: 'pending' } });
    // The list catches up to revision 2; the new read of it fails for now.
    readsFail = true;
    rows = [row(2)];
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: undefined, type: 'active', predicate: (q) => !JSON.stringify(q.queryKey).includes('linkAddress') });
      await flush();
    });
    await act(flush);
    expect(h.result.current).toMatchObject({ show: true, failed: true, known: true, address: { state: 'pending' } });
    // A later revision nothing has read yet: no word on its publication, so no "share it now".
    rows = [row(3)];
    await act(async () => {
      await queryClient.refetchQueries({ queryKey: undefined, type: 'active', predicate: (q) => !JSON.stringify(q.queryKey).includes('linkAddress') });
      await flush();
    });
    await act(flush);
    expect(h.result.current).toMatchObject({ failed: false, known: false });
  });

  it('the line: "share it now" only with an answer on the link’s publication; without one, the caller’s note', async () => {
    answers.set(LINK, { status: 503 });
    const KEY = `c1~${R1}~chief`;
    const note = 'the caller’s own note';
    // The link's own answer (the page got it just now) says its publication is pending: the pending line.
    noteLinkGiven(LINK, 1, 0);
    render(<LinkReady link={made(LINK, 'pending', 1)} botKey={KEY} fallback={<span>{note}</span>} />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(screen.getByText(/Getting your link ready/)).toBeTruthy();
    cleanup();
    queryClient.clear();
    resetLinkWritesForTests();
    // A copy that says nothing of publication (and no read answers): no promise, the note.
    render(<LinkReady link={{ ...made(LINK, 'pending', 1), propagation: null }} botKey={KEY} fallback={<span>{note}</span>} />, { wrapper: CoreQueryProvider });
    await act(flush);
    expect(screen.queryByText(/Getting your link ready/)).toBeNull();
    expect(screen.getByText(note)).toBeTruthy();
  });

  it('the line: "live" and "share it now" go once the reads are overdue, the caller’s note instead', async () => {
    const KEY = `c1~${R1}~chief`;
    const note = 'the caller’s own note';
    const fresh = new Date(Date.now() - 20_000).toISOString();
    for (const state of ['live', 'pending'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      answers.set(LINK, state === 'live' ? { state: 'ready', ready_at: fresh } : { state: 'pending', ready_at: null });
      render(<LinkReady link={made(LINK, 'pending', 1)} botKey={KEY} fallback={<span>{note}</span>} />, { wrapper: CoreQueryProvider });
      await act(flush);
      await wait(SERVED_AFTER_MS + 100);
      const said = state === 'live' ? /Your link is live/ : /Getting your link ready/;
      expect(screen.getByText(said)).toBeTruthy();
      answers.set(LINK, { status: 503 });
      await wait(ADDRESS_POLL_MS + ADDRESS_FRESH_GRACE_MS + 100);
      expect(screen.queryByText(said), state).toBeNull();
      if (state === 'pending') expect(screen.getByText(note)).toBeTruthy();
    }
  });

  it('Visitors off whose answer was lost (the list read-back failing too): nothing said while held, and after only what a newer read shows', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const fresh = new Date(Date.now() - 20_000).toISOString();
    for (const went of [true, false]) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      calls.length = 0;
      let visitors = true;
      let readsFail = false;
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
          // The API takes it (or not), but its answer never arrives.
          if (went) visitors = false;
          return { status: 503, body: { error: 'INTERNAL' } };
        }
        if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
          if (readsFail) return { status: 503, body: { error: 'INTERNAL' } };
          return { status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: visitors, revision: visitors ? 1 : 2 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: fresh } } } };
        }
        return { status: 503, body: { error: 'INTERNAL' } };
      });
      const listed = { ...made(LINK, 'unknown', 1), propagation: null };
      const h = renderHook(
        () => {
          const patch = usePatchLink(LINK);
          // As the Link tab passes it: held while the change may have gone through. `bare`: a line told nothing of it.
          return { patch, line: useAddressLine(listed, KEY, 'u1', patch.outcome === 'pending'), bare: useAddressLine(listed, KEY) };
        },
        { wrapper: CoreQueryProvider },
      );
      await act(flush);
      expect(h.result.current.line).toMatchObject({ show: true, applied: true });
      readsFail = true;
      await act(async () => {
        void h.result.current.patch.run({ visitors_enabled: false });
        await flush();
      });
      await until(() => h.result.current.patch.outcome === 'pending', 'the change held as may have gone through');
      await act(flush);
      expect(h.result.current.line.show, String(went)).toBe(false);
      expect(h.result.current.bare.show, String(went)).toBe(false);
      await wait(ADDRESS_POLL_SLOW_MS * 2);
      expect(h.result.current.line.show, String(went)).toBe(false);
      expect(h.result.current.bare.show, String(went)).toBe(false);
      // Let go (Stop tracking) while the link's reads still fail: still nothing.
      await act(async () => {
        h.result.current.patch.dismiss();
        await flush();
      });
      await act(flush);
      expect(h.result.current.patch.outcome).not.toBe('pending');
      expect(h.result.current.line.show, String(went)).toBe(false);
      // The reads answer again: only what they show counts.
      readsFail = false;
      await wait(ADDRESS_POLL_SLOW_MS + 100);
      expect(h.result.current.line.show, String(went)).toBe(!went);
      expect(h.result.current.bare.show, String(went)).toBe(!went);
    }
  });

  it('a link still attached to an earlier Bot of the same name (another uid) says nothing', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = renderHook(() => ({ mine: useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`, 'u1'), newer: useAddressLine(made(LINK, 'pending', 1), `c1~${R1}~chief`, 'u9') }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.mine.show).toBe(true);
    expect(h.result.current.newer.show).toBe(false);
    // The copy the page holds names the earlier Bot too: silent before any read.
    const held = linkOf({ id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 1 }, { state: 'pending', address: { state: 'pending', ready_at: null } });
    cleanup();
    queryClient.clear();
    answers.set(LINK, { status: 503 });
    const k = renderHook(() => useAddressLine(held, `c1~${R1}~chief`, 'u9'), { wrapper: CoreQueryProvider });
    expect(k.result.current.show).toBe(false);
  });

  it('a change answering late for a revision older than the link’s own newest read changes nothing (the read showed it closed)', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    const slow = deferred<Reply>();
    let closed = false;
    let readsFail = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      const row = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true };
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) return slow.p;
      if (c.method === 'GET' && p.endsWith(`/bot-urls/${LINK}`)) {
        if (readsFail) return { status: 503, body: { error: 'INTERNAL' } };
        if (closed) return { status: 200, body: { data: { ...row, visitors_enabled: false, revision: 3 }, propagation: { state: 'applied', address: { state: 'pending', ready_at: null } } } };
        return { status: 200, body: { data: { ...row, revision: 1 }, propagation: { state: 'applied', address: { state: 'pending', ready_at: null } } } };
      }
      return { status: 503, body: { error: 'INTERNAL' } };
    });
    const h = renderHook(() => ({ line: useAddressLine(made(LINK, 'pending', 1), KEY), patch: usePatchLink(LINK) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.line.show).toBe(true);
    // A settings change goes out (its answer is slow); meanwhile visitors are turned off elsewhere (revision 3).
    await act(async () => {
      void h.result.current.patch.run({ cors: true });
      await flush();
    });
    // Core may do some work before it sends: the change is out (its answer held) before anything else happens.
    await until(() => calls.some((c) => c.method === 'PATCH') && h.result.current.patch.running, 'the change sent');
    closed = true;
    await wait(ADDRESS_POLL_MS);
    expect(h.result.current.line.show).toBe(false);
    // The change answers now, for revision 2 (open): older than the read's 3. The link's reads fail from here on.
    readsFail = true;
    slow.res({ status: 200, body: { data: { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 }, propagation: { state: 'pending', address: { state: 'pending', ready_at: null } } } });
    await until(() => !h.result.current.patch.running, 'the change answered');
    expect(h.result.current.line.show).toBe(false);
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(h.result.current.line.show).toBe(false);
  });

  it('a change that answers late for an earlier revision never replaces a later one, and a removal stays final', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    for (const last of ['panic', 'remove'] as const) {
      cleanup();
      queryClient.clear();
      resetLinkWritesForTests();
      calls.length = 0;
      revs.set(LINK, 1);
      answers.set(LINK, { status: 503 });
      const slow = deferred<Reply>();
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        const row = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true };
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
        // The earlier change (turning visitors on, revision 2) answers only after the later one.
        if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) return slow.p;
        if (c.method === 'POST' && p.endsWith(`/bot-urls/${LINK}/panic`)) return { status: 200, body: { data: { ...row, revision: 3, owner_enabled: false, status: 'disabled' }, propagation: { state: 'applied' } } };
        if (c.method === 'DELETE' && p.endsWith(`/bot-urls/${LINK}`)) return { status: 200, body: { data: { id: LINK, state: 'removed' } } };
        return reply(p.split('/').pop() ?? '');
      });
      const h = renderHook(
        () => ({
          line: useAddressLine(made(LINK, 'pending', 1), KEY),
          patch: usePatchLink(LINK),
          panic: usePanic(LINK),
          remove: useBotAction({ botKey: KEY, uid: 'u1', linkId: LINK }),
        }),
        { wrapper: CoreQueryProvider },
      );
      await act(flush);
      await act(async () => {
        void h.result.current.patch.run({ visitors_enabled: true });
        await flush();
      });
      await act(async () => {
        if (last === 'panic') void h.result.current.panic.run();
        else void h.result.current.remove.run({ action: 'deleteLink' });
        await flush();
      });
      const sent = () => calls.some((c) => (last === 'panic' ? c.method === 'POST' && c.url.includes('/panic') : c.method === 'DELETE'));
      const done = () => sent() && !(last === 'panic' ? h.result.current.panic.running : h.result.current.remove.running);
      await until(done, `${last} sent and answered`);
      expect(h.result.current.line.show, last).toBe(false);
      const row = { id: LINK, ...homeOf(LINK), status: 'active', owner_enabled: true, visitors_enabled: true, revision: 2 };
      slow.res({ status: 200, body: { data: row, propagation: { state: 'applied', address: { state: 'pending', ready_at: null } } } });
      await until(() => !h.result.current.patch.running, 'the earlier change answered');
      await wait(ADDRESS_POLL_SLOW_MS);
      expect(h.result.current.line.show, last).toBe(false);
    }
  });

  it('a change answered without a revision still reads the link’s address again (the page’s change count keys the read)', async () => {
    registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }]);
    const KEY = `c1~${R1}~chief`;
    answers.set(LINK, { state: 'ready', ready_at: AT });
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'PATCH' && p.endsWith(`/bot-urls/${LINK}`)) {
        answers.set(LINK, { state: 'pending', ready_at: null });
        return { status: 200, body: { data: { id: LINK, computer_id: 'c1', bot: { realm: R1, id: 'chief', uid: 'u1' }, status: 'active', owner_enabled: true, visitors_enabled: true }, propagation: { state: 'pending' } } };
      }
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 503, body: { error: 'INTERNAL' } };
      return reply(p.split('/').pop() ?? '');
    });
    const h = renderHook(() => ({ line: useAddressLine(made(LINK, 'unknown', 1), KEY), patch: usePatchLink(LINK) }), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current.line.address.state).toBe('ready');
    const n = reads();
    await act(async () => {
      void h.result.current.patch.run({ cors: true });
      await flush();
    });
    await until(() => reads() > n && !h.result.current.patch.running, 'the change answered and the address read again');
    expect(h.result.current.line).toMatchObject({ show: true, address: { state: 'pending', readyAt: null } });
  });

  it('New Bot’s create answer gives way to the page’s newer copy of the same link (changed elsewhere), keeping its address state', async () => {
    const listWith = (row: Record<string, unknown>) =>
      onFetch((c) => {
        const p = new URL(c.url, 'https://api.cloud.test').pathname;
        if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: [{ computer_id: 'c1', bot: { realm: R1, id: 'chief', uid: 'u1' }, status: 'active', owner_enabled: true, ...row }], next_cursor: null } } };
        return reply(p.split('/').pop() ?? '');
      });
    // Newer in the list: visitors turned off elsewhere (revision 3 after the create's 1).
    listWith({ id: LINK, revision: 3, visitors_enabled: false });
    const h = renderHook(() => useNewestLink(made(LINK, 'pending', 1)), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current).toMatchObject({ revision: 3, open: false, address: { state: 'pending', readyAt: null } });
    cleanup();
    queryClient.clear();
    // Older in the list (a read from before the create's own answer): the create answer stands.
    listWith({ id: LINK, revision: 1, visitors_enabled: false });
    const k = renderHook(() => useNewestLink(made(LINK, 'pending', 2)), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(k.result.current).toMatchObject({ revision: 2, open: true });
  });

  it('New Bot: a newer copy naming another Bot (moved away) closes the line; so does a complete list that showed the link and no longer does', async () => {
    const KEY = `c1~${R1}~chief`;
    let rows: Array<Record<string, unknown>> = [];
    let more = false;
    onFetch((c) => {
      const p = new URL(c.url, 'https://api.cloud.test').pathname;
      if (c.method === 'GET' && p.endsWith('/bot-urls')) return { status: 200, body: { data: { bot_urls: rows, next_cursor: more ? 'next' : null } } };
      return reply(p.split('/').pop() ?? '');
    });
    const at = (computer: string, revision: number) => ({ id: LINK, computer_id: computer, bot: { realm: R1, id: 'chief', uid: 'u1' }, status: 'active', owner_enabled: true, visitors_enabled: true, revision });
    rows = [at('c2', 3)];
    const h = renderHook(() => useNewestLink(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(h.result.current).toMatchObject({ revision: 3, open: false });
    cleanup();
    queryClient.clear();
    // Seen on this Bot, then gone from a complete list: closed, never the create answer again.
    rows = [at('c1', 2)];
    const k = renderHook(() => useNewestLink(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(k.result.current).toMatchObject({ revision: 2, open: true });
    rows = [];
    await act(async () => {
      await queryClient.refetchQueries();
      await flush();
    });
    expect(k.result.current.open).toBe(false);
    cleanup();
    queryClient.clear();
    // Gone from a first page of a longer list: not known, the create answer stands.
    rows = [];
    more = true;
    const m = renderHook(() => useNewestLink(made(LINK, 'pending', 1), KEY), { wrapper: CoreQueryProvider });
    await act(flush);
    expect(m.result.current).toMatchObject({ revision: 1, open: true });
  });

  it('a move reads only the moved link’s address, never another cached one', async () => {
    answers.set(LINK, { state: 'ready', ready_at: OLD });
    answers.set(OTHER, { state: 'ready', ready_at: OLD });
    const one = mount(made(LINK, 'unknown', 1));
    mount(made(OTHER, 'unknown', 1));
    await act(flush);
    expect([reads(LINK), reads(OTHER)]).toEqual([1, 1]);
    revs.set(LINK, 2);
    one.rerender({ l: made(LINK, 'unknown', 2), on: true });
    await act(flush);
    await wait(ADDRESS_POLL_SLOW_MS * 2);
    expect([reads(LINK), reads(OTHER)]).toEqual([2, 1]);
  });

  it('the newer read shows the link private: it does not speak', async () => {
    onFetch(() => ({ status: 200, body: { data: { id: LINK, status: 'active', owner_enabled: true, visitors_enabled: false, revision: 1 }, propagation: { state: 'applied', address: { state: 'ready', ready_at: AT } } } }));
    const h = mount(made(LINK));
    await act(flush);
    expect(h.result.current).toMatchObject({ address: { state: 'ready', readyAt: AT }, speaks: false, at: '' });
  });

  it('turned off while pending, the reads stop; turned on again, they start again', async () => {
    answers.set(LINK, { state: 'pending', ready_at: null });
    const h = mount(made(LINK));
    await act(flush);
    await wait(ADDRESS_POLL_MS);
    const n = reads();
    h.rerender({ l: made(LINK), on: false });
    await wait(ADDRESS_POLL_SLOW_MS);
    expect(reads()).toBe(n);
    h.rerender({ l: made(LINK), on: true });
    await act(flush);
    await wait(ADDRESS_POLL_MS);
    expect(reads()).toBeGreaterThan(n);
  });

  it('another link reads its own address, never the last link’s', async () => {
    answers.set(LINK, { state: 'ready', ready_at: AT });
    answers.set(OTHER, { state: 'pending', ready_at: null });
    const h = mount(made(LINK, 'unknown'));
    await act(flush);
    expect(h.result.current.address.state).toBe('ready');
    h.rerender({ l: made(OTHER, 'unknown'), on: true });
    expect(h.result.current.address.state).not.toBe('ready');
    await act(flush);
    expect(reads(OTHER)).toBe(1);
    expect(h.result.current.address.state).toBe('pending');
  });
});

// Vitest: which Hub tab watches waiting Bots while hidden (botWatch.ts). The hidden tab left last, with alerts on; none while a
// Hub tab of the same account and realm is shown; the next one, 'behind', when it closes; nothing with alerts off or for a
// short look elsewhere. Each tab has its own host env (visibility, Web Lock client) over the same lock manager.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as HostEnvModule from '@core/host-env';
import { createMemoryLocks, type MemoryLocks } from '@core/host-locks-memory';

type Watching = false | 'seen' | 'behind';
interface Tab { id: string; visible: boolean; alerts: boolean; watching: Watching; began: Watching[]; tell: () => void; wrote: () => void; stop: () => void }
const world = vi.hoisted(() => ({ locks: null as MemoryLocks | null, tab: null as Tab | null, noLocks: false, robbed: [] as string[] }));
vi.mock('@core/host-env', async (orig) => {
  const real = await orig<typeof HostEnvModule>();
  return { ...real, hostEnv: () => {
    const tab = world.tab;
    // Before the first tab opens (core's own modules loading) the page's real one.
    if (!tab) return real.hostEnv();
    const m = world.locks!;
    return {
      locks: world.noLocks ? null : { request: (...a: Parameters<typeof m.locks.request>) => {
        // Granted and taken away before the tab heard of it: the browser rejects the request and never calls back.
        const early = world.robbed.indexOf(tab.id);
        if (early !== -1) { world.robbed.splice(early, 1); return Promise.reject(new DOMException('stolen', 'AbortError')); }
        return m.asClient(tab.id, () => m.locks.request(...a));
      }, query: () => m.locks.query!() },
      visible: () => tab.visible,
      onVisibilityChange: (cb: () => void) => { tab.tell = cb; return () => { tab.tell = () => undefined; }; },
      onExternalChange: (cb: () => void) => { tab.wrote = cb; return () => { tab.wrote = () => undefined; }; },
    };
  } };
});

const { CHECK_MS, HIDE_GRACE_MS, TAKE_WAIT_MS, TURN_WAIT_MS, otherHubShown, startBotWatch, watchName } = await import('./botWatch');
const NAME = watchName('u1', 'all');
const LONG = 180_000;
const tabs: Tab[] = [];

function open(id: string, o: { visible?: boolean; alerts?: boolean; name?: string } = {}): Tab {
  const tab: Tab = { id, visible: o.visible ?? true, alerts: o.alerts ?? true, watching: false, began: [], tell: () => undefined, wrote: () => undefined, stop: () => undefined };
  world.tab = tab;
  tab.stop = startBotWatch(o.name ?? NAME, { alertsOn: () => tab.alerts, onChange: (on) => { tab.watching = on; if (on) tab.began.push(on); } });
  tabs.push(tab);
  return tab;
}
const show = (tab: Tab, visible: boolean): void => { tab.visible = visible; tab.tell(); };
function close(tab: Tab): void { tab.stop(); tabs.splice(tabs.indexOf(tab), 1); world.locks!.closeClient(tab.id); }
/** The alert choice, made in another tab: every tab reads the new one, and hears of the write (a storage event). */
const choose = (on: boolean): void => { for (const t of tabs) t.alerts = on; for (const t of tabs) t.wrote(); };
const pass = (ms: number): Promise<unknown> => vi.advanceTimersByTimeAsync(ms);
const left = (): Promise<unknown> => pass(HIDE_GRACE_MS + 50);
const watchers = (): string[] => tabs.filter((t) => t.watching).map((t) => `${t.id} ${String(t.watching)}`);
const shownBeside = (tab: Tab): Promise<boolean> => { world.tab = tab; return otherHubShown(NAME); };

beforeEach(() => { vi.useFakeTimers(); world.locks = createMemoryLocks(); world.noLocks = false; world.robbed = []; tabs.length = 0; });
afterEach(() => { for (const t of tabs) t.stop(); vi.useRealTimers(); });

describe('startBotWatch', () => {
  it('a shown tab never watches; hidden, it watches after the grace, and ends when shown again', async () => {
    const a = open('a');
    await pass(LONG);
    expect(watchers()).toEqual([]);
    show(a, false);
    await pass(HIDE_GRACE_MS - 10);
    expect(watchers()).toEqual([]);
    await left();
    expect(watchers()).toEqual(['a seen']);
    show(a, true);
    expect(watchers()).toEqual([]);
  });

  it('shown again, it asks for its place once and keeps it: its own watch, just given back, is not another tab\'s', async () => {
    const request = vi.spyOn(world.locks!.locks, 'request');
    const a = open('a');
    for (let i = 0; i < 3; i++) {
      show(a, false);
      await left();
      expect(watchers()).toEqual(['a seen']);
      request.mockClear();
      show(a, true);
      await pass(LONG);
      expect(request.mock.calls.map((c) => c[1])).toMatchObject([{ mode: 'shared' }]);
      expect(world.locks!.held().map((h) => [h.clientId, h.mode])).toEqual([['a', 'shared']]);
    }
  });

  it('two Hub windows shown at the same moment, a third one watching: both get their place, and nobody asks on', async () => {
    const c = open('c');
    show(c, false);
    await left();
    const request = vi.spyOn(world.locks!.locks, 'request');
    open('a');
    open('b');
    await pass(LONG);
    expect(watchers()).toEqual([]);
    expect(world.locks!.held().map((h) => h.mode)).toEqual(['shared', 'shared']);
    expect(request.mock.calls.length).toBeLessThan(12);
  });

  it('alerts off: a hidden tab never watches; switched on and off in another tab, it begins and ends without being shown', async () => {
    const off = open('off', { alerts: false });
    show(off, false);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    choose(true);
    await left();
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['off behind']); // the tab that switched them on was shown after this one
    choose(false);
    expect(watchers()).toEqual([]);
    await pass(10);
    expect(world.locks!.held()).toEqual([]);
    // Any other write of that tab changes nothing.
    off.wrote();
    await pass(LONG);
    expect(watchers()).toEqual([]);
  });

  it('switched on in another tab right after this one was hidden: it still knows that it may be behind', async () => {
    const a = open('a', { alerts: false });
    show(a, false);
    await pass(HIDE_GRACE_MS / 3);
    choose(true);
    await left();
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['a behind']);
  });

  it('switched off while a hidden tab waits in line, unheard: when its turn comes it does not watch, nor keep the lock', async () => {
    const a = open('a');
    const b = open('b');
    show(a, false);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    a.alerts = false; // its storage event has not come yet
    close(b);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    expect(world.locks!.held()).toEqual([]);
    choose(true);
    await left();
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['a behind']);
  });

  it('alerts end without a word to this tab (the browser\'s permission taken back): it stops watching within a minute', async () => {
    const a = open('a');
    show(a, false);
    await left();
    await pass(LONG);
    expect(watchers()).toEqual(['a seen']);
    a.alerts = false;
    await pass(CHECK_MS);
    expect(watchers()).toEqual([]);
    expect(world.locks!.held()).toEqual([]);
    // Allowed again, and the person comes by: as ever.
    a.alerts = true;
    show(a, true);
    show(a, false);
    await left();
    expect(watchers()).toEqual(['a seen']);
  });

  it('robbed between the grant and its answer, a tab stands in line again: a shown one gets its place, a hidden one its turn', async () => {
    world.robbed.push('a');
    const a = open('a');
    await pass(LONG);
    expect(world.robbed).toEqual([]);
    expect(world.locks!.held().map((h) => [h.clientId, h.mode])).toEqual([['a', 'shared']]);
    show(a, false);
    world.robbed.push('a');
    await pass(LONG);
    expect(world.robbed).toEqual([]);
    expect(watchers()).toEqual(['a behind']);
  });

  it('two hidden tabs: the one left last watches; when it closes, the other does, knowing it may be behind', async () => {
    const a = open('a');
    show(a, false);
    await left();
    expect(watchers()).toEqual(['a seen']);
    const b = open('b');
    await pass(TAKE_WAIT_MS + 50);
    expect(watchers()).toEqual([]); // at once, without waiting for an answer
    show(b, false);
    await pass(LONG);
    expect(watchers()).toEqual(['b seen']);
    expect(a.began).toEqual(['seen']); // not for a moment in between
    close(b);
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['a behind']);
  });

  it('a Hub tab shown and closed again: the hidden one goes on, behind', async () => {
    const a = open('a');
    show(a, false);
    await left();
    const b = open('b');
    await pass(LONG);
    expect(watchers()).toEqual([]);
    expect(await shownBeside(a)).toBe(true);
    close(b);
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['a behind']);
    expect(await shownBeside(a)).toBe(false);
  });

  it('a tab opened in the background and never shown does not take the watch over; alone, it watches, behind', async () => {
    const a = open('a');
    show(a, false);
    await left();
    open('b', { visible: false });
    await pass(LONG);
    expect(watchers()).toEqual(['a seen']);
    close(a);
    await pass(TURN_WAIT_MS + 50);
    expect(watchers()).toEqual(['b behind']);
  });

  it('from one Hub tab to another: the hidden one does not watch while the other is shown', async () => {
    const a = open('a');
    const b = open('b', { visible: false });
    await left();
    show(a, false);
    show(b, true);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    show(b, false);
    await left();
    expect(watchers()).toEqual(['b seen']);
  });

  it('three hidden tabs, one shown again: none watches beside it, however they stand in line; hidden, it is the one', async () => {
    const [a, b, c] = [open('a'), open('b'), open('c')];
    for (const t of [a, b, c]) { show(t, false); await left(); }
    expect(watchers()).toEqual(['c seen']);
    show(a, true);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    expect(world.locks!.held().map((h) => [h.clientId, h.mode])).toEqual([['a', 'shared']]);
    show(a, false);
    await pass(LONG);
    expect(watchers()).toEqual(['a seen']);
  });

  it('two Hub windows shown side by side both keep it shared; one hidden does not watch', async () => {
    const a = open('a');
    const b = open('b');
    await pass(50);
    expect(world.locks!.held().map((h) => h.mode)).toEqual(['shared', 'shared']);
    show(b, false);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    show(a, false);
    await pass(LONG);
    expect(watchers()).toEqual(['a seen']);
  });

  it('another account or realm is another watch', async () => {
    const a = open('a');
    const b = open('b', { name: watchName('u1', 'aaaaaaaaaaaaaaaaaaaaaaaa') });
    show(a, false);
    await left();
    expect(watchers()).toEqual(['a seen']);
    show(b, false);
    await left();
    expect(watchers()).toEqual(['a seen', 'b seen']);
  });

  it('without the lock API a hidden tab watches for itself, and a shown one does not', async () => {
    world.noLocks = true;
    const a = open('a');
    await left();
    expect(watchers()).toEqual([]);
    show(a, false);
    await left();
    expect(watchers()).toEqual(['a seen']);
    expect(await shownBeside(a)).toBe(false);
    // Opened in the background and never shown: it knows nothing yet.
    open('b', { visible: false });
    await left();
    expect(watchers()).toEqual(['a seen', 'b behind']);
  });

  it('stopped, it neither watches nor asks again', async () => {
    const a = open('a');
    show(a, false);
    a.stop();
    choose(true);
    await pass(LONG);
    expect(watchers()).toEqual([]);
    expect(world.locks!.held()).toEqual([]);
  });
});

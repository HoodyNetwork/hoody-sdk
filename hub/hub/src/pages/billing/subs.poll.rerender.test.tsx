// Vitest: the busy poll still reads again every 15 s when the section renders more often than that. The subscriptions
// read is a new object on every render (TanStack hands a fresh tracking proxy each time), so a timer keyed on it was set
// again on each render and never fired: an upgrade that finishes on the server stayed on the old plan until a reload.
import { act, renderPage, screen } from '@app/testing';
import { useSyncExternalStore } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

// `tick` re-renders every reader of the subscriptions (as any other read or state change of the page does); each render
// gets a fresh result object, as the real read gives.
const ctl = vi.hoisted(() => {
  const subs = new Set<() => void>();
  const c = { tick: 0, reads: 0 };
  return {
    c,
    bump() {
      c.tick += 1;
      for (const f of subs) f();
    },
    subscribe(f: () => void) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
});
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return {
    ...real,
    useSubs: () => {
      const q = real.useSubs();
      useSyncExternalStore(ctl.subscribe, () => ctl.c.tick);
      const { refetch } = q;
      return { ...q, refetch: (...a: Parameters<typeof refetch>) => (ctl.c.reads++, refetch(...a)) };
    },
  };
});

afterEach(() => {
  vi.useRealTimers();
  ctl.c.tick = 0;
  ctl.c.reads = 0;
});

describe('subscriptions: polling a change in flight while the section renders often', () => {
  it('reads again every 15 s although the section renders every 5 s', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    await screen.findByRole('heading', { name: strings['subs.heading'] });
    await screen.findAllByText('Bright Lynx');
    ctl.c.reads = 0;
    // 60 s in steps of 5 s, the section rendering at each step.
    for (let i = 0; i < 12; i++) {
      await act(async () => {
        ctl.bump();
        await vi.advanceTimersByTimeAsync(5_000);
      });
    }
    expect(ctl.c.reads).toBeGreaterThanOrEqual(3);
  });
});

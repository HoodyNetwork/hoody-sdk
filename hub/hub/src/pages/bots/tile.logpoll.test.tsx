// Vitest: the Bot tile reads its log only once the Bot shows, and polls it only while the tile is on screen (a Board full of
// Bot tiles scrolled away, loading or gone sends no log read every 5 s).
import { render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Kit from '@kit';
import type * as Data from './data';
import BotTile from './tile';

const h = vi.hoisted(() => ({
  show: 'ready' as 'loading' | 'error' | 'gone' | 'ready',
  seen: true as boolean | 'unknown',
  logCalls: [] as { key: string | undefined; o: { stream?: boolean; poll?: boolean } | undefined }[],
  readAt: 0,
  refetches: 0,
  refetchOpts: [] as unknown[],
}));
vi.mock('@kit', async (orig) => ({ ...(await orig<typeof Kit>()), useGo: () => () => undefined }));
vi.mock('./data', async (orig) => ({
  ...(await orig<typeof Data>()),
  useLog: (key: string | undefined, o?: { stream?: boolean; poll?: boolean }) => {
    h.logCalls.push({ key, o });
    return { page: undefined, isPending: true, isError: false, dataUpdatedAt: h.readAt, refetch: (o?: unknown) => { h.refetches++; h.refetchOpts.push(o); return Promise.resolve(); } };
  },
  useLoadOlder: () => ({ running: false, outcome: 'idle', run: () => Promise.resolve({ outcome: 'done' }) }),
  useDecideGate: () => ({}),
}));
vi.mock('./tileState', () => ({
  useScreenState: () => h.seen,
  useTileBot: () => ({
    show: h.show,
    viewQ: {},
    bot: h.show === 'ready' ? { name: 'Juno', gate: null, turnRunning: false, pausedAtLimit: false, queued: 0 } : undefined,
    retry: () => undefined,
  }),
}));
vi.mock('./parts/ActivityTab', () => ({ ActivityLog: () => null }));
vi.mock('./parts/GateCard', () => ({ GateCard: () => null }));

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const last = () => h.logCalls[h.logCalls.length - 1];

beforeEach(() => {
  h.logCalls = [];
  h.show = 'ready';
  h.seen = true;
  h.readAt = 0;
  h.refetches = 0;
  h.refetchOpts = [];
});

describe('the tile log read', () => {
  it.each(['loading', 'error', 'gone'] as const)('%s: reads no log', (show) => {
    h.show = show;
    render(<BotTile target={KEY} />);
    expect(h.logCalls.length).toBeGreaterThan(0);
    expect(h.logCalls.every((c) => c.key === undefined)).toBe(true);
  });
  it.each([
    ['a minute away: read at once', 60_000, 1],
    ['a read younger than one poll: nothing more', 1_000, 0],
  ] as const)('back on screen after its poll was off, %s', (_what, age, reads) => {
    h.seen = false;
    h.refetches = 0;
    h.readAt = Date.now() - age;
    const view = render(<BotTile target={KEY} />);
    expect(h.refetches).toBe(0);
    h.seen = true;
    view.rerender(<BotTile target={KEY} />);
    expect(h.refetches).toBe(reads);
    // Staying on screen reads nothing more of its own (the poll goes on).
    view.rerender(<BotTile target={KEY} />);
    expect(h.refetches).toBe(reads);
  });
  it('quick returns during a slow read join it: no read is cancelled and sent again', () => {
    h.seen = false;
    h.readAt = Date.now() - 60_000; // the slow read has not answered: the rows stay a minute old
    const view = render(<BotTile target={KEY} />);
    for (let i = 0; i < 3; i++) {
      h.seen = true;
      view.rerender(<BotTile target={KEY} />);
      h.seen = false;
      view.rerender(<BotTile target={KEY} />);
    }
    expect(h.refetches).toBe(3);
    // Each asks TanStack to join a read in flight (cancelRefetch false), so the three make one request, not four.
    expect(h.refetchOpts).toEqual([{ cancelRefetch: false }, { cancelRefetch: false }, { cancelRefetch: false }]);
  });
  // Controls: these two hold on the code before the off-screen poll stop too (it polled everywhere).
  it('shown on screen: reads the log and polls it', () => {
    render(<BotTile target={KEY} />);
    expect(last()?.key).toBe(KEY);
    expect(last()?.o?.poll).not.toBe(false);
  });
  it('not yet known to be on screen: polls (the observer has not answered)', () => {
    h.seen = 'unknown';
    render(<BotTile target={KEY} />);
    expect(last()?.key).toBe(KEY);
    expect(last()?.o?.poll).not.toBe(false);
  });
  it('off screen: keeps the rows read, polls nothing', () => {
    h.seen = false;
    render(<BotTile target={KEY} />);
    expect(last()?.key).toBe(KEY);
    expect(last()?.o?.poll).toBe(false);
  });
});

// Vitest: an app the Board's line or a link asked for, against a real computer. Its list can be there at the first drawing (the
// line read it already) while the machine that sends an Open is made only after it: the app is opened once, when it can be
// sent and what is open already is known. `run:<key>` asks for one opened app: that one is placed, never another copy.
import { act, cleanup, render } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import strings from '../shelf/strings.en.json';
import { BoardAppsCards } from './BoardApps';

const item = { id: 'firefox', name: 'Firefox', type: 'display', ready: true };
const toasts = vi.hoisted(() => [] as string[]);
vi.mock('@kit', async (orig) => ({ ...(await orig<object>()), showToast: (c: { title: string }) => { toasts.push(c.title); return 'toast-1'; } }));
vi.mock('../data', async (orig) => ({ ...(await orig<object>()), LIVE: true, useCatalog: () => ({ data: [], isPending: false, error: null, refetch: vi.fn() }), useAgentSearch: () => [] }));
vi.mock('../shelf/things', async (orig) => ({ ...(await orig<object>()), shelfOf: () => [{ key: 'firefox', name: 'Firefox', item }] }));
vi.mock('../shelf/agentOpen', () => ({ useAgentOpen: () => ({ answers: {}, open: vi.fn() }) }));
vi.mock('./placed', () => ({ tilePlace: (_a: unknown, _t: unknown, r: { session: number }) => ({ kind: 'display', session: r.session }) }));

type Props = ComponentProps<typeof BoardAppsCards>;
const target = { project: { id: 'p1' }, container: { id: 'c1', server_name: 'n1' } } as Props['target'];
const open = vi.fn();
const onPlaced = vi.fn();
const copy = (key: string, session: number, startedAt: number, state = 'running') => ({ key, name: 'Firefox', catalogId: 'firefox', state, session, startedAt });
const apps = (o: { m?: object | null; pending?: boolean; rows?: object[] } = {}) => ({ live: { m: o.m === undefined ? {} : o.m, target }, opened: { isPending: o.pending ?? false }, rows: o.rows ?? [], cid: 'c1', t: (k: string) => k, latest: { current: { open, act: vi.fn() } } }) as unknown as Props['a'];
const cards = (a: Props['a'], asked: { current: string | undefined }) => <BoardAppsCards a={a} target={target} computer="atlas" grid="" onPlaced={onPlaced} asked={asked} />;
beforeEach(() => { open.mockClear(); onPlaced.mockClear(); toasts.length = 0; });
afterEach(cleanup);

it('waits for the machine, then opens the app once', () => {
  const asked = { current: 'firefox' as string | undefined };
  const { rerender } = render(cards(apps({ m: null }), asked));
  expect(open).not.toHaveBeenCalled();
  expect(asked.current).toBe('firefox');
  rerender(cards(apps(), asked));
  expect(open).toHaveBeenCalledTimes(1);
  expect(open).toHaveBeenCalledWith(item);
  rerender(cards(apps(), asked));
  expect(open).toHaveBeenCalledTimes(1);
});

it('waits until the opened apps are read: one that runs is not opened a second time', () => {
  const asked = { current: 'run:old' as string | undefined };
  const { rerender } = render(cards(apps({ pending: true }), asked));
  expect(asked.current).toBe('run:old');
  rerender(cards(apps({ rows: [copy('new', 2, 200), copy('old', 1, 100)] }), asked));
  expect(open).not.toHaveBeenCalled();
  expect(onPlaced.mock.calls).toEqual([[{ kind: 'display', session: 1 }, 'old']]);
});

it('after a reload the opened app is listed a moment later and read after that: it is waited for, then placed', () => {
  const asked = { current: 'run:old' as string | undefined };
  const { rerender } = render(cards(apps(), asked));
  rerender(cards(apps({ rows: [copy('old', 1, 100, 'unknown')] }), asked));
  expect(asked.current).toBe('run:old');
  expect(onPlaced).not.toHaveBeenCalled();
  rerender(cards(apps({ rows: [copy('old', 1, 100)] }), asked));
  expect(onPlaced.mock.calls).toEqual([[{ kind: 'display', session: 1 }, 'old']]);
  expect(toasts).toEqual([]);
});

it('an opened app that has ended or never comes, and an app that is not listed, are said and open nothing', () => {
  vi.useFakeTimers();
  try {
    const ended = { current: 'run:old' as string | undefined };
    render(cards(apps({ rows: [copy('old', 1, 100, 'stopped')] }), ended));
    expect(toasts).toHaveLength(1);
    cleanup();
    const never = { current: 'run:old' as string | undefined };
    render(cards(apps({ rows: [copy('new', 2, 200)] }), never));
    expect(toasts).toHaveLength(1);
    act(() => { vi.advanceTimersByTime(6000); });
    expect(never.current).toBeUndefined();
    cleanup();
    render(cards(apps(), { current: 'nothing' }));
  } finally { vi.useRealTimers(); }
  expect(toasts).toEqual(Array(3).fill(strings['board.notHere'].replace('{{computer}}', 'atlas')));
  expect(open).not.toHaveBeenCalled();
  expect(onPlaced).not.toHaveBeenCalled();
});

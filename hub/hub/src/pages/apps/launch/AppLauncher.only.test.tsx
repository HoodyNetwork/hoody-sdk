// Vitest: one app that opens in its own tile on the Board (AppLauncher `only`), in live mode: LIVE on, core's run-open machine
// scripted per test. The Apps page and the line of an empty Board both lead here, so the rules of a press are kept here:
//   - the app is named at once, and there is no list a second press could land on;
//   - one request per app, and none for a copy another tab opened;
//   - an Open without an answer says so and is never sent again by itself;
//   - a tile that is closed while the computer is still asked opens nothing; a code that comes afterwards is dropped;
//   - a link alone starts nothing: the tile offers Open.
import { cleanup } from '@testing-library/react';
import { StrictMode, type ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { RunOpen, RunResult, Target } from '@core';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import type * as Data from '../data';
import type * as Apart from './apart';

const CID = 'b'.repeat(24);
const S = vi.hoisted(() => ({
  reqs: [] as unknown[],
  open: (): Promise<unknown> => new Promise(() => {}),
  watch: (_s: AbortSignal): Promise<unknown> => new Promise(() => {}),
  aborts: 0,
  /** Which copies of an app the computer says are running (apart.ts takenOn), and how often it was asked. */
  taken: (): Promise<number[]> => Promise.resolve([]),
  asked: 0,
}));

vi.mock('../data', async (orig) => ({ ...(await orig<typeof Data>()), LIVE: true }));
vi.mock('./apart', async (orig) => ({ ...(await orig<typeof Apart>()), takenOn: () => { S.asked++; return S.taken(); } }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const { useEffect, useState } = await import('react');
  const machine = {
    open: (req: unknown) => { S.reqs.push(req); return S.open(); },
    status: () => new Promise(() => {}),
    close: () => new Promise(() => {}),
    watch: (_h: unknown, o: { signal: AbortSignal }) => { o.signal.addEventListener('abort', () => void S.aborts++); return S.watch(o.signal); },
  } as unknown as RunOpen;
  return {
    ...real,
    // As core's hook: null on the first render, the machine from an effect on.
    useRunOpen: () => {
      const [m, setM] = useState<RunOpen | null>(null);
      useEffect(() => setM(machine), []);
      return m;
    },
  };
});

const { AppLauncher } = await import('./AppLauncher');
const { harness } = await import('./harness');
const { default: strings } = await import('../strings.en.json');
const { ops } = await import('../parts/ops');
const { addRecent, fromHandle, loadRecent, recentKey, removeRecent, saveRecent } = await import('../parts/recent');

const wait = { timeout: 12_000 };
const say = (text: string, name: string) => text.replaceAll('{{name}}', name);
const H = (tag: string) => ({ v: 1, terminal_id: 15001, incarnation: 'c'.repeat(32), command_id: 7, display: 15001, launch_tag: tag.repeat(16), opens_in: 'terminal' as const, computer: { project: 'a'.repeat(24), computer_id: CID } });
const targetOf = (id: string) => ({ project: { id: 'a'.repeat(24) }, container: { id, server_name: 'n1' } }) as unknown as Target;
const settle = (ms = 100) => act(async () => void (await new Promise((r) => setTimeout(r, ms))));
const on = { onPlaced: vi.fn(), onListed: vi.fn(), onName: vi.fn(), onAll: vi.fn(), onEnd: vi.fn() };
const tile = (app: string, name: string, opens = true, cid = CID) => (
  <StrictMode>
    <AppLauncher target={targetOf(cid)} onPlaced={on.onPlaced} only={{ app, name, computer: 'atlas', since: Date.now(), opens, onListed: on.onListed, onName: on.onName, onAll: on.onAll, onEnd: on.onEnd }} />
  </StrictMode>
);
const renderApp = (view: ReactElement) => renderPage({ ...harness, load: () => Promise.resolve({ default: () => view }) }, { path: '/apps' });
const running = (tag: string, more: object = {}) => ({ ok: true, code: 'running', message: '', state: 'running', handle: H(tag), ...more }) as unknown as RunResult;

beforeEach(() => {
  ops.reset();
  for (const f of Object.values(on)) f.mockClear();
  S.reqs.length = 0;
  S.asked = 0;
  S.aborts = 0;
  S.open = () => new Promise(() => {});
  S.watch = () => new Promise(() => {});
  S.taken = () => Promise.resolve([]);
});
afterEach(cleanup);

describe('one app in its own tile', () => {
  it('is named at once, with no list and nothing to press, and is asked for once', async () => {
    await renderApp(tile('htop', 'htop'));
    expect(screen.getByRole('group', { name: 'htop' })).toBeInTheDocument();
    expect(screen.getByText(say(strings['launcher.opening'], 'htop'))).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();
    await waitFor(() => expect(S.reqs).toHaveLength(1), wait);
    await settle();
    expect(S.reqs).toHaveLength(1);
    expect(on.onListed).toHaveBeenCalledTimes(1);
    expect(on.onEnd).not.toHaveBeenCalled();
  }, 40_000);

  it('goes to its place as soon as it has one, with its name', async () => {
    S.open = () => Promise.resolve(running('d'));
    await renderApp(tile('htop', 'htop'));
    await waitFor(() => expect(on.onPlaced).toHaveBeenCalledTimes(1), wait);
    expect(on.onPlaced).toHaveBeenCalledWith({ kind: 'terminal', session: 15001 }, expect.any(String), 'htop');
  }, 40_000);

  it('an app that is asked for first (Firefox) stays "Opening" meanwhile and is sent once', async () => {
    let answer!: (n: number[]) => void;
    S.taken = () => new Promise((r) => (answer = r));
    await renderApp(tile('firefox', 'Firefox'));
    await waitFor(() => expect(S.asked).toBe(1), wait);
    await settle(600);
    expect(S.reqs).toHaveLength(0);
    // Nothing is listed yet, but it is on its way: the tile is not given up.
    expect(on.onEnd).not.toHaveBeenCalled();
    expect(screen.getByText(say(strings['launcher.opening'], 'Firefox'))).toBeInTheDocument();
    await act(async () => answer([]));
    await waitFor(() => expect(S.reqs).toHaveLength(1), wait);
    await settle();
    expect(S.reqs).toHaveLength(1);
  }, 40_000);

  it('a tile closed while the computer is still asked opens nothing', async () => {
    let answer!: (n: number[]) => void;
    S.taken = () => new Promise((r) => (answer = r));
    const r = await renderApp(tile('firefox', 'Firefox'));
    await waitFor(() => expect(S.asked).toBe(1), wait);
    r.unmount();
    await act(async () => answer([]));
    await settle();
    expect(S.reqs).toHaveLength(0);
  }, 40_000);

  it('a copy another tab opened a moment ago is taken instead: nothing is sent, and the tile goes to its place', async () => {
    const other = fromHandle(H('e'), { name: 'htop', catalogId: 'htop', app: 'htop' }, Date.now())!;
    await renderApp(tile('htop', 'htop', false));
    // Only a page that shows an account has a list to store it in, so the other tab's copy comes after the page.
    act(() => saveRecent(addRecent(loadRecent(), other)));
    try {
      await userEvent.click(screen.getByRole('button', { name: strings['act.open'] }));
      await waitFor(() => expect(on.onPlaced).toHaveBeenCalledTimes(1), wait);
      expect(on.onPlaced).toHaveBeenCalledWith({ kind: 'terminal', session: 15001 }, expect.any(String), 'htop');
      await settle();
      expect(S.reqs).toHaveLength(0);
    } finally {
      saveRecent(removeRecent(loadRecent(), recentKey(other)));
    }
  }, 40_000);

  it('an Open without an answer says it may have gone through, and is not sent again', async () => {
    S.open = () => Promise.resolve({ ok: false, code: 'start_unconfirmed', message: '', state: 'unknown' } as RunResult);
    await renderApp(tile('htop', 'htop'));
    expect(await screen.findByText(say(strings['launcher.unknown'], 'htop'), undefined, wait)).toBeInTheDocument();
    await settle();
    expect(S.reqs).toHaveLength(1);
  }, 40_000);

  it('a code that comes after the tile was closed is dropped; the app still says it asks for one', async () => {
    let answer!: (r: unknown) => void;
    S.open = () => new Promise((r) => (answer = r));
    const r = await renderApp(tile('htop', 'htop'));
    await waitFor(() => expect(S.reqs).toHaveLength(1), wait);
    const key = ops.get().launches.find((l) => l.name === 'htop')!.key;
    r.unmount();
    await act(async () => answer(running('f', { access: { value: 'pw-after-leave' } })));
    await settle(20);
    expect(ops.get().patches.get(key)?.accessCode).toBeUndefined();
    expect(ops.get().patches.get(key)?.asksCode).toBe(true);
  }, 40_000);

  it('a link alone starts nothing: the tile offers Open, and one press opens it', async () => {
    await renderApp(tile('htop', 'htop', false));
    const open = screen.getByRole('button', { name: strings['act.open'] });
    await settle(600);
    expect(S.reqs).toHaveLength(0);
    expect(on.onEnd).not.toHaveBeenCalled();
    await userEvent.click(open);
    await waitFor(() => expect(S.reqs).toHaveLength(1), wait);
    expect(screen.queryByRole('button', { name: strings['act.open'] })).toBeNull();
  }, 40_000);

  it('a link alone says no name: the tile finds it and tells the Board', async () => {
    await renderApp(tile('htop', '', false));
    expect(await screen.findByRole('group', { name: 'htop' }, wait)).toBeInTheDocument();
    expect(on.onName).toHaveBeenCalledWith('htop');
    expect(S.reqs).toHaveLength(0);
  }, 40_000);

  it('a tile that is closed ends the watch on its app', async () => {
    S.watch = (sig) => new Promise((res) => sig.addEventListener('abort', () => res(undefined)));
    S.open = () => Promise.resolve(running('d'));
    const r = await renderApp(tile('htop', 'htop'));
    await waitFor(() => expect(on.onPlaced).toHaveBeenCalled(), wait);
    await settle(50);
    expect(S.aborts).toBe(0);
    r.unmount();
    await waitFor(() => expect(S.aborts).toBe(1), wait);
  }, 40_000);

  it('an app this computer does not have gives the tile back', async () => {
    await renderApp(tile('no-such-app', 'Nothing'));
    await waitFor(() => expect(on.onEnd).toHaveBeenCalledTimes(1), wait);
    expect(S.reqs).toHaveLength(0);
  }, 40_000);
});

// Vitest: an answer that comes after the person opened another app leaves that one open. With core's run-open machine scripted:
// a restart that failed, one that started the new copy, and a removed leftover terminal, each answered while another row is
// open; and the same three with nothing opened meanwhile.
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Core from '@core';
import type { RunHandle, RunOpen, Target } from '@core';
import { useCurrentComputer } from '@core';
import type { PageManifest } from '@kit';
import { act, renderPage, screen, waitFor } from '@app/testing';
import type * as Data from './data';
import type { OpenApp } from './logic';

const S = vi.hoisted(() => ({ close: (): Promise<unknown> => Promise.resolve(null), discard: (): Promise<unknown> => Promise.resolve(null) }));
const CID = 'b'.repeat(24);
const PID = 'a'.repeat(24);

vi.mock('./data', async (orig) => ({ ...(await orig<typeof Data>()), LIVE: true }));
vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const { useEffect, useState: useS } = await import('react');
  const t = { project: { id: 'a'.repeat(24) }, container: { id: 'b'.repeat(24), server_name: 'n1' } };
  const machine = {
    open: () => new Promise<never>(() => {}),
    status: () => new Promise<never>(() => {}),
    close: () => S.close(),
    discard: () => S.discard(),
    watch: (_h: unknown, o: { signal: AbortSignal }) => new Promise((resolve) => o.signal.addEventListener('abort', () => resolve({ ok: false, code: 'aborted', message: '', state: 'unknown' }))),
  } as unknown as RunOpen;
  return {
    ...real,
    useCurrentComputer: () => t,
    // As core's hook: null on the first render, the machine from an effect on.
    useRunOpen: () => {
      const [m, setM] = useS<RunOpen | null>(null);
      useEffect(() => setM(machine), [setM]);
      return m;
    },
  };
});

const { harness } = await import('./launch/harness');
const { ops } = await import('./parts/ops');
const { fromHandle } = await import('./parts/recent');
const { useApps } = await import('./launch/useApps');

let A!: ReturnType<typeof useApps>;
let open: string | undefined;
let show!: (key: string | undefined) => void;
/** The Apps tab in small: one row is open at a time, and a new launch is opened. */
function Hook() {
  const [selected, setSelected] = useState<string>();
  open = selected;
  show = setSelected;
  A = useApps({ target: useCurrentComputer() as Target, nav: { selected, select: (k) => setSelected(k), onListed: (k) => setSelected(k), onHeld: (k) => setSelected(k) } });
  return <p>hook</p>;
}
const page: PageManifest = { ...harness, load: () => Promise.resolve({ default: Hook }) };

/** A row listed and bound (an earlier Open), as the page shows it; `left`: a terminal its app left behind. */
function listed(key: string, terminal: number, left = false): OpenApp {
  const tag = terminal.toString(16).padStart(16, '0');
  const h = { v: 1, terminal_id: terminal, incarnation: 'c'.repeat(32), command_id: left ? 0 : 7, display: terminal, launch_tag: tag, opens_in: 'terminal', computer: { project: PID, computer_id: CID } } as unknown as RunHandle;
  ops.addLaunch({ key, name: key, app: key, opensIn: 'terminal', state: left ? 'stopped' : 'running', code: left ? 'terminal_left' : '', terminal, handle: tag, source: '', command: '', settings: [], urls: {}, startedAt: 1, computer: CID });
  ops.bind(key, fromHandle(h, { name: key, app: key, ...(left ? { left: true } : {}) }, 1)!);
  return { ...ops.get().launches.find((l) => l.key === key)! };
}

beforeEach(async () => {
  ops.reset();
  open = undefined;
  await renderPage(page, { path: '/apps' });
  await screen.findByText('hook');
  await waitFor(() => expect(A.live.m).not.toBeNull());
});

const stopped = { ok: true, code: 'stopped', message: '', state: 'stopped' };
const running = { ok: false, code: 'still_running', message: '', state: 'running' };
const cases = [
  { what: 'a restart that failed', left: false, run: (r: OpenApp) => A.restart(r), answer: running, then: 'first' as const, note: 'restartFailed' },
  { what: 'a restart that started the new copy', left: false, run: (r: OpenApp) => A.restart(r), answer: stopped, then: 'new' as const, note: undefined },
  { what: 'a leftover terminal removed', left: true, run: (r: OpenApp) => A.remove(r), answer: stopped, then: 'none' as const, note: undefined },
  { what: 'a leftover terminal not removed', left: true, run: (r: OpenApp) => A.remove(r), answer: running, then: 'first' as const, note: 'removeUnconfirmed' },
];

describe.each(cases)('$what', ({ left, run, answer, then, note }) => {
  /** Presses on row `first` while it is open, does `meanwhile`, and lets the answer come. */
  async function pressed(meanwhile: () => void) {
    let row!: OpenApp;
    act(() => {
      row = listed('first', 8003, left);
      listed('second', 8004);
    });
    act(() => show('first'));
    let give!: () => void;
    S.close = S.discard = () => new Promise((go) => (give = () => go(answer)));
    let done!: Promise<void>;
    act(() => void (done = run(row)));
    await waitFor(() => expect(give).toBeTypeOf('function'));
    act(meanwhile);
    await act(async () => {
      give();
      await done;
    });
    if (note) expect(ops.get().patches.get('first')?.note).toBe(note);
  }

  it('another row opened meanwhile stays open', async () => {
    await pressed(() => show('second'));
    expect(open).toBe('second');
  });

  it('a row closed meanwhile stays closed', async () => {
    await pressed(() => show(undefined));
    expect(open).toBeUndefined();
  });

  it('control: with nothing opened meanwhile the answer decides what is open', async () => {
    await pressed(() => undefined);
    if (then === 'new') expect(open).toMatch(/^local-/);
    else expect(open).toBe(then === 'first' ? 'first' : undefined);
  });
});

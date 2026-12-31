// A Pause or Resume the rail's gear sent and the agent refused is said at the quiet foot, with the mapped sentence and its
// Details, and a poll that answers afterwards does not take it away. Before the first read answers, the full control
// (Rules) offers no Pause press; once read as paused, Resume.
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { agent } from '@core';
import { errorSentence, infoOf } from '../states/errorDetails.pure';
import { PauseControl, PauseBand, usePauseToggle } from './Pause';
import { createPauseStore, type PauseStore } from './pause';

type Answer = Awaited<ReturnType<agent.PauseApi['get']>>;
const st = (paused: boolean, gen: number) => ({ paused, since_ms: paused ? 1000 : 0, gen });
const ok = (b: unknown): Answer => ({ ok: true, body: b });
const refused: Answer = { ok: false, err: { kind: 'failed', code: 'pause_forbidden', status: 403, retryAfter: null, details: {} } };

let getA: Answer, setA: Answer, calls: string[], store: PauseStore, held: Array<() => void>, hold: boolean;
beforeEach(() => {
  vi.useFakeTimers();
  getA = ok(st(false, 1)); setA = refused; calls = []; held = []; hold = false;
  store = createPauseStore({
    api: {
      get: () => { calls.push('get'); return hold ? new Promise<Answer>((r) => held.push(() => r(getA))) : Promise.resolve(getA); },
      set: (p) => { calls.push(`set ${p}`); return Promise.resolve(setA); },
    },
  });
});
afterEach(() => { store.reset(); vi.useRealTimers(); });
const flush = () => act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });

function Gear({ s }: { s: PauseStore }) {
  const toggle = usePauseToggle(s);
  return toggle?.known ? <button type="button" onClick={toggle.run}>gear pause</button> : null;
}

describe('the quiet foot says a refused change', () => {
  it('a gear-initiated Pause the agent refuses shows the refusal and its Details at the foot', async () => {
    render(<><PauseControl store={store} computer="atlas" rail quiet /><Gear s={store} /></>);
    await flush();
    expect(screen.queryByText(/Change refused · nothing changed/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'gear pause' }));
    await flush();
    expect(calls).toContain('set true');
    expect(document.querySelector('[data-pause="refused"]')?.textContent).toContain('Change refused · nothing changed');
    expect(screen.getByRole('button', { name: /details/i })).toBeInTheDocument();
  });
});

// The mapped words of the refusal, as the state strings say them.
const mapped = () => errorSentence(infoOf(refused.ok ? null : refused.err));

describe('a refused change outlives the next poll', () => {
  it('a poll right after a refused Pause leaves the refusal, its mapped sentence and Details at the quiet foot', async () => {
    render(<><PauseControl store={store} computer="atlas" rail quiet /><Gear s={store} /></>);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'gear pause' }));
    await flush();
    await act(async () => { await store.refresh(); });
    await flush();
    const foot = document.querySelector('[data-pause="refused"]');
    expect(foot).not.toBeNull();
    expect(foot!.textContent).toContain('Change refused · nothing changed');
    expect(foot!.textContent).toContain(mapped());
    expect(screen.getByRole('button', { name: /details/i })).toBeInTheDocument();
  });

  it('the gear on a computer read as paused: a refused Resume is said beside Resume, with the mapped sentence and Details, also after a poll', async () => {
    getA = ok(st(true, 2));
    render(<><PauseControl store={store} computer="atlas" rail quiet /><Gear s={store} /></>);
    await flush();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'gear pause' }));
    await flush();
    expect(calls).toContain('set false');
    await act(async () => { await store.refresh(); });
    await flush();
    const foot = document.querySelector('[data-pause="paused"]');
    expect(foot!.textContent).toContain('Change refused · nothing changed');
    expect(foot!.textContent).toContain(mapped());
    const details = screen.getByRole('button', { name: /details/i });
    expect(details).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    // The strip's sentence and its Details read as two words: a space stands between them.
    expect(foot!.textContent).toContain(`${mapped()} ${details.textContent}`);
  });

  it('refusalOnly: a refused Resume is said alone, without the state and a second Resume, and without a refusal nothing stands there', async () => {
    getA = ok(st(true, 2));
    render(<><PauseControl store={store} computer="atlas" refusalOnly /><Gear s={store} /></>);
    await flush();
    expect(document.querySelector('[data-pause]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'gear pause' }));
    await flush();
    expect(document.querySelector('[data-pause="refused"]')!.textContent).toContain(`Change refused · nothing changed ${mapped()}`);
    expect(document.querySelector('[data-pause="paused"]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Resume' })).toBeNull();
    expect(screen.getByRole('button', { name: /details/i })).toBeInTheDocument();
  });

  it('the conversation band keeps a refused Pause after a poll', async () => {
    render(<PauseBand store={store} computer="atlas" />);
    await flush();
    await act(async () => { await store.set(true); });
    await act(async () => { await store.refresh(); });
    await flush();
    expect(screen.getByText(/pause_forbidden/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /details/i })).toBeInTheDocument();
  });

  it('a read that shows the refused change in force anyway clears the refusal', async () => {
    render(<><PauseControl store={store} computer="atlas" rail quiet /><Gear s={store} /></>);
    await flush();
    fireEvent.click(screen.getByRole('button', { name: 'gear pause' }));
    await flush();
    getA = ok(st(true, 2));
    await act(async () => { await store.refresh(); });
    await flush();
    expect(screen.queryByText(/Change refused/)).toBeNull();
    expect(store.view().refused).toBeNull();
  });
});

describe('Pause before the state is known', () => {
  it('the full control cannot send Pause while the first read is out; read as paused it offers Resume', async () => {
    hold = true;
    getA = ok(st(true, 4));
    render(<PauseControl store={store} computer="atlas" />);
    await flush();
    const b = screen.getByRole('button', { name: /Pause agents/ });
    fireEvent.click(b);
    await flush();
    expect(calls.filter((c) => c.startsWith('set'))).toEqual([]);
    await act(async () => { for (const f of held.splice(0)) f(); });
    await flush();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeInTheDocument();
    expect(calls.filter((c) => c.startsWith('set'))).toEqual([]);
  });
});

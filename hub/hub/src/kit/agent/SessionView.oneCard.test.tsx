// Vitest: several requests of an agent as one card with "1 of 3" (SessionView `oneCard`). One answer answers one request, the one in
// view; the next one comes with its own command, and a press or a key made right after the change answers nothing.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import { GATE_ARM, withGateArm } from './gateArm';
import { FIRST_TURN, gateBeside, gateTurn } from './gateTurn.pure';
import type { ActiveSource, ConvSnapshot, GateEntry } from './source';
import { SessionView } from './SessionView';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const gateOf = (id: string, command: string, more: Partial<GateEntry> = {}): GateEntry => ({
  key: id, ref: { id, generation: 1 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command } }, helper: false, addressing: false, held: null, decision: null, ...more,
} as GateEntry);
const A = gateOf('a', 'bun run bench'), B = gateOf('b', 'bun test src/world', { helper: true, helperName: 'Check the grid' }), C = gateOf('c', 'git log --stat');

/** A chat that waits with these requests; an answered one goes, as when the agent takes the answer. */
function chat(...first: GateEntry[]) {
  let snap = { facts, title: 'Grid', blocks: [{ k: 'user', key: 'u1', text: 'Make it faster', at: 1 }], gates: first } as unknown as ConvSnapshot;
  const subs = new Set<() => void>();
  const put = (gates: GateEntry[]) => { snap = { ...snap, gates }; subs.forEach((f) => f()); };
  const decide = vi.fn(async (ref: GateEntry['ref'], _: { choice: string }) => { put(snap.gates.filter((g) => g.ref.id !== ref.id)); return { k: 'done' as const }; });
  const source = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => snap, subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {},
    can: (a: Action) => can(a, snap.facts), send: vi.fn(), stop: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: () => false, decide,
  } as unknown as ActiveSource;
  return { source, decide, put: (...g: GateEntry[]) => act(() => put(g)) };
}
const cards = (c: HTMLElement) => c.querySelectorAll('[data-ask-gate]');
const allow = () => screen.getByRole('button', { name: /Allow once/ });

let now = 0;
let back = () => {};
let frames = new Map<number, FrameRequestCallback>();
let asked = 0;
/** The browser draws the change, and the moment after it passes. */
const settle = () => { for (let i = 0; i < 2; i += 1) act(() => { const due = frames; frames = new Map(); for (const f of due.values()) f(now); }); now += GATE_ARM.ms; };

beforeEach(() => {
  now = 10_000;
  frames = new Map();
  back = withGateArm(600, () => now);
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { frames.set(++asked, f); return asked; });
  vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id); });
});
afterEach(() => { cleanup(); back(); vi.restoreAllMocks(); });

describe('several requests as one card', () => {
  it('one card stands there, with its place among them; without oneCard they stand one under the other', () => {
    const { container, rerender } = render(<SessionView source={chat(A, B, C).source} size="l" atBox typing oneCard />);
    expect(cards(container)).toHaveLength(1);
    expect(screen.getByText('1 of 3')).toBeTruthy();
    expect(container.textContent).toContain('bun run bench');
    expect(container.textContent).not.toContain('git log');
    rerender(<SessionView source={chat(A, B, C).source} size="l" atBox typing />);
    expect(cards(container)).toHaveLength(3);
  });

  it('one answer answers one request: the one in view, never the others', () => {
    const { source, decide } = chat(A, B, C);
    const { container } = render(<SessionView source={source} size="l" atBox typing oneCard />);
    fireEvent.click(allow());
    expect(decide.mock.calls).toEqual([[A.ref, { choice: 'once', reason: undefined }]]);
    expect(cards(container)).toHaveLength(1);
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(container.textContent).toContain('bun test src/world');
  });

  it.each([
    ['a click', () => fireEvent.click(allow())],
    ['the key Y', () => fireEvent.keyDown(allow(), { key: 'y' })],
    ['the key N', () => fireEvent.keyDown(screen.getByRole('button', { name: /^Deny/ }), { key: 'n' })],
  ])('%s right after the change does not answer the next request; after the pause it answers that one alone', (_, press) => {
    const { source, decide } = chat(A, B, C);
    render(<SessionView source={source} size="l" atBox typing oneCard />);
    press();
    expect(decide).toHaveBeenCalledTimes(1);
    press();
    expect(decide, 'before the next card was drawn').toHaveBeenCalledTimes(1);
    settle();
    now -= 1;
    press();
    expect(decide, 'within the pause').toHaveBeenCalledTimes(1);
    now += 1;
    press();
    expect(decide.mock.calls.map(([ref]) => ref.id)).toEqual(['a', 'b']);
  });

  it('going to another one starts the same pause, and its answer is its own', () => {
    const { source, decide } = chat(A, B, C);
    render(<SessionView source={source} size="l" atBox typing oneCard />);
    fireEvent.click(screen.getByRole('button', { name: 'Next request' }));
    expect(screen.getByText('2 of 3')).toBeTruthy();
    fireEvent.keyDown(allow(), { key: 'y' });
    expect(decide).not.toHaveBeenCalled();
    settle();
    fireEvent.click(allow());
    expect(decide.mock.calls.map(([ref]) => ref.id)).toEqual(['b']);
  });

  it('a helper\'s request says so, also as one of several', () => {
    const { source } = chat(A, B);
    const { container } = render(<SessionView source={source} size="l" atBox typing oneCard />);
    expect(container.textContent).not.toMatch(/helper/i);
    fireEvent.click(screen.getByRole('button', { name: 'Next request' }));
    expect(container.querySelector('[data-ask-gate]')?.textContent).toMatch(/helper/i);
  });

  it('one more that comes moves nothing: the card in view stays, and can be answered at once', () => {
    const { source, decide, put } = chat(A);
    const { container } = render(<SessionView source={source} size="l" atBox typing oneCard />);
    expect(screen.queryByText(/ of /)).toBeNull();
    put(A, B);
    expect(screen.getByText('1 of 2')).toBeTruthy();
    expect(container.textContent).toContain('bun run bench');
    fireEvent.click(allow());
    expect(decide.mock.calls.map(([ref]) => ref.id)).toEqual(['a']);
  });
});

describe('which one is in view', () => {
  const g = (...ids: string[]) => ids.map((id) => ({ id, waits: !id.endsWith('!') }));
  const at = (id: string, n: number) => ({ ...FIRST_TURN, id, n });
  it('the first; it stays while it is there, whatever comes or goes around it', () => {
    const one = gateTurn(g('a', 'b'), FIRST_TURN);
    expect(one).toMatchObject({ id: 'a', n: 0 });
    expect(gateTurn(g('a', 'b', 'c'), one)).toBe(one);
    expect(gateTurn(g('x', 'a'), one)).toMatchObject({ id: 'a', n: 1 });
  });
  it('gone: the next one that waits, not one whose answer is on its way; at the end the first', () => {
    expect(gateTurn(g('a', 'c!', 'd'), at('b', 1))).toMatchObject({ id: 'd', n: 2 });
    expect(gateTurn(g('a', 'b'), at('c', 2))).toMatchObject({ id: 'a', n: 0 });
    expect(gateTurn([], at('c', 2))).toMatchObject({ id: '', n: 0 });
  });
  it('a wish of the host is followed once, and round at the ends', () => {
    const ask = { id: 'c' };
    const led = gateTurn(g('a', 'b', 'c'), at('a', 0), ask);
    expect(led).toMatchObject({ id: 'c', n: 2 });
    const next = gateBeside(g('a', 'b', 'c'), led, 1);
    expect(next).toMatchObject({ id: 'a', n: 0 });
    expect(gateTurn(g('a', 'b', 'c'), next, ask)).toBe(next);
  });
});

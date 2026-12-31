// The working bar and the turn structure of SessionView. The bar is pinned under the transcript (never inside the log): it says what the
// newest turn is doing (turnPhase) and holds the host's Stop. While a gate waits and the Needs-you bar is up, that bar carries Stop and
// the working bar stays away, so one pinned row speaks at a time.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ConvBlock, ConvSnapshot, ConversationSource, GateEntry } from './source';
import { SessionView } from './SessionView';
import strings from './SessionView.strings.en.json';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const user: ConvBlock = { k: 'user', key: 'u1', text: 'Fix the checkout tests', at: Date.UTC(2026, 0, 2, 10, 42) };
const running: ConvBlock = { k: 'steps', key: 't1', label: '2 steps', state: 'running', rows: [
  { id: 'a', state: 'ok', verb: 'Read', summary: 'a.ts' }, { id: 'b', state: 'running', verb: 'Run', summary: 'npm test' },
] };
const snap = (o: Partial<ConvSnapshot> = {}, f: Partial<CapFacts> = {}): ConvSnapshot => ({ facts: { ...facts, ...f }, title: 'Fix tests', gates: [], blocks: [user], ...o });
const source = (s: ConvSnapshot): ConversationSource => ({ kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, subscribe: () => () => {}, watch: () => {}, can: (a: Action) => can(a, s.facts) });
const gate: GateEntry = { key: 'g1', ref: { id: 'g1', generation: 3 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'git push' } }, helper: false, addressing: false, held: null, decision: null };
const bar = () => document.querySelector<HTMLElement>('[data-work-bar]');

describe('SessionView working bar', () => {
  it('nothing runs: no bar', () => {
    render(<SessionView source={source(snap({}, { turn: false, state: 'idle' }))} size="l" />);
    expect(bar()).toBeNull();
  });

  it('sent and nothing back yet: the bar says Working, outside the log', () => {
    render(<SessionView source={source(snap())} size="l" />);
    const b = bar()!;
    expect(within(b).getByText(strings['sv.work.working'])).toBeTruthy();
    expect(screen.getByRole('log').contains(b)).toBe(false);
    expect(within(b).queryByRole('button')).toBeNull();
  });

  it('the running step is named in the bar and counted in the log, and writing is announced while the caret is visible', () => {
    const r = render(<SessionView source={source(snap({ blocks: [user, running] }))} size="l" />);
    const log = within(screen.getByRole('log'));
    expect(within(bar()!).getByText('Run')).toBeTruthy();
    expect(within(bar()!).getByText('npm test')).toBeTruthy();
    expect(log.getByRole('button', { name: /^So far 2 steps/ })).toBeTruthy();
    expect(log.queryByText('npm test')).toBeNull();
    r.unmount();
    render(<SessionView source={source(snap({ blocks: [user, { k: 'reply', key: 'r', text: 'So', streaming: true, final: false, cost: null, at: null }] }))} size="l" />);
    // Copy on the person's message has a status line of its own, empty until it is pressed.
    expect(screen.getAllByRole('status').map((el) => el.textContent).filter(Boolean)).toEqual([strings['sv.work.writing']]);
  });

  it("the host's own words stand for the whole run: through a step, through text and while it thinks, with no count of the agent's steps", () => {
    const on = 'Running nightly-check, step 2 of 3';
    const writing: ConvBlock = { k: 'reply', key: 'r', text: 'So', streaming: true, final: false, cost: null, at: null };
    const r = render(<SessionView source={source(snap({ work: 'thinking', workOn: on, blocks: [user, running] }))} size="l" />);
    const says = () => {
      expect(within(bar()!).getByRole('status').textContent).toBe(on);
      expect(bar()!.querySelector('[data-work-steps]')).toBeNull();
    };
    says();
    r.rerender(<SessionView source={source(snap({ work: 'thinking', workOn: on, blocks: [user, running, writing] }))} size="l" />);
    says();
    r.rerender(<SessionView source={source(snap({ work: 'thinking', workOn: on }))} size="l" />);
    says();
    r.unmount();
    // Without them the agent's own steps are counted again.
    render(<SessionView source={source(snap({ work: 'thinking', blocks: [user, running] }))} size="l" />);
    expect(bar()!.querySelector('[data-work-steps]')).not.toBeNull();
  });

  it("compacting, a Stop on its way and a waiting card come before the host's own words", () => {
    const on = 'Running nightly-check, step 2 of 3';
    const r = render(<SessionView source={source(snap({ work: 'compacting', workOn: on }))} size="l" />);
    expect(within(bar()!).queryByText(on)).toBeNull();
    r.unmount();
    const w = render(<SessionView source={source(snap({ work: 'thinking', workOn: on }))} size="l" stop={{ busy: true, onPress: vi.fn() }} />);
    expect(within(bar()!).getByText(strings['sv.work.stopping'])).toBeTruthy();
    w.unmount();
    render(<SessionView source={source(snap({ work: 'thinking', workOn: on, gates: [gate] }, { gate: 'confirm' }))} size="l" />);
    expect(screen.queryByText(on)).toBeNull();
  });

  it("the host's Stop sits in the bar; a Stop on its way says Stopping and refuses a second press", () => {
    const onPress = vi.fn();
    const r = render(<SessionView source={source(snap())} size="l" stop={{ busy: false, onPress }} />);
    fireEvent.click(within(bar()!).getByRole('button', { name: strings['sv.work.stopName'] }));
    expect(onPress).toHaveBeenCalledTimes(1);
    r.rerender(<SessionView source={source(snap())} size="l" stop={{ busy: true, onPress }} />);
    expect(within(bar()!).getByText(strings['sv.work.stopping'])).toBeTruthy();
    const stop = within(bar()!).getByRole('button', { name: new RegExp(strings['sv.work.stop']) });
    expect(stop.getAttribute('aria-disabled')).toBe('true');
    expect(stop.className, 'the word stays readable: the dots stand after it, not over it').not.toMatch(/busyOver/);
    fireEvent.click(stop);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a Stop that never got its answer stays held, and the bar does not claim the turn is stopping', () => {
    const onPress = vi.fn();
    render(<SessionView source={source(snap())} size="l" stop={{ busy: true, unknown: true, onPress }} />);
    expect(within(bar()!).queryByText(strings['sv.work.stopping'])).toBeNull();
    expect(within(bar()!).getByText(strings['sv.work.working'])).toBeTruthy();
    expect(within(bar()!).getByRole('button', { name: new RegExp(strings['sv.work.stop']) }).getAttribute('aria-disabled')).toBe('true');
  });

  it('a host that hands a Stop always gets a bar to hold it, even for a snapshot that reads idle', () => {
    render(<SessionView source={source(snap({ saved: { at: 1 } }))} size="l" stop={{ busy: false, onPress: vi.fn() }} />);
    expect(within(bar()!).getByRole('button', { name: strings['sv.work.stopName'] })).toBeTruthy();
  });

  it("catching up says so with its reason, from the host's own word, though the facts read loading", () => {
    vi.useFakeTimers();
    render(<SessionView source={source(snap({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false }))} size="l" />);
    act(() => { vi.advanceTimersByTime(1_600); });
    vi.useRealTimers();
    expect(within(bar()!).getByText(strings['sv.work.catchingUp'])).toBeTruthy();
    expect(within(bar()!).getByText(strings['sv.work.catchingUpWhy'])).toBeTruthy();
    expect(within(bar()!).queryByRole('button')).toBeNull();
  });

  it('a waiting gate whose card is in view: the bar says it waits for the answer and keeps Stop', () => {
    const onPress = vi.fn();
    render(<SessionView source={source(snap({ gates: [gate] }, { gate: 'confirm' }))} size="l" stop={{ busy: false, onPress }} />);
    expect(within(bar()!).getByText(strings['sv.work.waiting'])).toBeTruthy();
    expect(within(bar()!).getByRole('button', { name: strings['sv.work.stopName'] })).toBeTruthy();
  });

  it('a Stop is on its way while a gate waits: its card takes no answer, not even a click aimed before; a Stop that failed or has no answer gives it back, and an answer goes once', () => {
    const decide = vi.fn(() => Promise.resolve({ k: 'done' as const }));
    let s = snap({ gates: [gate] }, { gate: 'confirm' });
    const src = { ...source(s), snapshot: () => s, send: vi.fn(), decide, canDismiss: () => false } as unknown as ConversationSource;
    const onPress = vi.fn();
    const at = (stop: { busy: boolean; unknown?: boolean }) => <SessionView source={src} size="l" stop={{ ...stop, onPress }} />;
    const allow = () => screen.getByRole('button', { name: /^Allow once/ }) as HTMLButtonElement;
    const locked = () => allow().disabled || allow().getAttribute('aria-disabled') === 'true';
    const r = render(at({ busy: false }));
    expect(locked()).toBe(false);
    const aimed = allow();
    r.rerender(at({ busy: true }));
    expect(locked()).toBe(true);
    fireEvent.click(aimed);
    fireEvent.keyDown(aimed, { key: 'y' });
    fireEvent.click(allow());
    expect(decide).not.toHaveBeenCalled();
    // No answer to the Stop: the choices are back.
    r.rerender(at({ busy: true, unknown: true }));
    expect(locked()).toBe(false);
    // It failed: the same.
    r.rerender(at({ busy: true }));
    r.rerender(at({ busy: false }));
    expect(locked()).toBe(false);
    fireEvent.keyDown(allow(), { key: 'y' });
    expect(decide).toHaveBeenCalledTimes(1);
    // That answer is on its way, then lost: neither state sends it again.
    s = { ...s, gates: [{ ...gate, decision: 'sending' }] };
    r.rerender(<SessionView source={{ ...src }} size="l" stop={{ busy: false, onPress }} />);
    fireEvent.keyDown(allow(), { key: 'y' });
    fireEvent.click(allow());
    s = { ...s, gates: [{ ...gate, decision: 'unknown' }] };
    r.rerender(<SessionView source={{ ...src }} size="l" stop={{ busy: false, onPress }} />);
    expect(screen.queryByRole('button', { name: /^Allow once/ })).toBeNull();
    expect(decide).toHaveBeenCalledTimes(1);
  });

  it('the source says the turn is stopping (a Stop from another view of the chat, or one whose answer is late): the card takes no answer', () => {
    const decide = vi.fn(() => Promise.resolve({ k: 'done' as const }));
    const s = snap({ gates: [gate], activity: { phase: 'stopping' } }, { gate: 'confirm' });
    const src = { ...source(s), send: vi.fn(), decide, canDismiss: () => false } as unknown as ConversationSource;
    for (const stop of [{ busy: false }, { busy: true, unknown: true }]) {
      const r = render(<SessionView source={src} size="l" stop={{ ...stop, onPress: vi.fn() }} />);
      const allow = screen.getByRole('button', { name: /^Allow once/ }) as HTMLButtonElement;
      expect(allow.disabled || allow.getAttribute('aria-disabled') === 'true').toBe(true);
      fireEvent.click(allow);
      fireEvent.keyDown(allow, { key: 'y' });
      r.unmount();
    }
    expect(decide).not.toHaveBeenCalled();
  });

  it("a helper's request outlives the turn: while the turn is being stopped it is still answered", () => {
    const decide = vi.fn(() => Promise.resolve({ k: 'done' as const }));
    const s = snap({ gates: [{ ...gate, helper: true, helperName: 'scout' }], activity: { phase: 'stopping' } }, { gate: 'confirm' });
    const src = { ...source(s), send: vi.fn(), decide, canDismiss: () => false } as unknown as ConversationSource;
    render(<SessionView source={src} size="l" stop={{ busy: true, onPress: vi.fn() }} />);
    const allow = screen.getByRole('button', { name: /^Allow once/ }) as HTMLButtonElement;
    expect(allow.disabled || allow.getAttribute('aria-disabled') === 'true').toBe(false);
    fireEvent.keyDown(allow, { key: 'y' });
    expect(decide).toHaveBeenCalledTimes(1);
  });

  it('two waiting gates: the Needs-you bar carries Stop and the working bar stays away', () => {
    const onPress = vi.fn();
    const second: GateEntry = { ...gate, key: 'g2', ref: { id: 'g2', generation: 1 } };
    render(<SessionView source={source(snap({ gates: [gate, second] }, { gate: 'confirm' }))} size="l" stop={{ busy: false, onPress }} />);
    expect(bar()).toBeNull();
    const needs = document.querySelector<HTMLElement>('[data-needs-bar]')!;
    fireEvent.click(within(needs).getByRole('button', { name: strings['sv.work.stopName'] }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('a waiting gate without a host Stop draws no working bar (the card speaks)', () => {
    render(<SessionView source={source(snap({ gates: [gate] }, { gate: 'confirm' }))} size="l" />);
    expect(bar()).toBeNull();
  });

  it('a computer that stopped answering mid-turn says the reply may still run there, never Working', () => {
    render(<SessionView source={source(snap({}, { reach: 'unreachable' }))} size="l" />);
    expect(within(bar()!).getByText(strings['sv.work.lost'])).toBeTruthy();
    expect(within(bar()!).queryByText(strings['sv.work.working'])).toBeNull();
  });
});

describe('SessionView turn structure', () => {
  const two = snap({ blocks: [
    user,
    { k: 'reply', key: 'r1', text: 'Done', streaming: false, final: true, cost: null, at: null },
    { k: 'user', key: 'u2', text: 'And the lint?', at: Date.UTC(2026, 0, 2, 10, 50) },
    { k: 'line', key: 'l1', text: 'This reply failed.', tone: 'bad' },
  ] }, { turn: false, state: 'idle' });

  it('each message opens a turn that holds everything up to the next message', () => {
    const { container } = render(<SessionView source={source(two)} size="l" />);
    const turns = [...container.querySelectorAll<HTMLElement>('[data-turn]')];
    expect(turns).toHaveLength(2);
    expect(within(turns[0]!).getByText('Fix the checkout tests')).toBeTruthy();
    expect(within(turns[0]!).getByText('Done')).toBeTruthy();
    expect(within(turns[1]!).getByText('And the lint?')).toBeTruthy();
    expect(within(turns[1]!).getByText('This reply failed.')).toBeTruthy();
  });

  it('a message says when it was sent, as a time element with the full date', () => {
    const { container } = render(<SessionView source={source(two)} size="l" />);
    const times = [...container.querySelectorAll('[data-author="you"] time')];
    expect(times).toHaveLength(2);
    expect(times[0]!.getAttribute('datetime')).toBe(new Date(Date.UTC(2026, 0, 2, 10, 42)).toISOString());
  });

  it('a failure line carries a mark a screen reader hears, and stays a note', () => {
    render(<SessionView source={source(two)} size="l" />);
    const note = screen.getByText('This reply failed.').closest('[role="note"]');
    expect(note).toHaveTextContent('This reply failed.');
    expect(note?.querySelector('svg')).not.toBeNull();
  });

  it('blocks that come before any message (a chat read from its middle) still draw, in a turn of their own', () => {
    const { container } = render(<SessionView source={source(snap({ blocks: [{ k: 'line', key: 'l0', text: 'Earlier steps', tone: 'muted' }, user] }, { turn: false, state: 'idle' }))} size="l" />);
    expect(container.querySelectorAll('[data-turn]')).toHaveLength(2);
  });
});

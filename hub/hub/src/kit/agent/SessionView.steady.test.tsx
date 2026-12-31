// The working bar is steady: one element for the whole run whose words change in place, never back to an earlier line within
// a hold, that leaves once (after its leave) and never moves the log by surprise: no "Saved history updated above" for a turn
// the person watched, and no second entrance of a message when its turn is drawn anew (the saved copy replaces the live one).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ConvBlock, ConvSnapshot, ConversationSource } from './source';
import { SessionView } from './SessionView';
import { HOLD_MS, LEAVE_MS, LINGER_MS, SETTLE_MS, SHOW_MS } from './steadyPhase';
import { interpolate } from '../strings';
import jump from './JumpToNewest.strings.en.json';
import strings from './SessionView.strings.en.json';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const idle: Partial<CapFacts> = { turn: false, state: 'idle' };
const user: ConvBlock = { k: 'user', key: 'u1', text: 'Fix the checkout tests', at: 1_000 };
const step: ConvBlock = { k: 'steps', key: 't1', label: '1 step', state: 'running', rows: [{ id: 'b', state: 'running', verb: 'Run', summary: 'npm test' }] };
const reply = (text: string, streaming: boolean, key = 'r1'): ConvBlock => ({ k: 'reply', key, text, streaming, final: !streaming, cost: null, at: null });

/** A source whose snapshot the test replaces, as an engine publishes. */
function live(first: ConvSnapshot) {
  let snap = first;
  const fns = new Set<() => void>();
  const source: ConversationSource = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => snap,
    subscribe: (fn) => { fns.add(fn); return () => { fns.delete(fn); }; }, watch: () => {}, can: (a: Action) => can(a, snap.facts),
  };
  const set = (o: Partial<ConvSnapshot>, f: Partial<CapFacts> = {}) => act(() => { snap = { ...snap, ...o, facts: { ...facts, ...f } }; for (const fn of fns) fn(); });
  return { source, set };
}
const snap = (o: Partial<ConvSnapshot> = {}, f: Partial<CapFacts> = {}): ConvSnapshot => ({ facts: { ...facts, ...f }, title: 'Fix tests', gates: [], blocks: [user], ...o });
const bar = () => document.querySelector<HTMLElement>('[data-work-bar]');
const slot = () => document.querySelector<HTMLElement>('[data-work-slot]');
const words = () => bar()?.querySelector('[role="status"]')?.textContent ?? null;
const later = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(10_000_000); });
afterEach(() => { vi.useRealTimers(); });

describe('SessionView: the working bar is one steady element', () => {
  it('stays the same element from Sending to the end of the turn, its words changing in place', () => {
    const { source, set } = live(snap({ activity: { phase: 'sending' } }, { state: 'loading', turn: false }));
    render(<SessionView source={source} size="l" />);
    const first = bar();
    expect(words()).toBe(strings['sv.work.sending']);
    later(HOLD_MS);
    set({ activity: undefined, work: 'thinking' });
    expect(words()).toBe(strings['sv.work.thinking']);
    later(HOLD_MS);
    set({ blocks: [user, step] });
    // The bar names the step that runs.
    expect(words()).toBe('Run');
    later(HOLD_MS);
    set({ blocks: [user, { ...step, state: 'ok', rows: [{ id: 'b', state: 'ok', verb: 'Run', summary: 'npm test' }] }, reply('So', true)] });
    expect(words()).toBe(strings['sv.work.writing']);
    // The words stay visible while the reply streams: the bar never empties to its mark alone.
    expect(bar()!.querySelector('[role="status"]')!.className).not.toMatch(/sr/i);
    expect(bar()).toBe(first);
  });

  it('a catch-up during live work that lasts is said in the bar that stands there: its room stays, the words change in place', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" />);
    later(1_000);
    const first = bar(), row = slot();
    set({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false });
    later(SETTLE_MS - 100);
    expect(words()).toBe(strings['sv.work.thinking']);
    later(200);
    expect(words()).toBe(strings['sv.work.catchingUp']);
    expect(document.body.textContent).toContain(strings['sv.work.catchingUpWhy']);
    expect(bar()).toBe(first);
    expect(slot()).toBe(row);
    expect(bar()!.hasAttribute('data-over')).toBe(false);
  });

  it('a chat that opens catching up: nothing is there, for the eye or a screen reader, until it has lasted; then a line that takes no room', () => {
    const { source, set } = live(snap({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false }));
    render(<SessionView source={source} size="l" />);
    later(SETTLE_MS - 100);
    expect(bar()).toBeNull();
    expect(document.body.textContent).not.toContain(strings['sv.work.catchingUp']);
    later(200);
    expect(words()).toBe(strings['sv.work.catchingUp']);
    expect(bar()!.hasAttribute('data-over')).toBe(true);
    const css = readFileSync(join(__dirname, 'StatusSlot.module.css'), 'utf8');
    expect(css).toMatch(/\.over \{[^}]*block-size: 0;/);
    expect(css).toMatch(/\.over > \.clip \{[^}]*position: absolute;/);
    // The turn runs on: now the bar has its room, and keeps it when the agent is asked once more.
    later(HOLD_MS);
    set({ activity: undefined, work: 'thinking' });
    expect(words()).toBe(strings['sv.work.thinking']);
    expect(bar()!.hasAttribute('data-over')).toBe(false);
    later(1_000);
    set({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false });
    later(SETTLE_MS + 100);
    expect(words()).toBe(strings['sv.work.catchingUp']);
    expect(bar()!.hasAttribute('data-over')).toBe(false);
  });

  it('with the reader up the chat, it lies over the messages, never over the button that leads to the newest one', () => {
    const { source, set } = live(snap({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false }));
    render(<SessionView source={source} size="l" />);
    const log = screen.getByRole('log');
    Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => 2_000 });
    Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 400 });
    log.scrollTop = 1_600; fireEvent.scroll(log);
    log.scrollTop = 300; fireEvent.scroll(log);
    // What comes while the reader is up there brings the button.
    set({ blocks: [user, reply('Half of it', false)] }, { state: 'loading', turn: false });
    const newest = () => screen.getByRole('button', { name: jump['jump.label'] });
    const before = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
    later(SETTLE_MS + 100);
    expect(bar()!.hasAttribute('data-over')).toBe(true);
    // It has no height and hangs up from where it stands: between the log and the button, that is over the log.
    expect([before(log, slot()!), before(slot()!, newest())]).toEqual([true, true]);
    expect(document.querySelectorAll('[data-work-bar]')).toHaveLength(1);
    // Once it is a row, it stands under the button, at the message box.
    later(HOLD_MS);
    set({ activity: undefined, work: 'thinking' });
    expect(bar()!.hasAttribute('data-over')).toBe(false);
    expect(before(newest(), slot()!)).toBe(true);
    expect(document.querySelectorAll('[data-work-bar]')).toHaveLength(1);
  });

  it('a Stop that goes before "Catching up" is said leaves with its bar, not at once', () => {
    const { source, set } = live(snap({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false }));
    const { rerender } = render(<SessionView source={source} size="l" stop={{ busy: false, onPress: () => {} }} />);
    const first = bar();
    expect(words()).toBe(strings['sv.work.working']);
    later(200);
    // The turn had ended meanwhile.
    rerender(<SessionView source={source} size="l" />);
    set({ activity: undefined }, idle);
    expect(bar()).toBe(first);
    later(SHOW_MS - 100);
    expect(slot()!.hasAttribute('data-leaving')).toBe(true);
    later(LEAVE_MS + 1);
    expect(bar()).toBeNull();
  });

  it('a turn that can be stopped keeps its bar and Stop all the while, also before "Catching up" is said', () => {
    const { source } = live(snap({ activity: { phase: 'catching_up' } }, { state: 'loading', turn: false }));
    render(<SessionView source={source} size="l" stop={{ busy: false, onPress: () => {} }} />);
    const stop = () => bar()?.querySelector('button') ?? null;
    const first = stop();
    expect(first).toBeTruthy();
    expect(words()).toBe(strings['sv.work.working']);
    later(SETTLE_MS + 100);
    expect(words()).toBe(strings['sv.work.catchingUp']);
    expect(stop()).toBe(first);
    expect(bar()!.hasAttribute('data-over')).toBe(false);
  });

  it('a short "Reconnecting" during live work is not said; one that lasts is', () => {
    const { source, set } = live(snap({ work: 'thinking', meta: { computer: 'atlas', realm: 'Personal', status: 'running' } }));
    render(<SessionView source={source} size="l" />);
    later(1_000);
    set({ activity: { phase: 'reconnecting' } }, { state: 'loading', turn: false });
    later(800);
    expect(words()).toBe(strings['sv.work.thinking']);
    set({ activity: undefined, work: 'thinking' });
    set({ activity: { phase: 'reconnecting' } }, { state: 'loading', turn: false });
    later(1_600);
    expect(words()).toBe(interpolate(strings['sv.work.reconnecting'], { computer: 'atlas' }));
  });

  it('a line changes only once the shown one stood its hold: a step that comes and goes at once is not flashed', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" />);
    set({ blocks: [user, step] });
    expect(words()).toBe(strings['sv.work.thinking']);
    set({ blocks: [user, { ...step, state: 'ok', rows: [{ id: 'b', state: 'ok', verb: 'Run', summary: 'npm test' }] }] });
    later(HOLD_MS);
    expect(words()).toBe(strings['sv.work.thinking']);
  });

  it('leaves once: it stays through a short gap, then closes its slot, then is gone', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" />);
    later(SHOW_MS);
    set({ blocks: [user, reply('Done', false)] }, idle);
    expect(bar()).not.toBeNull();
    expect(slot()!.hasAttribute('data-leaving')).toBe(false);
    later(LINGER_MS + 1);
    expect(slot()!.hasAttribute('data-leaving')).toBe(true);
    later(LEAVE_MS + 1);
    expect(bar()).toBeNull();
  });

  it('a queued message that starts right after the turn ends keeps the same bar: no leave, no second entrance', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" />);
    const first = bar();
    later(SHOW_MS);
    set({ blocks: [user, reply('Done', false)] }, idle);
    later(LINGER_MS - 100);
    set({ blocks: [user, reply('Done', false), { k: 'user', key: 'u2', text: 'And the lint?', at: 2_000 }], work: 'thinking' });
    later(LINGER_MS + LEAVE_MS);
    expect(bar()).toBe(first);
    expect(slot()!.hasAttribute('data-leaving')).toBe(false);
  });

  it('work that resumes during the leave keeps the same slot, open again (no regrowing from nothing)', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" />);
    const first = slot();
    later(SHOW_MS);
    set({ blocks: [user, reply('Done', false)] }, idle);
    later(LINGER_MS + 1);
    expect(slot()!.hasAttribute('data-leaving')).toBe(true);
    set({ blocks: [user, reply('Done', false)], work: 'thinking' }, {});
    expect(slot()).toBe(first);
    expect(slot()!.hasAttribute('data-leaving')).toBe(false);
  });

  it('the slot leaves by a transition, so a resume turns it back from where it is; the opening is an animation played once', () => {
    const css = readFileSync(join(__dirname, 'StatusSlot.module.css'), 'utf8');
    const leaving = css.slice(css.indexOf('.slot[data-leaving]'));
    expect(leaving.slice(0, leaving.indexOf('}'))).not.toMatch(/animation/);
    expect(css).toMatch(/\.slot \{[^}]*transition: grid-template-rows/);
    expect(css).not.toMatch(/@keyframes close/);
  });

  it('the Needs-you bar takes the place at once (one pinned row speaks at a time)', () => {
    const { source, set } = live(snap({ work: 'thinking' }));
    render(<SessionView source={source} size="l" stop={{ busy: false, onPress: () => {} }} />);
    const gate = { key: 'g1', ref: { id: 'g1', generation: 1 }, gate: { kind: 'confirm' as const, risk: 'exec' as const, tool: 'bash', params: { command: 'ls' } }, helper: false, addressing: false, held: null, decision: null };
    set({ gates: [gate, { ...gate, key: 'g2', ref: { id: 'g2', generation: 1 } }] }, { gate: 'confirm' });
    expect(bar()).toBeNull();
    expect(document.querySelector('[data-needs-bar]')).not.toBeNull();
  });
});

describe('SessionView: a turn drawn anew does not move or replay', () => {
  it('no "Saved history updated above" for the saved copy of a turn the person watched, then or once the hold is over', () => {
    const { source, set } = live(snap({ work: 'thinking', historyVersion: {} }));
    render(<SessionView source={source} size="l" />);
    // The saved copy of the turn arrives above this visit's live copy; jsdom lays nothing out, so the newest saved block reads as
    // above the log's top, which is what made the line show.
    set({ blocks: [{ ...user, key: 'saved-0' }, reply('Done', false, 'saved-1'), user, reply('Done', false)], historyVersion: {} }, idle);
    expect(document.body.textContent).not.toContain(strings['sv.above']);
    later(16_000);
    expect(document.body.textContent).not.toContain(strings['sv.above']);
  });

  it('a change from another device during or soon after a turn is not lost: it is said once the hold is over', () => {
    const { source, set } = live(snap({ work: 'thinking', historyVersion: {} }));
    render(<SessionView source={source} size="l" />);
    set({ blocks: [{ ...user, key: 'saved-0' }, reply('Done', false, 'saved-1'), { k: 'user', key: 'saved-2', text: 'From the phone', at: 0 }, reply('Phone answer', false, 'saved-3'), user, reply('Done', false)], historyVersion: {} }, idle);
    expect(document.body.textContent).not.toContain(strings['sv.above']);
    later(16_000);
    expect(document.body.textContent).toContain(strings['sv.above']);
  });

  it("a message's entrance plays when it is new, and not again when its turn is drawn under another key", () => {
    const { source, set } = live(snap({ blocks: [user, reply('Done', false)] }, idle));
    render(<SessionView source={source} size="l" />);
    // The chat as it first shows: nothing arrives.
    expect(document.querySelector('[data-arrive]')).toBeNull();
    const u2: ConvBlock = { k: 'user', key: 'u2', text: 'And the lint?', at: 5_000 };
    set({ blocks: [user, reply('Done', false), u2], work: 'thinking' }, {});
    expect(document.querySelector('[data-arrive]')?.textContent).toContain('And the lint?');
    // The saved copy of the finished turn replaces the live one: same message, other keys.
    set({ blocks: [{ ...user, key: 'saved-0' }, reply('Done', false, 'saved-1'), { ...u2, key: 'saved-2', at: 0 }, reply('Clean', false, 'saved-3')] }, idle);
    expect(document.querySelector('[data-arrive]')).toBeNull();
    // The saved history above, this visit's live copy of an older message drawn last: an older message is not a new one.
    set({ blocks: [{ ...user, key: 'saved-0' }, reply('Done', false, 'saved-1'), { ...u2, key: 'saved-2', at: 0 }, reply('Clean', false, 'saved-3'), { ...user, key: 'u1-live' }] }, idle);
    expect(document.querySelector('[data-arrive]')).toBeNull();
  });
});

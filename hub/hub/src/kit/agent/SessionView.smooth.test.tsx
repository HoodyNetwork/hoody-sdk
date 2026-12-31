// Vitest: nothing in a chat leaves the page and comes again while it is only filed; the log follows its end, a move up holds it at once,
// the person's own message takes it to the end; what is over soon is never said.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ConvBlock, ConvSnapshot, ConversationSource } from './source';
import { SessionView } from './SessionView';
import { LATE_MS } from './Late';
import * as places from './chatPlace';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'idle', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: false, gate: 'none', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const user = (key: string, text: string, o: object = {}): ConvBlock => ({ k: 'user', key, text, at: 1, ...o });
const reply = (key: string, text: string): ConvBlock => ({ k: 'reply', key, text, streaming: false, final: true, cost: null, at: 2 });
const snapOf = (blocks: ConvBlock[]): ConvSnapshot => ({ facts, title: 'Notes', gates: [], blocks });
function liveSource(first: ConvBlock[]) {
  let s = snapOf(first);
  const subs = new Set<() => void>();
  const src: ConversationSource = { kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, subscribe: (f) => { subs.add(f); return () => { subs.delete(f); }; }, watch: () => {}, can: (a: Action) => can(a, s.facts) };
  return { src, set: (blocks: ConvBlock[], more: Partial<ConvSnapshot> = {}, f: Partial<CapFacts> = {}) => act(() => { s = { ...snapOf(blocks), ...more, facts: { ...facts, ...f } }; for (const f of [...subs]) f(); }) };
}
/** Gives the log a layout: a window of 400 px over `height` px of content. */
function sized(log: HTMLElement, start: number) {
  let height = start, top = 0;
  Object.defineProperty(log, 'scrollHeight', { configurable: true, get: () => height });
  Object.defineProperty(log, 'clientHeight', { configurable: true, get: () => 400 });
  Object.defineProperty(log, 'scrollTop', { configurable: true, get: () => top, set: (v: number) => { top = Math.max(0, Math.min(v, height - 400)); } });
  return { grow: (by: number) => { height += by; } };
}
const scrolled = (log: HTMLElement) => act(() => { log.dispatchEvent(new Event('scroll')); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('one element for one thing said', () => {
  it('the saved copy of a finished turn is drawn in the live turn\'s elements', () => {
    const live = liveSource([user('uu1', 'Hello'), reply('r0:0', 'Hi there')]);
    const { container } = render(<SessionView source={live.src} size="l" />);
    const before = [...container.querySelectorAll('[data-turn], [data-k]')];
    live.set([{ k: 'line', key: 'ask.savedHistory', text: 'Saved', heading: true } as ConvBlock, user('saved-u1', 'Hello'), reply('saved-r1', 'Hi there')]);
    for (const el of before) expect(el.isConnected).toBe(true);
    expect(container.querySelector('[data-unseen]')).not.toBeNull();
  });
});

describe('words before a step', () => {
  it('stay in the element they were written in while the step runs', () => {
    const live = liveSource([user('uu1', 'Hello'), reply('r0:0', 'I will look first.')]);
    const { container } = render(<SessionView source={live.src} size="l" />);
    const said = [...container.querySelectorAll('[data-k="reply"]')].at(-1)!;
    const steps = { k: 'steps', key: 's0', label: 'Read', count: '1 step', state: 'running', rows: [
      { id: 's0:n1', state: 'ok', kind: 'note', verb: 'Note', summary: 'I will look first.' },
      { id: 't1', state: 'running', verb: 'Read', summary: 'notes.txt' },
    ] } as unknown as ConvBlock;
    live.set([user('uu1', 'Hello'), steps], { activity: { phase: 'working' } }, { turn: true, state: 'running' });
    expect(said.isConnected).toBe(true);
    expect(said).toHaveTextContent('I will look first.');
    live.set([user('uu1', 'Hello'), { ...steps, state: 'ok' } as ConvBlock, reply('r0:1', 'Here it is.')]);
    expect(container.querySelector('[data-note]')).toBeNull();
  });
});

describe('the log', () => {
  it('a move up of a few pixels holds it; back at the end it follows again; the person\'s own message takes it there', () => {
    const live = liveSource([user('u1', 'One'), reply('r1', 'First')]);
    render(<SessionView source={live.src} size="l" />);
    const log = screen.getByRole('log');
    const at = sized(log, 1000);
    live.set([user('u1', 'One'), reply('r1', 'First words')]);
    log.scrollTop = 600; scrolled(log);
    log.scrollTop = 590; scrolled(log);
    at.grow(100);
    live.set([user('u1', 'One'), reply('r1', 'First words and more')]);
    expect(log.scrollTop).toBe(590);
    log.scrollTop = 700; scrolled(log);
    at.grow(100);
    live.set([user('u1', 'One'), reply('r1', 'First words and more still')]);
    expect(log.scrollTop).toBe(800);
    log.scrollTop = 100; scrolled(log);
    live.set([user('u1', 'One'), reply('r1', 'First words and more still'), user('uu2', 'Two', { sending: true, note: { text: 'Sending…' } })]);
    expect(log.scrollTop).toBe(800);
  });
  it('a hand that moves nothing does not hold it', () => {
    const live = liveSource([user('u1', 'One'), reply('r1', 'First')]);
    render(<SessionView source={live.src} size="l" />);
    const log = screen.getByRole('log');
    const at = sized(log, 1000);
    live.set([user('u1', 'One'), reply('r1', 'First words')]);
    log.scrollTop = 600; scrolled(log);
    vi.useFakeTimers();
    act(() => { log.dispatchEvent(new WheelEvent('wheel', { deltaY: -4 })); });
    // (What is written goes on in that moment.)
    at.grow(100);
    live.set([user('u1', 'One'), reply('r1', 'First words and more')]);
    act(() => { vi.advanceTimersByTime(200); });
    vi.useRealTimers();
    expect(log.scrollTop).toBe(700);
  });
  it('a chat left further up opens there once its record is there, also when an older copy is drawn first', () => {
    const place = vi.spyOn(places, 'toChatPlace').mockReturnValueOnce(null).mockImplementation((_, el) => { el.scrollTop = 100; return { news: false }; });
    vi.spyOn(places, 'keepsChatPlace').mockReturnValue(true);
    const live = liveSource([]);
    render(<SessionView source={live.src} size="l" />);
    const log = screen.getByRole('log');
    sized(log, 1000);
    live.set([user('u1', 'One')], { saved: { at: 1 } });
    live.set([user('u1', 'One'), reply('r1', 'First')]);
    expect(log.scrollTop).toBe(100);
    live.set([user('u1', 'One'), reply('r1', 'First'), user('u2', 'Two')]);
    expect(place).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
  it('another chat in the same view opens at its own place, and a press on the empty log before chooses none', () => {
    const place = vi.spyOn(places, 'toChatPlace').mockImplementation((chat, el) => { el.scrollTop = chat.includes('s2') ? 150 : 100; return { news: false }; });
    vi.spyOn(places, 'keepsChatPlace').mockReturnValue(true);
    const one = liveSource([]), two = liveSource([user('u9', 'Nine')]);
    const { rerender } = render(<SessionView source={one.src} size="l" />);
    const log = screen.getByRole('log');
    sized(log, 1000);
    act(() => { log.dispatchEvent(new Event('pointerdown')); });
    one.set([user('u1', 'One')]);
    expect(log.scrollTop).toBe(100);
    act(() => { log.dispatchEvent(new Event('pointerdown')); });
    rerender(<SessionView source={{ ...two.src, ref: { computer: 'atlas.1234', realm: 'global', sid: 's2' } }} size="l" />);
    expect(log.scrollTop).toBe(150);
    expect(place).toHaveBeenCalledTimes(2);
    vi.restoreAllMocks();
  });
  it('the wheel turned up holds it before it has moved', () => {
    const live = liveSource([user('u1', 'One'), reply('r1', 'First')]);
    render(<SessionView source={live.src} size="l" />);
    const log = screen.getByRole('log');
    const at = sized(log, 1000);
    live.set([user('u1', 'One'), reply('r1', 'First words')]);
    log.scrollTop = 600; scrolled(log);
    act(() => { log.dispatchEvent(new WheelEvent('wheel', { deltaY: -4 })); });
    at.grow(40);
    live.set([user('u1', 'One'), reply('r1', 'First words and more')]);
    expect(log.scrollTop).toBe(600);
  });
});

describe('what is over soon', () => {
  it('"Sending…" is said only once it lasts', () => {
    vi.useFakeTimers();
    const live = liveSource([user('uu1', 'Hello', { sending: true, note: { text: 'Sending…' } })]);
    render(<SessionView source={live.src} size="l" />);
    expect(screen.queryByText('Sending…')).toBeNull();
    act(() => { vi.advanceTimersByTime(LATE_MS + 1); });
    expect(screen.getByText('Sending…')).toBeInTheDocument();
  });
});

// Vitest: a waiting approval that is taller than the transcript's visible part (a phone). The transcript stands at the card's start,
// not at its end, so the command is read before "Allow once": as the chat opens, as the card arrives, and by Show. A reader who
// moved down to the buttons, or up the transcript, is left there. A card that fits is followed at the end as before. The sizes are
// given here (jsdom draws none); in a browser: pages/bots/approve.phone.spec.ts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { can, type Action, type CapFacts } from './capability';
import type { ActiveSource, ConvSnapshot, GateEntry } from './source';
import { SessionView } from './SessionView';

const facts: CapFacts = {
  mode: 'active', backend: 'native', reach: 'ok', state: 'running', daemonPaused: false, approval: 'default', firstTurnStarted: true,
  turn: true, gate: 'confirm', gateBlocked: false, decisionPending: false, queued: false, children: false, shells: false, unsettledSends: 0,
  prereq: { journal: true, recovery: true, attachment: true, approver: 'notNeeded' },
};
const gateOf = (key: string): GateEntry => ({
  key, ref: { id: key, generation: 3 }, gate: { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'git push' } }, helper: false, addressing: false, held: null, decision: null,
} as GateEntry);

const ROOM = 300;
/** The words above the card, and the card itself, as tall as these say. */
let above = 500;
let cardTall = 600;
const ros: { cb: () => void }[] = [];
class FakeRO { constructor(cb: () => void) { ros.push({ cb }); } observe() {} unobserve() {} disconnect() {} }
const resized = () => act(() => { ros.forEach((r) => r.cb()); });

const isLog = (el: Element) => el.getAttribute('role') === 'log';
const cardIn = (log: Element) => log.querySelector('[data-gate-wrap]');
const tops = new WeakMap<Element, number>();

beforeEach(() => {
  above = 500;
  cardTall = 600;
  ros.length = 0;
  vi.stubGlobal('ResizeObserver', FakeRO);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return isLog(this) ? ROOM : 0; });
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) { return isLog(this) ? above + (cardIn(this) ? cardTall : 0) : 0; });
  const max = (el: Element) => Math.max(0, el.scrollHeight - el.clientHeight);
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(function (this: Element) { return Math.min(tops.get(this) ?? 0, max(this)); });
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation(function (this: Element, v: number) { tops.set(this, Math.min(Math.max(0, v), max(this))); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (isLog(this)) return new DOMRect(0, 0, 358, ROOM);
    const log = this.closest('[role="log"]');
    if (log && this.hasAttribute('data-gate-wrap')) return new DOMRect(0, above - log.scrollTop, 358, cardTall);
    return new DOMRect(0, 0, 0, 0);
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function open(gates: GateEntry[]) {
  let s: ConvSnapshot = { facts, title: 'Deploy', gates, blocks: [{ k: 'user', key: 'u1', text: 'Deploy it', at: 1 }] } as ConvSnapshot;
  const subs = new Set<() => void>();
  const src = {
    kind: 'session', ref: { computer: 'atlas.1234', realm: 'global', sid: 's1' }, snapshot: () => s, watch: () => {}, can: (a: Action) => can(a, s.facts),
    subscribe: (fn: () => void) => { subs.add(fn); return () => subs.delete(fn); },
    send: vi.fn(), stop: vi.fn(), answer: vi.fn(), check: vi.fn(), dismissDecision: vi.fn(), canDismiss: vi.fn((): number | false => 3), decide: vi.fn(async () => ({ k: 'done' as const })),
  } as unknown as ActiveSource;
  render(<SessionView source={src} size="l" typing />);
  const set = (o: Partial<ConvSnapshot>) => act(() => { s = { ...s, ...o }; subs.forEach((f) => f()); });
  return { log: screen.getByRole('log'), set, say: () => set({ blocks: [...s.blocks, { k: 'line', key: `n${s.blocks.length}`, text: 'x', tone: 'muted' }] as ConvSnapshot['blocks'] }) };
}
const start = () => above - 8;
const end = () => above + cardTall - ROOM;
const bar = () => document.querySelector('[data-needs-bar]');
const jump = () => screen.queryByRole('button', { name: 'Jump to newest' });

describe('a waiting card taller than the transcript', () => {
  it('the chat opens at the card\'s start, and nothing says that something is out of sight', () => {
    const { log } = open([gateOf('g1')]);
    resized();
    expect(log.scrollTop).toBe(start());
    expect(bar()).toBeNull();
    expect(jump()).toBeNull();
  });
  it('one that arrives while the reader is at the end is shown from its start', () => {
    const { log, set } = open([]);
    expect(log.scrollTop).toBe(above - ROOM);
    set({ gates: [gateOf('g1')] });
    expect(log.scrollTop).toBe(start());
  });
  it('one that arrives while the reader is up the transcript moves nothing; Show brings its start', () => {
    const { log, set } = open([]);
    log.scrollTop = 20;
    fireEvent.scroll(log);
    set({ gates: [gateOf('g1')] });
    expect(log.scrollTop).toBe(20);
    expect(bar()).not.toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Show' }));
    expect(log.scrollTop).toBe(start());
    expect(bar()).toBeNull();
    expect(document.activeElement?.tagName, 'the card takes the keyboard, no button of it').not.toBe('BUTTON');
  });
  it('what draws above it later moves it along while the reader stands at its start', () => {
    const { log } = open([gateOf('g1')]);
    above = 700;
    resized();
    expect(log.scrollTop).toBe(692);
  });
  it('a reader who moved down to the buttons is left there, whatever else changes', () => {
    const { log, say } = open([gateOf('g1')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    resized();
    say();
    expect(log.scrollTop).toBe(end());
    log.scrollTop = start() + 120;
    fireEvent.scroll(log);
    resized();
    say();
    expect(log.scrollTop).toBe(start() + 120);
    expect(jump()).toBeNull();
  });
  it('once it is decided the transcript follows its end again', () => {
    const { log, set } = open([gateOf('g1')]);
    set({ gates: [] });
    expect(log.scrollTop).toBe(above - ROOM);
    above = 900;
    resized();
    expect(log.scrollTop).toBe(900 - ROOM);
  });
  it('another card in its place is shown from its own start', () => {
    const { log, set } = open([gateOf('g1')]);
    log.scrollTop = end();
    fireEvent.scroll(log);
    set({ gates: [gateOf('g2')] });
    expect(log.scrollTop).toBe(start());
  });
});

describe('a waiting card that fits', () => {
  it('is shown whole at the transcript\'s end, as before', () => {
    cardTall = 200;
    const { log } = open([gateOf('g1')]);
    resized();
    expect(log.scrollTop).toBe(end());
    expect(bar()).toBeNull();
  });
});

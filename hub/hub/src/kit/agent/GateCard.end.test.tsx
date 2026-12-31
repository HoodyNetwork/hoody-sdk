// Vitest: a long command on a question that stands on the message box (GateDock). The dock scrolls by itself and keeps the answers in
// sight, so the end of the opened command could stay hidden while a second press allowed it. The first press on Allow once brings the
// end into view, and only a press with the end in view allows (gateEnd.ts). In a log, without the dock, the keyboard could do the same.
// A small layout is given here (jsdom has none): the text is 20 px a line, the dock or the log 300 px high, the answers 50 px and in the
// dock stuck to its lower edge.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GateCard, type CardProps, type GateView } from './GateCard';
import { GateDock } from './GateDock';
import strings from './Conversation.strings.en.json';

const LINE = 20, HEAD = 60, SAID = 24, ROW = 50;
const command = (n: number) => Array.from({ length: n }, (_, i) => `mkdir part-${i + 1}`).join('\n');
const gate = (n: number): GateView => ({ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: command(n) } });
const props = (n: number, o: Partial<CardProps> = {}): CardProps => ({ gate: gate(n), pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const allow = () => screen.getByRole('button', { name: new RegExp(`^${strings['agent.allowOnce']}`) });
const BOX = '[data-gate-dock], [data-log]';
const dock = () => document.querySelector<HTMLElement>(BOX)!;

let now = 10_000, height = 300, top = 0;
const lines = () => (document.querySelector('[data-folded]') ? 3 : document.querySelector('pre')!.textContent.split('\n').length);
/** The card's last line over the answers ends here, counted from the start of what the dock holds. */
const end = () => HEAD + lines() * LINE + (screen.queryByText(strings['agent.openedAll']) ? SAID : 0);
const whole = () => end() + ROW;
const box = (y: number, h: number) => new DOMRect(0, y, 358, h);
/** Whether the end of the text stands over the answers. */
const inView = () => end() - top <= Math.min(height, whole()) - ROW + 2;

beforeEach(() => {
  // Long after the answer of the case before: a card that takes the place of an answered one waits (useNextCard).
  now += 60_000; height = 300; top = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(358);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    return this.matches(BOX) ? whole() : LINE * (this.textContent ?? '').split('\n').length;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.matches(BOX) ? Math.min(height, whole()) : 0; });
  vi.spyOn(Element.prototype, 'scrollTop', 'get').mockImplementation(() => top);
  vi.spyOn(Element.prototype, 'scrollTop', 'set').mockImplementation((v: number) => { top = Math.max(0, Math.min(v, whole() - Math.min(height, whole()))); });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const seen = Math.min(height, whole());
    if (this.matches(BOX)) return box(0, seen);
    if (this.matches('[data-gate-row]')) return box(this.closest('[data-gate-dock]') ? Math.min(end() - top, seen - ROW) : end() - top, ROW);
    if (this.nextElementSibling?.matches('[data-gate-row]')) return box(end() - top - SAID, SAID);
    if (this.matches('[data-ask-gate]') || this.querySelector(':scope > [data-gate-row]')) return box(-top, whole());
    return box(0, 0);
  });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => new Proxy(real(el, pseudo), { get: (t, k) => {
    if (k === 'lineHeight') return `${LINE}px`;
    const v: unknown = Reflect.get(t, k, t);
    return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
  } }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const draw = (n: number) => {
  const onDecide = vi.fn();
  render(<GateDock narrow><GateCard {...props(n, { onDecide })} /></GateDock>);
  return onDecide;
};
const presses = [
  ['a press', () => fireEvent.click(allow())],
  ['Y', () => fireEvent.keyDown(allow(), { key: 'y' })],
] as const;

describe.each(presses)('a long command in the dock, answered with %s', (_, press) => {
  it('the first shows the end of the command and what to do next, the second allows', () => {
    const onDecide = draw(40);
    press();
    expect(top).toBeGreaterThan(0);
    expect(inView()).toBe(true);
    expect(screen.getByText(strings['agent.openedAll'])).toBeTruthy();
    now += 700;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
  it('scrolled away from the end, a press goes back there and allows nothing; the next one allows', () => {
    const onDecide = draw(40);
    press();
    now += 700;
    act(() => { dock().scrollTop = 0; });
    press();
    expect(onDecide).not.toHaveBeenCalled();
    expect(inView()).toBe(true);
    now += 200;
    press();
    expect(onDecide, 'one that was already on its way').not.toHaveBeenCalled();
    now += 500;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
  it('opened by its own Show all, the end comes into view before a press allows', () => {
    const onDecide = draw(40);
    fireEvent.click(screen.getByRole('button', { name: strings['agent.showAllLines'].replace('{{n}}', '40') }));
    press();
    expect(onDecide).not.toHaveBeenCalled();
    expect(inView()).toBe(true);
    expect(screen.getByText(strings['agent.openedAll'])).toBeTruthy();
    now += 700;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
  it('a short command is allowed by the first press; in a dock too low for it the first press shows its end', () => {
    const onDecide = draw(2);
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
    cleanup();
    now += 60_000; height = 90; top = 0;
    const low = draw(2);
    press();
    expect(low).not.toHaveBeenCalled();
    expect(inView()).toBe(true);
    now += 700;
    press();
    expect(low.mock.calls).toEqual([['once']]);
  });
  it('in a log, where the answers move down with the text, the first press brings them and the end into view', () => {
    const onDecide = vi.fn();
    render(<div data-log="" style={{ overflowY: 'auto' }}><GateCard {...props(40, { onDecide })} /></div>);
    press();
    expect(end() + ROW - top).toBeLessThanOrEqual(height);
    expect(inView()).toBe(true);
    now += 700;
    act(() => { dock().scrollTop = 0; });
    press();
    expect(onDecide).not.toHaveBeenCalled();
    now += 700;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
  it('a dock lower than its answers holds nobody up: at the end of its scroll the second press allows', () => {
    height = 40;
    const onDecide = draw(40);
    press();
    expect(top).toBe(whole() - height);
    now += 700;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
});

// Vitest: an approval card on a narrow conversation (a phone). A long command shows its first lines and "Show all (24 lines)"
// before the buttons (LineFold.tsx: eight, fewer on a low screen); a card that is not narrow, a short command and a text shown as written with its tick stay
// whole. While it is folded, Allow once says how many lines are left and its first press opens them (folds.ts; in the terminal:
// GateCard.fold.term.test.tsx). The buttons come in this order: Allow once, Deny, and after them what allows more than this call.
// The sizes are given here (jsdom draws none); in a browser: pages/bots/approve.phone.spec.ts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GateAllowAll } from './gateAllowAll';
import { GateCard, type CardProps, type GateView } from './GateCard';
import modeStrings from './ApprovalMode.strings.en.json';
import strings from './Conversation.strings.en.json';

const LINE = 20;
const command = (n: number) => Array.from({ length: n }, (_, i) => `mkdir part-${i + 1}`).join('\n');
const gate = (n: number): GateView => ({ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: command(n) }, offerSession: true });
const props = (o: Partial<CardProps>): CardProps => ({
  gate: gate(24), pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o,
});
const more = (n: number) => strings['agent.showAllLines'].replace('{{n}}', String(n));
const names = () => screen.getAllByRole('button').map((b) => b.textContent);

let width = 358;
beforeEach(() => {
  width = 358;
  // Every element is `width` wide; a text block is as tall as its lines.
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) { return LINE * (this.textContent ?? '').split('\n').length; });
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
    const cs = real(el, pseudo);
    return new Proxy(cs, { get: (t, k) => {
      if (k === 'lineHeight') return `${LINE}px`;
      const v: unknown = Reflect.get(t, k, t);
      return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
    } });
  });
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('a long command on a narrow card', () => {
  it('shows its first lines and Show all before Allow once, with the whole text still in the page', () => {
    const { container } = render(<GateCard {...props({})} />);
    expect(container.querySelector('[data-folded] pre')?.textContent).toBe(command(24));
    const all = names();
    expect(all.indexOf(more(24))).toBeGreaterThanOrEqual(0);
    expect(all.indexOf(more(24))).toBeLessThan(all.indexOf(strings['agent.allowOnce']));
    const button = screen.getByRole('button', { name: more(24) });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(button);
    expect(container.querySelector('[data-folded]')).toBeNull();
    const less = screen.getByRole('button', { name: strings['agent.showLess'] });
    expect(less.getAttribute('aria-expanded')).toBe('true');
    fireEvent.click(less);
    expect(container.querySelector('[data-folded]')).not.toBeNull();
  });
  it('a new command starts folded, also after the one before it was opened', () => {
    const { container, rerender } = render(<GateCard {...props({})} />);
    fireEvent.click(screen.getByRole('button', { name: more(24) }));
    rerender(<GateCard {...props({ gate: gate(30) })} />);
    expect(container.querySelector('[data-folded]')).not.toBeNull();
    expect(screen.getByRole('button', { name: more(30) })).toBeTruthy();
  });
  it('nine lines are shown whole: a fold never hides a single line', () => {
    const { container } = render(<GateCard {...props({ gate: gate(9) })} />);
    expect(container.querySelector('[data-folded]')).toBeNull();
    expect(screen.queryByRole('button', { name: more(9) })).toBeNull();
  });
  it('a low screen shows fewer lines, never fewer than three, and folds a shorter command too; a phone that is turned is measured again', () => {
    let height = 640;
    vi.spyOn(document.documentElement, 'clientHeight', 'get').mockImplementation(() => height);
    const { container } = render(<GateCard {...props({ gate: gate(7) })} />);
    const fold = () => container.querySelector<HTMLElement>('[data-folded]')?.style.getPropertyValue('--fold-lines');
    expect(fold()).toBe('5');
    height = 300;
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(fold()).toBe('3');
    height = 1000;
    act(() => { window.dispatchEvent(new Event('resize')); });
    expect(fold()).toBeUndefined();
  });
  it('a card that is not narrow stays as it was', () => {
    width = 720;
    const { container } = render(<GateCard {...props({})} />);
    expect(container.querySelector('[data-folded]')).toBeNull();
    expect(screen.queryByRole('button', { name: more(24) })).toBeNull();
  });
  it('a text shown as written, which has its own tick, is never folded', () => {
    const { container } = render(<GateCard {...props({ gate: { ...gate(1), params: { command: `${command(24)}\necho \u202Eevil` } } })} />);
    expect(screen.getByRole('checkbox', { name: strings['agent.asWrittenSeen'] })).toBeTruthy();
    expect(container.querySelector('[data-folded]')).toBeNull();
  });
});

describe('a folded command is opened before it can be allowed', () => {
  const left = (n: number) => strings['agent.linesLeft'].replace('{{n}}', String(n));
  const button = (key: 'agent.allowOnce' | 'agent.allowSession' | 'agent.deny') => screen.getByRole('button', { name: new RegExp(`^${strings[key]}`) });
  let now = 10_000;
  beforeEach(() => { now = 10_000; vi.spyOn(performance, 'now').mockImplementation(() => now); });

  it('says how many lines are left right before Allow once; no such line on a card that folds nothing', () => {
    const { rerender } = render(<GateCard {...props({})} />);
    const line = screen.getByText(left(16));
    expect(line.compareDocumentPosition(button('agent.allowOnce')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.nextElementSibling?.contains(button('agent.allowOnce')), 'nothing between the two').toBe(true);
    rerender(<GateCard {...props({ gate: gate(9) })} />);
    expect(screen.queryByText(/more lines/)).toBeNull();
  });
  for (const [what, press] of [
    ['a press', () => fireEvent.click(button('agent.allowOnce'))],
    ['Y', () => fireEvent.keyDown(button('agent.allowOnce'), { key: 'y' })],
  ] as const) it(`the first (${what}) shows the whole command and allows nothing, the next one allows`, () => {
    const onDecide = vi.fn();
    const { container } = render(<GateCard {...props({ onDecide })} />);
    button('agent.allowOnce').focus();
    press();
    expect(onDecide).not.toHaveBeenCalled();
    expect(container.querySelector('[data-folded]')).toBeNull();
    expect(screen.queryByText(left(16))).toBeNull();
    expect(screen.getByText(strings['agent.openedAll']).getAttribute('role')).toBe('status');
    expect(document.activeElement, 'the keyboard stays where it was').toBe(button('agent.allowOnce'));
    // One that was already on its way, as the second half of a double press.
    now += 200;
    press();
    expect(onDecide).not.toHaveBeenCalled();
    now += 400;
    press();
    expect(onDecide.mock.calls).toEqual([['once']]);
  });
  it.each([358, 900])('the input of any other tool counts the same, on a card %i px wide; the text of a file does not', (wide) => {
    width = wide;
    const onDecide = vi.fn();
    const input = Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`field_${i + 1}`, `value ${i + 1}`]));
    const { container, rerender } = render(<GateCard {...props({ onDecide, gate: { kind: 'confirm', risk: '', tool: 'send_report', params: input } })} />);
    // 26 lines of JSON, 12 of them shown: said by the block's own row and again right above Allow once.
    const said = screen.getAllByText(left(14));
    expect(said).toHaveLength(2);
    expect(said[1]!.nextElementSibling?.contains(button('agent.allowOnce'))).toBe(true);
    expect(container.textContent).not.toContain('value 24');
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide).not.toHaveBeenCalled();
    expect(container.textContent).toContain('value 24');
    now += 1000;
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide.mock.calls).toEqual([['once']]);
    rerender(<GateCard {...props({ onDecide, gate: { kind: 'confirm', risk: '', tool: 'write_file', params: { path: 'notes.txt', content: command(24) } } })} />);
    expect(container.textContent).not.toContain('part-24');
    now += 1000;
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide.mock.calls).toHaveLength(2);
  });
  it('Allow for this session and Allow everything open it first too; Deny answers at once', () => {
    const onDecide = vi.fn(), all = vi.fn();
    render(<GateAllowAll.Provider value={all}><GateCard {...props({ onDecide })} /></GateAllowAll.Provider>);
    fireEvent.click(screen.getByRole('button', { name: modeStrings['am.card.all'] }));
    expect(all).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: strings['agent.showLess'] }));
    now += 1000;
    fireEvent.click(button('agent.allowSession'));
    expect(onDecide).not.toHaveBeenCalled();
    now += 1000;
    fireEvent.click(button('agent.allowSession'));
    expect(onDecide.mock.calls).toEqual([['session']]);
    cleanup();
    render(<GateCard {...props({ onDecide })} />);
    fireEvent.click(button('agent.deny'));
    expect(onDecide.mock.calls[1]?.[0]).toBe('deny');
  });
  it('opened by its own Show all, or never folded, the first press allows; a new command asks for it again', () => {
    const onDecide = vi.fn();
    const { rerender } = render(<GateCard {...props({ onDecide })} />);
    fireEvent.click(screen.getByRole('button', { name: more(24) }));
    expect(screen.queryByText(strings['agent.openedAll'])).toBeNull();
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide).toHaveBeenCalledTimes(1);
    rerender(<GateCard {...props({ gate: gate(30), onDecide })} />);
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(screen.getByText(strings['agent.openedAll'])).toBeTruthy();
    cleanup();
    width = 720;
    render(<GateCard {...props({ onDecide })} />);
    fireEvent.click(button('agent.allowOnce'));
    expect(onDecide).toHaveBeenCalledTimes(2);
  });
  it('while Allow waits because the command is not read whole, no number stands at it', () => {
    render(<GateCard {...props({ part: { text: 'Reading the whole command' } })} />);
    expect(screen.queryByText(/more lines/)).toBeNull();
  });
});

describe('the order of the buttons', () => {
  for (const [what, w] of [['narrow', 358], ['wide', 720]] as const) it(`Allow once, Deny, then Allow for this session, on a ${what} card`, () => {
    width = w;
    render(<GateCard {...props({ gate: gate(2) })} />);
    const all = names();
    const at = [strings['agent.allowOnce'], strings['agent.deny'], strings['agent.allowSession']].map((n) => all.findIndex((x) => x?.startsWith(n)));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
  });
  it('the card never puts the keyboard on Allow once by itself', () => {
    render(<GateCard {...props({})} />);
    act(() => {});
    expect(document.activeElement).not.toBe(screen.getByRole('button', { name: new RegExp(`^${strings['agent.allowOnce']}`) }));
  });
});

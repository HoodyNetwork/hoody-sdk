// useStandingPress on the approval card: a pointer press on a choice that allows counts only on a button that has stood where it is
// for a moment; Deny and the keyboard always count. The test's document has no layout, so the places are given here (without
// one the guard judges nothing). In a browser: pages/bots/activity.line.spec.ts.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './Conversation.strings.en.json';
import modes from './ApprovalMode.strings.en.json';
import { GateAllowAll, GateCard, type CardProps } from './GateCard';
import { GATE_ARM } from './gateArm';
import { openMore } from './slim/openMore.testing';
import { forgetCards } from './useLatePress';
import { STANDING } from './useStandingPress';

let now = 0;
let top = 0;
beforeEach(() => {
  now = 10_000;
  top = 300;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => new DOMRect(20, top, 200, 44));
  // The test before left its card on this same page: here a first one is drawn, which follows none (useNextCard).
  forgetCards();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const props = (o: Partial<CardProps> = {}): CardProps => ({
  gate: { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'make' }, offerSession: true }, pending: false, unknown: false, typing: true,
  onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o,
});
const button = (name: string) => screen.getByRole('button', { name: new RegExp(`^${name}`) });
const allow = () => button(strings['agent.allowOnce']);
const nextFrame = () => new Promise<void>((done) => { requestAnimationFrame(() => done()); });

describe('useStandingPress', () => {
  it('a card just drawn: a press on Allow once or Allow for this session does nothing and does not look pressed; a moment later it counts', async () => {
    const p = props();
    render(<GateCard {...p} />);
    openMore();
    await nextFrame();
    now += STANDING.ms - 1;
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 0 });
    expect(allow()).not.toHaveAttribute('data-pressed');
    await userEvent.click(allow());
    await userEvent.click(button(strings['agent.allowSession']));
    expect(p.onDecide).not.toHaveBeenCalled();
    expect(allow()).toBeEnabled();
    now += 1;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledTimes(1);
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a page that hangs before it draws the card: the moment starts at the drawing', async () => {
    const p = props();
    const frames: FrameRequestCallback[] = [];
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => frames.push(f));
    const { rerender } = render(<GateCard {...p} />);
    now += 5_000;
    rerender(<GateCard {...p} />);
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 0 });
    fireEvent.click(allow());
    expect(p.onDecide, 'not drawn yet').not.toHaveBeenCalled();
    // That press was no drawing either: the moment has not started with it.
    now += 5_000;
    for (const f of frames) f(now);
    now += STANDING.ms - 1;
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 0 });
    fireEvent.click(allow());
    expect(p.onDecide, 'just drawn').not.toHaveBeenCalled();
    raf.mockRestore();
    now += 1;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('many moves before one drawing are read once, in that drawing', () => {
    let asked = 0;
    const frames = new Map<number, FrameRequestCallback>();
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((f) => { frames.set(++asked, f); return asked; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => { frames.delete(id); });
    render(<GateCard {...props()} />);
    for (const f of [...frames.values()]) f(now);
    frames.clear();
    // The places of the buttons that allow something, which is all this guard reads.
    let read = 0;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute('data-allows')) read += 1;
      return new DOMRect(20, top, 200, 44);
    });
    const buttons = document.querySelectorAll('[data-allows]').length;
    expect(buttons).toBeGreaterThan(0);
    for (let i = 0; i < 5; i++) fireEvent(document.body, new Event('scroll', { bubbles: true }));
    expect(frames.size).toBe(1);
    expect(read, 'before the drawing').toBe(0);
    for (const f of [...frames.values()]) f(now);
    expect(read, 'in the drawing').toBe(buttons);
  });

  it('the moment is no shorter than the one in which the host takes no answer', () => {
    expect(STANDING.ms).toBeGreaterThanOrEqual(GATE_ARM.ms);
  });

  it('a choice that becomes ready keeps its waiting look until a press on it counts', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const looks = () => ['agent.allowOnce', 'agent.allowSession'].map((k) => button(strings[k as 'agent.allowOnce']).hasAttribute('data-standing'));
      const loading = { text: 'Loading the whole command' };
      const { rerender } = render(<GateCard {...props({ part: loading })} />);
      openMore();
      await nextFrame();
      now += 5_000;
      expect(allow()).toBeDisabled();
      // The whole call is read: the choices open.
      rerender(<GateCard {...props()} />);
      expect(allow()).toBeEnabled();
      expect(looks()).toEqual([true, true]);
      expect(button(strings['agent.deny'])).not.toHaveAttribute('data-standing');
      await nextFrame();
      now += STANDING.ms - 1;
      act(() => { vi.advanceTimersByTime(STANDING.ms - 1); });
      expect(looks()).toEqual([true, true]);
      now += 1;
      act(() => { vi.advanceTimersByTime(1); });
      expect(looks()).toEqual([false, false]);
      // Not ready again: the button's own look, nothing left of this one.
      rerender(<GateCard {...props()} />);
      await nextFrame();
      expect(looks()).toEqual([false, false]);
      rerender(<GateCard {...props({ part: loading })} />);
      expect(looks()).toEqual([false, false]);
    } finally { vi.useRealTimers(); }
  });

  it('a press that does not count is said, once it has ended; the press that counts takes the words away', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await nextFrame();
    const words = () => screen.queryByText(strings['agent.pressEarly']);
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 0 });
    expect(words(), 'nothing moves under a finger that is down').toBeNull();
    fireEvent.click(allow());
    expect(words()).toHaveAttribute('role', 'status');
    // Above the buttons: under them it would lift the card of a phone, and the next tap at the same place would hit Deny.
    expect(words()!.compareDocumentPosition(allow()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(p.onDecide).not.toHaveBeenCalled();
    now += STANDING.ms;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
    expect(words()).toBeNull();
  });

  it('Allow everything waits the same', async () => {
    const all = vi.fn();
    render(<GateAllowAll.Provider value={all}><GateCard {...props()} /></GateAllowAll.Provider>);
    openMore();
    await nextFrame();
    await userEvent.click(button(modes['am.card.all']));
    expect(all).not.toHaveBeenCalled();
    now += STANDING.ms;
    await userEvent.click(button(modes['am.card.all']));
    expect(all).toHaveBeenCalledTimes(1);
  });

  it('Deny counts at once', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await userEvent.click(button(strings['agent.deny']));
    expect(p.onDecide).toHaveBeenCalledWith('deny', undefined);
  });

  it.each(['{Enter}', ' ', 'y'])('the key %j counts at once', async (key) => {
    const p = props();
    render(<GateCard {...p} />);
    allow().focus();
    await userEvent.keyboard(key);
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a button that moved takes no press until it has stood again; a few px are no move', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await nextFrame();
    now += 5_000;
    top += STANDING.px + 1;
    await userEvent.click(allow());
    expect(p.onDecide).not.toHaveBeenCalled();
    now += STANDING.ms;
    top -= STANDING.px;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it.each(['scroll', 'animationend', 'transitionend', 'pointerup'])('a move heard by %s counts from then, not from the press', async (kind) => {
    const p = props();
    render(<GateCard {...p} />);
    await nextFrame();
    now += 5_000;
    top += 60;
    fireEvent(document.body, new Event(kind, { bubbles: true }));
    await nextFrame();
    now += STANDING.ms;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a slide by script around the card (glide.ts), which no event ends: its end is heard, and a press a moment later counts', async () => {
    const p = props();
    const { container } = render(<GateCard {...p} />);
    await nextFrame();
    now += 5_000;
    let end = () => {};
    const slide = { playState: 'running', finished: new Promise<void>((done) => { end = done; }) };
    container.getAnimations = () => [slide as unknown as Animation];
    // Read once on the way.
    top += 60;
    fireEvent(document.body, new Event('scroll', { bubbles: true }));
    await nextFrame();
    top += 60;
    slide.playState = 'finished';
    end();
    await slide.finished;
    await nextFrame();
    now += STANDING.ms - 1;
    await userEvent.click(allow());
    expect(p.onDecide, 'it has not stood yet').not.toHaveBeenCalled();
    now += 1;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a message above the card that leaves it where it was: the press counts at once', async () => {
    const p = props();
    const r = render(<GateCard {...p} />);
    await nextFrame();
    now += 5_000;
    // Drawn 60 px lower, then the thread scrolls to its end before the frame.
    top += 60;
    r.rerender(<GateCard {...p} />);
    top -= 60;
    await nextFrame();
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a page that hung: a touch from before the button had stood is refused, however late it is heard', async () => {
    render(<GateCard {...props()} />);
    await nextFrame();
    const drawn = now;
    now += 5_000;
    const touch = (at: number) => {
      const e = new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'mouse', button: 0, width: 1, height: 1, pressure: 0.5 });
      Object.defineProperty(e, 'timeStamp', { value: at });
      fireEvent(allow(), e);
    };
    touch(drawn + STANDING.ms - 1);
    expect(allow()).not.toHaveAttribute('data-pressed');
    touch(drawn + STANDING.ms);
    expect(allow()).toHaveAttribute('data-pressed');
  });

  it('choices that open again (the browser came back online) take no press until they have stood', async () => {
    const p = props();
    const r = render(<GateCard {...p} unavailable="Offline" />);
    now += 5_000;
    r.rerender(<GateCard {...p} />);
    await userEvent.click(allow());
    expect(p.onDecide).not.toHaveBeenCalled();
    await nextFrame();
    now += STANDING.ms;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a card beside an open list (aria-hidden, still to be pressed) is guarded as ever: one that has just moved allows nothing', async () => {
    const p = props();
    const { container } = render(<GateCard {...p} />);
    await nextFrame();
    const button = allow();
    container.setAttribute('aria-hidden', 'true');
    now += 5_000;
    top += 60;
    await userEvent.click(button);
    expect(p.onDecide).not.toHaveBeenCalled();
    now += STANDING.ms;
    await userEvent.click(button);
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a card under a dialog (inert) stands only from when it is uncovered: a double click that closed the dialog allows nothing', async () => {
    const p = props();
    const { container } = render(<GateCard {...p} />);
    now += 5_000;
    container.setAttribute('inert', '');
    await nextFrame();
    now += 5_000;
    container.removeAttribute('inert');
    // Heard after the change, then drawn.
    await nextFrame();
    await nextFrame();
    now += STANDING.ms - 1;
    await userEvent.click(allow());
    expect(p.onDecide).not.toHaveBeenCalled();
    now += 1;
    await userEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });

  it('a page moved under the finger by its zoom or the keyboard of a phone: no press until it stands again', async () => {
    const glass = Object.assign(new EventTarget(), { offsetLeft: 0, offsetTop: 0, scale: 1 });
    vi.stubGlobal('visualViewport', glass);
    try {
      const p = props();
      render(<GateCard {...p} />);
      await nextFrame();
      now += 5_000;
      glass.offsetTop = 60;
      glass.dispatchEvent(new Event('scroll'));
      await nextFrame();
      now += STANDING.ms - 1;
      await userEvent.click(allow());
      expect(p.onDecide).not.toHaveBeenCalled();
      now += 1;
      await userEvent.click(allow());
      expect(p.onDecide).toHaveBeenCalledTimes(1);
      // Two fingers: larger around the same corner, so only the scale tells that the button is elsewhere on the glass.
      now += 5_000;
      glass.scale = 2;
      glass.dispatchEvent(new Event('resize'));
      await nextFrame();
      now += STANDING.ms - 1;
      await userEvent.click(allow());
      expect(p.onDecide).toHaveBeenCalledTimes(1);
      now += 1;
      await userEvent.click(allow());
      expect(p.onDecide).toHaveBeenCalledTimes(2);
    } finally { vi.unstubAllGlobals(); }
  });

  it('a screen reader\'s press, which has no size, counts at once; the right mouse button holds back nothing after it', () => {
    const p = props();
    render(<GateCard {...p} />);
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 2 });
    fireEvent.pointerUp(allow(), { pointerType: 'mouse', button: 2 });
    fireEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledTimes(1);
    cleanup();
    const q = props();
    render(<GateCard {...q} />);
    fireEvent.pointerDown(allow(), { pointerType: 'mouse', button: 0, width: 0, height: 0 });
    fireEvent.pointerUp(allow(), { pointerType: 'mouse', button: 0, width: 0, height: 0 });
    fireEvent.click(allow());
    expect(q.onDecide).toHaveBeenCalledWith('once');
  });

  it('a refused press that ends elsewhere refuses nothing after it', async () => {
    const p = props();
    render(<GateCard {...p} />);
    fireEvent.pointerDown(allow(), { pointerType: 'touch', button: 0 });
    fireEvent.pointerCancel(allow(), { pointerType: 'touch' });
    // A screen reader's press: a click alone.
    fireEvent.click(allow());
    expect(p.onDecide).toHaveBeenCalledWith('once');
  });
});

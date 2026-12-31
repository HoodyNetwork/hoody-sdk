// useNextCard: a request that takes the place of one just answered takes no answer, by pointer or by key, until its card has stood in
// sight for NEXT.ms; the first request is as quick as ever. The simulated page has no layout and no IntersectionObserver: the test says
// where the cards stand and what is in sight. How it looks is seen in a browser only.
import { act, cleanup, fireEvent, render, screen } from '@app/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GateCard, GatePlace } from './GateCard';

let now = 50_000;
/** By their numbers, each used once: a number that came again would take away another one's frame. */
const frames = new Map<number, () => void>();
let numbers = 0;
let watched: { el: Element; tell: (isIntersecting: boolean) => void }[] = [];
let top = 100;

/** Frames of 16 ms each. */
const pass = (ms: number) => act(() => {
  for (let t = 0; t < ms; t += 16) {
    now += 16;
    for (const [n, f] of [...frames]) if (frames.delete(n)) f();
  }
});
const sight = (v: boolean) => act(() => { for (const w of watched) w.tell(v); });

beforeEach(() => {
  now += 60_000;
  top = 100;
  frames.clear();
  watched = [];
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => { frames.set(++numbers, f); return numbers; });
  vi.stubGlobal('cancelAnimationFrame', (n: number) => { frames.delete(n); });
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private tell: (e: { isIntersecting: boolean }[]) => void) {}
    observe(el: Element) { watched.push({ el, tell: (isIntersecting) => this.tell([{ isIntersecting }]) }); }
    disconnect() { watched = []; }
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top, bottom: top + 200, left: 0, right: 390, width: 390, height: 200, x: 0, y: top, toJSON: () => '' }));
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

const said: string[] = [];
/** `built`: the same request's card, built anew. `opening`: it stands for a request that cannot be answered yet. */
const page = (id: string | null, { built = 0, opening = false } = {}) => (
  <div data-hub-page="bots">
    <button type="button">beside</button>
    {id && <GateCard key={`${id}${built}${opening}`} {...(opening ? { unavailable: 'Opening' } : { request: id })} gate={{ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: `run ${id}` } }} pending={false} unknown={false} typing
      onDecide={(c) => { said.push(`${id} ${c}`); }} onAnswer={() => {}} onCheck={() => {}} />}
  </div>
);
const button = (name: RegExp) => screen.getByRole('button', { name });
const press = (name: RegExp) => { const b = button(name); fireEvent.pointerDown(b, { button: 0, width: 1, height: 1 }); fireEvent.mouseDown(b); fireEvent.pointerUp(b); fireEvent.mouseUp(b); fireEvent.click(b, { detail: 1 }); };
const card = () => document.querySelector('[data-ask-gate]')!;

/** The first card stood for a while and went; the next one is there. */
function second() {
  const v = render(page('a'));
  pass(1000);
  v.rerender(page('b'));
  return v;
}

describe('a request that takes the place of another', () => {
  beforeEach(() => { said.length = 0; });

  it('leaves the first request as quick as ever', () => {
    render(page('a'));
    expect(card().hasAttribute('data-gate-next')).toBe(false);
    pass(700);
    press(/^Deny/);
    expect(said).toEqual(['a deny']);
  });

  it.each([/^Allow once/, /^Deny/])('takes no press on %s at once or one second later, and one after its moment', (name) => {
    second();
    sight(true);
    press(name);
    pass(1000);
    press(name);
    expect(said).toEqual([]);
    expect(card().hasAttribute('data-gate-next')).toBe(true);
    expect(card().textContent).toContain('came too soon');
    pass(400);
    expect(card().hasAttribute('data-gate-next')).toBe(false);
    press(name);
    expect(said).toHaveLength(1);
  });

  it.each(['y', 'n'])('takes no %s one second later, and one after its moment', (key) => {
    second();
    sight(true);
    pass(1000);
    fireEvent.keyDown(button(/^Deny/), { key });
    expect(said).toEqual([]);
    pass(400);
    fireEvent.keyDown(button(/^Deny/), { key });
    expect(said).toHaveLength(1);
  });

  it('counts from when it is in sight', () => {
    second();
    sight(false);
    pass(5000);
    expect(card().hasAttribute('data-gate-next')).toBe(true);
    sight(true);
    pass(1000);
    press(/^Deny/);
    expect(said).toEqual([]);
    pass(400);
    press(/^Deny/);
    expect(said).toEqual(['b deny']);
  });

  it('goes by the card\'s place where the browser never reports what is in sight', () => {
    second();
    pass(1000);
    press(/^Deny/);
    expect(said).toEqual([]);
    pass(400);
    press(/^Deny/);
    expect(said).toEqual(['b deny']);
  });

  it('never stays closed for good: without a report, and with no place in sight to go by, it opens after the longest time', () => {
    second();
    top = 5000;
    pass(3800);
    expect(card().hasAttribute('data-gate-next')).toBe(true);
    pass(400);
    expect(card().hasAttribute('data-gate-next')).toBe(false);
    press(/^Deny/);
    expect(said).toEqual(['b deny']);
  });

  it('starts again when it moves', () => {
    second();
    sight(true);
    pass(1000);
    top = 160;
    pass(1000);
    press(/^Deny/);
    expect(said).toEqual([]);
  });

  it('holds nothing back where the other card did not stand', () => {
    const v = render(page('a'));
    pass(1000);
    v.rerender(page(null));
    top = 700;
    v.rerender(page('b'));
    sight(true);
    expect(card().hasAttribute('data-gate-next')).toBe(false);
  });

  const next = () => card().hasAttribute('data-gate-next');
  const beside = () => fireEvent.pointerDown(button(/^beside/), { button: 0 });

  it('holds back what follows an answer given here, whatever is pressed beside the card before it goes', () => {
    const v = render(page('a'));
    pass(1000);
    press(/^Deny/);
    pass(200);
    beside();
    v.rerender(page('b'));
    expect(next()).toBe(true);
  });

  it('holds nothing back when a press beside it took an unanswered card away', () => {
    const v = render(page('a'));
    pass(1000);
    beside();
    v.rerender(page('b'));
    expect(next()).toBe(false);
  });

  it('is as quick as ever for a first request that was still opening, and for one whose card is built anew', () => {
    const v = render(page('a', { opening: true }));
    pass(1000);
    v.rerender(page('a'));
    expect(next()).toBe(false);
    pass(1000);
    v.rerender(page('a', { built: 1 }));
    expect(next()).toBe(false);
  });

  it('still holds back a next request that was opening first, or whose card is built anew before it opened', () => {
    const v = render(page('a'));
    pass(1000);
    v.rerender(page('b', { opening: true }));
    pass(500);
    v.rerender(page('b'));
    expect(next()).toBe(true);
    sight(true);
    pass(500);
    v.rerender(page('b', { built: 1 }));
    expect(next()).toBe(true);
  });

  it.each([800, 3000])('gives a next request its whole moment from when it can be answered, where the same card was opening for %s ms', (opened) => {
    const v = render(page('a'));
    pass(1000);
    const b = (opens: boolean) => (
      <div data-hub-page="bots">
        <GateCard key="b" request="b" {...(opens ? { unavailable: 'Opening' } : {})} gate={{ kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'run b' } }} pending={false} unknown={false} typing
          onDecide={(c) => { said.push(`b ${c}`); }} onAnswer={() => {}} onCheck={() => {}} />
      </div>
    );
    v.rerender(b(true));
    sight(true);
    pass(opened);
    v.rerender(b(false));
    expect(next()).toBe(true);
    sight(true);
    pass(1000);
    press(/^Deny/);
    expect(said).toEqual([]);
    pass(400);
    press(/^Deny/);
    expect(said).toEqual(['b deny']);
  });

  it('holds nothing back when the person went on by the arrows, and the one after the next answer again', () => {
    const place = <div data-hub-page="bots"><GatePlace place={{ n: 1, of: 2, onPrevious: () => {}, onNext: () => {} }} /></div>;
    const v = render(<>{page('a')}{place}</>);
    pass(1000);
    fireEvent.click(button(/next/i), { detail: 0 });
    v.rerender(<>{page('b')}{place}</>);
    expect(next()).toBe(false);
    pass(700);
    press(/^Deny/);
    pass(100);
    v.rerender(<>{page('c')}{place}</>);
    expect(next()).toBe(true);
  });

  it('counts no key held down since before the answers opened, nor the click some browsers make of it at its end', async () => {
    second();
    sight(true);
    pass(1000);
    const deny = button(/^Deny/);
    fireEvent.keyDown(deny, { key: ' ' });
    pass(400);
    expect(next()).toBe(false);
    fireEvent.keyDown(deny, { key: ' ', repeat: true });
    fireEvent.keyUp(deny, { key: ' ' });
    fireEvent.click(deny, { detail: 0 });
    expect(said).toEqual([]);
    await new Promise((r) => { setTimeout(r, 5); });
    press(/^Deny/);
    expect(said).toEqual(['b deny']);
  });
});

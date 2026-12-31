// useLatePress: the second tap of a double tap, or a click whose touch began on an approval's card, presses nothing of what comes after the
// card. The simulated page has no layout: the test says where the card and the frames stand. What really slides under a finger is seen
// in a browser only.
// drawn: the rule lives in the window's own press events and in when a card is taken out of the page; without both there is nothing to test
import { cleanup, fireEvent, render } from '@app/testing';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GateCard } from './GateCard';
import { useLatePress } from './useLatePress';

const at = (top: number, bottom: number) => () => ({ top, bottom, left: 0, right: 390, width: 390, height: bottom - top, x: 0, y: top, toJSON: () => '' });
function Card({ id }: { id: string }) {
  const ref = useRef<HTMLElement>(null);
  useLatePress(ref);
  return <section ref={ref} data-ask-gate="" data-testid={id}><button type="button">{`press ${id}`}</button></section>;
}
let hit: string[] = [];
const hear = (name: string) => ({ onPointerDown: () => { hit.push(`down ${name}`); }, onClick: () => { hit.push(name); } });
function Page({ card }: { card: string | undefined }) {
  return (
    <>
      <div data-hub-page="home" data-testid="page">
        <div data-testid="scroller">{card && <Card key={card} id={card} />}</div>
        <button type="button" {...hear('start')}>start</button>
        <iframe title="program" />
      </div>
      <div data-hub-page="bots"><button type="button" {...hear('elsewhere')}>elsewhere</button></div>
      <div role="dialog" aria-label="over"><button type="button" {...hear('over')}>over</button></div>
    </>
  );
}

let now = 10_000;
const later = (ms: number) => { now += ms; };
beforeEach(() => { hit = []; later(5000); vi.spyOn(performance, 'now').mockImplementation(() => now); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

/** The card stands from 100 to 600. */
function draw() {
  const view = render(<Page card="a" />);
  view.getByTestId('a').getBoundingClientRect = at(100, 600);
  later(1000);
  return { ...view, show: (card?: string) => view.rerender(<Page card={card} />) };
}
type View = ReturnType<typeof draw>;
const down = (v: View, name: string, y: number) => fireEvent.pointerDown(v.getByText(name), { clientX: 50, clientY: y });
const click = (v: View, name: string, y: number) => fireEvent.click(v.getByText(name), { clientX: 50, clientY: y, detail: 1 });
const tap = (v: View, name: string, y: number) => { down(v, name, y); click(v, name, y); };

describe('a press right after an approval\'s card', () => {
  it('counts for nothing where the card stood, for 600 ms; beside it, and after that, it counts', () => {
    const v = draw();
    v.show();
    tap(v, 'start', 580);
    expect(hit).toEqual([]);
    for (const y of [90, 650]) tap(v, 'start', y);
    expect(hit.splice(0)).toEqual(['down start', 'start', 'down start', 'start']);
    later(600);
    tap(v, 'start', 150);
    expect(hit).toEqual(['down start', 'start']);
  });

  it('is one with the taps before it as long as they come fast: none counts, but never for more than 1.5 s', () => {
    const v = draw();
    v.show();
    for (const ms of [300, 350, 350, 350]) {
      later(ms);
      tap(v, 'start', 580);
    }
    expect(hit).toEqual([]);
    later(150);
    tap(v, 'start', 580);
    expect(hit).toEqual(['down start', 'start']);
  });

  it('counts after a pause of half a second', () => {
    const v = draw();
    v.show();
    later(350);
    tap(v, 'start', 580);
    expect(hit).toEqual([]);
    later(500);
    tap(v, 'start', 580);
    expect(hit).toEqual(['down start', 'start']);
  });

  it('stays without effect when it ends after that time', () => {
    const v = draw();
    v.show();
    down(v, 'start', 150);
    later(1000);
    click(v, 'start', 150);
    expect(hit).toEqual([]);
  });

  it('that began on the card presses nothing else, however soon the card went; a key does', () => {
    const v = draw();
    down(v, 'press a', 580);
    v.show();
    later(1500);
    click(v, 'start', 580);
    expect(hit).toEqual([]);
    fireEvent.click(v.getByText('start'), { detail: 0 });
    expect(hit).toEqual(['start']);
  });

  it('counts at once on another page, on what lies over it, and where the card was cut off', () => {
    const v = draw();
    const scroller = v.getByTestId('scroller');
    scroller.style.overflowY = 'auto';
    scroller.getBoundingClientRect = at(200, 500);
    v.show();
    tap(v, 'elsewhere', 300);
    tap(v, 'over', 300);
    tap(v, 'start', 550);
    expect(hit.splice(0)).toEqual(['down elsewhere', 'elsewhere', 'down over', 'over', 'down start', 'start']);
    tap(v, 'start', 300);
    expect(hit).toEqual([]);
  });

  it('counts when a press beside the card took it away', () => {
    const v = draw();
    down(v, 'start', 50);
    hit = [];
    v.show();
    tap(v, 'start', 300);
    expect(hit).toEqual(['down start', 'start']);
  });

  it.each([
    ['counts where a card went that nobody could see yet: a page that loads can build it twice', 0, ['down start', 'start']],
    ['counts where a card stood for 50 ms', 50, ['down start', 'start']],
    ['counts for nothing where a card stood for 200 ms', 200, []],
  ])('%s', (_what, stood, heard) => {
    const v = render(<Page card="a" />);
    v.getByTestId('a').getBoundingClientRect = at(100, 600);
    later(stood);
    v.rerender(<Page card="b" />);
    fireEvent.pointerDown(v.getByText('start'), { clientX: 50, clientY: 580 });
    fireEvent.click(v.getByText('start'), { clientX: 50, clientY: 580, detail: 1 });
    expect(hit).toEqual(heard);
  });

  it('counts at once in the next card: a field or a choice there takes the first tap', () => {
    const v = draw();
    const got: string[] = [];
    v.getByTestId('page').addEventListener('click', (e) => { got.push((e.target as HTMLElement).textContent ?? ''); });
    v.show('b');
    tap(v, 'press b', 300);
    expect(got).toEqual(['press b']);
  });

  // The one card that Home, a Bot's page, a chat and a task's drawer all draw.
  it('is held back by the real card, here in a drawer', () => {
    const gate = { kind: 'confirm', risk: 'exec', tool: 'bash', params: { command: 'ls' } } as const;
    const no = () => {};
    const At = ({ asks }: { asks: boolean }) => (
      <div role="dialog" aria-label="a task's drawer">
        {asks && <GateCard gate={gate} pending={false} unknown={false} typing onDecide={no} onAnswer={no} onCheck={no} />}
        <button type="button" {...hear('start')}>start</button>
      </div>
    );
    const v = render(<At asks />);
    v.container.querySelector('[data-ask-gate]')!.getBoundingClientRect = at(100, 600);
    later(1000);
    v.rerender(<At asks={false} />);
    fireEvent.pointerDown(v.getByText('start'), { clientX: 50, clientY: 300 });
    expect(hit).toEqual([]);
    later(600);
    fireEvent.pointerDown(v.getByText('start'), { clientX: 50, clientY: 300 });
    expect(hit).toEqual(['down start']);
  });

  it('does not reach a frame that stands there: it takes none until that time is over', async () => {
    const v = draw();
    const frame = v.getByTitle('program');
    frame.getBoundingClientRect = at(400, 800);
    v.show();
    await vi.waitFor(() => expect(frame).toHaveAttribute('data-late-press'));
    later(1000);
    await vi.waitFor(() => expect(frame).not.toHaveAttribute('data-late-press'));
  });
});

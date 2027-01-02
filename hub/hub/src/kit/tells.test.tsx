// The mark stands on the box exactly while `:has(<part>)` would hold for it.
import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { expect, it } from 'vitest';
import { holds, lacks, tells, tellsPageScrolls } from './tells';

const near = tells('data-with-part');
const far = tells('data-with-part', '.box');
const box = () => screen.getByTestId('box');
/** What the CSS asked before. */
const agrees = () => { expect(box().hasAttribute('data-with-part')).toBe(box().querySelector('.part') !== null); };

const Box = ({ parts, on = true }: { parts: number; on?: boolean }) => (
  <div className="box" data-testid="box">
    <p>{Array.from({ length: parts }, (_, i) => <i key={i} className={on ? 'part' : 'other'} ref={on ? far : undefined} />)}</p>
  </div>
);

const Page = ({ id }: { id: string }) => <div data-testid={id} ref={tellsPageScrolls} />;
const Hub = ({ own }: { own: boolean }) => (
  <main id="hub-main"><div data-page-tile="feed"><Page id="in" /></div>{own && <Page id="own" />}</main>
);

it('a page that scrolls in a tile tells its tile, and the window around it keeps its own room', () => {
  const r = render(<Hub own={false} />);
  expect(screen.getByRole('main')).not.toHaveAttribute('data-page-scrolls');
  expect(screen.getByTestId('in').parentElement).toHaveAttribute('data-page-scrolls');
  r.rerender(<Hub own />);
  expect(screen.getByRole('main')).toHaveAttribute('data-page-scrolls');
  r.rerender(<Hub own={false} />);
  expect(screen.getByRole('main')).not.toHaveAttribute('data-page-scrolls');
});

it('comes with the first part and goes with the last', () => {
  const r = render(<Box parts={0} />);
  for (const parts of [0, 1, 2, 1, 0, 2]) {
    r.rerender(<Box parts={parts} />);
    agrees();
  }
  expect(box()).toHaveAttribute('data-with-part');
});

it('follows a part that is one only at times, and stays through a new draw of the box', () => {
  const r = render(<Box parts={1} on={false} />);
  agrees();
  r.rerender(<Box parts={1} />);
  agrees();
  r.rerender(<Box parts={1} />);
  agrees();
  expect(box()).toHaveAttribute('data-with-part');
  r.rerender(<Box parts={1} on={false} />);
  agrees();
});

it('a box some levels up', () => {
  const twoUp = tells('data-far', 2);
  const r = render(<div data-testid="far"><p data-testid="near"><i ref={twoUp} /></p></div>);
  expect(screen.getByTestId('near')).not.toHaveAttribute('data-far');
  expect(screen.getByTestId('far')).toHaveAttribute('data-far');
  r.rerender(<div data-testid="far"><p data-testid="near" /></div>);
  expect(screen.getByTestId('far')).not.toHaveAttribute('data-far');
});

it('a box that watches what others draw in it: parts and a named attribute', async () => {
  const watches = holds('data-with-open', '[aria-expanded="true"]', ['aria-expanded']);
  const draw = (on: boolean, there = true) => <div ref={watches} data-testid="box"><p>{there && <button aria-expanded={on}>x</button>}</p></div>;
  const r = render(draw(true));
  expect(box()).toHaveAttribute('data-with-open');
  for (const [on, there] of [[false, true], [true, true], [true, false], [true, true]] as const) {
    r.rerender(draw(on, there));
    await Promise.resolve();
    expect(box().hasAttribute('data-with-open')).toBe(box().querySelector('[aria-expanded="true"]') !== null);
  }
  expect(box()).toHaveAttribute('data-with-open');
});

it('marks each part of a box that has nothing to say, as `:not([aria-busy], :has(…))` did, and only the parts of that kind', async () => {
  const watches = lacks('data-says-nothing', 'div', '[aria-busy]', 'p:not([data-empty]), [aria-busy]', ['data-empty', 'aria-busy']);
  const draw = (words: string, busy = false, more = false) => (
    <div ref={watches} data-testid="box">
      <div aria-busy={busy || undefined}><div><p data-empty={words ? undefined : ''}>{words}</p></div></div>
      <div><p>always</p></div>
      <section />
      {more && <div />}
    </div>
  );
  const agree = () => {
    for (const el of box().children) {
      const before = el.matches('div') && !el.matches('[aria-busy]') && el.querySelector('p:not([data-empty]), [aria-busy]') === null;
      expect(el.hasAttribute('data-says-nothing')).toBe(before);
    }
  };
  const marked = () => box().querySelectorAll('[data-says-nothing]').length;
  const r = render(draw(''));
  agree();
  expect(marked()).toBe(1);
  for (const [words, busy, more, n] of [['now', false, false, 0], ['', false, true, 2], ['', true, true, 1], ['', false, false, 1]] as const) {
    r.rerender(draw(words, busy, more));
    await Promise.resolve();
    agree();
    expect(marked()).toBe(n);
  }
  expect(box()).not.toHaveAttribute('data-says-nothing');
});

it('stands before the browser draws, and without a selector on the parent alone', () => {
  let seen: boolean | null = null;
  function Outer() {
    const [n] = useState(0);
    return <div data-testid="outer" ref={(el) => { if (el) seen = el.querySelector('[data-testid="box"]')!.hasAttribute('data-with-part'); }}><div data-testid="box" data-n={n}><i className="part" ref={near} /></div></div>;
  }
  render(<Outer />);
  expect(seen).toBe(true);
  agrees();
  expect(screen.getByTestId('outer')).not.toHaveAttribute('data-with-part');
});

// The chat list's bottom line ("Some chats may not be shown") never cuts the open chat's row: a row wholly in view before the
// line came is brought back into view by what the line took; one the person had scrolled away from stays where it is.
// jsdom lays nothing out, so the boxes are given: a 400 px scroller, 40 px less once the line is drawn.
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { useOpenRowKept } from './openRowKept';

const FREE = 400, LINE = 40, ROW = 50;

function List({ rowTop, line, open = 'c|r/s-1' }: { rowTop: number; line: boolean; open?: string }) {
  useOpenRowKept(open, line);
  return (
    <main id="hub-main">
      <div
        data-testid="box"
        style={{ overflowY: 'auto' }}
        ref={(box) => {
          if (!box) return;
          Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => (box.nextElementSibling ? FREE - LINE : FREE) });
          box.getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
        }}
      >
        <div
          data-row-id="c|r/s-1"
          aria-selected="true"
          ref={(row) => { if (row) row.getBoundingClientRect = () => ({ bottom: 100 + rowTop + ROW - (row.parentElement?.scrollTop ?? 0) }) as DOMRect; }}
        />
      </div>
      {line ? <p>line</p> : null}
    </main>
  );
}
const scrolled = () => document.querySelector<HTMLElement>('[data-testid="box"]')!.scrollTop;
afterEach(cleanup);

describe('useOpenRowKept', () => {
  it('the line arrives over the open row at the bottom: the list scrolls by what the line took', () => {
    const r = render(<List rowTop={FREE - ROW} line={false} />);
    expect(scrolled()).toBe(0);
    r.rerender(<List rowTop={FREE - ROW} line />);
    expect(scrolled()).toBe(LINE);
    // Once: a later draw with the line still there moves nothing (the person may have scrolled since).
    document.querySelector<HTMLElement>('[data-testid="box"]')!.scrollTop = 0;
    r.rerender(<List rowTop={FREE - ROW} line />);
    expect(scrolled()).toBe(0);
  });
  it.each([
    ['a row still wholly in view above the line', 100],
    ['a row already half out of view before the line came', FREE - ROW / 2],
    ['a row far below, scrolled away from', 2000],
  ])('%s: nothing moves', (_n, rowTop) => {
    const r = render(<List rowTop={rowTop} line={false} />);
    r.rerender(<List rowTop={rowTop} line />);
    expect(scrolled()).toBe(0);
  });
  it('no open row: nothing moves', () => {
    const r = render(<List rowTop={FREE - ROW} line={false} open="" />);
    r.rerender(<List rowTop={FREE - ROW} line open="" />);
    expect(scrolled()).toBe(0);
  });
});

// A program's detail at 120x40 sits on the edge of its view: its last rows need the scrollbar. Opened again and again
// it draws one frame: every row either ends at the bar or there is no bar, never some rows a cell wider than the rest.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const RUNS = 12;
test(`a running program's detail at 120x40 draws the same frame ${RUNS} times`, async () => {
  const frames = new Map<string, number>();
  for (let i = 0; i < RUNS; i++) {
    s = await renderPage({ page: 'programs', fx: null, cols: 120, rows: 40, path: '/programs?sel=prog%3A1' });
    const frame = await s.settle();
    frames.set(frame, (frames.get(frame) ?? 0) + 1);
    s.close(); s = null;
  }
  expect([...frames.values()], [...frames.keys()].join('\n=====\n')).toEqual([RUNS]);
}, 600_000);

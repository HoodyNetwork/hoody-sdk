// The rule for whole rows, with rows of 40 px in a list that has room for 100 (jsdom measures nothing, so the sizes are given here).
// drawn: which row a list starts with and how tall it stands only shows on the drawn list
import { act, render, waitFor } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useWholeRows } from './wholeList';

const ROW = 40;
const ROOM = 100;
const names = (n: number) => Array.from({ length: n }, (_, i) => `a${i + 1}`);

function List({ first = '', rows, hot, steady = false }: { first?: string; rows: readonly string[]; hot?: string; steady?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useWholeRows(ref, { rows: [first, ...rows].join('\n'), isRow: '[role=option]', steady });
  return <div ref={ref} role="listbox" aria-label="Rows">{rows.map((r) => <div key={r} role="option" aria-selected={r === hot} data-hot={r === hot ? '' : undefined}>{r}</div>)}</div>;
}
const list = () => document.querySelector<HTMLElement>('[role=listbox]')!;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) { return Math.min(parseFloat(this.style.maxBlockSize) || ROOM, ROOM, this.children.length * ROW); });
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) { return this.children.length * ROW; });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const box = this.parentElement?.getAttribute('role') === 'listbox' ? this.parentElement : null;
    const top = box ? [...box.children].indexOf(this) * ROW - box.scrollTop : 0;
    return { top, bottom: top + ROW, left: 0, right: 0, width: 0, height: ROW, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
  });
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('a list too long for its room is as tall as whole rows, and its lower edge is soft', async () => {
  render(<List rows={names(9)} />);
  await waitFor(() => expect(list().style.maxBlockSize).toBe('80px'));
  expect(list()).toHaveAttribute('data-more');
  expect(list()).not.toHaveAttribute('data-before');
});

it('a list that fits keeps its own height', async () => {
  render(<List rows={names(2)} hot="a2" />);
  await new Promise((done) => setTimeout(done, 100));
  expect(list().style.maxBlockSize).toBe('');
  expect(list()).not.toHaveAttribute('data-more');
});

it('steady: what the last whole row leaves free stays empty under the list', async () => {
  render(<List rows={names(9)} steady />);
  await waitFor(() => expect(list().style.borderBlockEnd).toBe('20px solid transparent'));
  expect(list().style.maxBlockSize).toBe('');
});

it('steady: measured again when the room changes while it is open, as when a phone shows its keyboard', async () => {
  const heard: (() => void)[] = [];
  vi.stubGlobal('ResizeObserver', class { constructor(run: () => void) { heard.push(run); } observe() {} unobserve() {} disconnect() {} });
  let room = ROOM;
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => room);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(() => room);
  render(<List rows={names(9)} steady />);
  await waitFor(() => expect(list().style.borderBlockEnd).toBe('20px solid transparent'));
  room = 50;
  act(() => heard.forEach((run) => run()));
  await waitFor(() => expect(list().style.borderBlockEnd).toBe('10px solid transparent'));
});

it('rows that join at the end move nothing', async () => {
  const r = render(<List rows={names(9)} hot="a1" />);
  await waitFor(() => expect(list().style.maxBlockSize).toBe('80px'));
  list().scrollTop = 130;
  r.rerender(<List rows={names(20)} hot="a1" />);
  await new Promise((done) => setTimeout(done, 100));
  expect(list().scrollTop).toBe(130);
});

it('another last row whose name only starts the same is no row that joined', async () => {
  const r = render(<List rows={['b1', 'b2', 'b3', 'a1']} />);
  await waitFor(() => expect(list().style.maxBlockSize).toBe('80px'));
  list().scrollTop = 70;
  r.rerender(<List rows={['b1', 'b2', 'b3', 'a10']} hot="b1" />);
  await waitFor(() => expect(list().scrollTop).toBe(0));
});

it('a search emptied is measured again, also where it had found the first rows: the chosen row is seen', async () => {
  const r = render(<List first="a" rows={names(4)} />);
  await waitFor(() => expect(list().style.maxBlockSize).toBe('80px'));
  r.rerender(<List rows={names(12)} hot="a9" />);
  await waitFor(() => expect(list().scrollTop).toBeGreaterThan(240));
  expect(list().scrollTop % ROW).toBe(0);
  expect(list().scrollTop).toBeLessThanOrEqual(320);
});

it('a search does not make the list shorter each time', async () => {
  const r = render(<List rows={names(12)} />);
  await waitFor(() => expect(list().style.maxBlockSize).toBe('80px'));
  for (const [i, n] of [8, 5, 12].entries()) {
    r.rerender(<List first={`w${i}`} rows={names(n)} />);
    await new Promise((done) => setTimeout(done, 100));
    expect(list().style.maxBlockSize).toBe('80px');
  }
});

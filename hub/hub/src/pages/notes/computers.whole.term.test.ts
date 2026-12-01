// The computers read says whether its first page is the whole list: only then may the page say how many computers there
// are ("Showing 8 of 9 computers."). The pages' own pagination says so, never the row count.
import { expect, test } from 'bun:test';
import { readComputers } from './data';

const row = (i: number) => ({ id: `c${i}`, project_id: 'p1', name: `n${i}`, status: 'running', server_name: 'sv1' });
const rows = (n: number) => Array.from({ length: n }, (_, i) => row(i + 1));

test('a short page that says it is the only one is the whole list', () => {
  expect(readComputers({ data: { computers: rows(9), pagination: { totalPages: 1 } } })).toMatchObject({ whole: true });
});

test('a short first page of a longer list is not the whole list', () => {
  const r = readComputers({ data: { computers: rows(9), pagination: { totalPages: 3 } } });
  expect(r.list).toHaveLength(9);
  expect(r.whole).toBe(false);
});

test('a row without an id is not counted, so the list is not known to be whole', () => {
  const r = readComputers({ data: { computers: [...rows(8), { name: 'no id' }], pagination: { totalPages: 1 } } });
  expect(r.list).toHaveLength(8);
  expect(r.whole).toBe(false);
});

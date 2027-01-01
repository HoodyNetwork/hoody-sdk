import { expect, it } from 'vitest';
import { sameRows } from './sameRows';

interface Shown { id: string; name: string; flag?: string | undefined; server?: { name: string } }
const rows = (): Shown[] => [{ id: 'a', name: 'atlas', server: { name: 'one' } }, { id: 'b', name: 'borealis' }, { id: 'c', name: 'cedar' }];

it('an answer that says the same gives the very same list', () => {
  const keep = sameRows<Shown>();
  const first = keep(rows());
  expect(keep(rows())).toBe(first);
  expect(first).toEqual(rows());
});

it('one changed row is new, the others stay the same rows', () => {
  const keep = sameRows<Shown>();
  const first = keep(rows());
  const next = keep(rows().map((r) => (r.id === 'a' ? { ...r, server: { name: 'two' } } : r)));
  expect(next).not.toBe(first);
  expect(next[0]).not.toBe(first[0]);
  expect(next[0]!.server).toEqual({ name: 'two' });
  expect(next[1]).toBe(first[1]);
  expect(next[2]).toBe(first[2]);
});

it('a new order, a row that went and one that came give a new list of the same rows', () => {
  const keep = sameRows<Shown>();
  const [a, b, c] = keep(rows()) as [Shown, Shown, Shown];
  const turned = keep(rows().reverse());
  expect(turned.map((r) => r.id)).toEqual(['c', 'b', 'a']);
  expect(turned[0]).toBe(c);
  const less = keep(rows().slice(0, 2));
  expect(less).toHaveLength(2);
  expect(less[0]).toBe(a);
  expect(less[1]).toBe(b);
  // A row that comes back after it had left the list is the answer's own.
  expect(keep(rows())[2]).toEqual(c);
  expect(keep([])).toEqual([]);
});

it('a row goes back to what it said before: that is a change too', () => {
  const keep = sameRows<Shown>();
  keep(rows());
  keep(rows().map((r) => ({ ...r, name: r.name + '-2' })));
  expect(keep(rows())).toEqual(rows());
});

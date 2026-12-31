// The computers of the last good answer stand while the list is read again and after a failed read; the next answer is what counts.
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useStanding } from './standing';

const none = new Set<string>();
const at = (listed: ReadonlySet<string>, o: { refreshing?: boolean; failed?: boolean; more?: boolean; rows?: { id: string }[] } = {}) => ({ listed, refreshing: false, failed: false, more: false, rows: null, ...o }) as Parameters<typeof useStanding>[0];

it('a page opened while the list is read shows the computers of the answer before', () => {
  const rows = [{ id: 'a' }, { id: 'b' }];
  const { result, rerender } = renderHook((p: ReturnType<typeof at>) => useStanding(p), { initialProps: at(none, { refreshing: true, rows }) });
  expect([...result.current]).toEqual(['a', 'b']);
  rerender(at(new Set(['b']), { rows: [{ id: 'b' }] }));
  expect([...result.current]).toEqual(['b']);
});

it('a list of several pages: a new one on the first page counts at once, the later pages stand until they are read', () => {
  const { result, rerender } = renderHook((p: ReturnType<typeof at>) => useStanding(p), { initialProps: at(new Set(['a', 'z'])) });
  rerender(at(new Set(['a', 'new']), { refreshing: true }));
  expect([...result.current].sort()).toEqual(['a', 'new', 'z']);
  rerender(at(new Set(['a', 'new']), { more: true }));
  expect([...result.current].sort()).toEqual(['a', 'new', 'z']);
  rerender(at(new Set(['a', 'new'])));
  expect([...result.current].sort()).toEqual(['a', 'new']);
});

it('keeps the list while it is read again, and takes the new one', () => {
  const two = new Set(['a', 'b']), one = new Set(['b']);
  const { result, rerender } = renderHook((p: ReturnType<typeof at>) => useStanding(p), { initialProps: at(none) });
  expect(result.current.size).toBe(0);
  rerender(at(two));
  rerender(at(none, { refreshing: true }));
  expect([...result.current]).toEqual(['a', 'b']);
  rerender(at(one));
  expect([...result.current]).toEqual(['b']);
  rerender(at(none, { refreshing: true }));
  rerender(at(none, { failed: true }));
  expect([...result.current], 'a failed read says nothing about them').toEqual(['b']);
  rerender(at(none, { refreshing: true, failed: true }));
  expect([...result.current]).toEqual(['b']);
  rerender(at(none));
  expect(result.current.size).toBe(0);
});

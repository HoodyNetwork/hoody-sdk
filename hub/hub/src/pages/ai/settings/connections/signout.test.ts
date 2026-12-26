// Vitest: which GitHub accounts were logged out of on a computer is kept for the person who did it, not for the next
// account in the same process (the terminal keeps one) that can open the same computer.
import { runAuthPurge } from '@core/realm';
import { act, renderHook } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { forgetLoggedOut, useLogouts, type GitHubAt } from './data';

const AT: GitHubAt = { target: { project: { id: 'p1' }, container: { id: 'c1', server_name: 's1' } }, realm: 'a'.repeat(24) };

afterEach(() => forgetLoggedOut());

it('a logged-out account and one on its way are gone after a sign-out', () => {
  const { result } = renderHook(() => useLogouts(AT));
  act(() => { const n = result.current.begin('key-1', 'ada'); result.current.answered('key-1', n, true); });
  expect(result.current.keys).toEqual(['key-1']);
  let late = 0;
  act(() => { late = result.current.begin('key-2', 'bob'); });
  act(() => runAuthPurge(undefined, 'signout'));
  expect(result.current.keys).toEqual([]);
  // Its answer comes after the sign-out: it marks nothing, and no list retires it as "logged out bob".
  act(() => result.current.answered('key-2', late, true));
  expect(result.current.keys).toEqual([]);
  expect(result.current.retire([])).toEqual([]);
});

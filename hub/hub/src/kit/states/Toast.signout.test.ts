// Vitest: a sign-out closes every toast, those that stay until closed and those still waiting for a place too: they name one
// account's things, and the terminal opens the Hub for the next account in the same process.
import { runAuthPurge } from '@core/realm';
import { expect, it } from 'vitest';
import { TOAST_MAX_VISIBLE, showToast, toastQueue, whenToastCloses } from './Toast.store';

it('no toast of one account is left for the next', () => {
  const left: string[] = [];
  const titles = Array.from({ length: TOAST_MAX_VISIBLE + 2 }, (_, i) => `Couldn't delete plan-${i}.txt`);
  for (const title of titles) whenToastCloses(showToast({ title, tone: 'error' }), () => left.push(title));
  showToast({ title: 'The computer atlas', tone: 'unknown', id: 'atlas' });
  expect(toastQueue().visibleToasts).toHaveLength(TOAST_MAX_VISIBLE);
  runAuthPurge(undefined, 'signout');
  expect(toastQueue().visibleToasts).toEqual([]);
  expect(left.toSorted()).toEqual(titles);
  // The next account's first toast with the same id is its first: no "This happened 2 times".
  showToast({ title: 'The computer atlas', body: 'b', tone: 'unknown', id: 'atlas' });
  expect(toastQueue().visibleToasts.map((x) => x.content.body)).toEqual(['b']);
  runAuthPurge(undefined, 'signout');
});

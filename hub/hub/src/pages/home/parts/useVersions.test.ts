// The overview knows that no version waits only from the whole list of computers: a part of it speaks for that part alone.
import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import strings from '../now/strings.en.json';

const all = vi.hoisted(() => ({ now: {} as Record<string, unknown>, may: true, late: false, versionLate: false }));
vi.mock('./useLater', () => ({ useLater: () => true }));
vi.mock('@core', async (load) => ({
  ...(await load<object>()), useCan: () => all.may, useComputersAll: () => all.now, useNewVersions: () => new Map(),
  useVersionsHeard: (list?: unknown) => ({ reading: !list, unread: [], late: all.versionLate, listLate: !list && all.late }),
}));
import { useVersions } from './useVersions';

const whole = { rows: [], more: false, paused: false, failed: false, capped: false };
const heard = (now: Record<string, unknown>) => { all.now = now; return renderHook(() => useVersions('all')).result.current.heard; };

it('a whole list is known, one on its way is being read', () => {
  expect(heard(whole)).toEqual({ reading: false, unread: [], unsure: false });
  expect(heard({ ...whole, rows: null })).toEqual({ reading: true, unread: [], unsure: false });
});

it.each([['a later page failed', { failed: true }], ['the connection is gone', { more: true, paused: true }], ['nothing came', { rows: null, failed: true }]])('%s: that is said in words, and no wait goes on', (_, part) => {
  expect(heard({ ...whole, ...part })).toEqual({ reading: false, unread: [strings.computers], unsure: false });
});

it('a list that never answers ends the same way', () => {
  all.late = true;
  expect(heard({ ...whole, rows: null })).toEqual({ reading: false, unread: [strings.computers], unsure: false });
  all.late = false;
});

it('more computers than are ever read: not sure, and nothing is wrong', () => {
  expect(heard({ ...whole, capped: true })).toEqual({ reading: false, unread: [], unsure: true });
});

it('a version that takes too long: not sure, and no computer is blamed for it', () => {
  all.versionLate = true;
  expect(heard(whole)).toEqual({ reading: false, unread: [], unsure: true });
  all.versionLate = false;
});

it('who may not restart a computer is told of no version, so none is waited for', () => {
  all.may = false;
  expect(heard({ ...whole, rows: null })).toEqual({ reading: false, unread: [], unsure: false });
  all.may = true;
});

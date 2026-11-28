// RenameRealms.hooks.ts: the one held-rename machine of the web and terminal dialogs.
// Check again reads the alias map fresh and settles the hold that was shown: applied, the old name (not yet: kept),
// another name (renamed elsewhere), a stale hold (settles nothing, reads nothing), Stop waiting, and an unreadable
// answer, which rejects and keeps the hold (never read as "the entry is gone").
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { boot, calls, onFetch, R1 } from '../core/test/env';
import { type Held, useRenameHolds } from './RenameRealms.hooks';

const mapReply = (m: Record<string, string>) => ({ status: 200, body: { data: { value: JSON.stringify(m) } } });
const answer = (body: { status: number; body: unknown }) => onFetch((c) => (c.url.includes('/vault/') ? body : { status: 200, body: { data: { realm_ids: [R1] } } }));
const H: Held = { id: R1, alias: 'New', prev: 'Old', shown: 'New' };

function held() {
  boot({ realm: R1 });
  const r = renderHook(() => useRenameHolds());
  act(() => { r.result.current.lose(H); });
  return r;
}

describe('useRenameHolds', () => {
  it('applied: settles done and frees the hold', async () => {
    const r = held();
    answer(mapReply({ [R1]: 'New' }));
    let ok!: boolean;
    await act(async () => { ok = await r.result.current.check(H); });
    expect(ok).toBe(true);
    expect(r.result.current.hold).toBeNull();
    expect(r.result.current.settled).toEqual({ kind: 'done', shown: 'New' });
  });
  it('the old name still: not yet, the hold stays', async () => {
    const r = held();
    answer(mapReply({ [R1]: 'Old' }));
    let ok!: boolean;
    await act(async () => { ok = await r.result.current.check(H); });
    expect(ok).toBe(false);
    expect(r.result.current.hold).toBe(H);
    expect(r.result.current.settled).toEqual({ kind: 'old', shown: 'Old' });
  });
  it('another name: renamed elsewhere, the hold ends', async () => {
    const r = held();
    answer(mapReply({ [R1]: 'Third' }));
    await act(async () => { await r.result.current.check(H); });
    expect(r.result.current.hold).toBeNull();
    expect(r.result.current.settled).toEqual({ kind: 'other', shown: 'Third' });
  });
  it('a stale hold settles nothing and reads nothing', async () => {
    const r = held();
    const before = calls.length;
    let ok!: boolean;
    await act(async () => { ok = await r.result.current.check({ ...H }); });
    expect(ok).toBe(true);
    expect(calls.length).toBe(before);
    expect(r.result.current.hold).toBe(H);
  });
  it('Stop waiting ends only the shown hold', () => {
    const r = held();
    act(() => { r.result.current.leave({ ...H }); });
    expect(r.result.current.hold).toBe(H);
    act(() => { r.result.current.leave(H); });
    expect(r.result.current.hold).toBeNull();
    expect(r.result.current.settled).toEqual({ kind: 'left', shown: 'New' });
  });
  it('an answer with no readable map rejects and keeps the hold, even for a removal', async () => {
    const removal: Held = { id: R1, alias: '', prev: 'Old', shown: 'abc' };
    boot({ realm: R1 });
    const r = renderHook(() => useRenameHolds());
    act(() => { r.result.current.lose(removal); });
    answer({ status: 200, body: { data: {} } });
    let err: unknown = null;
    await act(async () => { await r.result.current.check(removal).catch((e: unknown) => { err = e; }); });
    expect(err).toMatchObject({ code: 'BAD_ANSWER' });
    expect(r.result.current.hold).toBe(removal);
    expect(r.result.current.settled).toBeNull();
  });
});

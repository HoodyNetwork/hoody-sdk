// run-open-hook.test.tsx: useRunOpen(), the Apps Open machine bound to the current computer or an explicit one.
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { bump, setTarget, type Target } from './ctx';
import { useRunOpen } from './run-open-hook';
import { boot, calls, onFetch, settle, TARGET } from './test/env';

async function flush(): Promise<void> { for (let i = 0; i < 10; i++) await settle(); }

describe('useRunOpen', () => {
  it('no computer: null, nothing sent', async () => {
    boot();
    act(() => { setTarget(null); });
    const { result } = renderHook(() => useRunOpen());
    await act(flush);
    expect(result.current).toBeNull();
    expect(calls).toHaveLength(0);
  });
  it('a computer: the machine sends to that computer\'s run kit, credentials omitted', async () => {
    boot();
    act(() => { setTarget(TARGET); });
    onFetch(() => ({ status: 200, body: { version: 1, features: [] } }));
    const { result } = renderHook(() => useRunOpen());
    await act(flush);
    expect(result.current).not.toBeNull();
    await act(async () => { await result.current!.capabilities(); });
    expect(calls.length).toBeGreaterThan(0);
    expect(calls[0]!.url).toMatch(/-run-1\./);
    expect(calls[0]!.url).toMatch(/\/api\/v1\/run\/capabilities$/);
    expect(calls[0]!.credentials).toBe('omit');
  });
  it('an account or realm switch gives a new machine; the old one\'s sends are refused unsent', async () => {
    boot();
    act(() => { setTarget(TARGET); });
    onFetch(() => ({ status: 200, body: { version: 1, features: [] } }));
    const { result } = renderHook(() => useRunOpen());
    await act(flush);
    const old = result.current!;
    act(() => { bump('switch'); setTarget(TARGET); });
    await act(flush);
    expect(result.current).not.toBe(old);
    const n = calls.length;
    await act(async () => { await old.capabilities(); });
    expect(calls.length).toBe(n);
  });
  it('unmount aborts: a machine held past its view sends nothing', async () => {
    boot();
    act(() => { setTarget(TARGET); });
    onFetch(() => ({ status: 200, body: { version: 1, features: [] } }));
    const { result, unmount } = renderHook(() => useRunOpen());
    await act(flush);
    const m = result.current!;
    unmount();
    const n = calls.length;
    await act(async () => { await m.capabilities(); });
    expect(calls.length).toBe(n);
  });
  describe('an Open under way', () => {
    /** An Open whose first two reads (what the computer can do) are held back until `answer`; both then say it can open apps. */
    async function underWay() {
      boot();
      act(() => { setTarget(TARGET); });
      let answer!: () => void;
      const first = new Promise<void>((r) => { answer = r; });
      const signals: Array<AbortSignal | null | undefined> = [];
      onFetch(async (c, signal) => {
        signals.push(signal);
        if (!c.url.includes('/capabilities')) return { status: 404, body: { code: 'NO_CANDIDATES' } };
        await first;
        return { status: 200, body: c.url.includes('-run-1.')
          ? { service: 'run', features: { args: true, pass_env: true, launch_tag: true, launch_env: true } }
          : { service: 'terminal', features: { exclusive_create: true, require_staged: true, incarnation: true, tracked_exec: true, effective_uid: true } } };
      });
      const { result, unmount } = renderHook(() => useRunOpen());
      await act(flush);
      const m = result.current!;
      const done = m.open({ app: 'firefox' });
      await act(flush);
      expect(calls).toHaveLength(2);
      return { m, done, answer, unmount, signals, resolved: () => calls.some((c) => c.url.includes('/api/v1/run/resolve')) };
    }

    it('runs on when its view goes; once it is done the machine sends nothing more', async () => {
      const { m, done, answer, unmount, signals, resolved } = await underWay();
      unmount();
      expect(signals.some((x) => x?.aborted)).toBe(false);
      answer();
      const r = await done;
      // It went on past the first answers, to the resolve; not cut off as an unreachable computer.
      expect(resolved()).toBe(true);
      expect(r.code).not.toBe('unreachable');
      const n = calls.length;
      await m.capabilities();
      expect(calls).toHaveLength(n);
    });
    it('while it runs on, a read of the view that went is ended and a new Open is refused unsent', async () => {
      const { m, done, answer, unmount, signals } = await underWay();
      const read = m.capabilities();
      await act(flush);
      expect(calls).toHaveLength(4);
      unmount();
      // The two of the Open go on, the two of the read are over.
      expect(signals.map((x) => !!x?.aborted)).toEqual([false, false, true, true]);
      const late = await m.open({ app: 'gimp' });
      expect(late.notSent).toBe(true);
      expect(calls).toHaveLength(4);
      answer();
      await Promise.all([done, read]);
    });
    it('ends at an account or realm switch: nothing more is sent', async () => {
      const { done, answer, resolved } = await underWay();
      act(() => { bump('switch'); setTarget(TARGET); });
      answer();
      expect((await done).notSent).toBe(true);
      expect(resolved()).toBe(false);
    });
    it('a press that waits holds the machine: its Open leaves although the view went meanwhile, and nothing after its release', async () => {
      const { m, done, answer, unmount } = await underWay();
      answer();
      await done;
      const kept = m.keep!()!;
      const n = calls.length;
      unmount();
      const late = await m.open({ app: 'gimp' });
      expect(late.notSent).toBe(true);
      expect(calls).toHaveLength(n);
      expect(m.keep!()).toBeNull();
      await kept.open({ app: 'gimp' });
      expect(calls.length).toBeGreaterThan(n);
      // A hold taken from it goes on alone.
      const next = kept.keep()!;
      kept.release();
      kept.release();
      expect(kept.keep()).toBeNull();
      const n2 = calls.length;
      expect((await kept.open({ app: 'gimp' })).notSent).toBe(true);
      expect(calls).toHaveLength(n2);
      await next.open({ app: 'gimp' });
      expect(calls.length).toBeGreaterThan(n2);
      next.release();
      const n3 = calls.length;
      expect((await next.open({ app: 'gimp' })).notSent).toBe(true);
      expect(calls).toHaveLength(n3);
    });
    it('a hold sends nothing after an account or realm switch, its view gone or not', async () => {
      const { m, done, answer, unmount } = await underWay();
      answer();
      await done;
      const kept = m.keep!()!;
      const n = calls.length;
      unmount();
      act(() => { bump('switch'); setTarget(TARGET); });
      expect((await kept.open({ app: 'gimp' })).notSent).toBe(true);
      expect(calls).toHaveLength(n);
      kept.release();
    });
    it('ends at a switch also when its view went before that', async () => {
      const { done, answer, unmount, resolved } = await underWay();
      unmount();
      act(() => { bump('switch'); setTarget(TARGET); });
      answer();
      expect((await done).notSent).toBe(true);
      expect(resolved()).toBe(false);
    });
  });

  describe('explicit target', () => {
    const OTHER: Target = { project: { id: 'p2' }, container: { id: 'c2', server_name: 'sv2' } };
    const caps = { status: 200, body: { version: 1, features: [] } };

    it('sends to the given computer, not the current one', async () => {
      boot();
      act(() => { setTarget(TARGET); });
      onFetch(() => caps);
      const { result } = renderHook(() => useRunOpen({ target: OTHER }));
      await act(flush);
      await act(async () => { await result.current!.capabilities(); });
      expect(calls[0]!.url).toMatch(/^https:\/\/p2-c2-run-1\.sv2\./);
    });
    it('with no current computer it still has a machine for the given one', async () => {
      boot();
      act(() => { setTarget(null); });
      const { result } = renderHook(() => useRunOpen({ target: OTHER }));
      await act(flush);
      expect(result.current).not.toBeNull();
    });
    it('target null: no machine even with a current computer', async () => {
      boot();
      act(() => { setTarget(TARGET); });
      const { result } = renderHook(() => useRunOpen({ target: null }));
      await act(flush);
      expect(result.current).toBeNull();
      expect(calls).toHaveLength(0);
    });
    it('a new Target object for the same computer keeps the machine', async () => {
      boot();
      const { result, rerender } = renderHook(({ t }) => useRunOpen({ target: t }), { initialProps: { t: { ...OTHER } as Target } });
      await act(flush);
      const first = result.current;
      expect(first).not.toBeNull();
      rerender({ t: { project: { id: 'p2' }, container: { id: 'c2', server_name: 'sv2' } } });
      await act(flush);
      expect(result.current).toBe(first);
    });
    it('another computer: the old machine is never handed out again and its sends are refused unsent', async () => {
      boot();
      onFetch(() => caps);
      const seen: Array<unknown> = [];
      const { result, rerender } = renderHook(({ t }) => { const m = useRunOpen({ target: t }); seen.push(m); return m; }, { initialProps: { t: OTHER } });
      await act(flush);
      const old = result.current!;
      seen.length = 0;
      rerender({ t: TARGET });
      // The render right after the switch already hands out no machine for the old computer.
      expect(seen[0]).toBeNull();
      await act(flush);
      expect(result.current).not.toBeNull();
      expect(result.current).not.toBe(old);
      const n = calls.length;
      await act(async () => { await old.capabilities(); });
      expect(calls.length).toBe(n);
      await act(async () => { await result.current!.capabilities(); });
      expect(calls[n]!.url).toMatch(/^https:\/\/p1-c1-run-1\.sv1\./);
    });
  });
});

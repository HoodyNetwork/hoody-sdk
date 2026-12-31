// Vitest: useGo and useSearchParam hand the router the same scroll option. keepScroll keeps every scroller where it is
// (a jump started right before the navigation is not cancelled by the router's scroll restore); without it nothing changes.
import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const told = new Set<() => void>();
const router = { history: { location: { state: { __TSR_key: 'start' } }, subscribe: (f: () => void) => { told.add(f); return () => void told.delete(f); } } };
let moves = 0;
const enter = () => { router.history.location = { state: { __TSR_key: `e${++moves}` } }; for (const f of [...told]) f(); };
const navigate = vi.fn<(to: Record<string, unknown>) => Promise<void>>(async () => enter());
vi.mock('@tanstack/react-router', async () => ({
  ...(await vi.importActual<Record<string, unknown>>('@tanstack/react-router')),
  useNavigate: () => navigate,
  useRouterState: () => undefined,
  useRouter: () => router,
}));

import { keptScroll, useGo, useSearchParam } from './nav';

beforeEach(() => navigate.mockClear());

describe('useGo', () => {
  it('keepScroll turns the router scroll reset off', () => {
    const { result } = renderHook(() => useGo());
    result.current('/guide#build', { replace: true, keepScroll: true });
    expect(navigate).toHaveBeenCalledTimes(1);
    expect(navigate.mock.calls[0]?.[0]).toMatchObject({ href: '/guide#build', replace: true, resetScroll: false });
  });

  it('without keepScroll the router keeps its default (the option is left unset)', () => {
    const { result } = renderHook(() => useGo());
    result.current('/bots?sel=x');
    result.current('/bots?sel=y', { replace: true });
    expect(navigate.mock.calls[0]?.[0]).toEqual({ href: '/bots?sel=x', replace: false, resetScroll: undefined });
    expect(navigate.mock.calls[1]?.[0]).toEqual({ href: '/bots?sel=y', replace: true, resetScroll: undefined });
  });
});

describe('keptScroll', () => {
  it('names the entry of a keepScroll move, and no other', () => {
    const go = renderHook(() => useGo()).result, param = renderHook(() => useSearchParam('win')).result;
    const entry = () => router.history.location.state.__TSR_key;
    const before = entry();
    go.current('/referrals?win=retire&sel=x', { keepScroll: true });
    const first = entry();
    expect([keptScroll(first), keptScroll(before), keptScroll('')]).toEqual([true, false, false]);
    go.current('/computers?sel=y');
    expect(keptScroll(entry())).toBe(false);
    param.current[1]('retire', { keepScroll: true });
    expect([keptScroll(entry()), keptScroll(first)]).toEqual([true, false]);
  });

  it('knows a move that a question about unsaved changes lets through later; one that makes no entry names none', async () => {
    const go = renderHook(() => useGo()).result;
    const entry = () => router.history.location.state.__TSR_key;
    let answer = () => {};
    navigate.mockImplementationOnce(() => new Promise<void>((done) => { answer = () => { enter(); done(); }; }));
    go.current('/referrals?win=retire&sel=x', { keepScroll: true });
    expect(keptScroll(entry())).toBe(false);
    answer();
    expect(keptScroll(entry())).toBe(true);
    navigate.mockImplementationOnce(async () => {});
    go.current('/referrals?win=retire&sel=x', { keepScroll: true });
    await Promise.resolve().then(() => {}).then(() => {});
    expect(told.size).toBe(0);
    go.current('/computers?sel=y');
    expect(keptScroll(entry())).toBe(false);
  });
});

describe('useSearchParam', () => {
  it('passes the same scroll option as useGo', () => {
    const { result } = renderHook(() => useSearchParam('tab'));
    result.current[1]('apps', { keepScroll: true });
    result.current[1]('work');
    expect(navigate.mock.calls[0]?.[0]).toMatchObject({ resetScroll: false });
    expect(navigate.mock.calls[1]?.[0]).toMatchObject({ resetScroll: undefined });
  });

  it('gone passes every leave question, as useGo does; without it the option is left out', () => {
    const param = renderHook(() => useSearchParam('sheet')).result;
    const go = renderHook(() => useGo()).result;
    param.current[1](undefined, { gone: true });
    go.current('/account', { gone: true });
    param.current[1]('name');
    expect(navigate.mock.calls[0]?.[0]).toMatchObject({ ignoreBlocker: true });
    expect(navigate.mock.calls[1]?.[0]).toMatchObject({ ignoreBlocker: true });
    expect(navigate.mock.calls[2]?.[0]).not.toHaveProperty('ignoreBlocker');
  });
});

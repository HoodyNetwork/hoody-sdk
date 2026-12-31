// Vitest: what was typed to a Bot over a reload of the tab (sayDrafts.ts). A reload is the module read anew while the tab's storage stays.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'u1' as string | null, bumps: [] as ((reason: string) => void)[] }));
vi.mock('@core', async (real) => ({
  ...(await real<object>()),
  capture: () => ({ account: st.account }),
  useCore: () => ({ account: st.account }),
  onBump: (f: (reason: string) => void) => { st.bumps.push(f); return () => undefined; },
}));

const BOT = 'c1~r1~chief';
const reload = async () => { vi.resetModules(); st.bumps = []; return import('./sayDrafts'); };
const box = (m: Awaited<ReturnType<typeof reload>>, uid = 'bot-1') => renderHook(() => m.useSayDraft(BOT, uid));

beforeEach(() => { sessionStorage.clear(); st.account = 'u1'; });

describe('what was typed to a Bot, over a reload', () => {
  it('stands in that Bot’s box again, and in no other’s, also not a later one’s of the same name', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('half a mess'));
    a.unmount();
    const m = await reload();
    expect(box(m, 'bot-2').result.current.text).toBe('');
    expect(box(m).result.current.text).toBe('half a mess');
  });

  it('a Bot without an id of its own keeps nothing', async () => {
    const a = box(await reload(), '');
    act(() => a.result.current.setText('half'));
    expect(sessionStorage).toHaveLength(0);
  });

  it('arrived, it is gone', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('Go'));
    act(() => a.result.current.unsure('Go'));
    act(() => a.result.current.arrived('Go'));
    a.unmount();
    expect(box(await reload()).result.current.text).toBe('');
  });

  it('on its way when the page went: it stands there, and leaves once its message is found', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('Go'));
    act(() => a.result.current.unsure('Go'));
    a.unmount();
    const b = box(await reload());
    expect(b.result.current.text).toBe('Go');
    expect(b.result.current.stillThose()).toBe(true);
    act(() => b.result.current.arrived());
    expect(b.result.current.text).toBe('');
    expect(sessionStorage).toHaveLength(0);
  });

  it('other words typed meanwhile stay when the message before is found', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('Go'));
    act(() => a.result.current.unsure('Go'));
    act(() => a.result.current.setText('Something else'));
    a.unmount();
    const b = box(await reload());
    act(() => b.result.current.arrived());
    expect(b.result.current.text).toBe('Something else');
  });

  it('another account finds nothing; after the sign-out nothing is written', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('mine'));
    sessionStorage.clear();
    act(() => { for (const f of st.bumps) f('account'); });
    st.account = 'u2';
    act(() => a.result.current.setText('late'));
    expect(sessionStorage).toHaveLength(0);
  });

  it('words handed over from another page join what a reload left', async () => {
    const a = box(await reload());
    act(() => a.result.current.setText('first'));
    a.unmount();
    const m = await reload();
    act(() => m.joinDraft('u1', BOT, 'bot-1', 'second'));
    expect(box(m).result.current.text).toBe('first\n\nsecond');
  });
});

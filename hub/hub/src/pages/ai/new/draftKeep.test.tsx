// Vitest: New chat's words over a reload of the tab (draftKeep.ts, filesKeep.ts). A reload is these modules read anew while the tab's
// storage stays.
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const st = vi.hoisted(() => ({ account: 'u1' as string | null, bumps: [] as ((reason: string) => void)[] }));
vi.mock('@core', async (real) => ({
  ...(await real<object>()),
  capture: () => ({ account: st.account }),
  onBump: (f: (reason: string) => void) => { st.bumps.push(f); return () => undefined; },
}));

const load = async () => ({ ...(await import('./draftKeep')), ...(await import('./filesKeep')), ...(await import('@kit/mention/mention.kept')) });
const reload = async () => { vi.resetModules(); st.bumps = []; return load(); };
const box = (m: Awaited<ReturnType<typeof load>>) => renderHook(() => ({ ...m.useDraft('c1|r1', true), files: m.useStartFiles() }));
const starter = (k: string) => {
  let said: () => void = () => undefined;
  return { state: () => ({ phase: { k } }), subscribe: (f: () => void) => { said = f; return () => undefined; }, tell: () => said() } as never;
};

beforeEach(() => { sessionStorage.clear(); st.account = 'u1'; });

describe('New chat’s words over a reload', () => {
  it('stand in the box again', async () => {
    const a = box(await reload());
    act(() => a.result.current.setDraft('Look at the log'));
    a.unmount();
    expect(box(await reload()).result.current.draft).toBe('Look at the log');
  });

  it('words handed over from Home are kept before New chat has opened', async () => {
    (await reload()).putDraft('From Home');
    const m = await reload();
    m.putDraft('and more');
    expect(box(m).result.current.draft).toBe('From Home\n\nand more');
  });

  it('are gone once a start took them; one that sent nothing brings them back to stay', async () => {
    const a = box(await reload());
    act(() => a.result.current.setDraft('Go'));
    act(() => a.result.current.took('Go', starter('notSent')));
    expect(sessionStorage).toHaveLength(0);
    act(() => { a.result.current.giveBack(); });
    a.unmount();
    expect(box(await reload()).result.current.draft).toBe('Go');
  });

  it('another account finds nothing, and signing out writes nothing back', async () => {
    const a = box(await reload());
    act(() => a.result.current.setDraft('mine'));
    // Sign-out clears the tab's rows and tells everyone.
    sessionStorage.clear();
    act(() => { for (const f of st.bumps) f('signout'); });
    expect(sessionStorage).toHaveLength(0);
    a.unmount();
    const b = box(await reload());
    act(() => b.result.current.setDraft('mine'));
    b.unmount();
    st.account = 'u2';
    expect(box(await reload()).result.current.draft).toBe('');
  });

  it('files cannot come back: it says so once', async () => {
    const m = await reload();
    const a = box(m);
    act(() => a.result.current.setDraft('read this'));
    await act(async () => { m.addFiles([new File(['one\n'], 'notes.txt', { type: 'text/plain' })], () => ''); await vi.waitFor(() => expect(m.filesHere()).toBe(true)); });
    a.unmount();
    const b = box(await reload());
    expect(b.result.current.draft).toBe('read this');
    expect(b.result.current.files.refused).toEqual([{ key: 'ask.attGone', name: '' }]);
    act(() => b.result.current.setDraft('read this again'));
    b.unmount();
    expect(box(await reload()).result.current.files.refused).toEqual([]);
  });

  it('what they mention is known again', async () => {
    const m = await reload();
    const a = box(m);
    const one = { kind: 'file', computer: { id: 'c2', name: 'borealis', project: 'p1', server: 's1' }, path: '/home/user/notes.txt', name: 'notes.txt' };
    m.mentionsKept.signIn('u1');
    m.mentionsKept.add('new', [['@notes.txt', one as never]]);
    act(() => a.result.current.setDraft('Read @notes.txt please'));
    a.unmount();
    const again = await reload();
    expect(box(again).result.current.draft).toBe('Read @notes.txt please');
    expect([...again.mentionsKept.of('new').keys()]).toEqual(['@notes.txt']);
  });
});

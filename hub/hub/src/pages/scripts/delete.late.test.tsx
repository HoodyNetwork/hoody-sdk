// A script's delete can end after the person opened another script: it closes only the deleted script. The one open since
// stays, with the settings changed there and not saved.
import { act, cleanup, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { Toaster } from '@kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';
import type { ScriptItem } from './types';

type Held = { hold: string; identity: { path: string }; target: { project: { id: string }; container: { id: string } } };
const wire = vi.hoisted(() => ({ sent: 0, answered: 0, release: () => undefined as void, gate: Promise.resolve() as Promise<void>, saved: false, held: [] as unknown[], asked: 0 }));
// Only the delete's answer waits for the test. With `saved`, the script has saved tests whose own removal gets no answer: it is
// held until the computer says what became of it. Everything else is the page's own.
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  const late = <M extends { mutateAsync: (v: never) => Promise<unknown> }>(m: M): M => ({
    ...m, mutateAsync: async (v: never) => { wire.sent += 1; await wire.gate; const r = await m.mutateAsync(v); wire.answered += 1; return r; },
  });
  const heldTests = <M extends object>(m: M): M => ({
    ...m,
    pending: wire.held.length > 0,
    held: () => wire.held,
    mutateAsync: async (v: { compId: string; path: string }) => {
      wire.held = [{ hold: 'h1', identity: { path: v.path }, target: { project: { id: 'p1' }, container: { id: v.compId } } } satisfies Held];
      return { outcome: 'pending', hold: 'h1' };
    },
    complete: async () => { wire.held = []; return true; },
  });
  const settled = <M extends object>(m: M): M => ({
    ...m,
    holdOf: async () => undefined,
    mutateAsync: async (v: { opId: string }) => { wire.asked += 1; return { outcome: 'done', data: { opId: v.opId, state: 'committed', revision: null, at: '2026-11-23T00:00:00.000Z' } }; },
  });
  // Folder 3 of the fixture holds inventory.ts; here that script has the deleted one's file name, so both have one id.
  const twins = new WeakMap<object, readonly ScriptItem[]>();
  const twinned = (items: readonly ScriptItem[]) => {
    if (!twins.has(items)) twins.set(items, items.map((i) => (i.path === 'default/3/inventory.ts' ? { ...i, id: i.id.replace('inventory.ts', 'health.ts'), path: 'default/3/health.ts' } : i)));
    return twins.get(items) as ScriptItem[];
  };
  return {
    ...real,
    useOverview: (...a: Parameters<typeof real.useOverview>) => { const q = real.useOverview(...a); return q.items ? { ...q, items: twinned(q.items) } : q; },
    useRemove: () => late(real.useRemove()),
    useRemoveManaged: () => late(real.useRemoveManaged()),
    useTests: (...a: Parameters<typeof real.useTests>) => { const q = real.useTests(...a); return wire.saved ? { ...q, data: { revision: 'abcdef0123456789', cases: [] } } : q; },
    useTestsDelete: () => { const m = real.useTestsDelete(); return wire.saved ? heldTests(m) : m; },
    useSettle: () => { const m = real.useSettle(); return wire.saved ? settled(m) : m; },
  };
});

vi.setConfig({ testTimeout: 60_000 });
const WAIT = { timeout: 20_000 };
const A = 'atlas.00a1~health.ts';
const B = 'atlas.00a1~weather.ts';
const limit = () => screen.findByRole('textbox', { name: strings['magic.f.timeout'] }, WAIT);

beforeEach(() => { Object.assign(wire, { sent: 0, answered: 0, saved: false, held: [], asked: 0 }); wire.gate = new Promise<void>((r) => { wire.release = r; }); });
afterEach(cleanup);

/** The settings of the first script, its delete confirmed, the answer still out. */
async function deleting() {
  const { router } = await renderPage(page, { state: 'folder3', path:`/scripts?sel=${A}&tab=settings&delete=1` });
  await userEvent.click(within(await screen.findByRole('alertdialog', undefined, WAIT)).getByRole('button', { name: strings['delete.confirm'] }));
  await waitFor(() => expect(wire.sent).toBe(1), WAIT);
  const sel = () => (router.state.location.search as { sel?: string }).sel;
  const go = (href: string) => act(async () => { await router.navigate({ href } as never); });
  const answer = async () => {
    await act(async () => { wire.release(); await wire.gate; });
    await waitFor(() => expect(wire.answered).toBe(1), WAIT);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
  };
  const exec = () => String((router.state.location.search as { exec?: string | number }).exec ?? '1');
  return { sel, exec, go, answer };
}

describe('a script delete that ends late', () => {
  it('another script is open with a changed setting: it stays open, and the change stays', async () => {
    const { sel, go, answer } = await deleting();
    await go(`/scripts?sel=${B}&tab=settings`);
    await waitFor(() => expect(sel()).toBe(B), WAIT);
    await userEvent.type(await limit(), '45s');
    const typed = ((await limit()) as HTMLInputElement).value;
    await answer();
    expect(sel()).toBe(B);
    expect(await limit()).toHaveValue(typed);
  });

  it('the script of the same file name in another folder is open with a changed setting: it stays open, and the change stays', async () => {
    const { sel, exec, go, answer } = await deleting();
    await go(`/scripts?sel=${A}&tab=settings&exec=3`);
    await waitFor(() => expect(exec()).toBe('3'), WAIT);
    await screen.findByRole('heading', { name: 'Inventory count' }, WAIT);
    await userEvent.type(await limit(), '45s');
    const typed = ((await limit()) as HTMLInputElement).value;
    await answer();
    expect([sel(), exec()]).toEqual([A, '3']);
    expect(await limit()).toHaveValue(typed);
  });

  it('Check again in the message about its saved tests ends the delete: the script open by then stays, and so does the change', async () => {
    wire.saved = true;
    const { sel, go, answer } = await deleting();
    // The shell draws the messages; the page alone does not.
    render(<Toaster />);
    await answer();
    const toast = async () => (await screen.findByText(strings['delete.testsPending'], undefined, WAIT)).closest<HTMLElement>('[role="alertdialog"]')!;
    const check = async () => within(await toast()).getByRole('button', { name: strings['delete.testsCheck'] });
    await check();
    expect(sel()).toBe(A);
    await go(`/scripts?sel=${B}&tab=settings`);
    await waitFor(() => expect(sel()).toBe(B), WAIT);
    await userEvent.type(await limit(), '45s');
    const typed = ((await limit()) as HTMLInputElement).value;
    await userEvent.click(await check());
    await waitFor(() => expect(wire.asked).toBe(1), WAIT);
    await waitFor(() => expect(wire.held).toEqual([]), WAIT);
    await act(async () => { await new Promise((r) => setTimeout(r, 300)); });
    expect(sel()).toBe(B);
    expect(await limit()).toHaveValue(typed);
  });

  it('Check again with the deleted script still open closes it', async () => {
    wire.saved = true;
    const { sel, answer } = await deleting();
    await answer();
    await userEvent.click(await screen.findByRole('button', { name: strings['delete.testsCheck'] }, WAIT));
    await waitFor(() => expect(sel()).toBeUndefined(), WAIT);
  });

  it('the deleted script is still open: it closes', async () => {
    const { sel, answer } = await deleting();
    await answer();
    await waitFor(() => expect(sel()).toBeUndefined(), WAIT);
  });

  it('another tab of the deleted script is open: it closes too', async () => {
    const { sel, go, answer } = await deleting();
    await go(`/scripts?sel=${A}&tab=overview`);
    await answer();
    await waitFor(() => expect(sel()).toBeUndefined(), WAIT);
  });
});

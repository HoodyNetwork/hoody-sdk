// Vitest: the demo drawer's save proof and its missing-item rules, over a list the test controls.
// - A create is proved only by a row carrying the ref that create sent: a new row of the same name with another ref
//   leaves it pending; the row with its own ref settles it.
// - Two creates never share a ref.
// - A rename whose item a refresh left out: an untouched drawer cannot send it; a held one reopens after its drawer
//   closed, while the item is still missing.
// - A save that may have gone through has one warned way out: Stop tracking lets go of the save shown, and of no other.
// - A settled save is let go whichever way its drawer goes: after Back, the next New item starts from a fresh form, and
//   a refused rename of an item the list left out cannot be sent again from a reopened drawer.
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { renderHook } from '@testing-library/react';
import { useSyncExternalStore } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type * as Data from './data';
import { keepAttempt, replaceShown, resetAttempts, useAttempts } from './data';
import page from './page';
import strings from './strings.en.json';

type Row = Data.Item;
const w = vi.hoisted(() => ({ rows: [] as Row[], sent: [] as Data.SaveVars[], subs: new Set<() => void>(), answer: 'pending' as 'pending' | 'done' | 'failed' }));
const setRows = (rows: Row[]) => {
  w.rows = rows;
  w.subs.forEach((f) => f());
};
const row = (id: string, name: string, ref?: string): Row => ({ id, name, status: 'active', owner: 'ada', updatedAt: '2026-11-01T00:00:00Z', sizeBytes: 1, ...(ref ? { ref } : {}) });
vi.mock('./data', async (orig) => {
  const data = await orig<typeof Data>();
  return {
    ...data,
    useItems: () => {
      const rows = useSyncExternalStore(
        (f) => (w.subs.add(f), () => void w.subs.delete(f)),
        () => w.rows,
      );
      return { data: rows, isPending: false, isError: false, error: null, refetch: async () => ({ isError: false, data: w.rows }) };
    },
    useSaveItem: () => ({
      mutateAsync: async (v: Data.SaveVars) => {
        w.sent.push(v);
        return { outcome: w.answer };
      },
    }),
  };
});

beforeEach(() => {
  resetAttempts();
  w.sent = [];
  w.answer = 'pending';
  w.rows = [row('item-01', 'atlas-1'), row('item-02', 'atlas-2')];
});

const outcomeIn = (d: HTMLElement) => d.querySelector('[data-outcome]')?.getAttribute('data-outcome');
const checkIn = (d: HTMLElement) => userEvent.click(within(d).getAllByRole('button', { name: 'Check again' })[0]!); // reason: the footer and the form line both offer it

describe('demo create proof by its own ref', () => {
  it('a same-name row with another ref leaves it pending; the row with its ref settles it', async () => {
    await renderPage(page, { path: '/demo?edit=new' });
    const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), 'fresh');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    const ref = w.sent[0]?.ref;
    expect(ref).toMatch(/^demo-/);
    setRows([...w.rows, row('item-x', 'fresh', 'demo-another-tab')]);
    await checkIn(d);
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(outcomeIn(d)).toBe('pending');
    setRows([...w.rows, row('item-y', 'fresh', ref)]);
    await checkIn(d);
    await waitFor(() => expect(outcomeIn(d)).toBe('done'));
  });

  it('two creates never share a ref', async () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2; i++) {
      resetAttempts();
      await renderPage(page, { path: '/demo?edit=new' });
      const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
      await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), `n${i}`);
      await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
      await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    }
    for (const v of w.sent) seen.add(v.ref ?? '');
    expect(seen.size).toBe(2);
  });
});

describe('demo rename of an item the list left out', () => {
  it('an untouched drawer whose item a refresh dropped cannot send the rename', async () => {
    await renderPage(page, { path: '/demo?edit=item-01' });
    const d = await screen.findByRole('dialog', { name: strings['edit.title'] });
    act(() => setRows([row('item-02', 'atlas-2')]));
    const field = within(d).getByRole('textbox', { name: strings['edit.name'] });
    await userEvent.type(field, '-renamed');
    await userEvent.keyboard('{Enter}');
    expect(w.sent).toEqual([]);
    expect(await within(d).findByText(strings['edit.gone'])).toBeInTheDocument();
  });

  it('a held rename reopens after its drawer closed while the item is still missing', async () => {
    const { router } = await renderPage(page, { path: '/demo?edit=item-01' });
    const d = await screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(d).getByRole('textbox', { name: strings['edit.name'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed-1');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    act(() => setRows([row('item-02', 'atlas-2')]));
    await act(async () => { router.history.push('/demo'); await router.load(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/demo?edit=item-01'); await router.load(); });
    const again = await screen.findByRole('dialog', { name: strings['edit.title'] });
    await waitFor(() => expect(outcomeIn(again)).toBe('pending'));
    expect((within(again).getByRole('textbox', { name: strings['edit.name'] }) as HTMLInputElement).value).toBe('renamed-1');
    // A missing id with no attempt still opens nothing.
    await act(async () => { router.history.push('/demo?edit=item-zz'); await router.load(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('a refused rename of an item the list left out: after Back its drawer does not reopen, and nothing is sent again', async () => {
    const { router } = await renderPage(page, { path: '/demo?edit=item-01' });
    const d = await screen.findByRole('dialog', { name: strings['edit.title'] });
    w.answer = 'failed';
    const field = within(d).getByRole('textbox', { name: strings['edit.name'] });
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed-2');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('failed'));
    act(() => setRows([row('item-02', 'atlas-2')]));
    // Away by navigation (not the drawer's own close).
    await act(async () => { router.history.push('/demo'); await router.load(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/demo?edit=item-01'); await router.load(); });
    await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(w.sent.map((v) => v.name)).toEqual(['renamed-2']);
  });
});

describe('demo: a settled create is let go on every way out', () => {
  it('a create answered after Back: the next New item starts from a fresh form, with no outcome', async () => {
    w.answer = 'done';
    const { router } = await renderPage(page, { path: '/demo' });
    await act(async () => { router.history.push('/demo?edit=new'); await router.load(); });
    const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), 'fresh-1');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('done'));
    await act(async () => { router.history.back(); await router.load(); });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await act(async () => { router.history.push('/demo?edit=new'); await router.load(); });
    const again = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    expect((within(again).getByRole('textbox', { name: strings['edit.name'] }) as HTMLInputElement).value).toBe('');
    expect(outcomeIn(again) ?? null).not.toBe('done');
  });
});

describe('demo: a save that may have gone through has a warned way out', () => {
  it('Stop tracking asks first, then lets go of the create shown, and the form can send again', async () => {
    await renderPage(page, { path: '/demo?edit=new' });
    const d = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(d).getByRole('textbox', { name: strings['edit.name'] }), 'fresh-2');
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(outcomeIn(d)).toBe('pending'));
    await userEvent.click(within(d).getByRole('button', { name: strings['edit.stop'] }));
    const ask = await screen.findByRole('alertdialog', { name: strings['edit.stopTitle'] });
    expect(outcomeIn(d)).toBe('pending');
    await userEvent.click(within(ask).getByRole('button', { name: strings['edit.stopConfirm'] }));
    await waitFor(() => expect(outcomeIn(d) ?? null).not.toBe('pending'));
    const form = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    expect(within(form).queryByRole('button', { name: strings['edit.stop'] })).toBeNull();
    await userEvent.click(within(form).getByRole('button', { name: strings['edit.save'] }));
    await waitFor(() => expect(w.sent).toHaveLength(2));
  });

  it('a stop or a proof acts on the save it was shown for, never on a later save of the same target', () => {
    const shown: Data.Attempt = { vars: { id: 'new', name: 'one', ref: 'demo-1' }, outcome: 'pending' };
    const later: Data.Attempt = { vars: { id: 'new', name: 'two', ref: 'demo-2' }, outcome: 'pending' };
    const { result } = renderHook(() => useAttempts('acct'));
    act(() => keepAttempt('acct', 'new', shown));
    act(() => keepAttempt('acct', 'new', later));
    act(() => replaceShown('acct', 'new', shown, undefined));
    act(() => replaceShown('acct', 'new', shown, { vars: shown.vars, outcome: 'done' }));
    expect(result.current.get('new')).toBe(later);
    act(() => replaceShown('acct', 'new', later, undefined));
    expect(result.current.get('new')).toBeUndefined();
  });
});

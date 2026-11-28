// Vitest: the __ID__ page's logic and its interaction in the fixture states it renders. Add a case for each state you add.
import { describe, expect, it, vi } from 'vitest';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import formStrings from '@kit/forms/forms.strings.en.json';
import type * as ToastModule from '@kit/states/Toast';
import type { Item } from './data';
import { fixtureStore } from '@app/fixtures';
import { cleanup, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { attentionRank, readBackVerdict, sameAsSent } from './logic';
import type * as Logic from './logic';
import fixtures from './fixtures';
import page from './page';
import strings from './strings.en.json';

// The create key a create sends (logic.ts newCreateKey), fixed so the 'save-landed' list can hold the row it made.
const createKey = vi.hoisted(() => ({ next: 'fixture-create-key' }));
// The rows the many-state list shows (a slow read keeps them on screen while it runs).
const listed = (fixtures.states['save-unknown'].items as unknown as { data: Item[] }).data;
vi.mock('./logic', async (importOriginal) => ({ ...(await importOriginal<typeof Logic>()), newCreateKey: () => createKey.next }));
// The toasts the page opened (each still shown as usual): a test presses a leave toast's Check again through its action.
type Shown = Parameters<typeof ToastModule.showToast>[0];
const toasts = vi.hoisted(() => ({ shown: [] as Shown[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const real = await orig<typeof ToastModule>();
  return { ...real, showToast: (c: Shown) => { toasts.shown.push(c); return real.showToast(c); } };
});

describe('__ID__ logic', () => {
  it('a read-back proves a save only when it can tell (readBackVerdict)', () => {
    const row = (id: string, name: string, createKey?: string): Item => ({ id, name, status: 'active', owner: 'Ada', updatedAt: '2026-10-22T12:00:00Z', sizeBytes: 1, ...(createKey ? { createKey } : {}) });
    const rows = [row('a', 'atlas'), row('b', 'boreal')];
    // A rename: shown (done); under another name or gone, the read cannot tell (another writer may have renamed the
    // row after this rename landed), so it stays unknown. There is no "not applied" verdict.
    expect(readBackVerdict({ id: 'a', name: 'atlas' }, rows)).toBe('done');
    expect(readBackVerdict({ id: 'a', name: 'other' }, rows)).toBe('unknown');
    expect(readBackVerdict({ id: 'z', name: 'atlas' }, rows)).toBe('unknown');
    // A create proves itself only by its own key or the id its answer named: a sole new same-name row (another
    // writer's create looks the same) stays unknown, and no row at all never lifts the lock (it may still land).
    expect(readBackVerdict({ id: 'new', name: 'cinder', createKey: 'k1' }, [...rows, row('c', 'cinder')])).toBe('unknown');
    expect(readBackVerdict({ id: 'new', name: 'cinder', createKey: 'k1' }, rows)).toBe('unknown');
    expect(readBackVerdict({ id: 'new', name: 'cinder', createKey: 'k1' }, [...rows, row('c', 'cinder', 'k2')])).toBe('unknown');
    expect(readBackVerdict({ id: 'new', name: 'cinder', createKey: 'k1' }, [...rows, row('c', 'cinder', 'k1')])).toBe('done');
    expect(readBackVerdict({ id: 'new', name: 'atlas' }, [...rows, row('c', 'atlas')], 'c')).toBe('done');
    // The answer named a row that the read does not hold, and a same-name row is there: not proved.
    expect(readBackVerdict({ id: 'new', name: 'atlas' }, [...rows, row('c', 'atlas')], 'gone')).toBe('unknown');
  });

  it('a row read back shows a save only when it holds what the save sent (sameAsSent: the one proof every check uses)', () => {
    const row = (name: string): Item => ({ id: 'a', name, status: 'active', owner: 'Ada', updatedAt: '2026-10-22T12:00:00Z', sizeBytes: 1 });
    // The fixture API stores the name as sent: only that name proves it. A page whose API folds case or trims puts
    // that same canonical form in sameAsSent, never a looser match.
    expect(sameAsSent({ id: 'a', name: 'atlas' }, row('atlas'))).toBe(true);
    expect(sameAsSent({ id: 'a', name: 'atlas' }, row('Atlas'))).toBe(false);
    expect(sameAsSent({ id: 'a', name: 'atlas' }, row('atlas '))).toBe(false);
  });

  it('ranks attention first', () => {
    expect(['active', 'failed', 'paused'].map((s) => attentionRank(s as 'active')).sort()).toEqual([0, 1, 2]);
    expect(attentionRank('failed')).toBeLessThan(attentionRank('active'));
  });
});

describe('__ID__ page', () => {
  it('lists items and opens one with the keyboard', async () => {
    const { router } = await renderPage(page, { path: '/__ID__?sort=name' });
    const table = await screen.findByRole('table', { name: strings.title });
    await within(table).findByRole('row', { name: /atlas-1\b/ });
    const rows = within(table).getAllByRole('row');
    expect(rows.length).toBeGreaterThan(5);
    const first = rows[1];
    if (!first) throw new Error('no data row');
    first.focus();
    await userEvent.keyboard('{Enter}');
    expect(router.state.location.search).toMatchObject({ sel: 'item-01' });
  });

  it('shows the empty state', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['empty.title'])).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('shows the detail of a deep-linked item', async () => {
    await renderPage(page, { path: '/__ID__?sel=item-02' });
    expect(await screen.findByText(strings['detail.facts'])).toBeInTheDocument();
  });

  it('a create is proved only by a new row: a same-name row already there never reads Saved', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(dialog).getByLabelText(strings['edit.name']), 'atlas-1');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    await userEvent.click(await within(dialog).findByRole('button', { name: kit['outcome.pending.check'] }));
    // The read-back holds only the old atlas-1: it cannot tell a create that did not land from one merged into it, so
    // the outcome stays unknown (Check again, no Save) and nothing says Saved.
    // Let the read-back finish (instant fixtures), then the outcome is still unknown.
    await new Promise((r) => setTimeout(r, 100));
    expect(await within(dialog).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect(within(dialog).queryByText(kit['form.saved'])).toBeNull();
  });

  it('a create no row shows yet stays unknown; the banner\'s Stop tracking asks first: Cancel keeps the lock, confirming frees it', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(dialog).getByLabelText(strings['edit.name']), 'zephyr-9');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    await userEvent.click(await within(dialog).findByRole('button', { name: kit['outcome.pending.check'] }));
    await new Promise((r) => setTimeout(r, 100));
    // No row is not proof: the create may still land.
    expect(await within(dialog).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    await userEvent.click(within(dialog).getByRole('button', { name: kitStates['err.stopTracking'] }));
    const ask = await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(within(dialog).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole('button', { name: kitStates['err.stopTracking'] }));
    const ask2 = await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] });
    await userEvent.click(within(ask2).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await waitFor(() => expect(within(dialog).queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull());
    expect(within(dialog).queryByText(kit['form.saved'])).toBeNull();
  });

  it('a lost create proves itself by its own key; another writer\'s same-name row (another key) never does', async () => {
    for (const [key, saved] of [['fixture-create-key', true], ['another-create-key', false]] as const) {
      createKey.next = key;
      await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=new' });
      const dialog = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
      await userEvent.type(within(dialog).getByLabelText(strings['edit.name']), 'zephyr-9');
      await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
      await within(dialog).findByRole('button', { name: kit['outcome.pending.check'] });
      // The list now holds one new zephyr-9, made with the key 'fixture-create-key'.
      fixtureStore.set({ state: 'save-landed' });
      await userEvent.click(within(dialog).getByRole('button', { name: kit['outcome.pending.check'] }));
      if (saved) expect(await within(dialog).findByText(kit['form.saved'])).toBeInTheDocument();
      else {
        await new Promise((r) => setTimeout(r, 100));
        expect(within(dialog).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
        expect(within(dialog).queryByText(kit['form.saved'])).toBeNull();
      }
      cleanup();
    }
    createKey.next = 'fixture-create-key';
  });

  it('a read showing the row under another name keeps the rename unknown: Check again and Stop tracking stay, Save stays off', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    // The read shows item-02 under its old name: that never proves the rename was not applied.
    await userEvent.click(await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] }));
    expect(await within(await open()).findByText(strings['edit.resultUnknown'])).toBeInTheDocument();
    const again = await open();
    expect(within(again).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });

  it('a pending rename keeps its drawer and Check again when the list read fails and holds no rows', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    fixtureStore.set({ state: 'error' });
    await userEvent.click(await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] }));
    await new Promise((r) => setTimeout(r, 100));
    const again = await open();
    expect(within(again).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });

  it('a read-back that answers after its attempt was stopped and replaced changes nothing about the new one', async () => {
    const { queryClient } = await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const rename = async (to: string) => {
      const field = within(await open()).getByLabelText(strings['edit.name']);
      await userEvent.clear(field);
      await userEvent.type(field, to);
      await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
      await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    };
    await rename('renamed');
    // The next read is slow (the list stays shown meanwhile); while it runs, the first rename is stopped (warned) and a
    // second one sent.
    queryClient.setQueryData(['fx', '__ID__', 'items', 'save-unknown-slow', 'instant'], listed);
    fixtureStore.set({ state: 'save-unknown-slow' });
    await userEvent.click(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] }));
    await userEvent.click(within(await open()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await rename('renamed-again');
    // The slow read answers for the FIRST rename after it was stopped and replaced: it must not touch the second.
    await new Promise((r) => setTimeout(r, 1200));
    expect(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(await open()).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
  });

  it('an open Stop tracking question closes, and runs nothing, once a read settles the attempt it was asked for', async () => {
    const { queryClient } = await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    queryClient.setQueryData(['fx', '__ID__', 'items', 'save-renamed-slow', 'instant'], listed);
    fixtureStore.set({ state: 'save-renamed-slow' });
    // Check again is out (900 ms) when the question opens; its read shows item-02 under the sent name (the rename
    // landed), so the attempt the question was asked for is settled under it.
    await userEvent.click(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] }));
    await userEvent.click(within(await open()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), { timeout: 2000 });
    // Settled by the read, not by the question: the banner is gone and the form is back.
    expect(await within(await open()).findByRole('button', { name: strings['edit.save'] })).toBeInTheDocument();
    expect(within(await open()).queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
  });

  it('a rename whose row disappears keeps its Check again in its drawer, and a read without the row proves nothing', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    // The list now answers without the row (another writer removed it).
    fixtureStore.set({ state: 'empty' });
    await userEvent.click(await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] }));
    await screen.findByText(strings['empty.title']);
    const again = await open();
    expect(await within(again).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });

  it('in the default preview a save says Saved with a clean draft, and the next New drawer starts without it', async () => {
    await renderPage(page, { path: '/__ID__?edit=new' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(dialog).getByLabelText(strings['edit.name']), 'zephyr-1');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    expect(await within(dialog).findByText(kit['form.saved'])).toBeInTheDocument();
    expect(within(dialog).queryByText(kit['form.unsaved'])).toBeNull();
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name: strings['action.new'] }));
    const fresh = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    expect((within(fresh).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('');
    expect(within(fresh).queryByText(kit['form.saved'])).toBeNull();
  });

  it('in the default preview a rename says Saved and leaves no unsaved draft', async () => {
    await renderPage(page, { path: '/__ID__?edit=item-02' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(dialog).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    expect(await within(dialog).findByText(kit['form.saved'])).toBeInTheDocument();
    expect(within(dialog).queryByText(kit['form.unsaved'])).toBeNull();
  });

  it('the leave toast\'s Check again answers as the kit reads it: false when the list cannot be read, true once a read settles the save', async () => {
    toasts.shown.length = 0;
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?sort=name&edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    await userEvent.click(within(await open()).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // The kit's leave toast, a tick after the drawer went.
    const leave = () => toasts.shown.find((c) => c.tone === 'unknown' && c.title === formStrings['outcome.toastTitle']);
    await waitFor(() => expect(leave()?.action).toBeDefined());
    const press = () => leave()!.action!.onAction();
    // A failed read: "Couldn't check" (false), the outcome still unknown.
    fixtureStore.set({ state: 'error' });
    expect(await press()).toBe(false);
    // A read that shows item-02 under its old name cannot tell (another writer may have renamed it back after this
    // rename landed): still unknown (undefined), the toast stays.
    fixtureStore.set({ state: 'save-unknown' });
    expect(await press()).toBeUndefined();
    // A read that shows the sent name settles it: the toast closes. (The gone page's reads answer from the state it
    // was mounted in, so that state answers what the renamed one holds for this read.)
    const state = fixtures.states['save-unknown'] as Record<string, unknown>;
    const kept = state.items;
    state.items = (fixtures.states['save-renamed'] as Record<string, unknown>).items;
    try {
      expect(await press()).toBe(true);
    } finally {
      state.items = kept;
    }
    // Asked again for that settled save: nothing is tracked any more, so it closes too.
    expect(await press()).toBe(true);
  });

  it('a Check again still out for a stopped attempt never shows the next attempt as checking', async () => {
    const { queryClient } = await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const rename = async (to: string) => {
      const field = within(await open()).getByLabelText(strings['edit.name']);
      // Pasted, not typed key by key: the second attempt goes out while the first one's read is still out (it never answers).
      await userEvent.clear(field);
      field.focus();
      await userEvent.paste(to);
      await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
      return within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    };
    await rename('renamed');
    queryClient.setQueryData(['fx', '__ID__', 'items', 'save-unknown-held', 'instant'], listed);
    fixtureStore.set({ state: 'save-unknown-held' });
    // The first attempt's Check again is out (its read never answers): it is busy.
    await userEvent.click(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] }));
    expect(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] })).toHaveAttribute('data-pending', 'true');
    await userEvent.click(within(await open()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    // The second attempt, sent while that read is still out: its own Check again is not busy.
    const second = await rename('renamed-again');
    expect(second).not.toHaveAttribute('data-pending');
  });

  it('closing the drawer keeps an unknown save: reopening its item offers Check again, never Save', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?sel=item-02&edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    await userEvent.click(within(await open()).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Reopen from the item's own detail pane.
    await userEvent.click(await screen.findByRole('button', { name: strings['action.edit'] }));
    const again = await open();
    expect(await within(again).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });

  it('an edit link to an item that is gone says so and offers no Save (never a create)', async () => {
    await renderPage(page, { path: '/__ID__?edit=item-gone' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.title'] });
    expect(await within(dialog).findByText(strings['edit.notFound'])).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect(within(dialog).queryByLabelText(strings['edit.name'])).toBeNull();
  });

  it('a held rename whose row is gone keeps a place on the page once its drawer is closed: Check again, Open, and Stop tracking asked first', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?sel=item-02&edit=item-02' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    await userEvent.click(within(await open()).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Another writer removes the row: nothing in the list opens its drawer any more.
    fixtureStore.set({ state: 'save-unknown-gone' });
    const title = strings['held.title'].replace('{{name}}', 'renamed');
    const band = async () => (await screen.findByText(title)).closest('[data-outcome="pending"]') as HTMLElement;
    expect(within(await band()).getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    // Check again reads the list: a list without the row proves nothing, and the band says so.
    await userEvent.click(within(await band()).getByRole('button', { name: kit['outcome.pending.check'] }));
    expect(await within(await band()).findByText(strings['edit.resultUnknown'])).toBeInTheDocument();
    // Open brings back the held drawer (the band steps aside): Check again and the sent name, never Save.
    await userEvent.click(within(await band()).getByRole('button', { name: strings['held.open'] }));
    const again = await open();
    expect(await within(again).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
    expect(screen.queryByText(title)).toBeNull();
    await userEvent.click(within(again).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    // Stop tracking asks first: Escape keeps the hold; confirming frees this save, and saving is open again.
    await userEvent.click(within(await band()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await band()).toBeInTheDocument();
    await userEvent.click(within(await band()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(within(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await waitFor(() => expect(screen.queryByText(title)).toBeNull());
    await userEvent.click(screen.getAllByRole('button', { name: strings['action.new'] })[0] as HTMLElement);
    const fresh = await screen.findByRole('dialog', { name: strings['edit.newTitle'] });
    await userEvent.type(within(fresh).getByLabelText(strings['edit.name']), 'zephyr-9');
    expect(isOff(within(fresh).getByRole('button', { name: strings['edit.save'] }))).toBe(false);
  });
});

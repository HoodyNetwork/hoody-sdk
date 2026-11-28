// Vitest: the __ID__ page's logic and its interaction in the fixture states it renders. Add a case for each state you add.
import { describe, expect, it, vi } from 'vitest';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import type * as ToastModule from '@kit/states/Toast';
import { fixtureStore } from '@app/fixtures';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import fixtures from './fixtures';
import { canRename, sameAsSent } from './logic';
import page from './page';
import strings from './strings.en.json';

// The toasts the page opened (each still shown as usual): a test presses a leave toast's Check again through its action.
type Shown = Parameters<typeof ToastModule.showToast>[0];
const toasts = vi.hoisted(() => ({ shown: [] as Shown[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const real = await orig<typeof ToastModule>();
  return { ...real, showToast: (c: Shown) => { toasts.shown.push(c); return real.showToast(c); } };
});
// The kit's leave toast (tone unknown), a tick after its place went.
const leaveToast = () => toasts.shown.find((c) => c.tone === 'unknown' && c.action !== undefined);

describe('__ID__ logic', () => {
  it('sends a rename only when the trimmed name changed', () => {
    expect(canRename('atlas', 'atlas-2')).toBe(true);
    expect(canRename('atlas', ' atlas ')).toBe(false);
    expect(canRename('atlas', '   ')).toBe(false);
  });
  it('a read proves a rename only when it is the record renamed and holds the sent name, exactly', () => {
    const sent = { id: 'r1', name: 'atlas-2' };
    expect(sameAsSent(sent, { id: 'r1', name: 'atlas-2' })).toBe(true);
    expect(sameAsSent(sent, { id: 'r1', name: 'atlas' })).toBe(false);
    expect(sameAsSent(sent, { id: 'r1', name: 'Atlas-2' })).toBe(false);
    expect(sameAsSent(sent, { id: 'r2', name: 'atlas-2' })).toBe(false);
  });
});

describe('__ID__ page', () => {
  it('shows the record with its facts rail', async () => {
    await renderPage(page, {});
    expect(await screen.findByRole('heading', { name: 'atlas' })).toBeInTheDocument();
    expect(screen.getByText(strings['aside.title'])).toBeInTheDocument();
  });

  it('shows the compact empty state of a record without activity', async () => {
    await renderPage(page, { state: 'empty', path: '/__ID__?tab=activity' });
    expect(await screen.findByText(strings['activity.empty'])).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('opens the edit drawer from the URL', async () => {
    await renderPage(page, { path: '/__ID__?edit=1' });
    expect(await screen.findByRole('dialog', { name: strings['edit.title'] })).toBeInTheDocument();
  });

  it('closing the drawer keeps an unknown rename: reopening it offers Check again, never Save', async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=1' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    await userEvent.click(within(await open()).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name: strings['action.edit'] }));
    const again = await open();
    expect(await within(again).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });
  // A lost rename, typed and sent: its drawer, still open, with the banner showing.
  const sendLost = async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=1' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    return open;
  };

  it('a read of the record under another name keeps the rename unknown: Check again and Stop tracking stay, Save stays off', async () => {
    const open = await sendLost();
    // The read shows the record under its old name: that never proves the rename was not applied.
    await userEvent.click(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] }));
    expect(await within(await open()).findByText(strings['edit.resultUnknown'])).toBeInTheDocument();
    const again = await open();
    expect(within(again).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(again).getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
    // A read of the record under the sent name proves it: Saved. (The state in place answers what the renamed one
    // holds, so the page does not load again under another state.)
    const state = fixtures.states['save-unknown'] as Record<string, unknown>;
    const kept = state.record;
    state.record = (fixtures.states['save-renamed'] as Record<string, unknown>).record;
    try {
      await userEvent.click(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] }));
      expect(await within(await open()).findByText(kit['form.saved'])).toBeInTheDocument();
      expect(within(await open()).queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    } finally {
      state.record = kept;
    }
  });

  it('Stop tracking asks first (the kit question): cancelling keeps the rename locked, confirming frees the attempt shown', async () => {
    const open = await sendLost();
    await userEvent.click(within(await open()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(within(await open()).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(within(await open()).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
    await userEvent.click(within(await open()).getByRole('button', { name: kitStates['err.stopTracking'] }));
    const ask = await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await waitFor(() => expect(within(screen.getByRole('dialog', { name: strings['edit.title'] })).queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull());
    // The form is free again with what the person typed: Save is back.
    expect(await within(await open()).findByRole('button', { name: strings['edit.save'] })).toBeInTheDocument();
    expect((within(await open()).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });

  for (const lost of ['loading', 'error'] as const) {
    it(`a read that loses the record (${lost}) keeps the unknown rename on the page with Check again and Stop tracking; back, its drawer still holds it`, async () => {
      const open = await sendLost();
      fixtureStore.set({ state: lost });
      await new Promise((r) => setTimeout(r, 100));
      // No record, no drawer: the rename is on the page itself, with its way out.
      expect(screen.queryByRole('dialog', { name: strings['edit.title'] })).toBeNull();
      // (Scoped to the page's banner: the drawer that went leaves the kit's leave toast too.)
      const band = (await screen.findByText(strings['edit.known'])).closest('[data-outcome="pending"]') as HTMLElement;
      expect(band).not.toBeNull();
      expect(within(band).getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
      expect(within(band).getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
      // The record is back: the drawer still holds the rename; nothing can be saved over it.
      fixtureStore.set({ state: 'save-unknown' });
      const again = await open();
      expect(await within(again).findByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
      expect(within(again).queryByRole('button', { name: strings['edit.save'] })).toBeNull();
      expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
    });
  }

  it('in the default preview a rename says Saved and leaves no unsaved draft', async () => {
    await renderPage(page, { path: '/__ID__?edit=1' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(dialog).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    expect(await within(dialog).findByText(kit['form.saved'])).toBeInTheDocument();
    expect(within(dialog).queryByText(kit['form.unsaved'])).toBeNull();
    // Closed and reopened, the draft starts from the accepted name: nothing unsaved, no offer to save the old name back.
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name: strings['action.edit'] }));
    const again = await screen.findByRole('dialog', { name: strings['edit.title'] });
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
    expect(within(again).queryByText(kit['form.unsaved'])).toBeNull();
  });

  it('the leave toast\'s Check again answers as the kit reads it: false when the record cannot be read, true once a read settles the rename', async () => {
    toasts.shown.length = 0;
    await renderPage(page, { state: 'save-unknown', path: '/__ID__?edit=1' });
    const open = () => screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(await open()).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(await open()).getByRole('button', { name: strings['edit.save'] }));
    await within(await open()).findByRole('button', { name: kit['outcome.pending.check'] });
    await userEvent.click(within(await open()).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(leaveToast()).toBeDefined());
    const press = () => leaveToast()!.action!.onAction();
    // A failed read: "Couldn't check" (false), the rename still unknown.
    fixtureStore.set({ state: 'error' });
    expect(await press()).toBe(false);
    // A read of the record under its old name cannot tell (another writer may have renamed it back after this rename
    // landed): still unknown (undefined), the toast stays.
    fixtureStore.set({ state: 'save-unknown' });
    expect(await press()).toBeUndefined();
    // A read of the record under the sent name settles it: the toast closes. (The gone page's reads answer from the
    // state it was mounted in, so that state answers what the renamed one holds for this read.)
    const state = fixtures.states['save-unknown'] as Record<string, unknown>;
    const kept = state.record;
    state.record = (fixtures.states['save-renamed'] as Record<string, unknown>).record;
    try {
      expect(await press()).toBe(true);
    } finally {
      state.record = kept;
    }
    // Asked again for that settled rename: nothing is tracked any more, so it closes too.
    expect(await press()).toBe(true);
  });

  it('a drawer reopened after Saved does not say Saved again: nothing was saved in it', async () => {
    await renderPage(page, { path: '/__ID__?edit=1' });
    const dialog = await screen.findByRole('dialog', { name: strings['edit.title'] });
    const field = within(dialog).getByLabelText(strings['edit.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['edit.save'] }));
    expect(await within(dialog).findByText(kit['form.saved'])).toBeInTheDocument();
    await userEvent.click(within(dialog).getAllByRole('button', { name: 'Close' })[0] as HTMLElement);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name: strings['action.edit'] }));
    const again = await screen.findByRole('dialog', { name: strings['edit.title'] });
    await new Promise((r) => setTimeout(r, 100));
    expect(within(again).queryByText(kit['form.saved'])).toBeNull();
    expect((within(again).getByLabelText(strings['edit.name']) as HTMLInputElement).value).toBe('renamed');
  });
});

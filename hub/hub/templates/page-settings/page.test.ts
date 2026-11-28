// Vitest: the __ID__ page's logic and its interaction in the fixture states it renders. Add a case for each state you add.
import { describe, expect, it, vi } from 'vitest';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import kitOverlays from '@kit/overlays/strings.en.json';
import type * as ToastModule from '@kit/states/Toast';
import { fixtureStore } from '@app/fixtures';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import fixtures from './fixtures';
import { isDirty, sameAsSent } from './logic';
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
  const saved = { name: 'Personal', region: 'eu' as const, emailAlerts: true };
  it('is dirty only when a value changed', () => {
    expect(isDirty(saved, { ...saved })).toBe(false);
    expect(isDirty(saved, { ...saved, name: ' Personal ' })).toBe(false);
    expect(isDirty(saved, { ...saved, region: 'us' })).toBe(true);
    expect(isDirty(saved, { ...saved, emailAlerts: false })).toBe(true);
  });
  it('a read proves a save only when it holds every value that was sent, exactly', () => {
    const read = { ...saved, channels: [] };
    expect(sameAsSent(saved, read)).toBe(true);
    expect(sameAsSent({ ...saved, name: 'Renamed' }, read)).toBe(false);
    expect(sameAsSent(saved, { ...read, name: 'personal' })).toBe(false);
    expect(sameAsSent(saved, { ...read, region: 'us' })).toBe(false);
    expect(sameAsSent(saved, { ...read, emailAlerts: false })).toBe(false);
  });
});

describe('__ID__ page', () => {
  it('shows the sections without a save bar', async () => {
    await renderPage(page, {});
    expect(await screen.findByLabelText(strings['field.name'])).toHaveValue('Personal');
    expect(screen.queryByRole('button', { name: strings.save })).toBeNull();
  });

  it('shows the compact empty state of a section', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['channels.empty'])).toBeInTheDocument();
  });

  it('shows the error state with a retry', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
  it('in the default preview a save says Saved and the save bar leaves no unsaved draft', async () => {
    await renderPage(page, {});
    const field = await screen.findByLabelText(strings['field.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'Renamed');
    await userEvent.click(await screen.findByRole('button', { name: strings.save }));
    expect(await screen.findByText(kit['form.saved'])).toBeInTheDocument();
    expect(screen.queryByText(kit['form.unsaved'])).toBeNull();
  });

  it('the leave toast\'s Check again answers as the kit reads it: false when the settings cannot be read, true once a read settles the save', async () => {
    toasts.shown.length = 0;
    const { unmount } = await renderPage(page, { state: 'save-unknown', path: '/__ID__' });
    const field = await screen.findByLabelText(strings['field.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(await screen.findByRole('button', { name: strings.save }));
    await screen.findAllByRole('button', { name: kit['outcome.pending.check'] });
    // The page goes while the save is unknown: the kit's leave toast keeps its Check again.
    unmount();
    await waitFor(() => expect(leaveToast()).toBeDefined());
    const press = () => leaveToast()!.action!.onAction();
    // The page is gone, so its Check again reads under the state it was mounted in: that state's answer is swapped in
    // place (there is no page left to load again).
    const state = fixtures.states['save-unknown'] as Record<string, unknown>;
    const kept = state.settings;
    state.settings = { error: 'server' };
    try {
      expect(await press()).toBe(false);
    } finally {
      state.settings = kept;
    }
    // The settings as they were cannot tell (another writer may have changed the name back after this save landed):
    // still unknown (undefined), the toast stays.
    expect(await press()).toBeUndefined();
    // Settings that carry what was sent settle it: the toast closes.
    state.settings = (fixtures.states['save-renamed'] as Record<string, unknown>).settings;
    try {
      expect(await press()).toBe(true);
    } finally {
      state.settings = kept;
    }
  });

  // A lost save, typed and sent: the banner in the save bar's place.
  const sendLost = async () => {
    await renderPage(page, { state: 'save-unknown', path: '/__ID__' });
    const field = await screen.findByLabelText(strings['field.name']);
    await userEvent.clear(field);
    await userEvent.type(field, 'renamed');
    await userEvent.click(await screen.findByRole('button', { name: strings.save }));
    await screen.findByText(strings['save.known']);
  };

  it('settings read back with another value keep the save unknown: Check again and Stop tracking stay, Save stays off', async () => {
    await sendLost();
    // The read shows the name as it was: that never proves the save was not applied.
    await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
    expect(await screen.findByText(strings['save.resultUnknown'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.save })).toBeNull();
    // The settings now hold what was sent: the page reads them again (loading, then the form), the save still held
    // through it, and Check again proves it: Saved.
    fixtureStore.set({ state: 'save-renamed' });
    await new Promise((r) => setTimeout(r, 100));
    await userEvent.click(await screen.findByRole('button', { name: kit['outcome.pending.check'] }));
    expect(await screen.findByText(kit['form.saved'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
  });

  for (const lost of ['loading', 'error'] as const) {
    it(`a read that loses the settings (${lost}) keeps the unknown save: its banner and Stop tracking stay, and Save is not free once they are back`, async () => {
      await sendLost();
      fixtureStore.set({ state: lost });
      await new Promise((r) => setTimeout(r, 100));
      // The form is gone with the settings; the save is not.
      expect(screen.queryByLabelText(strings['field.name'])).toBeNull();
      expect(await screen.findByText(strings['save.known'])).toBeInTheDocument();
      expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
      // The settings come back: the form shows what was sent, still held; nothing can be saved over it.
      fixtureStore.set({ state: 'save-unknown' });
      expect(await screen.findByLabelText(strings['field.name'])).toHaveValue('renamed');
      expect(screen.getByText(strings['save.known'])).toBeInTheDocument();
      expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: strings.save })).toBeNull();
    });
  }

  it('Stop tracking asks first (the kit question): cancelling keeps the save locked, confirming frees the attempt shown', async () => {
    await sendLost();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings.save })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    const ask = await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull());
    // The form is free again with what the person typed: the save bar is back with Save.
    expect(await screen.findByRole('button', { name: strings.save })).toBeInTheDocument();
    expect(screen.getByLabelText(strings['field.name'])).toHaveValue('renamed');
  });

  // A delete whose answer never came, typed and confirmed: the dialog closes and the page's notice holds it.
  const deleteLost = async () => {
    await renderPage(page, { state: 'delete-unknown', path: '/__ID__' });
    await userEvent.click(await screen.findByRole('button', { name: strings['danger.deleteAction'] }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.type(within(dialog).getByLabelText(kitOverlays.typeToConfirm.replace('{{text}}', 'Personal')), 'Personal');
    await userEvent.click(within(dialog).getByRole('button', { name: strings['danger.deleteAction'] }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(await screen.findByText(strings['delete.known'])).toBeInTheDocument();
  };

  it('an unknown delete is held in the page notice with Check again; settings still there prove nothing, "not found" proves it', async () => {
    await deleteLost();
    expect(screen.getByText(strings['delete.checkLine'])).toBeInTheDocument();
    expect(screen.getByText(strings['delete.stopLine'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    // The delete cannot be sent again while it is held: the button says why (the kit's soft disable).
    const del = screen.getByRole('button', { name: strings['danger.deleteAction'] });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    await userEvent.click(del);
    expect(screen.queryByRole('alertdialog')).toBeNull();
    // The settings are still there: that cannot tell (the delete may land yet), so it stays unknown.
    await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.getByText(strings['delete.known'])).toBeInTheDocument();
    // The settings read answers "not found": the delete went through, and the notice goes. (The answer is swapped in
    // place: a state switch would load the page again under another key.)
    const state = fixtures.states['delete-unknown'] as Record<string, unknown>;
    const kept = state.settings;
    state.settings = { error: 'not_found' };
    try {
      await userEvent.click(screen.getByRole('button', { name: kit['outcome.pending.check'] }));
      await waitFor(() => expect(screen.queryByText(strings['delete.known'])).toBeNull());
      expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    } finally {
      state.settings = kept;
    }
  });

  it('a read that loses the settings keeps the unknown delete: its notice and Stop tracking stay', async () => {
    await deleteLost();
    fixtureStore.set({ state: 'error' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByLabelText(strings['field.name'])).toBeNull();
    expect(await screen.findByText(strings['delete.known'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kit['outcome.pending.check'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
  });

  it('Stop tracking an unknown delete asks first, then frees it: no Check again, and the delete can be confirmed again', async () => {
    await deleteLost();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    const ask = await screen.findByRole('alertdialog', { name: kitStates['outcome.pending.dismissTitle'] });
    await userEvent.click(within(ask).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await waitFor(() => expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull());
    expect(screen.queryByText(strings['delete.known'])).toBeNull();
    const again = screen.getByRole('button', { name: strings['danger.deleteAction'] });
    expect(again).not.toHaveAttribute('aria-disabled', 'true');
    // The confirm stays shut until the person opens it again.
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await userEvent.click(again);
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.type(within(dialog).getByLabelText(kitOverlays.typeToConfirm.replace('{{text}}', 'Personal')), 'Personal');
    expect(within(dialog).getByRole('button', { name: strings['danger.deleteAction'] })).toBeEnabled();
  });
});

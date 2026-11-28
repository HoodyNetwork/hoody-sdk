// Vitest: the __ID__ page's logic and its interaction in the fixture states it renders. Add a case for each state you add.
import { describe, expect, it } from 'vitest';
import kit from '@kit/strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { fixtureStore } from '@app/fixtures';
import { isOff, renderPage, screen, userEvent } from '@app/testing';
import { runsToday } from './logic';
import page from './page';
import strings from './strings.en.json';

describe('__ID__ logic', () => {
  it('sums the runs of the last 24 hours', () => {
    expect(runsToday({ running: 1, failed: 0, perHour: [1, 2, 3] })).toBe(6);
    expect(runsToday({ running: 0, failed: 0, perHour: [] })).toBe(0);
  });
});

describe('__ID__ page', () => {
  it('shows every widget', async () => {
    await renderPage(page, {});
    expect(await screen.findByRole('list', { name: strings['recent.list'] })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['failed.restart'] })).toBeInTheDocument();
  });

  it('shows the compact empty state of each widget', async () => {
    await renderPage(page, { state: 'empty' });
    expect(await screen.findByText(strings['recent.empty'])).toBeInTheDocument();
    expect(screen.getByText(strings['failed.empty'])).toBeInTheDocument();
  });

  it('shows a compact error per widget', async () => {
    await renderPage(page, { state: 'error' });
    expect(await screen.findByText(strings['recent.error'])).toBeInTheDocument();
  });

  it('the default preview answers Restart failed (done), never a missing-fixture failure', async () => {
    await renderPage(page, {});
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    expect(await screen.findByText(kit['outcome.done.title'])).toBeInTheDocument();
    expect(screen.queryByText(kit['outcome.failed.title'])).toBeNull();
  });
  // No answer of this page can tell whether the restart went through, so its band offers only the warned Stop tracking
  // (AGENTS.md "Unknown outcome": dismissOnly): no Check again whose result could only be "still unknown".
  it('an unknown restart says no figure can tell and offers only the warned Stop tracking: no Check again, Restart locked', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
    expect(screen.getByText(strings['restart.stopLine'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings['failed.restart'] }))).toBe(true);
  });

  it('figures read again with no failed run left do not prove the restart (another person may have cleared them)', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    await screen.findByText(strings['restart.known']);
    fixtureStore.set({ state: 'restart-cleared' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByText(kit['outcome.done.title'])).toBeNull();
    expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
  });

  it('Stop tracking asks first (the kit question): cancelling keeps Restart locked, confirming ends that restart', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByText(kitStates['outcome.pending.dismissTitle'])).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(kitStates['outcome.pending.dismissTitle'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings['failed.restart'] }))).toBe(true);
    expect(screen.getByText(strings['restart.known'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByText(strings['restart.known'])).toBeNull();
    expect(isOff(screen.getByRole('button', { name: strings['failed.restart'] }))).toBe(false);
  });

  for (const keep of [false, true]) {
    it(`a failed read of the figures (${keep ? 'the old figures kept' : 'no data'}) proves nothing and never hides the unknown restart`, async () => {
      const { queryClient } = await renderPage(page, { state: 'save-unknown' });
      await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
      await screen.findByText(strings['restart.known']);
      if (keep) queryClient.setQueryData(['fx', '__ID__', 'stats', 'stats-error', 'instant'], { running: 14, failed: 0, perHour: [] });
      fixtureStore.set({ state: 'stats-error' });
      await new Promise((r) => setTimeout(r, 100));
      if (!keep) expect(await screen.findByText(strings['failed.error'])).toBeInTheDocument();
      // The unknown restart is still on show (beside the error too), with its one way out.
      expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
      expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: kit['outcome.pending.check'] })).toBeNull();
      fixtureStore.set({ state: 'save-unknown' });
      await new Promise((r) => setTimeout(r, 100));
      expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
      expect(screen.queryByText(kit['outcome.done.title'])).toBeNull();
    });
  }

  it('the figures loading again never hide the unknown restart: its band and Stop tracking stay', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    await screen.findByText(strings['restart.known']);
    // A state whose figures never answer: the widget shows its loading state from now on.
    fixtureStore.set({ state: 'loading' });
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole('button', { name: strings['failed.restart'] })).toBeNull();
    expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
    expect(screen.getByRole('button', { name: kitStates['err.stopTracking'] })).toBeInTheDocument();
  });

  it('a new restart after Stop tracking is its own attempt: its band shows again, Restart locked again', async () => {
    await renderPage(page, { state: 'save-unknown' });
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    await screen.findByText(strings['restart.known']);
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['failed.restart'] }));
    expect(await screen.findByText(strings['restart.known'])).toBeInTheDocument();
    expect(isOff(screen.getByRole('button', { name: strings['failed.restart'] }))).toBe(true);
  });
});

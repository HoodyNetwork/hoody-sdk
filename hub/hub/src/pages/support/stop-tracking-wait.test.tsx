// Vitest: Stop tracking a held reply waits for storage in view. While the removal waits for the store, the banner, its
// held text and a busy Stop tracking stay; a removal storage refuses keeps them, and one it takes unlocks the text,
// also in a reply box mounted since (the ticket left and opened again while storage confirmed).
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { heldAttempts, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, readChanges, setChangeStoreAdapter, writeChanges } from '@core/change-store';
import kitStates from '@kit/states/strings.en.json';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { clearReleasedDrafts, replyLock, resetUnclaimedForTests } from './data';
import { T_OPEN, T_WAITING, requestLog } from './fixtures';
import { resetPrefillForTests } from './links';
import page from './page';
import strings from './strings.en.json';

const OPEN_ID = String(T_OPEN.id);
const SLOW = { timeout: 20000 };
const TEXT = 'Any news on the invoice?';

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  resetUnclaimedForTests();
  clearReleasedDrafts();
  requestLog.length = 0;
});
afterEach(() => setChangeStoreAdapter(null));

const stopButton = () => screen.getByRole('button', { name: kitStates['err.stopTracking'] });
async function pressStop(): Promise<void> {
  await userEvent.click(stopButton());
  await userEvent.click(await screen.findByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }, SLOW));
}

describe('Support: Stop tracking shows the hold until storage answers', () => {
  it('waiting: banner, held text and a busy Stop tracking stay; refused: they stay; taken: the text unlocks', { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'sendUnknown', path: `/support?sel=${OPEN_ID}` });
    await userEvent.type(await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW), TEXT);
    await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
    await screen.findByText(strings['send.known'], undefined, SLOW);
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))[0]?.inFlight).toBe(false), SLOW);
    const box = screen.getByRole('textbox', { name: strings['reply.label'] });

    // The records move to a store this test controls (the same records), which can refuse a write.
    let stored: string | null = null;
    let refuse = false;
    const list = readChanges();
    setChangeStoreAdapter({
      read: () => stored,
      write(text) {
        if (refuse) return false;
        stored = text;
        return true;
      },
    });
    writeChanges(list ?? []);

    // The store is busy (another tab's turn): the removal waits for it.
    let open: () => void = () => undefined;
    void navigator.locks.request('hub_changes', () => new Promise<void>((r) => { open = r; }));
    await pressStop();
    await act(async () => void (await new Promise((r) => setTimeout(r, 200))));
    expect(screen.getByText(strings['send.known'])).toBeInTheDocument();
    expect(stopButton()).toHaveAttribute('aria-disabled', 'true');
    expect(box).toHaveValue(TEXT);
    expect(box).toHaveAttribute('readonly');

    // Storage refuses the removal: the hold stays, Stop tracking is offered again.
    refuse = true;
    act(() => open());
    await waitFor(() => expect(stopButton()).not.toHaveAttribute('aria-disabled'), SLOW);
    expect(screen.getByText(strings['send.known'])).toBeInTheDocument();
    expect(box).toHaveValue(TEXT);
    expect(heldAttempts(replyLock(OPEN_ID))).toHaveLength(1);

    // Storage takes it: the banner goes and the same text unlocks in place.
    refuse = false;
    await pressStop();
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))).toHaveLength(0), SLOW);
    await waitFor(() => expect(screen.queryByText(strings['send.known'])).toBeNull(), SLOW);
    await waitFor(() => expect(box).not.toHaveAttribute('readonly'), SLOW);
    expect(box).toHaveValue(TEXT);
  });

  it('the ticket left and opened again while storage confirms: the new reply box takes the text', { timeout: 60000 }, async () => {
    const { router } = await renderPage(page, { state: 'sendUnknown', path: `/support?sel=${OPEN_ID}` });
    await userEvent.type(await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW), TEXT);
    await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
    await screen.findByText(strings['send.known'], undefined, SLOW);
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))[0]?.inFlight).toBe(false), SLOW);
    let open: () => void = () => undefined;
    void navigator.locks.request('hub_changes', () => new Promise<void>((r) => { open = r; }));
    await pressStop();
    // Another ticket, then this one again: a new thread and a new reply box, while the removal still waits.
    await act(async () => void (await router.navigate({ href: `/support?sel=${String(T_WAITING.id)}` } as never)));
    await act(async () => void (await router.navigate({ href: `/support?sel=${OPEN_ID}` } as never)));
    await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW);
    act(() => open());
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))).toHaveLength(0), SLOW);
    await waitFor(() => expect(screen.getByRole('textbox', { name: strings['reply.label'] })).not.toHaveAttribute('readonly'), SLOW);
    expect(screen.getByRole('textbox', { name: strings['reply.label'] })).toHaveValue(TEXT);
  });
});

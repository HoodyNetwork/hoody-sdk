// Vitest: the Stop tracking question belongs to the held send it was opened for. While it is open, another send of the
// same reply taking that hold's place (a later incarnation of the lock) closes the question, and nothing is freed.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { heldAttempts, resetAttempts } from '@core/attempts';
import { resetChanges } from '@core/changes';
import { ATTEMPT_PREFIX, CHANGE_STORE_KEY, readChanges, writeChanges } from '@core/change-store';
import kitStates from '@kit/states/strings.en.json';
import { beforeEach, describe, expect, it } from 'vitest';
import { replyLock, resetUnclaimedForTests } from './data';
import { T_OPEN, requestLog } from './fixtures';
import { resetPrefillForTests } from './links';
import page from './page';
import strings from './strings.en.json';

const OPEN_ID = String(T_OPEN.id);
const SLOW = { timeout: 20000 };

beforeEach(() => {
  const kept = readChanges();
  if (kept) writeChanges(kept.filter((r) => !r.id.startsWith(ATTEMPT_PREFIX)));
  resetAttempts();
  resetChanges();
  resetPrefillForTests();
  resetUnclaimedForTests();
  requestLog.length = 0;
});

describe('Support: the Stop tracking question follows its held send', () => {
  it('another incarnation of the held reply closes the open question and frees nothing', { timeout: 60000 }, async () => {
    await renderPage(page, { state: 'sendUnknown', path: `/support?sel=${OPEN_ID}` });
    await userEvent.type(await screen.findByRole('textbox', { name: strings['reply.label'] }, SLOW), 'Any news on the invoice?');
    await userEvent.click(screen.getByRole('button', { name: strings['action.send'] }));
    await screen.findByText(strings['send.known'], undefined, SLOW);
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))[0]?.inFlight).toBe(false), SLOW);
    const first = heldAttempts(replyLock(OPEN_ID))[0]!;

    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    expect(await screen.findByRole('alertdialog', undefined, SLOW)).toBeInTheDocument();

    // The same lock held by a later send: its record's id carries another incarnation.
    const list = readChanges() ?? [];
    writeChanges(list.map((r) => (r.id === first.id ? { ...r, id: `${r.id.slice(0, r.id.lastIndexOf('\u0000') + 1)}later` } : r)));
    // Announced as another tab's write is.
    window.dispatchEvent(new StorageEvent('storage', { key: CHANGE_STORE_KEY }));
    await waitFor(() => expect(heldAttempts(replyLock(OPEN_ID))[0]?.incarnation).toBe('later'), SLOW);

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull(), SLOW);
    expect(heldAttempts(replyLock(OPEN_ID))).toHaveLength(1);
  });
});

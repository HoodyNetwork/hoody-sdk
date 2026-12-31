// Vitest: the button of a download error reads from, or opens, the computer the note is on. After a switch of realm it is gone:
// nothing is downloaded again and no tab opens on the computer that was left.
import { useMemo } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { clearToasts, expectNoWayBack, standing, switchAway, toastButton } from '@app/testing.left';
import { Toaster } from '@kit';
import { toastQueue } from '@kit/states/Toast.store';
import type * as Data from './data';
import page from './page';
import strings from './strings.en.json';

// The answer of a download waits while `held` is set.
const held = vi.hoisted(() => ({ until: null as Promise<void> | null, asked: 0 }));
vi.mock('./data', async (orig) => {
  const real = await orig<typeof Data>();
  return { ...real, useApi: () => { const api = real.useApi(); return useMemo(() => ({ ...api, download: async (...a: Parameters<typeof api.download>) => { held.asked++; await held.until; return api.download(...a); } }), [api]); } };
});

afterEach(() => { held.until = null; held.asked = 0; clearToasts(); vi.restoreAllMocks(); });

async function downloadWeeklyPlan(state: string) {
  const user = userEvent.setup();
  await renderPage(page, { state });
  render(<Toaster />);
  const table = await screen.findByRole('table', { name: strings.table }, { timeout: 8000 });
  const row = await within(table).findByRole('row', { name: /Weekly plan/ }, { timeout: 8000 });
  await user.click(within(row).getByRole('button', { name: 'Row actions' }));
  await user.click(await screen.findByRole('menuitem', { name: strings['action.download'] }));
}

describe('Notes: a download error after a switch of realm', () => {
  it.each([
    ['a failed download', 'downloadFailed', 'toast.downloadFailed', 'action.tryAgain'],
    ['a note too big to download', 'downloadTooBig', 'toast.downloadTooBig', 'action.openNote'],
  ] as const)('%s: the words stay, the button is gone, nothing is read or opened', async (_, state, title, label) => {
    const opened = vi.spyOn(window, 'open').mockImplementation(() => null);
    await downloadWeeklyPlan(state);
    const toast = await standing(strings[title]);
    expect(toastButton(strings[label])).not.toBeNull();
    switchAway();
    await expectNoWayBack(toast, strings[label]);
    expect(opened).not.toHaveBeenCalled();
    expect(toastQueue().visibleToasts).toHaveLength(1);
  });

  it('a switch before the answer: the message, if one comes, has no button', async () => {
    let answer!: () => void;
    held.until = new Promise<void>((res) => { answer = res; });
    await downloadWeeklyPlan('downloadFailed');
    await waitFor(() => expect(held.asked).toBe(1));
    switchAway();
    answer();
    await expectNoWayBack(await standing(strings['toast.downloadFailed']), strings['action.tryAgain']);
  });
});

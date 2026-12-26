// Vitest: Extend rental pressed without a connection. The rental is read again before the send, and offline that read
// waits for the connection (a paused fetch, driven here by the browser's own offline and online events). It ends at once
// as a failed read: nothing is sent or charged, not when the connection comes back either, and the dialog can be closed.
// Only a new press sends.
import { act, isOff, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { resetChanges } from '@core/changes';
import type * as ToastModule from '@kit/states/Toast';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EXT_N12, extendSent, resetExtendFixture } from './fixtures';
import page from './page';
import ext from './parts/ExtendDialog.strings.en.json';

vi.mock('@kit/states/Toast', async (orig) => ({ ...(await orig<typeof ToastModule>()), showToast: () => 't' }));

const T = { timeout: 20000 };
const PATH = `/billing?view=wallet&extend=${EXT_N12}`;
const NAME = ext['ext.titleOf'].replace('{{server}}', 'Swift Otter');
const connection = (is: 'offline' | 'online') => act(async () => void window.dispatchEvent(new Event(is)));
const wait = (ms: number) => act(async () => new Promise((r) => setTimeout(r, ms)));

/** The dialog on a funded wallet, its confirm enabled, and then the connection lost. */
async function openThenOffline() {
  await renderPage(page, { state: 'extend-funded', path: PATH });
  const d = await screen.findByRole('dialog', { name: NAME }, T);
  const b = await within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
  await waitFor(() => expect(isOff(b)).toBe(false), T);
  await connection('offline');
  return { d, b };
}

beforeEach(() => {
  resetChanges();
  resetExtendFixture();
});
afterEach(async () => {
  await connection('online');
  resetExtendFixture();
});

describe('Extend rental: pressed without a connection', { timeout: 60_000 }, () => {
  it('sends nothing when the connection comes back; a new press sends once', async () => {
    const { d, b } = await openThenOffline();
    await userEvent.click(b);
    await wait(300);
    expect(extendSent).toHaveLength(0);
    await connection('online');
    await wait(1000);
    expect(extendSent).toHaveLength(0);
    // The dialog is still there, ready for the person's own press.
    const again = await within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
    await waitFor(() => expect(isOff(again)).toBe(false), T);
    await userEvent.click(again);
    await waitFor(() => expect(extendSent).toHaveLength(1), T);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull(), T);
    expect(extendSent).toHaveLength(1);
  });

  it('says that nothing was sent, a second press offline too, and the dialog can be closed', async () => {
    const { d, b } = await openThenOffline();
    await userEvent.click(b);
    expect(await within(d).findByText(ext['ext.readFailed'])).toBeInTheDocument();
    // The read of the first press still waits: a second press ends the same way.
    const again = await within(d).findByRole('button', { name: ext['ext.confirm'] }, T);
    await userEvent.click(again);
    await wait(300);
    expect(within(d).getByText(ext['ext.readFailed'])).toBeInTheDocument();
    expect(within(d).getByRole('button', { name: ext['ext.confirm'] })).toBeInTheDocument();
    // Two ways out carry that name (the corner and the footer): either closes it.
    await userEvent.click(within(d).getAllByRole('button', { name: ext['ext.close'] })[0]!);
    await waitFor(() => expect(screen.queryByRole('dialog', { name: NAME })).toBeNull(), T);
    await connection('online');
    await wait(1000);
    expect(extendSent).toHaveLength(0);
  });
});

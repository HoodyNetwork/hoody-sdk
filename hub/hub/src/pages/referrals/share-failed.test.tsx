// Referrals' Share button (the device share sheet): a sheet that does not open is said in the link card, beside its
// buttons (Copy link among them), in a status region, never as a toast; a later press that opens clears it, and a
// closed sheet (the person's own cancel) says nothing.
import { afterEach, describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import strings from './strings.en.json';
import page from './page';

let answer: () => Promise<void> = () => Promise.resolve();
const set = (share: unknown) => Object.defineProperty(navigator, 'share', { configurable: true, value: share });

afterEach(() => {
  set(undefined);
});

describe('referrals: the Share button', () => {
  it('a share sheet that does not open is said beside the buttons, and cleared by one that opens', async () => {
    set(() => answer());
    await renderPage(page, { path: '/referrals' });
    const share = await screen.findByRole('button', { name: strings['share.native'] }, { timeout: 8000 });
    answer = () => Promise.reject(new DOMException('blocked', 'NotAllowedError'));
    await userEvent.click(share);
    const said = await screen.findByText(strings['share.failed']);
    expect(said.closest('[role="status"]'), 'announced in a status region').not.toBeNull();
    expect(screen.queryAllByRole('alert').filter((a) => a.textContent?.includes(strings['share.failed']))).toEqual([]);
    answer = () => Promise.resolve();
    await userEvent.click(share);
    await waitFor(() => expect(screen.queryByText(strings['share.failed'])).toBeNull());
  });

  it("the person's own cancel says nothing", async () => {
    set(() => answer());
    answer = () => Promise.reject(new DOMException('cancelled', 'AbortError'));
    await renderPage(page, { path: '/referrals' });
    await userEvent.click(await screen.findByRole('button', { name: strings['share.native'] }, { timeout: 8000 }));
    await new Promise((r) => setTimeout(r, 200));
    expect(screen.queryByText(strings['share.failed'])).toBeNull();
  });
});

// Vitest: an invite code stays in its field until it was taken. A server that refused the press, or whose answer was lost, never costs
// the person the code they typed.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { describe, expect, it, vi } from 'vitest';
import './testWaits';
import page from './page';
import strings from './strings.en.json';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const T = { timeout: 10_000 };
const redeemWith = async (state: string) => {
  await renderPage(page, { state, realm: 'all' });
  const field = await screen.findByLabelText(strings['setup.invite.field'], undefined, T);
  await userEvent.type(field, 'abc123');
  await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
};
const field = () => screen.getByLabelText<HTMLInputElement>(strings['setup.invite.field']);

describe('an invite code after Redeem', () => {
  it('refused by a busy server: it stands in the field, ready to be sent again', async () => {
    await redeemWith('inviteTrouble');
    await waitFor(() => expect(screen.getByRole('button', { name: strings['setup.invite.redeem'] })).not.toHaveAttribute('data-pending'), T);
    await new Promise((r) => setTimeout(r, 300));
    expect(field()).toHaveValue('abc123');
  }, 30_000);

  it('the answer was lost: it stands in the field while nobody knows', async () => {
    await redeemWith('inviteRedeemLost');
    await waitFor(() => expect(document.body.textContent).toMatch(/may have gone through/i), T);
    expect(field()).toHaveValue('abc123');
  }, 30_000);
});

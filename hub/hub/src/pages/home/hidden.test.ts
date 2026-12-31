// Vitest: Home draws no link into a page this load does not serve, and a remount keeps the
// "may have gone through" hold on Redeem.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { setAskForFixtures } from '@kit/ask';
import { sent } from './fixtures';
import { resetActionHolds } from './data';
import page from './page';
import start from './parts/start.strings.en.json';
import strings from './strings.en.json';
import kitStates from '@kit/states/strings.en.json';
import { OFFER } from '../onboarding/fixtures.links';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

const hidden = vi.hoisted(() => new Set<string>());
const setRealm = vi.hoisted(() => vi.fn());
vi.mock('@kit', async (orig) => {
  const kit = await orig<Record<string, unknown>>();
  return {
    ...kit,
    useShellData: () => ({ ...(kit.useShellData as () => object)(), setRealm }),
    usePageLink: (id: string) => (hidden.has(id) ? null : { kind: 'hub', href: `/${id}` }),
    usePageVisible: (id: string) => !hidden.has(id),
  };
});

// The kit's shared paid choices read the page registry directly (not through @kit): hide Billing there too.
vi.mock('../../shell/pageLinks', async (orig) => {
  const links = await orig<Record<string, unknown>>();
  const real = links.usePageLink as (id: string) => unknown;
  return { ...links, usePageLink: (id: string) => (hidden.has(id) ? null : real(id)) };
});

beforeEach(() => {
  setAskForFixtures(true);
  resetActionHolds();
});
afterEach(() => {
  setAskForFixtures(false);
  hidden.clear();
});

describe('home with hidden pages', () => {
  it('offers Get a computer on an empty realm only when computers is served', async () => {
    const shown = await renderPage(page, { state: 'emptyRealm' });
    expect(await screen.findByRole('link', { name: strings['action.getComputer'] })).toBeInTheDocument();
    shown.unmount();
    hidden.add('computers');
    await renderPage(page, { state: 'emptyRealm' });
    await screen.findByText(strings['empty.body']);
    expect(screen.queryByRole('link', { name: strings['action.getComputer'] })).toBeNull();
  });

  it('shows no Bot suggestion or tile when bots is not served', async () => {
    hidden.add('bots');
    await renderPage(page, { state: 'newAccount', realm: 'all' });
    await screen.findByText(start.title);
    expect(screen.queryByRole('link', { name: new RegExp(strings['actions.bot']) })).toBeNull();
  });
});

describe('empty realm', () => {
  it('switches to all realms from Show all realms', async () => {
    await renderPage(page, { state: 'emptyRealm' });
    await userEvent.click(
      await screen.findByRole('button', {
        name: strings['action.showAllRealms'],
      }),
    );
    expect(setRealm).toHaveBeenCalledWith('all');
  });
});

describe('redeem hold', () => {
  it('survives leaving the page and coming back, and a press with a different code sends nothing again', async () => {
    sent.redeem = 0;
    const first = await renderPage(page, { state: 'inviteRedeemLost', realm: 'all' });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field'], undefined, { timeout: 5000 }), 'abc123');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    // The button disables the moment it is pressed; the request and the recorded hold come after. Wait for both.
    await waitFor(() => expect(sent.redeem).toBe(1), { timeout: 10_000 });
    await waitFor(() => expect(document.querySelector('[data-outcome="pending"]')).not.toBeNull(), { timeout: 10_000 });
    expect(screen.getByRole('button', { name: strings['setup.invite.redeem'] })).toBeDisabled();
    // Same boot, same account: the person leaves the page and comes back. It stays loaded, out of sight (shell/recentPages.ts), and the
    // code goes from its field; the lock is core's.
    const field = screen.getByLabelText(strings['setup.invite.field']);
    expect(field).toHaveValue('abc123');
    first.router.history.push('/nowhere');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['setup.invite.field'] })).toBeNull(), { timeout: 5000 });
    await waitFor(() => expect(field).toHaveValue(''), { timeout: 5000 });
    first.router.history.push('/overview');
    const again = await screen.findByRole('textbox', { name: strings['setup.invite.field'] }, { timeout: 5000 });
    expect(again).toHaveValue('');
    expect(sent.redeem).toBe(1);
    // Another code is the same account's redeem: one at a time while an answer is unknown.
    await userEvent.type(again, 'zzz999');
    // The hold is core's, so the remounted page shows it before anything is typed or pressed.
    await waitFor(() => expect(document.querySelector('[data-outcome="pending"]')).not.toBeNull(), { timeout: 10_000 });
    expect(screen.getByRole('button', { name: strings['setup.invite.redeem'] })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    // A send would reach the handler a beat after the press, so let the page settle before counting.
    await act(async () => {
      await new Promise((r) => setTimeout(r, 300));
    });
    expect(sent.redeem).toBe(1);
  }, 30_000);

  // The mailbox case offers the two paid servers (as every state without a server), never a lone Rent button.
  it('offers the paid servers and drops them when Billing is hidden', async () => {
    const shown = await renderPage(page, { state: 'mailbox', realm: 'all' });
    expect(await screen.findByRole('button', { name: OFFER.metal }, { timeout: 10_000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: OFFER.plus })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: strings['setup.rentFirst'] })).toBeNull();
    shown.unmount();
    hidden.add('billing');
    await renderPage(page, { state: 'mailbox', realm: 'all' });
    await screen.findByText(strings['setup.mailbox.title'] ?? /./);
    expect(document.querySelector('[data-offers]')).toBeNull();
    expect(screen.queryByRole('button', { name: OFFER.metal })).toBeNull();
    expect(screen.queryByRole('link', { name: kitStates['availability.get'] })).toBeNull();
  });

  it('shows the load failure once, with a retry', async () => {
    await renderPage(page, { state: 'failed' });
    await screen.findByRole('button', { name: /try again|retry/i });
    expect(screen.getAllByText(strings['failed.title'])).toHaveLength(1);
  });
});

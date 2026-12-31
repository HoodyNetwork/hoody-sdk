// A redeem whose answer was lost stays held until the person's warned Stop tracking: nothing a read shows ties an
// unlocked account to this code. A computer that shows up in the realm meanwhile (shared in, moved in), or a setup
// state past the code (another code, the gate switched off), frees nothing, and the band offers no Check again.
import { answers, containersRoute, freeTierRoute, heldChanges, redeemRoute, reply, type FixtureRule } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { computers } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const api = { other: false, taken: false };
const rules: FixtureRule[] = [
  reply(redeemRoute, answers.pending5xx(502)),
  // The realm's list: empty, then an unrelated computer once `other` is set.
  reply(containersRoute, () => answers.ok({ data: { computers: api.other ? [computers[0]] : [] } }), { when: (r) => r.query.include_expired !== 'true' }),
  // The free-tier gate: still asking for a code until `taken`.
  reply(freeTierRoute, () => answers.ok({ data: api.taken ? { claim_blocked_reason: 'already_claimed', gate_enabled: true } : { claim_blocked_reason: 'invite_required', gate_enabled: true } })),
];

beforeEach(() => { api.other = false; api.taken = false; });

async function heldRedeem() {
  await renderPage(page, { state: 'empty', path: '/computers', rules });
  await userEvent.type(await screen.findByLabelText(strings['zero.invite.label'], {}, { timeout: 8000 }), 'AAA111');
  await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
  await screen.findByText(strings['held.redeemUnclear'], {}, { timeout: 8000 });
  expect(heldChanges('invite.redeem')).toHaveLength(1);
}

describe('computers: what proves a held invite redeem', () => {
  it('an unrelated computer in the list, or a setup state past the code, keeps the redeem held', async () => {
    await heldRedeem();
    expect(screen.queryByRole('button', { name: strings['held.check'] })).toBeNull();
    api.other = true;
    api.taken = true;
    // Whatever the reads show from now on (the outcome banner re-reads them), the hold stays.
    await new Promise((r) => setTimeout(r, 1500));
    expect(heldChanges('invite.redeem')).toHaveLength(1);
  }, 40000);

  it('a reload after a computer appeared and the gate moved past the code still shows the band, and its Stop tracking frees it', async () => {
    await heldRedeem();
    api.other = true;
    api.taken = true;
    cleanup();
    // The page opens on the list (a computer is listed now) with the setup past the invite form: the band is the page's.
    await renderPage(page, { state: 'empty', path: '/computers', rules });
    await screen.findAllByText(computers[0]!.name, {}, { timeout: 15000 });
    expect(await screen.findByText(strings['held.redeemUnclear'], {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['zero.invite.label'])).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(0), { timeout: 8000 });
    expect(screen.queryByText(strings['held.redeemUnclear'])).toBeNull();
  }, 40000);

  // The page stays loaded, out of sight, as it is left (shell/recentPages.ts).
  it('a code typed and not sent is gone after leaving the page, and coming back sends nothing', async () => {
    const { router } = await renderPage(page, { state: 'empty', path: '/computers', rules });
    const field = await screen.findByRole('textbox', { name: strings['zero.invite.label'] }, { timeout: 8000 });
    await userEvent.type(field, 'AAA111');
    expect(field).toHaveValue('AAA111');
    router.history.push('/nowhere');
    await waitFor(() => expect(screen.queryByRole('textbox', { name: strings['zero.invite.label'] })).toBeNull(), { timeout: 8000 });
    router.history.push('/computers');
    expect(await screen.findByRole('textbox', { name: strings['zero.invite.label'] }, { timeout: 8000 })).toHaveValue('');
    expect(heldChanges('invite.redeem')).toHaveLength(0);
  }, 40000);

  it('a code whose answer was lost stays held after leaving the page and coming back, with no field to send another', async () => {
    const { router } = await renderPage(page, { state: 'empty', path: '/computers', rules });
    await userEvent.type(await screen.findByLabelText(strings['zero.invite.label'], {}, { timeout: 8000 }), 'AAA111');
    await userEvent.click(screen.getByRole('button', { name: strings['zero.invite.go'] }));
    await screen.findByText(strings['held.redeemUnclear'], {}, { timeout: 8000 });
    router.history.push('/nowhere');
    await waitFor(() => expect(screen.queryByRole('button', { name: strings['held.dismiss'] })).toBeNull(), { timeout: 8000 });
    router.history.push('/computers');
    expect(await screen.findByRole('button', { name: strings['held.dismiss'] }, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.queryByLabelText(strings['zero.invite.label'])).toBeNull();
    expect(heldChanges('invite.redeem')).toHaveLength(1);
  }, 40000);

  it('the warned Stop tracking frees it', async () => {
    await heldRedeem();
    await userEvent.click(screen.getByRole('button', { name: strings['held.dismiss'] }));
    const ask = await screen.findByRole('alertdialog');
    await userEvent.click(within(ask).getByRole('button', { name: strings['held.dismissGo'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(0), { timeout: 8000 });
  }, 40000);
});

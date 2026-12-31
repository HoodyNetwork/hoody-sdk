// Vitest: a setup send whose answer was lost outlives the setup panel. The Claim ran (a computer appears and Home
// leaves setup), no read proves the send, so it stays held; its band and warned Stop tracking stay on Home, which
// frees it. The band has no Check again: no read can tell whether the send ran.
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { heldChanges } from '@core';
import kitStates from '@kit/states/strings.en.json';
import { resetActionHolds } from './data';
import { resetFixtureServer, sent } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

afterEach(() => {
  resetActionHolds();
  resetFixtureServer();
  sent.retry = 0;
  sent.redeem = 0;
});

describe('home: a lost setup send once a computer appeared', () => {
  it('the band and its Stop tracking stay after the setup panel is gone, and free the hold', async () => {
    sent.retry = 0;
    const r = await renderPage(page, { state: 'heldClaimLostMade', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    await waitFor(() => expect(heldChanges('setup.retry')).toHaveLength(1));
    await act(async () => {
      await r.queryClient.refetchQueries();
    });
    // The computer is listed: the setup panel is gone, the send is still held and its band is still on Home.
    await waitFor(() => expect(screen.queryByText(strings['setup.heldClaim.title'])).toBeNull());
    expect(heldChanges('setup.retry')).toHaveLength(1);
    // The band itself, from its words out to its Stop tracking: other parts of Home have a Check again of their own.
    let band: HTMLElement = await screen.findByText(strings['setup.retryUnclear']);
    while (band.parentElement && !within(band).queryByRole('button', { name: kitStates['err.stopTracking'] })) band = band.parentElement;
    expect(within(band).queryByRole('button', { name: 'Check again' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.dismiss.confirm'] }));
    await waitFor(() => expect(heldChanges('setup.retry')).toHaveLength(0));
    expect(screen.queryByText(strings['setup.retryUnclear'])).toBeNull();
    expect(sent.retry).toBe(1);
  });
  it('a lost invite code ends the same way: its band and Stop tracking stay once the computer is listed', async () => {
    sent.redeem = 0;
    const r = await renderPage(page, { state: 'inviteRedeemLostMade', realm: 'all' });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field']), 'abc123');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(1));
    await act(async () => {
      await r.queryClient.refetchQueries();
    });
    await waitFor(() => expect(screen.queryByLabelText(strings['setup.invite.field'])).toBeNull());
    expect(heldChanges('invite.redeem')).toHaveLength(1);
    // The band itself, from its words out to its Stop tracking: other parts of Home have a Check again of their own.
    let band: HTMLElement = await screen.findByText(strings['setup.redeemUnclear']);
    while (band.parentElement && !within(band).queryByRole('button', { name: kitStates['err.stopTracking'] })) band = band.parentElement;
    expect(within(band).queryByRole('button', { name: 'Check again' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.dismiss.confirm'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(0));
    expect(sent.redeem).toBe(1);
  });
  it('with the list read failing and no rows ever read, the held send keeps its band and warned Stop tracking', async () => {
    sent.redeem = 0;
    const first = await renderPage(page, { state: 'inviteRedeemLost', realm: 'all' });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field']), 'abc123');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(1));
    first.unmount();
    // A new load whose list read fails from the start: Home shows its read error, and the hold with it.
    await renderPage(page, { state: 'failed', realm: 'all' });
    expect(await screen.findByText(strings['failed.title'])).toBeInTheDocument();
    expect(await screen.findByText(strings['setup.redeemUnclear'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Check again' })).toBeNull();
    // Nothing there sends the code again: no code field, no Redeem.
    expect(screen.queryByLabelText(strings['setup.invite.field'])).toBeNull();
    expect(screen.queryByRole('button', { name: strings['setup.invite.redeem'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.dismiss.confirm'] }));
    await waitFor(() => expect(heldChanges('invite.redeem')).toHaveLength(0));
    expect(sent.redeem).toBe(1);
  });
});

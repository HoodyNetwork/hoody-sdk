// Vitest: Home's setup panel for an account whose free server is on hold, under review, or waiting on a recent email
// change (core setup kinds 'held', 'review', 'emailChange'). Each says what it is and what happens next, never the
// read error. A hold that has ended offers the claim (one send, never repeated blind); a declined review shows the
// team's reason as plain text and takes an invite code; nothing else claims or redeems.
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, screen, waitFor } from '@app/testing';
import { heldChanges } from '@core';
import { formatDateTime } from '@kit';
import { resetActionHolds } from './data';
import { resetFixtureServer, sent, turns } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import { OFFER } from '../onboarding/fixtures.links';
import './testWaits';

vi.mock('./door', () => ({ withoutServer: () => false })); // the setup itself, behind the closed door (door.ts)

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
  resetActionHolds();
  resetFixtureServer();
});

const button = (name: string) => screen.queryByRole('button', { name });
const noReadError = () => expect(screen.queryByText(strings['setupFailed.title'])).toBeNull();

describe('home: a free server on hold or under review', () => {
  it.each([
    ['review', 'setup.review.title', 'setup.review.body'],
    ['reviewDenied', 'setup.reviewDenied.title', 'setup.reviewDenied.body'],
    ['held', 'setup.held.title', 'setup.held.body'],
    ['heldNoTime', 'setup.held.title', 'setup.held.body'],
    ['heldEnded', 'setup.heldEnded.title', 'setup.heldEnded.body'],
    // Ready to claim: "Claim it to start …" stands in Start here, beside the button, and not a second time under the title.
    ['heldClaim', 'setup.heldClaim.title', null],
    ['emailChange', 'setup.emailChange.title', 'setup.emailChange.body'],
  ] as const)('%s: its own title and words, never the read error', async (state, title, body) => {
    await renderPage(page, { state, realm: 'all' });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    if (body) expect(screen.getByText(strings[body])).toBeInTheDocument();
    else expect(screen.queryByText(strings['setup.heldClaim.body'])).toBeNull();
    noReadError();
  });

  it('under review: where to write, Check again, and no claim or code field', async () => {
    await renderPage(page, { state: 'review', realm: 'all' });
    const why = await screen.findByText(strings['setup.review.support']);
    const support = screen.getByRole('link', { name: strings['setup.review.openSupport'] });
    expect(support).toHaveAttribute('href', expect.stringContaining('/support'));
    // What to write there is read before the button that leads there.
    expect(why.compareDocumentPosition(support) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(button(strings['setup.capacity.again'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(button(strings['setup.invite.redeem'])).toBeNull();
    expect(sent).toEqual({ redeem: 0, retry: 0 });
  });

  it('declined: the reason as plain text, the two paid servers and the code field', async () => {
    await renderPage(page, { state: 'reviewDenied', realm: 'all' });
    expect(await screen.findByText(strings['setup.reviewDenied.reason'].replace('{{reason}}', 'We could not confirm this account. An invite code still works.'))).toBeInTheDocument();
    expect(screen.getByLabelText(strings['setup.invite.field'])).toBeInTheDocument();
    expect(button(strings['setup.invite.redeem'])).toBeInTheDocument();
    expect(button(strings['setup.rentFirst'])).toBeNull();
    // The Servers page's own cards, with their buttons.
    for (const name of [OFFER.plus, OFFER.pro, OFFER.metal]) expect(await screen.findByRole('button', { name }, { timeout: 10000 })).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
  });

  it('declined: a redeem whose answer is lost stays pending while the read-back still shows the review', async () => {
    await renderPage(page, { state: 'reviewDeniedRedeemLost', realm: 'all' });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field']), 'abc');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    await waitFor(() => expect(sent.redeem).toBe(1));
    await waitFor(() => expect(screen.getByRole('button', { name: strings['setup.invite.redeem'] })).toBeDisabled());
    expect(sent.redeem).toBe(1);
  });

  it('on hold: when it ends, Check again, and no claim', async () => {
    await renderPage(page, { state: 'held', realm: 'all' });
    expect(await screen.findByText(strings['setup.held.until'].replace('{{time}}', formatDateTime('2030-01-02T15:04:00.000Z')))).toBeInTheDocument();
    expect(button(strings['setup.capacity.again'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(sent.retry).toBe(0);
  });

  it('on hold with no time said: on hold, no date and no word that it has ended, Check again only', async () => {
    await renderPage(page, { state: 'heldNoTime', realm: 'all' });
    expect(await screen.findByText(strings['setup.held.body'])).toBeInTheDocument();
    expect(screen.queryByText(/The hold ends on/)).toBeNull();
    expect(screen.queryByText(strings['setup.heldEnded.title'])).toBeNull();
    expect(screen.queryByText(strings['setup.heldEnded.body'])).toBeNull();
    expect(button(strings['setup.capacity.again'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(sent).toEqual({ redeem: 0, retry: 0 });
  });

  it('wait with a past time: the hold has ended, no date, Check again only, no Claim', async () => {
    await renderPage(page, { state: 'heldEnded', realm: 'all' });
    expect(await screen.findByText(strings['setup.heldEnded.body'])).toBeInTheDocument();
    expect(screen.queryByText(/The hold ends on/)).toBeNull();
    expect(screen.queryByText(/2020/)).toBeNull();
    expect(screen.queryByText(strings['setup.held.title'])).toBeNull();
    expect(button(strings['setup.capacity.again'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(button(strings['setup.invite.redeem'])).toBeNull();
    expect(sent).toEqual({ redeem: 0, retry: 0 });
  });

  it('the hold has ended: Claim sends one retry-setup', async () => {
    await renderPage(page, { state: 'heldClaim', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    await waitFor(() => expect(sent.retry).toBe(1));
    expect(screen.queryByText(strings['setup.heldClaim.failed'])).toBeNull();
  });

  it('a refused claim says try again later; a second press within the minute sends nothing', async () => {
    await renderPage(page, { state: 'heldClaimRefused', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    expect(await screen.findByText(strings['setup.heldClaim.failed'])).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['setup.heldClaim.claim'] }));
    expect(await screen.findByText(strings['setup.retryWait'])).toBeInTheDocument();
    expect(sent.retry).toBe(1);
  });

  it('a claim the server turned into a review: one send, then the review panel, no Claim left', async () => {
    await renderPage(page, { state: 'heldClaimToReview', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    expect(await screen.findByText(strings['setup.review.title'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(screen.queryByText(strings['setup.heldClaim.failed'])).toBeNull();
    expect(sent.retry).toBe(1);
  });

  it('a later read that answers an unknown reason: the panel turns read-only, Claim is gone, nothing is sent', async () => {
    await renderPage(page, { state: 'heldClaimThenUnknown', realm: 'all' });
    expect(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] })).toBeInTheDocument();
    turns.unknown = true;
    await userEvent.click(screen.getByRole('button', { name: strings['setup.capacity.again'] }));
    expect(await screen.findByText(strings['setupFailed.title'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(screen.queryByText(strings['setup.heldClaim.title'])).toBeNull();
    expect(sent.retry).toBe(0);
    // The state reads again: the claim comes back.
    turns.unknown = false;
    await userEvent.click(screen.getByRole('button', { name: strings['setup.capacity.again'] }));
    expect(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] })).toBeInTheDocument();
    expect(sent.retry).toBe(0);
  });

  it('a Claim press this browser cannot keep safe (no tab coordination) sends nothing and says so, with Try again', async () => {
    await renderPage(page, { state: 'heldClaim', realm: 'all' });
    const claim = await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] });
    vi.stubGlobal('navigator', new Proxy(navigator, { get: (o, k) => (k === 'locks' ? undefined : Reflect.get(o, k)) }));
    await userEvent.click(claim);
    expect(await screen.findByRole('button', { name: strings['setup.unsent.again'] })).toBeInTheDocument();
    expect(sent.retry).toBe(0);
    vi.unstubAllGlobals();
    await userEvent.click(screen.getByRole('button', { name: strings['setup.unsent.again'] }));
    await waitFor(() => expect(sent.retry).toBe(1));
  });

  it('a Claim whose answer is lost stays held past the minute and across a remount: Check again reads, one send in all', async () => {
    const first = await renderPage(page, { state: 'heldClaimLost', realm: 'all' });
    await userEvent.click(await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] }));
    await waitFor(() => expect(sent.retry).toBe(1));
    await waitFor(() => expect(screen.getByRole('button', { name: strings['setup.heldClaim.claim'] })).toBeDisabled());
    first.unmount();
    const realNow = Date.now;
    vi.spyOn(Date, 'now').mockImplementation(() => realNow() + 61_000);
    await renderPage(page, { state: 'heldClaimLost', realm: 'all' });
    const claim = await screen.findByRole('button', { name: strings['setup.heldClaim.claim'] });
    await waitFor(() => expect(claim).toBeDisabled());
    const checks = screen.getAllByRole('button', { name: /check again/i });
    for (const c of checks) await userEvent.click(c);
    await waitFor(() => expect(screen.getByRole('button', { name: strings['setup.heldClaim.claim'] })).toBeDisabled());
    expect(sent.retry).toBe(1);
    vi.restoreAllMocks();
  });

  // In a named realm the panel shows as it does over all realms: the account has no server at all, so the page never says that this one
  // realm has no computers. (links.setup leads on to Plans: landing.test.tsx.)
  it.each([
    ['heldClaim', 'setup.heldClaim.title'],
    ['review', 'setup.review.title'],
    ['held', 'setup.held.title'],
    ['emailChange', 'setup.emailChange.title'],
  ] as const)('%s in a named realm: shown there too', async (state, title) => {
    await renderPage(page, { state });
    expect(await screen.findByText(strings[title])).toBeInTheDocument();
    expect(screen.queryByText('Personal has no computers yet')).toBeNull();
    if (state === 'heldClaim') {
      await userEvent.click(screen.getByRole('button', { name: strings['setup.heldClaim.claim'] }));
      await waitFor(() => expect(sent.retry).toBe(1));
    }
  });

  it('a mailbox that had its free server: told in a realm too, never that the realm has no computers', async () => {
    await renderPage(page, { state: 'mailbox' });
    expect(await screen.findByText(strings['setup.mailbox.title'])).toBeInTheDocument();
    expect(screen.queryByText('Personal has no computers yet')).toBeNull();
  });

  it('a redeem whose answer is lost, then a read showing a recent email change: still held (no proof the code was spent)', async () => {
    await renderPage(page, { state: 'inviteRedeemLostThenEmailChange', realm: 'all' });
    await userEvent.type(await screen.findByLabelText(strings['setup.invite.field']), 'abc');
    await userEvent.click(screen.getByRole('button', { name: strings['setup.invite.redeem'] }));
    expect(await screen.findByText(strings['setup.emailChange.title'])).toBeInTheDocument();
    // The held send keeps its pending banner (its Stop tracking), under the new state.
    expect(document.querySelector('[data-outcome="pending"], [data-kind="pending"]') ?? screen.getAllByRole('button', { name: /check again/i }).length > 1).toBeTruthy();
    expect(heldChanges('invite.redeem')).toHaveLength(1);
    expect(sent.redeem).toBe(1);
  });

  it('a recent email change: Check again only', async () => {
    await renderPage(page, { state: 'emailChange', realm: 'all' });
    expect(await screen.findByText(strings['setup.emailChange.title'])).toBeInTheDocument();
    expect(button(strings['setup.capacity.again'])).toBeInTheDocument();
    expect(button(strings['setup.heldClaim.claim'])).toBeNull();
    expect(button(strings['setup.invite.redeem'])).toBeNull();
  });
});

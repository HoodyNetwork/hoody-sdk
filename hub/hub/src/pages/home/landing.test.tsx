// Where "/" leads each kind of person, with all realms shown and with one: without a server of any kind to Plans, with one to the overview.
// And what a person without a server reads on AI & Bots by its own address: what a Bot and an agent do, and the way to Plans. Never that
// this realm has no computers yet, and never a setup beside the one on Plans.
import { waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { FIXTURE_REALM } from '@core';
import { pitchStrings } from '../noserver/fixtures.links';
import { plansRule } from '../onboarding/fixtures.links';
import { resetActionHolds } from './data';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

beforeEach(resetActionHolds);

/** Their server ended: the page says so itself (rent another one, open the projects). */
const ENDED = ['expired', 'reinstalled'];
const NEVER_HAD = [
  'waiting', 'capacity', 'invite', 'inviteFailed', 'mailbox', 'review', 'reviewDenied', 'held', 'heldNoTime', 'heldEnded', 'heldClaim', 'emailChange',
  'checkWaiting', 'checkRequired', 'checkAhead', 'checkPhone', 'checkPassed', 'checkReady', 'checkReview', 'checkRefused', 'claimReady', 'buyer', 'eligible',
];
const NO_SERVER = [...NEVER_HAD, ...ENDED];
/** A server of any kind, or one that is on its way: the free one claimed, a paid plan, one being set up, one being replaced. */
const WITH_SERVER = ['provisioning', 'expiredPaid', 'paidSetup', 'replacing', 'reinstalledServer', 'reinstalledSlice', 'newAccount', 'many'];
const REALMS = [['all realms', 'all'], ['one realm', undefined]] as const;

const nobody = () => [...document.querySelectorAll('h1, h2, h3')].map((e) => e.textContent).filter((x) => x?.endsWith(strings['empty.title'].replace('{{realm}}', '').trim()));
/** AI & Bots by its own address, in the frame of an account with no computer. */
const open = (state: string, realm?: string, path = '/overview') => renderPage(page, {
  path, state, rules: [plansRule()], computer: false, shell: { realms: [], realmId: realm ?? FIXTURE_REALM, computers: [] }, ...(realm && { realm }),
});
/** The part about Bots, agents and the plans. */
const pitch = () => document.querySelector<HTMLElement>('[data-server-pitch]');
const drawn = () => waitFor(() => expect(document.querySelectorAll('h2, h3').length).toBeGreaterThan(0));

it('an old link that asks for the welcome stays on this page, without a server too', async () => {
  const { router } = await open('waiting', 'all', '/home?intro=1');
  await waitFor(() => expect(pitch()).not.toBeNull());
  await new Promise((r) => setTimeout(r, 300));
  expect(router.state.location.pathname).toBe('/overview');
  expect(screen.queryByText(strings['intro.lead'])).toBeNull();
});

it.each(['claimReady', 'heldClaim'])('%s: the way to the claim on Plans stands first', async (state) => {
  await open(state, 'all');
  const claim = await screen.findByRole('link', { name: pitchStrings.claim });
  expect(claim.getAttribute('href')).toMatch(/\/plans\?setup=1$/);
});

describe.each(REALMS)('%s', (_name, realm) => {
  it.each(NO_SERVER)('%s: "/" leads to Plans', async (state) => {
    const { router } = await renderPage(page, { path: '/', state, ...(realm && { realm }) });
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
  });

  it.each(NO_SERVER)('%s: a link to the free server\'s setup leads to Plans', async (state) => {
    const { router } = await renderPage(page, { path: '/overview?setup=1', state, ...(realm && { realm }) });
    await waitFor(() => expect(router.state.location.pathname).toBe('/plans'));
  });

  it.each(NEVER_HAD)('%s: AI & Bots by its own address says what a Bot and an agent do and leads to Plans, with no setup of its own', async (state) => {
    const { router } = await open(state, realm);
    await waitFor(() => expect(pitch()).not.toBeNull());
    expect(router.state.location.pathname).toBe('/overview');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(strings.title);
    expect(within(pitch()!).getByRole('link', { name: pitchStrings.plans })).toBeInTheDocument();
    expect(document.querySelector('[data-setup]')).toBeNull();
    expect(document.body.textContent).not.toMatch(/Welcome|Start here|Don't want to wait/);
    expect(nobody()).toEqual([]);
  });

  it.each(ENDED)('%s: AI & Bots keeps what it says about the server that ended', async (state) => {
    const { router } = await open(state, realm);
    expect(await screen.findByText(strings[state === 'expired' ? 'setup.expired.title' : 'setup.reinstalled.title'])).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/overview');
    expect(pitch()).toBeNull();
    expect(nobody()).toEqual([]);
  });

  it.each(WITH_SERVER)('%s: "/" leads to the overview, which is not the part about the plans', async (state) => {
    const { router } = await renderPage(page, { path: '/', state, ...(realm && { realm }) });
    await screen.findAllByRole('heading', { level: 1 });
    await drawn();
    expect(router.state.location.pathname).toBe('/overview');
    expect(pitch()).toBeNull();
  });
});

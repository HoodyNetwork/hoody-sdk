// Vitest: Home for an account with no computer yet that pays for a server while the free-server claim still has a
// reason (on the list, the check's list). A live paid plan or a live rental wins: Home shows its empty view with Get a
// computer, never "You're on the list for a free server". A plan being set up shows its own panel (the server is being
// set up), never a free-server reason. Paid reads that fail leave the state unknown.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import start from './parts/start.strings.en.json';
import { answers, commerce, fixtureWorld, reply, subsListRoute } from '@core';
import page from './page';
import strings from './strings.en.json';
import './testWaits';

const fra7 = fixtureWorld.servers.find((x) => x.name === 'fra-7')!;
const plan = (state: string) => reply(subsListRoute, answers.ok({ data: [{ id: 'sub_paid1', state, server_id: fra7.id, server_name: fra7.name, paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null }], total: 1, limit: 200, offset: 0 }));
const n12 = fixtureWorld.servers.find((x) => x.name === 'n12')!;
const rental = reply(commerce.commerceRoutes.rentalsRoute, answers.ok({ data: [{ id: '7e0000000000000000000012', status: 'active', is_free_tier: false, server_id: n12.id, server: { id: n12.id, name: n12.name } }] }));
/** Every free-server reason's panel title. */
const FREE_TITLES = Object.entries(strings).filter(([k]) => /^setup\.(waiting|checkWaiting|checkRequired|checkAhead|checkPhone|checkPassed|checkReview|checkRefused|capacity|invite|inviteFailed|mailbox|review|reviewDenied|held|heldEnded|heldClaim|emailChange)\.title$/.test(k)).map(([, v]) => v);
/** On All realms the open step of Start here offers the first computer; the empty card, which would say it again, stays away. */
const offersFirstComputer = async () => {
  const steps = await screen.findByRole('list', { name: start.title });
  expect(await within(steps).findByText(start['computer.none'])).toBeInTheDocument();
  expect([...within(steps).queryAllByRole('link'), ...within(steps).queryAllByRole('button')]).not.toHaveLength(0);
  expect(screen.queryByText(strings['empty.titleAll'])).toBeNull();
};
const noFreeReason = () => { for (const title of FREE_TITLES) expect(screen.queryByText(title)).toBeNull(); };

describe('home: a live paid plan while on the free-server list', () => {
  it('shows the empty view with Get a computer, not the waiting panel', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [plan('active')] });
    await offersFirstComputer();
    expect(screen.queryByText(strings['setup.waiting.title'])).toBeNull();
  });
});

describe('home: a plan being set up', () => {
  it.each(['waiting', 'checkWaiting'])('on the %s list: the plan\'s panel, never a free-server reason', async (state) => {
    await renderPage(page, { state, realm: 'all', rules: [plan('provisioning')] });
    expect(await screen.findByText(strings['setup.paidSetup.title'])).toBeInTheDocument();
    expect(screen.getByText(strings['setup.paidSetup.body'])).toBeInTheDocument();
    noFreeReason();
  });
  it('just bought, naming no server yet (the setup fixture\'s own plan): the plan\'s panel', async () => {
    await renderPage(page, { state: 'paidSetup', realm: 'all' });
    expect(await screen.findByText(strings['setup.paidSetup.title'])).toBeInTheDocument();
    noFreeReason();
  });
});

describe('home: a live rental while on the free-server check\'s list', () => {
  it('shows the empty view with Get a computer, never the list', async () => {
    await renderPage(page, { state: 'checkWaiting', realm: 'all', rules: [rental] });
    await offersFirstComputer();
    noFreeReason();
  });
});

describe('home: the paid reads fail while on the free-server list', () => {
  it('the setup state is unknown (Check again), never the list', async () => {
    await renderPage(page, { state: 'waiting', realm: 'all', rules: [reply(commerce.commerceRoutes.rentalsRoute, answers.refused(500, 'SERVER_ERROR'))] });
    expect(await screen.findByText(strings['setupFailed.title'])).toBeInTheDocument();
    noFreeReason();
  });
});

describe('home: a live paid plan beside an expired old server', () => {
  it('shows the empty view with Get a computer, not "Your server has expired"', async () => {
    await renderPage(page, { state: 'expiredPaid', realm: 'all' });
    await offersFirstComputer();
    expect(screen.queryByText(strings['setup.expired.title'])).toBeNull();
  });
  it('a plan being set up beside it: the plan\'s panel, not "Your server has expired"', async () => {
    await renderPage(page, { state: 'expired', realm: 'all', rules: [plan('provisioning')] });
    expect(await screen.findByText(strings['setup.paidSetup.title'])).toBeInTheDocument();
    expect(screen.queryByText(strings['setup.expired.title'])).toBeNull();
  });
  it.each(['held', 'past_due'])('control: a plan %s beside it leaves the expired panel (billing-led)', async (state) => {
    await renderPage(page, { state: 'expired', realm: 'all', rules: [plan(state)] });
    expect(await screen.findByText(strings['setup.expired.title'])).toBeInTheDocument();
  });
});

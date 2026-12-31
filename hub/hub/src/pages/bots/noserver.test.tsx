// The Bots page of an account with no server: what a Bot does with an example, the plans with their price, one way to them,
// and the way to the invite code where one helps. A session with nothing to buy from gets the kit's one block, and
// a failed first read says so, with a read again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, userEvent, waitFor, within } from '@app/testing';
import { answers, reply, setupFixtures, type FixtureRule } from '@core';
import availability from '@kit/states/strings.en.json';
import kit from '@kit/strings.en.json';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import { OFFER, plansRule } from '../onboarding/fixtures.links';
import page from './page';
import away from './parts/ComputerAway.strings.en.json';
import own from './parts/pitch.strings.en.json';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ framed: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), isFramed: () => gate.framed }));
afterEach(() => { gate.framed = false; });

const WAIT = { timeout: 20000 };
// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const reservationsRoute = setupFixtures('paidReserved').find((r) => r.route.path === '/reservations')!.route;
const open = (state: string, rules: FixtureRule[] = [], plans = [plansRule()]) => renderPage(page, { path: '/bots', state, rules: [...rules, ...plans], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
const region = () => document.getElementById('hub-main') ?? document.body;
const main = () => within(region());
const KINDS = [OFFER.plus, OFFER.pro, OFFER.metal] as const;
/** What a Bot does, the plans with their price and their figure, and one way on. The order buttons are on Plans alone. */
const offered = async () => {
  const plans = await main().findAllByRole('link', { name: pitch.plans }, WAIT);
  expect(plans.map((a) => a.getAttribute('href'))).toEqual(['#/plans']);
  expect(main().getAllByRole('heading', { name: own.title })).toHaveLength(1);
  expect(await main().findByText('Plus, $10 a month', {}, WAIT)).toBeInTheDocument();
  expect(main().getByText('Pro, $25 a month')).toBeInTheDocument();
  expect(main().getByText('12 computers')).toBeInTheDocument();
  for (const name of KINDS) expect(main().queryByRole('button', { name })).toBeNull();
};

describe('Bots with no server', () => {
  it.each(['buyer', 'eligible'])('%s: what a Bot does, two plans with their price, one way on', async (state) => {
    await open(state);
    await offered();
    expect(main().queryByText(strings['list.computerRequired'])).toBeNull();
    expect(document.querySelector('a[href*="sheet=funds"]')).toBeNull();
    // The code only where it helps this account: its field is on Home.
    const code = main().queryByRole('link', { name: availability['availability.code'] });
    expect(code !== null).toBe(state === 'eligible');
    if (code) expect(code.getAttribute('href')).toContain('setup=1');
  }, 60000);

  it('the example is marked as one and nothing in it can be reached; what works without a server can', async () => {
    const { router } = await open('buyer');
    await offered();
    const example = main().getByRole('group', { name: pitch.example });
    expect(within(example).getByText(own['talk.report']).closest('[inert]')).not.toBeNull();
    const now = within(main().getByRole('region', { name: pitch.now }));
    expect(now.getByRole('link', { name: pitch['now.mail'] }).getAttribute('href')).toMatch(/^#?\/mail$/);
    // The ready-made Bots stand on this page itself, each a press to its own page.
    await userEvent.click((await main().findAllByRole('button', { name: /^Website Builder/ }, WAIT))[0]!);
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/bots\/ready\/.+\/website-builder$/), WAIT);
  }, 90000);

  it('no plans on sale are read: no price is said, and the way to the plans stays', async () => {
    await open('buyer', [], [plansRule([])]);
    expect(await main().findByRole('link', { name: pitch.plans }, WAIT)).toBeInTheDocument();
    expect(main().getByRole('heading', { name: own.title })).toBeInTheDocument();
    expect(main().queryByText(/a month/)).toBeNull();
  }, 60000);

  it('in line for a free server: the plans, and the way to where the free one stands', async () => {
    await open('inLine');
    await offered();
    expect(main().queryByRole('link', { name: availability['availability.code'] })).toBeNull();
    expect(main().getByRole('link', { name: availability['availability.status'] }).getAttribute('href')).toContain('setup=1');
  }, 60000);

  it('its free server is under review: the offers, and the way to where it stands', async () => {
    await open('eligible', setupFixtures('review', { full: true }));
    await offered();
    expect(main().getByRole('link', { name: availability['availability.status'] }).getAttribute('href')).toContain('setup=1');
  }, 60000);

  it.each([['paidSetup', availability['availability.paidSetup']], ['paidReserved', availability['availability.paidReserved']], ['replacing', availability['availability.replacing']]] as const)('%s: a server is on its way, so nobody is asked to get one', async (kind, words) => {
    await open('eligible', setupFixtures(kind, { full: true }));
    expect(await main().findByText(words, {}, WAIT)).toBeInTheDocument();
    expect(main().queryByText(strings['list.computerRequired'])).toBeNull();
    expect(main().queryByRole('link', { name: availability['availability.get'] })).toBeNull();
    for (const name of KINDS) expect(main().queryByRole('button', { name })).toBeNull();
  }, 60000);

  it.each(['expired', 'reinstalled'] as const)('%s, with a new machine that is reserved: the reservation, so nobody is asked to get a computer now', async (kind) => {
    await open('eligible', [reply(reservationsRoute, answers.ok({ data: [{ id: 'a'.repeat(24), state: 'pending' }], total: 1, limit: 200, offset: 0 })), ...setupFixtures(kind, { full: true })]);
    expect(await main().findByText(availability['availability.paidReserved'], {}, WAIT)).toBeInTheDocument();
    expect(main().getByRole('link', { name: availability['availability.reservations'] }).getAttribute('href')).toContain('tab=reservations');
    expect(main().queryByText(strings['list.computerRequired'])).toBeNull();
  }, 60000);

  it('in one realm the code\'s field is on Home of All realms', async () => {
    const realm = 'f3f3f3f3f3f3f3f3f3f3f3f3';
    await renderPage(page, { path: '/bots', state: 'eligible', realm, computer: false, shell: { realms: [{ id: realm, name: 'Lab', computers: 0 }], realmId: realm, computers: [] } });
    expect((await main().findByRole('link', { name: availability['availability.code'] }, WAIT)).getAttribute('href')).toContain('setup=1&open_realm=all');
  }, 60000);

  const GONE = `/bots?sel=${'d'.repeat(24)}~a1b2c3d4e5f60718293a4b5c~chief`;
  it('a Bot opened by an old link: the start page alone, never beside a pane, and one line that its computer is not here', async () => {
    await renderPage(page, { path: GONE, state: 'buyer', rules: [plansRule()], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    expect(await main().findByText(away.goneEverywhereLine, {}, WAIT)).toBeInTheDocument();
    await offered();
    expect(main().queryByRole('region', { name: kit['listDetail.detail'] })).toBeNull();
    expect(main().queryByText(away.gone)).toBeNull();
  }, 60000);

  it('the same in one realm: the line names the other realms', async () => {
    const realm = 'f3f3f3f3f3f3f3f3f3f3f3f3';
    await renderPage(page, { path: GONE, state: 'buyer', realm, computer: false, shell: { realms: [{ id: realm, name: 'Lab', computers: 0 }], realmId: realm, computers: [] } });
    expect(await main().findByText(away.goneLine, {}, WAIT)).toBeInTheDocument();
    expect(main().queryByRole('region', { name: kit['listDetail.detail'] })).toBeNull();
  }, 60000);

  it('a framed page: no offers, and where to go in words', async () => {
    gate.framed = true;
    await open('buyer');
    expect(await main().findByText(availability['availability.noLinks'], { exact: false }, WAIT)).toBeInTheDocument();
    for (const name of KINDS) expect(main().queryByRole('button', { name })).toBeNull();
  }, 60000);

  it('a first read that fails with no answer: said, read again, and the list of servers still open', async () => {
    await open('availabilityUnread');
    expect(await main().findByText(availability['availability.unknown'], { exact: false }, WAIT)).toBeInTheDocument();
    expect(main().getByRole('button', { name: availability['availability.retry'] })).toBeInTheDocument();
    expect(main().getByRole('link', { name: availability['availability.get'] }).getAttribute('href')).toContain('billing?view=plans');
  }, 60000);
});

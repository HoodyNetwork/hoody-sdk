// The Bots page of an account with no server: the two paid offers under the page's own title, each to the list of its
// kind, and the way to the invite code where one helps. A session with nothing to buy from gets the kit's one block, and
// a failed first read says so, with a read again.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderPage, within } from '@app/testing';
import { answers, reply, setupFixtures, type FixtureRule } from '@core';
import availability from '@kit/states/strings.en.json';
import kit from '@kit/strings.en.json';
import { onboardingStrings as offers } from '../onboarding/fixtures.links';
import page from './page';
import away from './parts/ComputerAway.strings.en.json';
import strings from './strings.en.json';

const gate = vi.hoisted(() => ({ framed: false }));
vi.mock('@core', async (orig) => ({ ...(await orig<Record<string, unknown>>()), isFramed: () => gate.framed }));
afterEach(() => { gate.framed = false; });

const WAIT = { timeout: 20000 };
// A rule answers the very route object core reads with, so it is taken from core's own fixture.
const reservationsRoute = setupFixtures('paidReserved').find((r) => r.route.path === '/reservations')!.route;
const open = (state: string, rules: FixtureRule[] = []) => renderPage(page, { path: '/bots', state, rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
const region = () => document.getElementById('hub-main') ?? document.body;
const main = () => within(region());

describe('Bots with no server', () => {
  it.each(['buyer', 'eligible'])('%s: one title, two offers with one accent', async (state) => {
    await open(state);
    const shared = await main().findByRole('link', { name: offers['offer.shared.go'] }, WAIT);
    expect(shared.getAttribute('href')).toBe('#/billing?view=plans');
    expect(main().getByRole('link', { name: offers['offer.metal.go'] }).getAttribute('href')).toBe('#/billing?view=servers');
    expect(main().getAllByText(strings['list.computerRequired'])).toHaveLength(1);
    expect(region().querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
    expect(document.querySelector('a[href*="sheet=funds"]')).toBeNull();
    // The code only where it helps this account: its field is on Home.
    const code = main().queryByRole('link', { name: offers['go.code'] });
    expect(code !== null).toBe(state === 'eligible');
    if (code) expect(code.getAttribute('href')).toContain('setup=1');
  }, 60000);

  it('in line for a free server: the two offers, and that the place is kept', async () => {
    await open('eligible', setupFixtures('waiting', { full: true }));
    // One button for the plan, on its card, with the page's accent; none beside the line of the free server.
    const plans = await main().findAllByRole('link', { name: offers['offer.shared.go'] }, WAIT);
    expect(plans.map((x) => [x.getAttribute('data-variant'), x.getAttribute('href')])).toEqual([['primary', '#/billing?view=plans']]);
    expect(region().querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
    expect(main().getByText(offers['plans.notice'])).toBeInTheDocument();
    expect(main().getAllByText(strings['list.computerRequired'])).toHaveLength(1);
    expect(main().queryByRole('link', { name: offers['go.code'] })).toBeNull();
    expect(main().getByRole('link', { name: availability['availability.status'] }).getAttribute('href')).toContain('setup=1');
  }, 60000);

  it('its free server is under review: the two offers, and the way to where it stands', async () => {
    await open('eligible', setupFixtures('review', { full: true }));
    expect(await main().findAllByRole('link', { name: offers['offer.shared.go'] }, WAIT)).toHaveLength(1);
    expect(region().querySelectorAll('[data-variant="primary"]')).toHaveLength(1);
    expect(main().getByRole('link', { name: availability['availability.status'] }).getAttribute('href')).toContain('setup=1');
  }, 60000);

  it.each([['paidSetup', availability['availability.paidSetup']], ['paidReserved', availability['availability.paidReserved']], ['replacing', availability['availability.replacing']]] as const)('%s: a server is on its way, so nobody is asked to get one', async (kind, words) => {
    await open('eligible', setupFixtures(kind, { full: true }));
    expect(await main().findByText(words, {}, WAIT)).toBeInTheDocument();
    expect(main().queryByText(strings['list.computerRequired'])).toBeNull();
    expect(main().queryByRole('link', { name: availability['availability.get'] })).toBeNull();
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
    expect((await main().findByRole('link', { name: offers['go.code'] }, WAIT)).getAttribute('href')).toContain('setup=1&open_realm=all');
  }, 60000);

  const GONE = `/bots?sel=${'d'.repeat(24)}~a1b2c3d4e5f60718293a4b5c~chief`;
  it('a Bot opened by an old link: the start page alone, never beside a pane, and one line that its computer is not here', async () => {
    await renderPage(page, { path: GONE, state: 'buyer', realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
    expect(await main().findByText(away.goneEverywhereLine, {}, WAIT)).toBeInTheDocument();
    expect(await main().findByRole('link', { name: offers['offer.shared.go'] }, WAIT)).toBeInTheDocument();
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
    expect(main().queryByRole('link', { name: offers['offer.shared.go'] })).toBeNull();
  }, 60000);

  it('a first read that fails with no answer: said, read again, and the list of servers still open', async () => {
    await open('availabilityUnread');
    expect(await main().findByText(availability['availability.unknown'], { exact: false }, WAIT)).toBeInTheDocument();
    expect(main().getByRole('button', { name: availability['availability.retry'] })).toBeInTheDocument();
    expect(main().getByRole('link', { name: availability['availability.get'] }).getAttribute('href')).toContain('billing?view=plans');
  }, 60000);
});

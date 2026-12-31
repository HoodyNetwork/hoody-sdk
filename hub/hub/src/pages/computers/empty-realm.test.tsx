// Vitest: a realm with no computer, seen from Files (every page that needs a computer shows the same part, shell/ComputerRequired).
//
// | # | The account | Pins |
// |---|---|---|
// | 1 | a server with room, computers in other realms | New computer opens the usual window over Computers, which names this realm; Show all realms is the second way |
// | 2 | its servers full / unpaid | the reason and its way out, on Files and on Computers, and no New computer |
// | 3 | no server, a free one ready | the claim in one press, whatever realm is picked |
import { expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { fixtureWorld, setupFixtures, type FixtureRule } from '@core';
import kit from '@kit/states/strings.en.json';
// eslint-disable-next-line hub/page-boundaries -- the case is the way from that page to this one
import files from '../files/page';
// eslint-disable-next-line no-restricted-imports -- the shell's own words, to find its state, not page code
import shell from '@shell/strings.en.json';
import samples from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 20_000 };
const LAB = fixtureWorld.realm('Lab');
/** Computers' own sample, for Files: a page answers from its own samples only. */
const as = (state: 'emptyElsewhere' | 'emptyElsewhereFull' | 'emptyElsewhereUnpaid') => ({ state: 'none', rules: [...samples.states[state] as readonly FixtureRule[]] });
const realm = { realm: LAB.id, computer: false as const, shell: { realms: [{ id: LAB.id, name: LAB.name, computers: 0 }], realmId: LAB.id, setRealm: () => undefined, computers: [] } };

it('a server with room: New computer on Files opens the window for this realm', async () => {
  const { router } = await renderPage(files, { path: '/files', ...as('emptyElsewhere'), beside: [page], ...realm });
  expect(await screen.findByText(shell['cr.emptyRealm.title'], undefined, WAIT)).toBeInTheDocument();
  expect(await screen.findByRole('button', { name: shell['cr.showAllRealms'] }, WAIT)).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: shell['cr.getComputer'] }));
  await waitFor(() => expect(router.state.location.pathname).toBe('/computers'), WAIT);
  const window = await screen.findByRole('dialog', { name: strings['create.title'] }, WAIT);
  const row = await waitFor(() => { const at = window.querySelector<HTMLElement>('[data-create-row="realm"]'); expect(at).not.toBeNull(); return at!; }, WAIT);
  expect(within(row).getByText(LAB.name)).toBeInTheDocument();
  expect(within(row).getByText(strings['create.fixedRealm'])).toBeInTheDocument();
}, 90_000);

it.each([
  ['emptyElsewhereFull', kit['availability.full']],
  ['emptyElsewhereUnpaid', shell['cr.ended.body']],
] as const)('%s: Files says why, and offers no computer it could not make', async (state, why) => {
  await renderPage(files, { path: '/files', ...as(state), beside: [page], ...realm });
  expect(await screen.findByText(why, undefined, WAIT)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: shell['cr.getComputer'] })).toBeNull();
  expect(screen.getByRole('button', { name: shell['cr.showAllRealms'] })).toBeInTheDocument();
}, 90_000);

it.each([
  ['emptyElsewhereFull', kit['availability.full']],
  ['emptyElsewhereUnpaid', strings['zero.expired.body']],
] as const)('%s: Computers says the same, and still adds one the account has', async (state, why) => {
  await renderPage(page, { path: '/computers', state, ...realm });
  expect(await screen.findByText(why, undefined, WAIT)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: strings['zero.empty.import'] })).toBeInTheDocument();
}, 90_000);

it.each([['today\'s API', true], ['the older API', false]] as const)('a free server ready to claim, a realm picked (%s): the way to the claim, not to other realms', async (_name, full) => {
  await renderPage(files, { path: '/files', state: 'none', beside: [page], rules: setupFixtures('held', { claim: true, full }), ...realm });
  const links = await screen.findAllByRole('link', undefined, WAIT);
  expect(links.length).toBeGreaterThan(0);
  await waitFor(() => expect(screen.getAllByRole('link').some((a) => /[?&]setup=1/.test(a.getAttribute('href') ?? ''))).toBe(true), WAIT);
  expect(screen.queryByText(shell['cr.emptyRealm.title'])).toBeNull();
  expect(screen.queryByRole('button', { name: shell['cr.showAllRealms'] })).toBeNull();
}, 90_000);

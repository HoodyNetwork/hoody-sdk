// Browsers for a person without a server: what a browser here is for, shown with an example, and one way on in the place of New browser.
import { expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { setupFixtures } from '@core';
import serverWords from '@kit/states/strings.en.json';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import page from './page';
import own from './pitch.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 20_000 };
const NOBODY = { realm: 'all', computer: false as const, shell: { realms: [], realmId: 'all' as const, computers: [] } };

it.each([
  ['a paid server or a code', [], serverWords['availability.code']],
  ['in line for a free one', setupFixtures('waiting', { full: true }), serverWords['availability.status']],
  ['the short check first', setupFixtures('checkRequired', { full: true }), pitch.check],
  ['a server that has ended', setupFixtures('expired', { full: true }), serverWords['availability.servers']],
] as const)('%s: says what it is for and leads to the plans, with no New browser', async (_name, rules, second) => {
  await renderPage(page, { path: '/browsers', state: 'eligible', rules: [...rules], ...NOBODY });
  expect(await screen.findByRole('link', { name: pitch.plans }, WAIT)).toHaveAttribute('href', '#/plans');
  expect(screen.getByRole('link', { name: second })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: own.title })).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: strings.start })).toBeNull();
  expect(screen.queryByText(strings.empty)).toBeNull();
}, 60_000);

it('a reserved server on its way: the page waits for it and offers no plans', async () => {
  await renderPage(page, { path: '/browsers', state: 'eligible', rules: [...setupFixtures('paidReserved', { full: true })], ...NOBODY });
  await screen.findByText(serverWords['availability.paidReserved'], undefined, WAIT);
  expect(screen.queryByRole('link', { name: pitch.plans })).toBeNull();
}, 60_000);

it('New browser from the menu opens no window that could start nothing', async () => {
  await renderPage(page, { path: '/browsers?win=start', state: 'eligible', ...NOBODY });
  expect(await screen.findByRole('link', { name: pitch.plans }, WAIT)).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).toBeNull();
}, 60_000);

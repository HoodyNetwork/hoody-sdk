// Web addresses for a person without a server: the way to a server in the place of New address; a domain can still be found.
import { expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { buyerFixtures, setupFixtures } from '@core';
import serverWords from '@kit/states/strings.en.json';
import { pitchStrings as pitch } from '../noserver/fixtures.links';
import page from './page';
import own from './parts/pitch.strings.en.json';
import strings from './strings.en.json';

const WAIT = { timeout: 20_000 };
const open = (path: string, rules: ReturnType<typeof setupFixtures> = []) =>
  renderPage(page, { path, state: 'eligible', rules: [...rules], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });

it.each([
  ['a paid server or a code', [], serverWords['availability.code']],
  ['in line for a free one', setupFixtures('waiting', { full: true }), serverWords['availability.status']],
  ['a server that has ended', setupFixtures('expired', { full: true }), serverWords['availability.servers']],
] as const)('%s: a domain first, then what a server adds with the way to the plans, and no program on a computer asked for', async (_name, rules, second) => {
  await open('/domains', [...rules]);
  expect(await screen.findByRole('link', { name: pitch.plans }, WAIT)).toHaveAttribute('href', '#/plans');
  expect(screen.getByRole('link', { name: second })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: own.title })).toBeInTheDocument();
  expect(screen.getAllByRole('button', { name: strings['find.go'] })).toHaveLength(1);
  expect(screen.queryByText(strings['adr.emptyWhy'])).toBeNull();
  expect(screen.queryByRole('button', { name: strings['adr.new'] })).toBeNull();
}, 60_000);

// A server that is there, on its way or could not be read is no "no server": nothing is taken away.
it.each([
  ['its server is there', setupFixtures('owned', { full: true })],
  ['its paid server is being set up', setupFixtures('paidSetup', { full: true })],
  ['the read failed', buyerFixtures('availabilityUnread')],
] as const)('%s: New address stays, with every way', async (_name, rules) => {
  await open('/domains?add=1', [...rules]);
  const box = within(await screen.findByRole('dialog', { name: strings['adr.new'] }, WAIT));
  expect(await box.findByText(strings['new.device'], {}, WAIT)).toBeInTheDocument();
  expect(box.getByText(strings['new.buy.why'])).toBeInTheDocument();
  // Said once the account's answer is there: the window can open before it.
  expect(await screen.findByText(strings['adr.emptyWhy'], {}, WAIT)).toBeInTheDocument();
  expect(screen.queryByRole('link', { name: serverWords['availability.get'] })).toBeNull();
}, 60_000);

it('New address from the menu offers the one way that needs no computer', async () => {
  await open('/domains?add=1');
  const box = within(await screen.findByRole('dialog', { name: strings['adr.new'] }, WAIT));
  expect(await box.findByRole('link', { name: serverWords['availability.get'] }, WAIT)).toBeInTheDocument();
  expect(box.getByText(strings['new.buy.why'])).toBeInTheDocument();
  expect(box.queryByText(strings['eg.own'])).toBeNull();
  expect(box.queryByText(strings['new.alias.why'])).toBeNull();
  expect(box.queryByText(strings['new.device'])).toBeNull();
}, 60_000);

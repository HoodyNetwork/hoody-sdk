// Free addresses for a person without a server: what an address does, and the way to a server in the place of Get a free address.
import { expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import { setupFixtures } from '@core';
import serverWords from '@kit/states/strings.en.json';
import page from '../page';
import strings from './strings.en.json';

const WAIT = { timeout: 20_000 };

it.each([
  ['a paid server or a code', [], serverWords['availability.code']],
  ['in line for a free one', setupFixtures('waiting', { full: true }), serverWords['availability.status']],
] as const)('%s: says what it does and leads to a server, and asks for no app on a computer', async (_name, rules, second) => {
  await renderPage(page, { path: '/domains/addresses', state: 'eligible', rules: [...rules], realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });
  expect(await screen.findByRole('link', { name: serverWords['availability.get'] }, WAIT)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: second })).toBeInTheDocument();
  expect(screen.getByText(strings.help)).toBeInTheDocument();
  expect(screen.queryByText(strings['empty.body'])).toBeNull();
  expect(screen.queryByRole('button', { name: strings.get })).toBeNull();
}, 60_000);

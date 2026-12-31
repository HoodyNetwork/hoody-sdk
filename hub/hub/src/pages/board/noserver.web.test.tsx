// The empty Board on the web for an account with no server: a tile that needs none is the first thing and the yellow button, then
// what a Board is with a server. The same once the last server ended; a check that failed says so and can be tried again.
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { buyerFixtures, setupFixtures } from '@core';
import serverWords from '@kit/states/strings.en.json';
import page from './page';
import pitch from './parts/pitch.strings.en.json';
import { pitchStrings as common } from '../noserver/fixtures.links';
import strings from './strings.en.json';

vi.mock('@core', async (orig) => {
  const core = await orig<{ hostEnv: () => object }>();
  return { ...core, hostEnv: () => ({ ...core.hostEnv(), browserPage: true }) };
});

const WAIT = { timeout: 20_000 };
afterEach(cleanup);
const open = (rules: ReturnType<typeof setupFixtures>) =>
  renderPage(page, { path: '/board', state: 'eligible', rules, realm: 'all', computer: false, shell: { realms: [], realmId: 'all', computers: [] } });

it.each([
  ['a code helps', setupFixtures('invite', { full: true })],
  ['in line for a free one', setupFixtures('waiting', { full: true })],
  ['the last server ended', setupFixtures('expired', { full: true })],
] as const)('%s: a web page first, then the way to the plans; no ready Board and no SSH', async (_name, rules) => {
  await open([...rules]);
  const plans = await screen.findByRole('link', { name: common.plans }, WAIT);
  const web = screen.getByRole('button', { name: strings['picker.web'] });
  expect(screen.getByRole('heading', { name: pitch.start })).toBeInTheDocument();
  expect(web.compareDocumentPosition(plans) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(screen.getByRole('heading', { name: pitch.title })).toBeInTheDocument();
  expect(screen.queryByText(strings['start.title'])).toBeNull();
  expect(screen.queryByRole('button', { name: strings['picker.ssh'] })).toBeNull();
}, 60_000);

it('the check failed: says so with Try again', async () => {
  await open(buyerFixtures('availabilityUnread'));
  expect(await screen.findByText(serverWords['availability.unknown'], { exact: false }, WAIT)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: serverWords['availability.retry'] })).toBeInTheDocument();
}, 60_000);

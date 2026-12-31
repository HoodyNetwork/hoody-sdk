// Vitest: the Bots list of a computer whose running agent lost its sign-in. The Bots are listed all the same, so the page would look
// healthy: the shared sign-in box stands above them, once, with what the Bots cannot do meanwhile. A signed-in agent has none.
import { renderPage, screen, within } from '@app/testing';
import signIn from '@app/agentSignIn.strings.en.json';
import { beforeAll, expect, it } from 'vitest';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 30000);

it('the box stands above the listed Bots and says what does not work', async () => {
  await renderPage(page, { state: 'agentSignInEnded', path: ALL_BOTS });
  const list = await screen.findByRole('table', { name: strings.title });
  expect(within(list).getByRole('row', { name: /Chief/ })).toBeInTheDocument();
  const press = await screen.findAllByRole('button', { name: signIn['signin.press'] });
  expect(press).toHaveLength(1);
  expect(screen.getByText(strings['notice.agentOut'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
  expect(press[0]!.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('a signed-in agent has no box', async () => {
  await renderPage(page, { path: ALL_BOTS });
  await screen.findByRole('table', { name: strings.title });
  expect(screen.queryByRole('button', { name: signIn['signin.press'] })).toBeNull();
});

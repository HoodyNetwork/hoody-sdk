// "Started with ..." of an opened browser: the line, and the window that changes it with a restart.
import { expect, it } from 'vitest';
import { answers, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { changeRoute } from './inside/started';
import { startRoutes } from './inside/start';
import inside from './inside/strings.en.json';
import strings from './strings.en.json';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const ATLAS = '/browsers?sel=atlas.0000000000a1:1';

it('says what was chosen, and opens filled in with it', async () => {
  await renderPage(page, { path: ATLAS });
  expect(await screen.findByText(/^Started with German \(Germany\), Europe\/Berlin, only 3 sites$/, {}, LONG)).toBeInTheDocument();
  expect(screen.getByText('and 2 more')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: inside['with.changeLong'] }));
  const dialog = within(await screen.findByRole('dialog', {}, LONG));
  expect(dialog.getByRole('textbox', { name: inside['restart.locale'] })).toHaveValue('de-DE');
  expect(dialog.getByRole('textbox', { name: inside['restart.proxy'] })).toHaveValue('socks5://sgp1.proxy.example:1080');
  expect(dialog.getByRole('textbox', { name: inside.only })).toHaveValue('docs.hoody.com\ngithub.com\nhoody.com');
  expect(dialog.getByText(inside['with.loses'])).toBeInTheDocument();
}, LIMIT);

it('restarts with the change alone', async () => {
  const sent: unknown[] = [];
  await renderPage(page, { path: ATLAS + '&win=startwith', rules: [reply(changeRoute, ({ body }) => { sent.push(body); return answers.ok({ message: 'Restarted' }); })] });
  const dialog = within(await screen.findByRole('dialog', {}, LONG));
  const zone = await dialog.findByRole('textbox', { name: inside['restart.zone'] }, LONG);
  await userEvent.clear(zone);
  await userEvent.click(dialog.getByRole('button', { name: inside['restart.go'] }));
  await waitFor(() => expect(sent).toEqual([{ expectedGeneration: 'gen_1234567890abcdef', unset: ['timezoneId'] }]), LONG);
}, LIMIT);

it('a limit on sites is sent as a list in the body of the start', async () => {
  const sent: unknown[] = [];
  await renderPage(page, { path: '/browsers', rules: [reply(startRoutes.beginLimited, ({ body }) => { sent.push(body); return answers.ok({ browserName: 'chromium' }); })] });
  await userEvent.click((await screen.findAllByRole('button', { name: strings.startMany }, LONG))[0]!);
  const dialog = within(await screen.findByRole('dialog', {}, LONG));
  await userEvent.click(dialog.getByRole('radio', { name: new RegExp('^' + strings['job.empty']) }));
  await userEvent.click(dialog.getByRole('button', { name: new RegExp('^' + inside.more) }));
  const only = await dialog.findByRole('textbox', { name: inside.only }, LONG);
  await waitFor(() => expect(only).toBeEnabled(), LONG);
  await userEvent.type(only, 'github.com, docs.hoody.com');
  await userEvent.click(dialog.getByRole('button', { name: /^Start \d/ }));
  await waitFor(() => expect(sent[0]).toEqual({ allowedOrigins: ['https://github.com', 'https://docs.hoody.com'] }), LONG);
}, LIMIT);

it.each(['its own Cancel', 'another address of this page'])('a change that was not sent is not lost without a question, and it comes once: %s', async (how) => {
  const { router } = await renderPage(page, { path: ATLAS + '&win=startwith' });
  const dialog = within(await screen.findByRole('dialog', {}, LONG));
  await userEvent.clear(await dialog.findByRole('textbox', { name: inside['restart.zone'] }, LONG));
  if (how === 'its own Cancel') await userEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
  else void router.navigate({ href: ATLAS } as never);
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }, LONG));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull(), LONG);
  expect(screen.queryByText('Discard changes?')).toBeNull();
}, LIMIT);

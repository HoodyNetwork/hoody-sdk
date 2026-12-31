// New browsers on a computer whose browser program is older than the limit on sites and than kept sign-ins: such a program ignores
// both and doesn't say so. The window offers neither there and says why; nothing starts as if they held.
import { expect, it } from 'vitest';
import { answers, reply } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from './page';
import { inside } from './inside/api';
import insideStrings from './inside/strings.en.json';
import { interpolate } from '@kit';
import strings from './strings.en.json';

const LONG = { timeout: 20_000 };
const LIMIT = 60_000;
const starts = (text: string) => new RegExp('^' + text.split('{{')[0]);

async function open(job: 'empty' | 'signin', status?: number) {
  await renderPage(page, {
    path: '/browsers',
    rules: status ? [reply(inside.kept, () => status === 200 ? answers.ok({ enabled: false }) : answers.refused(status, status === 404 ? 'NOT_FOUND' : 'INTERNAL_ERROR'))] : [],
  });
  await userEvent.click((await screen.findAllByRole('button', { name: strings.startMany }, LONG))[0]!);
  const dialog = within(await screen.findByRole('dialog', {}, LONG));
  // The sign-in job has another name once the program turned out to be older.
  await userEvent.click(dialog.getByRole('radio', { name: job === 'signin' ? /^Sign in (?:and keep it|first)/ : starts(strings[`job.${job}`]) }));
  return dialog;
}
async function sites(dialog: Awaited<ReturnType<typeof open>>) {
  await userEvent.click(dialog.getByRole('button', { name: starts(insideStrings.more) }));
  return dialog.findByRole('textbox', { name: insideStrings.only }, LONG);
}

it('an older program: the limit on sites is not offered, with the reason', async () => {
  const dialog = await open('empty', 404);
  const field = await sites(dialog);
  expect(await dialog.findByText(/is too old to limit the sites/, {}, LONG)).toBeInTheDocument();
  expect(field).toBeDisabled();
}, LIMIT);

it('a computer that did not say what it can do: the limit is not offered either', async () => {
  const dialog = await open('empty', 500);
  const field = await sites(dialog);
  expect(await dialog.findByText(/didn’t say whether it can limit the sites/, {}, LONG)).toBeInTheDocument();
  expect(field).toBeDisabled();
}, LIMIT);

it('a program that knows the limit offers it', async () => {
  const dialog = await open('empty');
  const field = await sites(dialog);
  await waitFor(() => expect(field).toBeEnabled(), LONG);
  await userEvent.type(field, 'github.com');
  expect(field).toHaveValue('github.com');
  expect(dialog.queryByText(/limit the sites/)).toBeNull();
}, LIMIT);

it('the sign-in notice names the selected computer when it keeps no sign-ins', async () => {
  const dialog = await open('signin', 200);
  expect(await dialog.findByText(interpolate(strings.keepOff, { name: 'atlas' }), {}, LONG)).toBeInTheDocument();
}, LIMIT);

it('an older program: no promise that sign-ins stay', async () => {
  const dialog = await open('signin', 404);
  expect(await dialog.findByText(strings.keepOld, {}, LONG)).toBeInTheDocument();
  expect(dialog.queryByText(strings.keepHelp)).toBeNull();
}, LIMIT);

// A computer that does not run, on the start page. A stopped or paused one is started here, with Computers' own button. One that
// couldn't start gets no Start and no Restart (the API refuses both) but the way to a new one. Computers stays the second way,
// and the only one for whoever may do neither and for a computer whose server's rental has ended.
// drawn: which button is there, what a press sends and what the page shows until the list has the new state is only on the page
import { answers, computerLifecycleRoute, containersRoute, fixtureSession, fixtureWorld, reply, type FixtureRequest } from '@core';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { links as computers } from '../computers/links';
import { resetFixtureServer } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const WAIT = { timeout: 10_000 };
const atlas = fixtureWorld.computer('atlas');
let status: string;
let expired: boolean;
let sent: FixtureRequest[];
/** Holds the read after the press back until it is called. */
let letRead: (() => void) | null;
let hold: boolean;
const rules = [
  reply(computerLifecycleRoute, (req) => { sent.push(req); status = 'starting'; return answers.ok({ status: 'success', data: {} }); }),
  reply(containersRoute, async () => {
    if (hold && sent.length) await new Promise<void>((ok) => { letRead = ok; });
    return answers.ok({ data: { computers: [{ ...atlas, status, ...(expired ? { server_expired: true } : {}) }] } });
  }, { when: (r) => !r.query.include_expired }),
];
const open = (caps: readonly string[] | null = null) =>
  renderPage(page, { state: 'failed', rules: [...(caps ? [fixtureSession({ kind: 'token', caps: [...caps] })] : []), ...rules] });
const card = () => document.querySelector<HTMLElement>('[data-tour-plate]')!;
const accents = () => [...card().querySelectorAll('[data-variant="primary"]')].map((x) => x.textContent?.trim());
const named = (text: string) => text.replace('{{name}}', 'atlas');

beforeEach(() => { status = 'failed'; expired = false; sent = []; letRead = null; hold = false; });
afterEach(() => { letRead?.(); resetFixtureServer(); });

it('it couldn’t start: a new computer leads, in Computers’ own form, Computers stands beside it, and nothing offers to start the old one', async () => {
  await open();
  expect(await screen.findByText(strings['now.failedHere'], undefined, WAIT)).toBeInTheDocument();
  expect(accents()).toEqual([strings['action.get']]);
  expect(within(card()).getByRole('link', { name: strings['action.get'] }).getAttribute('href')).toContain(computers.create);
  expect(within(card()).getByRole('link', { name: strings['action.computers'] })).toHaveAttribute('data-variant', 'secondary');
  for (const name of ['Start', 'Restart', 'Resume']) expect(within(card()).queryByRole('button', { name })).toBeNull();
}, 30_000);

it.each([['stopped', 'Start', 'start'], ['paused', 'Resume', 'resume']] as const)('%s: one press gets it going, and it is not offered again before the list has the new state', async (was, name, op) => {
  status = was;
  hold = true;
  await open();
  const go = await screen.findByRole('button', { name }, WAIT);
  // The words are the button's: a paused computer is resumed, never said to be stopped.
  expect(screen.getByText(named(strings[`hero.${was}`]))).toBeInTheDocument();
  expect(screen.getByText(strings[`now.${was}Here`])).toBeInTheDocument();
  expect(accents()).toEqual([name]);
  await userEvent.click(go);
  await waitFor(() => expect(sent).toHaveLength(1), WAIT);
  expect(sent[0]!.path).toContain(`${atlas.id}/${op}`);
  // The answer is there, the list is not: the button stays busy, and a press sends nothing.
  await waitFor(() => expect(letRead).not.toBeNull(), WAIT);
  const now = within(card()).getByRole('button', { name: new RegExp(name) });
  expect(now).toHaveAttribute('data-pending');
  await userEvent.click(now);
  hold = false;
  letRead!();
  expect(await screen.findByText(named(strings['now.making']), undefined, WAIT)).toBeInTheDocument();
  expect(within(card()).queryByRole('button', { name })).toBeNull();
  expect(sent).toHaveLength(1);
}, 30_000);

it.each([
  ['a sign-in that may not make a computer', 'failed', false, ['computers.read', 'projects.read', 'computers.actions.start'], 'now.failed'],
  ['a sign-in that may not start it', 'stopped', false, ['computers.read', 'projects.read'], 'now.stopped'],
  ['a sign-in that may not resume it', 'paused', false, ['computers.read', 'projects.read'], 'now.paused'],
  ['stopped, and its server’s rental has ended', 'stopped', true, null, 'now.stopped'],
] as const)('%s: Computers is the one way on, and the page says so', async (_, was, isOver, caps, says) => {
  status = was;
  expired = isOver;
  await open(caps);
  expect(await screen.findByText(named(strings[says]), undefined, WAIT)).toBeInTheDocument();
  expect(accents()).toEqual([strings['action.computers']]);
  for (const name of ['Start', 'Restart', 'Resume']) expect(within(card()).queryByRole('button', { name })).toBeNull();
}, 30_000);

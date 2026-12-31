// The invitation to connect a service already shows while the home folder is still being looked for. A form opened from it keeps
// what was typed when that folder is found: the person went nowhere.
// drawn: the form and what is typed in it only show on the drawn page
import { agentHomeRoute, answers, computerHandle, fixtureWorld, reply } from '@core';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { resetFiles } from '../fixtures';
import page from '../page';

const HANDLE = computerHandle(fixtureWorld.computers.find((c) => c.name === 'atlas')!);
const WORDS = 'ada.of.the.north@example.com';

beforeEach(() => resetFiles());
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

type Page = Awaited<ReturnType<typeof renderPage>>;
const at = (r: Page) => r.router.state.location.search as Record<string, string>;
const typed = () => within(screen.getByRole('dialog')).getByLabelText(/^User name/);

/** Opens the form over a home folder that is still looked for, and types in it. The agent answers when `tell` is called: a
 *  fixed delay would have to fit between the typing and the page's own limit (HOME_WAIT_MS), and on a slow machine it doesn't. */
async function typing(path: string, agent: object): Promise<{ r: Page; tell: () => Promise<void> }> {
  let resolve = (): void => {};
  const promise = new Promise<void>((done) => { resolve = done; });
  const rule = reply(agentHomeRoute, (async () => { await promise; return agent; }) as never);
  const r = await renderPage(page, { state: 'placesNone', path, rules: [rule] });
  await userEvent.click(await screen.findByRole('button', { name: 'MEGA' }));
  const form = await screen.findByRole('dialog');
  await userEvent.click(await within(form).findByLabelText(/^User name/));
  await userEvent.paste(WORDS);
  // The folder is still unknown while the form is typed in: without this the case proves nothing.
  expect(at(r).ap).toMatch(/^~/);
  return { r, tell: () => act(async () => { resolve(); await promise; }) };
}
const named = (home: string) => `/files?a=${HANDLE}&ap=${encodeURIComponent(home)}`;

const FOUND = answers.ok({ home: '/home/ada' });

it.each([
  ['found', named('~'), FOUND, '/home/ada'],
  ['found, from the page\'s own link', '/files', FOUND, '/home/ada'],
  ['found, the home folder itself asked for', named('~/'), FOUND, '/home/ada'],
  ['named too late, so the top folder opens', named('~'), null, undefined],
  ['named, but not there', named('~'), answers.ok({ home: '/home/nobody' }), '/home'],
  ['not named: the agent answers with an error', named('~'), answers.refused(500, 'INTERNAL'), undefined],
])('a form that is typed in stays, and nothing is asked: the home folder is %s', async (_what, path, agent, ends) => {
  const { r, tell } = await typing(path, agent ?? FOUND);
  if (agent) await tell();
  await waitFor(() => expect(at(r).ap ?? '').not.toMatch(/^~/), { timeout: 12_000 });
  expect(at(r).ap).toBe(ends);
  await act(async () => { await Promise.resolve(); });
  expect(typed()).toHaveValue(WORDS);
  expect(screen.queryByRole('button', { name: 'Discard' })).toBeNull();
}, 40_000);

it('the person who leaves is asked, and the words stay until they say so', async () => {
  const { r, tell } = await typing(named('~'), FOUND);
  await tell();
  await waitFor(() => expect(at(r).ap).toBe('/home/ada'), { timeout: 12_000 });
  const leave = () => act(async () => { r.router.history.push(`${named('/home/ada')}&place=shared`); });
  await leave();
  await userEvent.click(await screen.findByRole('button', { name: 'Keep editing' }));
  expect(at(r)).not.toHaveProperty('place');
  expect(typed()).toHaveValue(WORDS);
  await leave();
  await userEvent.click(await screen.findByRole('button', { name: 'Discard' }));
  await waitFor(() => expect(at(r).place).toBe('shared'));
}, 40_000);

it('a question the person is reading is not answered by the folder that is found', async () => {
  const { r, tell } = await typing(named('~'), FOUND);
  await act(async () => { r.router.history.push(`${named('~')}&place=shared`); });
  const keep = await screen.findByRole('button', { name: 'Keep editing' });
  await tell();
  await waitFor(() => expect(at(r).ap).toBe('/home/ada'), { timeout: 12_000 });
  expect(at(r)).not.toHaveProperty('place');
  await userEvent.click(keep.isConnected ? keep : screen.getByRole('button', { name: 'Keep editing' }));
  expect(typed()).toHaveValue(WORDS);
}, 40_000);

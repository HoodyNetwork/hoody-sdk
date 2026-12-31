// drawn: which sentence stands in the line, also only for a moment, comes out only on the page while it reads its lists
// Whether the sign-in a Feed stopped at is there again. "Connected again" is said only where somebody can have mended it: never the
// moment it fails, and never from a list of sign-ins that lay there from before.
import { afterEach, beforeEach, expect, it } from 'vitest';
// eslint-disable-next-line no-restricted-imports -- the page left and opened again in one session, a test harness and not page code
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- the same harness
import { RouterProvider } from '@tanstack/react-router';
import { renderPage, screen, userEvent } from '@app/testing';
import { answers, reply } from '@core';
import { dropDecks } from './data';
import { engineOf, resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import { SAMPLE_CHOICES } from './sampleEngine';
import strings from './strings.en.json';
import { lineOffers, lineSays } from './testRig';

const SOON = { timeout: 5000 };
// Every model of these Feeds runs on Claude, so the line names it.
const OUT = strings['stand.namedSignedOut'].replace('{{service}}', strings['via.claude']);
const BACK = strings['stand.namedSignedIn'].replace('{{service}}', strings['via.claude']);

/** What the agent answers about its sign-ins, changed by hand. It takes a moment, as a computer does. */
let isIn = true;
const list = reply(routes.modelChoices, () => answers.ok(isIn ? SAMPLE_CHOICES : { choices: (SAMPLE_CHOICES.choices as object[]).map((c) => ({ ...c, ready: false, code: 'not_signed_in' })) }, 150));

/** Every sentence that stands in the line from now on, also for a moment. */
function heard(): { all: string[]; end: () => void } {
  const all: string[] = [];
  const look = (): void => { const now = lineSays(); if (now !== '' && now !== all.at(-1)) all.push(now); };
  look();
  const watch = new MutationObserver(look);
  watch.observe(document.body, { subtree: true, childList: true, characterData: true });
  return { all, end: () => watch.disconnect() };
}

beforeEach(() => { isIn = true; dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

it.each([
  ['is gone', false],
  // One that has run out: a sign-in is stored, so the agent's list goes on calling it ready.
  ['is refused, and still in the list', true],
])('the sign-in %s when the Feed starts: says that it is missing, and never "connected again"', async (_, still) => {
  const r = await renderPage(page, { state: 'new', path: '/feed', rules: [list] });
  // The list was read here, and the sign-in was in it.
  expect(await screen.findByText(/Your Claude plan pays it\./, undefined, SOON)).toBeVisible();
  isIn = still;
  await userEvent.click(await screen.findByRole('button', { name: strings['start.press'] }, SOON));
  const engine = engineOf('new')!;
  await expect.poll(() => engine.feeds[0]!.wire.state, SOON).toBe('running');
  // The running Feed stands there by now: the trouble begins in front of the person.
  await expect.poll(() => document.querySelector('[data-feed-run]'), SOON).not.toBeNull();
  const said = heard();
  engine.problem(engine.feeds[0]!, 'signed_out');
  await expect.poll(() => said.all.some((x) => x.includes(OUT) || x.includes(BACK)), SOON).toBe(true);
  // Nor once everything was read anew, the list of sign-ins too.
  await r.queryClient.refetchQueries();
  said.end();
  expect(said.all.filter((x) => x.includes(BACK))).toEqual([]);
  expect(lineSays()).toContain(OUT);
  expect(lineOffers()).toEqual([strings['stand.signedOut.do']]);
});

it('somebody signs in and comes back within a minute: "connected again", and not for a moment that it is missing', async () => {
  isIn = false;
  const r = await renderPage(page, { state: 'signedOut', path: '/feed', rules: [list] });
  await expect.poll(lineSays, SOON).toContain(OUT);
  // The list was read, too: the line says the same before.
  await expect.poll(() => JSON.stringify(r.queryClient.getQueriesData({})), SOON).toContain('not_signed_in');
  // Another page stands there meanwhile; what was read stays, as in the Hub.
  r.rerender(<div />);
  isIn = true;
  const said = heard();
  r.rerender(<QueryClientProvider client={r.queryClient}><RouterProvider router={r.router} /></QueryClientProvider>);
  await expect.poll(lineSays, SOON).toContain(BACK);
  await r.queryClient.refetchQueries();
  said.end();
  expect(said.all.filter((x) => x.includes(OUT))).toEqual([]);
  expect(lineOffers()).toEqual([strings['stand.paused.do']]);
});

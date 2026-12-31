// The Feed on a computer whose agent is not signed in to Hoody (GET /feeds answered 503 restriction_unknown on a computer of our
// own, 25 December 2026): the shared sign-in stands there, with the sentence and the button Bots has, never "could not be read".
// The terminal does not draw the Feed (page.ts `handoff`), so there is no twin of this there.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import signIn from '@app/agentSignIn.strings.en.json';
import { render, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { answers, fixtureSession, fixtureWorld, reply } from '@core';
import type * as Core from '@core';
import type { ShellData } from '@kit';
// eslint-disable-next-line no-restricted-imports -- the page left and opened again in one session, a test harness, not page code
import { ShellDataProvider } from '@shell/context';
// eslint-disable-next-line no-restricted-imports -- the same harness
import { QueryClientProvider } from '@tanstack/react-query';
// eslint-disable-next-line no-restricted-imports -- the same harness
import { RouterProvider } from '@tanstack/react-router';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const w = vi.hoisted(() => ({ signIns: [] as string[], works: true, out: true }));
vi.mock('@core', async (original) => ({
  ...(await original<typeof Core>()),
  signInAgent: (_ctx: Core.Ctx, target: Core.Target) => {
    w.signIns.push(target.container.id);
    if (w.works) w.out = false;
    return Promise.resolve(w.works ? { kind: 'signedIn' } : { kind: 'refused', reason: 'refused' });
  },
}));

const atlas = fixtureWorld.current;
const shell: ShellData = { realms: [], realmId: 'r1', computers: [{ id: atlas.id, name: 'atlas', running: true }] };
const need = signIn['signin.need.own'].replace('{{computer}}', 'atlas');
const slow = { timeout: 5000 };
const press = async (): Promise<void> => { await userEvent.click(await screen.findByRole('button', { name: signIn['signin.press'] }, slow)); };

beforeEach(() => { Object.assign(w, { signIns: [], works: true, out: true }); dropDecks(); resetFixtureServer(); });
afterEach(() => { dropDecks(); resetFixtureServer(); });

it('says that the agent is not signed in, with the button; not that the Feed cannot be read', async () => {
  await renderPage(page, { state: 'agentOut', path: '/feed', shell });
  expect(await screen.findByText(need, undefined, slow)).toBeVisible();
  expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1);
  expect(screen.queryByText(strings['read.failed'])).toBeNull();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(w.signIns).toEqual([]);
});

it('one press signs the agent in, and the Feed opens by itself', async () => {
  // Signed in, the same agent answers with its Feeds: none yet, so the page begins with the first one.
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [list()] });
  await press();
  expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, slow)).toBeVisible();
  expect(w.signIns).toEqual([atlas.id]);
  expect(screen.queryByText(need)).toBeNull();
});

/** The list as this agent answers it: refused until it is signed in, from here or elsewhere (`w.out`). */
const list = (details: Record<string, unknown> | undefined = { cause: 'login_refused' }) => reply(routes.list, () => (w.out ? answers.refused(503, 'restriction_unknown', details) : answers.ok({ feeds: [] })));

it('an older agent that does not say why: not "signed out" as a fact, one sign-in and one Check again; Check again opens the Feed once it answers', async () => {
  const older = reply(routes.list, () => (w.out ? answers.refused(503, 'restriction_unknown') : answers.ok({ feeds: [] })));
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [older] });
  expect(await screen.findByText(signIn['signin.need.unsure'].replace('{{computer}}', 'atlas'), undefined, slow)).toBeVisible();
  expect(screen.queryByText(need)).toBeNull();
  expect(screen.getAllByRole('button', { name: signIn['signin.press'] })).toHaveLength(1);
  // The box has the one Check again; the page, whose own has the same words, shows no second one.
  expect(strings['begin.lookAgain']).toBe(signIn['signin.check']);
  expect(screen.getAllByRole('button', { name: signIn['signin.check'] })).toHaveLength(1);
  w.out = false;
  await userEvent.click(screen.getByRole('button', { name: signIn['signin.check'] }));
  expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, slow)).toBeVisible();
  expect(w.signIns).toEqual([]);
});

it('an agent that could not ask Hoody: a failed read with Try again, no sign-in', async () => {
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [list({ cause: 'platform_unavailable' })] });
  expect(await screen.findByText(strings['read.failed'], undefined, slow)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
  expect(screen.queryByRole('button', { name: signIn['signin.press'] })).toBeNull();
});

it('an agent that names it (409 hoody_auth_expired) gets the same sign-in, and one press opens the Feed', async () => {
  const named = reply(routes.list, () => (w.out ? answers.refused(409, 'hoody_auth_expired') : answers.ok({ feeds: [] })));
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [named] });
  expect(await screen.findByText(need, undefined, slow)).toBeVisible();
  expect(screen.queryByText(strings['read.failed'])).toBeNull();
  await press();
  expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, slow)).toBeVisible();
  expect(w.signIns).toEqual([atlas.id]);
});

it('signed in on another page meanwhile: whoever comes back to the Feed finds it open, without a press', async () => {
  const first = await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [list()] });
  expect(await screen.findByText(need, undefined, slow)).toBeVisible();
  first.unmount();
  w.out = false;
  // The same tab: its router, and what it has read so far.
  render(<QueryClientProvider client={first.queryClient}><ShellDataProvider value={shell}><RouterProvider router={first.router} /></ShellDataProvider></QueryClientProvider>);
  expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, slow)).toBeVisible();
  expect(screen.queryByText(need)).toBeNull();
  expect(w.signIns).toEqual([]);
});

it('an access key cannot sign it in: that is said, and Check again finds the owner\'s sign-in', async () => {
  await renderPage(page, { state: 'firstFeed', path: '/feed', shell, rules: [fixtureSession({ kind: 'token', caps: ['computers.read'] }), list()] });
  expect(await screen.findByText(signIn['signin.shared'], undefined, slow)).toBeVisible();
  expect(screen.queryByRole('button', { name: signIn['signin.press'] })).toBeNull();
  const again = () => screen.getByRole('button', { name: strings['begin.lookAgain'] });
  await userEvent.click(again());
  await waitFor(() => expect(again()).not.toHaveAttribute('data-pending'));
  expect(screen.getByText(signIn['signin.shared'])).toBeVisible();
  w.out = false;
  await userEvent.click(again());
  expect(await screen.findByRole('textbox', { name: strings['begin.words'] }, slow)).toBeVisible();
  expect(w.signIns).toEqual([]);
});

it('a sign-in that is refused: the reason, and the page stays where it is', async () => {
  w.works = false;
  await renderPage(page, { state: 'agentOut', path: '/feed', shell });
  await press();
  await waitFor(() => expect(w.signIns).toEqual([atlas.id]));
  expect(await screen.findByRole('button', { name: signIn['signin.retry'] }, slow)).toBeVisible();
  expect(screen.queryByText(strings['read.failed'])).toBeNull();
});

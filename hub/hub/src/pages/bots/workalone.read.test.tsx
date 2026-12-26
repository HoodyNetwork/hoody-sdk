// Vitest on a live read: the line about the missing sign-in, whose press finds another account's sign-in on the computer. What to do
// about it stays through the page's own reads, also through one that fails, and while the page draws no line at all, until a read
// says that the agent is signed out. Nothing is told or asked about another account before a press met it.
import { CoreQueryProvider, queryClient } from '@core';
import type * as Core from '@core';
import { boot, onFetch, settle, UID, type Reply } from '@core/test/env';
import signIn from '@app/agentSignIn.strings.en.json';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it, vi } from 'vitest';
import { AGENT_SIGN_OUT } from '@app/AgentSignIn';
import { registerTargets, type Computer } from './data';
import { useAloneLogin, WorkAlone } from './parts/WorkAlone';
import words from './parts/WorkAlone.strings.en.json';
import page$ from './strings.en.json';

interface Found { kind: string; reason?: string }
const w = vi.hoisted(() => ({
  press: { kind: 'notAllowed', reason: 'otherAccount' } as Found | Promise<Found>,
  /** The agent can replace a sign-in that no longer works, and what that press finds; what Check again reads. */
  offer: false, replace: { kind: 'signedIn' } as Found, check: 'account',
  /** The computer the Hub shows, and those a sign-in was sent for. */
  at: 'c1', sent: [] as string[], asked: 0,
}));
vi.mock('@core', async (original) => {
  const real = await original<typeof Core>();
  return {
    ...real,
    // Whose the computer is and what its agent answers is core's own (core/agent-signin.test.ts).
    capture: () => ({ ...real.capture(), target: { project: { id: 'p1' }, container: { id: w.at, server_name: 'sv1' } } }),
    chooseComputer: ({ id }: { id: string }) => { w.at = id; },
    signInOffered: () => true,
    signInAgent: () => { w.sent.push(w.at); return Promise.resolve(w.press); },
    replaceAgentLogin: () => Promise.resolve(w.replace),
    checkAgentLogin: () => Promise.resolve(w.check),
    agentReplaceOffer: () => { w.asked++; return Promise.resolve(w.offer); },
    watchComputer: () => () => undefined,
  };
});

const atlas: Computer = { id: 'c1', name: 'atlas', server: 'n1', flag: 'SG', state: 'running', listState: 'ok', suspended: 0, hasMore: false };
const granite: Computer = { ...atlas, id: 'c2', name: 'granite' };
const MINE = { auth_active: true, account_id: UID, owner_fingerprint: 'fp1', restriction: 'none' };
const READY: Reply = { status: 200, body: MINE };
const ENDED: Reply = { status: 200, body: { ...MINE, last_error: { credential_rejected: true } } };
const OTHERS: Reply = { status: 200, body: { ...MINE, account_id: 'someone-else' } };
const NOBODY: Reply = { status: 200, body: { ...MINE, account_id: undefined } };
const FAILS: Reply = { status: 403, body: { error: 'forbidden' } };

let answer: Reply;
/** As a Bot's page: it draws the line only while it can read the Bot, and in one place or the other (its tabs). */
function Place({ bot = true, place = 'top', computer = atlas }: { bot?: boolean; place?: string; computer?: Computer }) {
  const login = useAloneLogin(computer);
  return login.out && bot ? <WorkAlone key={place} computer={computer} computers={[computer]} login={login} /> : <p>nothing to say</p>;
}
const page = (p: Parameters<typeof Place>[0] = {}) => <CoreQueryProvider><Place {...p} /></CoreQueryProvider>;
const flush = async () => { for (let i = 0; i < 20; i++) await settle(); };
/** The page reads the agent's sign-in once more, as it does every minute. */
const reads = (a: Reply) => act(async () => { answer = a; await queryClient.refetchQueries(); await flush(); });
const notice = () => screen.queryByRole('button', { name: signIn['signin.copyCommand'] });
const button = () => screen.queryByRole('button', { name: words['alone.press'] });
const press = async () => { await userEvent.click(button()!); await act(flush); };

beforeEach(() => {
  boot();
  queryClient.clear();
  Object.assign(w, { press: { kind: 'notAllowed', reason: 'otherAccount' }, offer: false, replace: { kind: 'signedIn' }, check: 'account', at: 'c1', sent: [], asked: 0 });
  registerTargets([{ id: 'c1', project_id: 'p1', server_name: 'sv1' }, { id: 'c2', project_id: 'p1', server_name: 'sv1' }]);
  onFetch((c) => (new URL(c.url).pathname.endsWith('/hoody/auth/status') ? answer : { status: 200, body: { data: {} } }));
  answer = ENDED;
});

it('the notice about another account stays through a failed read, and goes when the agent is signed out', async () => {
  render(page());
  await act(flush);
  await press();
  expect(notice()).toBeVisible();
  for (const [what, a] of [['another account', OTHERS], ['a read that fails', FAILS], ['another account again', OTHERS], ['a read that names no account', NOBODY]] as const) {
    await reads(a);
    expect(notice(), what).toBeVisible();
    expect(document.body.textContent, what).toContain(AGENT_SIGN_OUT);
  }
  await reads(ENDED);
  expect(notice()).toBeNull();
  expect(button()).toBeEnabled();
});

it('the notice comes back after the page could not read the Bot, stays on a change of tab, and while the list of Bots is read', async () => {
  const { rerender } = render(page());
  await act(flush);
  await press();
  await reads(OTHERS);
  expect(notice()).toBeVisible();
  const others: [string, Parameters<typeof Place>[0], Parameters<typeof Place>[0]][] = [
    ['one failed read of the Bot', { bot: false }, {}],
    ['another tab', { place: 'dock' }, { place: 'dock' }],
    ['the list of Bots is being read', { computer: { ...atlas, reading: true } }, {}],
  ];
  for (const [what, during, after] of others) {
    rerender(page(during));
    await act(flush);
    rerender(page(after));
    await act(flush);
    expect(notice(), what).toBeVisible();
    expect(button(), what).toBeNull();
  }
});

const all = (name: string) => screen.getAllByRole('button', { name });
it.each([
  ['cancelled', { kind: 'refused', reason: 'cancelled' }, signIn['signin.cancelled'], true],
  ['its key failed', { kind: 'refused', reason: 'key' }, signIn['signin.why.key'], true],
  ['this agent refuses it', { kind: 'refused', reason: 'disabled' }, 'This agent is set to refuse sign-in from the Hub.', true],
  ['no clear answer', { kind: 'unknown' }, signIn['signin.unknown.own'], false],
] as const)('a replace that did not work (%s): says so, and what to do about the other account stays until the agent is signed out', async (_what, found, says, command) => {
  Object.assign(w, { offer: true, replace: found });
  render(page());
  await act(flush);
  await press();
  await reads(OTHERS);
  await userEvent.click(screen.getByRole('button', { name: signIn['signin.replace'] }));
  await act(flush);
  expect(document.body.textContent).toContain(says);
  // One way on, and no button that can do nothing.
  expect(notice() !== null).toBe(command);
  expect(all(page$['gate.checkAgain'])).toHaveLength(1);
  expect(screen.queryByRole('button', { name: page$['action.tryAgain'] })).toBeNull();
  // The agent still has the other account's sign-in.
  await userEvent.click(all(page$['gate.checkAgain'])[0]!);
  await act(flush);
  expect(all(page$['gate.checkAgain'])).toHaveLength(1);
  expect(notice() !== null).toBe(command);
  // Signed out in the computer's terminal.
  Object.assign(w, { check: 'login' });
  answer = ENDED;
  await userEvent.click(all(page$['gate.checkAgain'])[0]!);
  await act(flush);
  expect(notice()).toBeNull();
  expect(button()).toBeEnabled();
});

it('a press belongs to its computer: another one is not shown as signing in, and can be pressed; back on the first it still runs', async () => {
  let ends = (_: Found): void => undefined;
  w.press = new Promise((done) => { ends = done; });
  const { rerender } = render(page());
  await act(flush);
  await press();
  expect(screen.getByText(signIn['signin.busy'])).toBeVisible();
  rerender(page({ computer: granite }));
  await act(flush);
  expect(screen.queryByText(signIn['signin.busy'])).toBeNull();
  expect(button()).toBeEnabled();
  rerender(page());
  await act(flush);
  expect(screen.getByText(signIn['signin.busy'])).toBeVisible();
  rerender(page({ computer: granite }));
  await act(flush);
  await press();
  expect(w.sent).toEqual(['c1', 'c2']);
  await act(async () => { ends({ kind: 'refused', reason: 'refused' }); await flush(); });
  expect(screen.queryByText(signIn['signin.busy'])).toBeNull();
});

it('another account that a press met on one computer is no news on the next', async () => {
  const { rerender } = render(page());
  await act(flush);
  await press();
  await reads(OTHERS);
  expect(notice()).toBeVisible();
  rerender(page({ computer: granite }));
  await act(flush);
  expect(screen.getByText('nothing to say')).toBeVisible();
});

it('another account that no press met: not told as signed out, and nothing more is asked about it', async () => {
  answer = OTHERS;
  render(page());
  await act(flush);
  expect(screen.getByText('nothing to say')).toBeVisible();
  expect(w.asked).toBe(0);
});

it('signed in as this account: the notice is gone, and another account there later is no news of this page', async () => {
  render(page());
  await act(flush);
  await press();
  await reads(OTHERS);
  expect(notice()).toBeVisible();
  await reads(READY);
  expect(screen.getByText('nothing to say')).toBeVisible();
  await reads(OTHERS);
  expect(screen.getByText('nothing to say')).toBeVisible();
});

it('signed in by the line, and the sign-in is lost later while the page is still open: the line is back with its button', async () => {
  w.press = { kind: 'signedIn' };
  render(page());
  await act(flush);
  answer = READY;
  await press();
  expect(screen.getByText('nothing to say')).toBeVisible();
  await reads(ENDED);
  expect(button()).toBeEnabled();
  expect(screen.queryByText(signIn['signin.unknown.own'])).toBeNull();
});

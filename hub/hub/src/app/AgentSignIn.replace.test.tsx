// Vitest at the part: the shared agent sign-in when the agent holds another account's sign-in. Real: the hook and the box.
// Replaced in '@core': the offer read (agentReplaceOffer), the replace (replaceAgentLogin), the sign-in, Check again, the session
// check and the context. Pinned: the action shows only when the agent can replace a sign-in that no longer works; one press sends
// one replace; a sign-in that still works, or an unknown outcome, never gets a second one; "could not check" may be tried again.
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as Core from '@core';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isolateLatin } from '@kit/strings';
import { AGENT_SIGN_OUT, AgentSignIn, useAgentSignIn, withSignOut, type SignInComp } from './AgentSignIn';
import arabic from './agentSignIn.strings.ar.json';
import strings from './agentSignIn.strings.en.json';

const w = vi.hoisted(() => ({
  calls: [] as string[],
  offer: true,
  offered: true,
  replace: [] as unknown[],
  signIn: { kind: 'notAllowed', reason: 'otherAccount' } as unknown,
  check: 'ready' as 'ready' | 'login' | 'account',
  setComp: (_: SignInComp) => {},
}));

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const target = () => ({ project: { id: 'p1' }, container: { id: 'c1' } });
  return {
    ...real,
    capture: () => ({ account: 'acct1', target: target(), gen: 1 }),
    useCore: () => ({ target: target(), account: 'acct1' }),
    signInOffered: () => w.offered,
    agentReplaceOffer: async () => { w.calls.push('offer'); return w.offer; },
    replaceAgentLogin: async () => { w.calls.push('replace'); return w.replace.length > 1 ? w.replace.shift() : w.replace[0]; },
    signInAgent: async () => { w.calls.push('signIn'); return w.signIn; },
    checkAgentLogin: async () => { w.calls.push('check'); return w.check; },
    watchComputer: () => () => {},
  };
});

const other: SignInComp = { id: 'c1', name: 'atlas', agent: { writer: false, writerWhy: 'account' } };
const signedOut: SignInComp = { id: 'c1', name: 'atlas', agent: { writer: false, writerWhy: 'login', signIn: 'offer' } };
const signedIn: SignInComp = { id: 'c1', name: 'atlas', agent: { writer: true } };

function Harness({ first }: { first: SignInComp }) {
  const [comp, setComp] = useState(first);
  w.setComp = setComp;
  const reread = async () => {
    w.calls.push('reread');
    if (w.check !== 'ready') { act(() => setComp(w.check === 'login' ? signedOut : first)); return false; }
    setTimeout(() => act(() => setComp(signedIn)), 0);
    return true;
  };
  const st = useAgentSignIn(comp, null, reread);
  return <AgentSignIn comp={comp} state={st} place="own" />;
}
const box = () => screen.getByTestId('agent-signin');
const replaceBtn = () => screen.queryByRole('button', { name: strings['signin.replace'] });
const sent = () => w.calls.filter((c) => c === 'replace').length;

beforeEach(() => { w.calls = []; w.offer = true; w.offered = true; w.replace = [{ kind: 'signedIn' }]; w.signIn = { kind: 'notAllowed', reason: 'otherAccount' }; w.check = 'ready'; });

/** The one notice, with the command to copy and one Check again. */
const wayOut = () => {
  expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([strings['signin.copyCommand'], strings['signin.check']]);
  expect(box().textContent.split(AGENT_SIGN_OUT)).toHaveLength(2);
  expect(box()).toHaveTextContent(/then come back here\./);
};
const checkAgain = () => userEvent.click(screen.getByRole('button', { name: strings['signin.check'] }));

it.each(['signin.otherAccount', 'signin.otherAccount.writer', 'signin.why.liveLogin'] as const)('in Arabic too the command stands as code, whole, and nothing of the sentence is lost (%s)', (key) => {
  // As the page shows it: invisible marks around the path (kit/strings.ts isolateLatin).
  const shown = isolateLatin(arabic[key]);
  expect(shown).not.toContain(AGENT_SIGN_OUT);
  const { container } = render(<p>{withSignOut(shown)}</p>);
  expect(container.querySelector('code')).toHaveTextContent(new RegExp(`^${AGENT_SIGN_OUT}$`));
  const plain = (text: string) => text.replace(/[\u2066\u2069]/g, '');
  expect(plain(container.textContent)).toBe(plain(shown));
});

// New Bot was closed (a new `view`) while the sign-in ran: the place itself says nothing any more, so `late` is told, once, that it worked.
it.each([
  ['the sign-in', 'signedIn', signedOut, ['late:atlas:true']], ['the sign-in', 'refused', signedOut, []],
  ['the replace', 'signedIn', other, ['late:atlas:true']], ['the replace', 'refused', other, []],
] as const)('the view is over before %s ends as %s: only a sign-in that worked is told', async (_what, kind, comp, told) => {
  let done: (r: unknown) => void = () => {};
  const answer = new Promise((d) => { done = d; });
  w.signIn = answer;
  w.replace = [answer];
  const reread = async () => { w.calls.push('reread'); return true; };
  const late = async (c: SignInComp, proven: boolean) => { w.calls.push(`late:${c.name}:${String(proven)}`); return true; };
  const h = renderHook(({ view }) => useAgentSignIn(comp, null, reread, view, late), { initialProps: { view: 'open' } });
  if (comp === other) await waitFor(() => expect(h.result.current.replace).toBe('offer'));
  let out: Promise<void> = Promise.resolve();
  act(() => { out = comp === other ? h.result.current.replacePress() : h.result.current.press(); });
  h.rerender({ view: 'closed' });
  await act(async () => { done(kind === 'signedIn' ? { kind } : { kind, reason: 'refused' }); await out; });
  expect(w.calls.filter((c) => c === 'reread' || c.startsWith('late'))).toEqual([...told]);
  expect(h.result.current.shown).toBeNull();
});

describe('the agent holds another account\'s sign-in', () => {
  it.each([
    ['the page says so', other, false],
    ['a press found it', signedOut, false],
    ['a replace found it still working', other, true],
  ] as const)('%s, and nothing here changes it: the command and Check again, until the agent is signed out', async (_what, first, offer) => {
    w.offer = offer;
    w.replace = [{ kind: 'refused', reason: 'liveLogin' }];
    render(<Harness first={first} />);
    if (first === signedOut) await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    if (offer) await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(wayOut);
    w.check = 'account';
    await checkAgain();
    await waitFor(() => expect(w.calls).toContain('reread'));
    await waitFor(wayOut);
    w.check = 'login';
    await checkAgain();
    expect(await screen.findByRole('button', { name: strings['signin.press'] })).toBeEnabled();
    expect(box()).not.toHaveTextContent(AGENT_SIGN_OUT);
  });
  it('the page\'s own read says signed out by itself: the notice goes without a press', async () => {
    w.replace = [{ kind: 'refused', reason: 'liveLogin' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(wayOut);
    act(() => w.setComp(signedOut));
    expect(await screen.findByRole('button', { name: strings['signin.press'] })).toBeEnabled();
    expect(box()).not.toHaveTextContent(AGENT_SIGN_OUT);
    expect(w.calls).not.toContain('check');
  });
  it('an agent that cannot replace it: the plain note, no replace', async () => {
    w.offer = false;
    render(<Harness first={other} />);
    await waitFor(() => expect(w.calls).toContain('offer'));
    expect(box()).toHaveTextContent('sign it out: run /hoody/plugins/agent/hoody-agent logout in a terminal on that computer, then come back here.');
    expect(replaceBtn()).toBeNull();
  });
  it('shared access: the offer is never read, no action', async () => {
    w.offered = false;
    render(<Harness first={other} />);
    await act(async () => { await Promise.resolve(); });
    expect(w.calls).toEqual([]);
    expect(replaceBtn()).toBeNull();
  });
  it('a capable agent: the action shows; one press replaces once and the box says signed in', async () => {
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/is signed in to your account/));
    expect(sent()).toBe(1);
    expect(replaceBtn()).toBeNull();
    expect(w.calls).not.toContain('signIn');
  });
  it('a sign-in that still works: said so, and no second replace', async () => {
    w.replace = [{ kind: 'refused', reason: 'liveLogin' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/still works/));
    expect(replaceBtn()).toBeNull();
    expect(sent()).toBe(1);
  });
  it('an unknown outcome: Check again only, no second replace', async () => {
    w.replace = [{ kind: 'unknown' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    expect(await screen.findByRole('button', { name: strings['signin.check'] })).toBeInTheDocument();
    expect(replaceBtn()).toBeNull();
    expect(sent()).toBe(1);
  });
  it.each(['disabled', 'notThisBox', 'computerLogin'])('a replace that no press here can bring about (%s): said so, the command to copy, and Check again once', async (reason) => {
    w.replace = [{ kind: 'refused', reason }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(strings['signin.notDone.own']));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual([strings['signin.copyCommand'], strings['signin.check']]);
  });
  it('the agent could not check the sign-in: said so, Try again sends one more', async () => {
    w.replace = [{ kind: 'refused', reason: 'notChecked' }, { kind: 'signedIn' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/couldn't check that sign-in just now/));
    await userEvent.click(screen.getByRole('button', { name: strings['signin.retry'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/is signed in to your account/));
    expect(sent()).toBe(2);
  });
  it('the platform did not say whose computer it is: said so, nothing was sent, Try again asks once more', async () => {
    w.replace = [{ kind: 'refused', reason: 'ownerUnread' }, { kind: 'signedIn' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/couldn't confirm just now that atlas is yours/));
    await userEvent.click(screen.getByRole('button', { name: strings['signin.retry'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/is signed in to your account/));
    expect(sent()).toBe(2);
  });
  it('not this account\'s computer: said so, no second replace', async () => {
    w.replace = [{ kind: 'notAllowed', reason: 'notOwner' }];
    render(<Harness first={other} />);
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/Only the computer's owner can change that/));
    expect(replaceBtn()).toBeNull();
    expect(sent()).toBe(1);
  });
  it('a plain sign-in on a computer that is not this account\'s: its own words, nothing about another account, no further press', async () => {
    w.signIn = { kind: 'notAllowed', reason: 'notOwner' };
    render(<Harness first={signedOut} />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/Only the owner of atlas can sign its agent in from the Hub/));
    expect(box()).not.toHaveTextContent(/different Hoody account/);
    expect(replaceBtn()).toBeNull();
  });
  it('a plain sign-in the platform could not place: said so, and Try again is the sign-in again', async () => {
    w.signIn = { kind: 'refused', reason: 'ownerUnread' };
    render(<Harness first={signedOut} />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/couldn't confirm just now that atlas is yours/));
    w.signIn = { kind: 'signedIn' };
    await userEvent.click(screen.getByRole('button', { name: strings['signin.retry'] }));
    await waitFor(() => expect(w.calls.filter((c) => c === 'signIn').length).toBe(2));
  });
  it('a place that thought the agent signed out and whose press found another account gets the same action', async () => {
    render(<Harness first={signedOut} />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.replace'] }));
    await waitFor(() => expect(box()).toHaveTextContent(/is signed in to your account/));
    expect(w.calls.filter((c) => c === 'signIn')).toHaveLength(1);
    expect(sent()).toBe(1);
  });
});

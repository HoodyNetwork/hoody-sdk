// Agent sign-in tests cover standalone status checks and writer consent. Real: the hook and the
// box. Replaced in '@core': the sign-in (signInAgent), Check again (checkAgentLogin), the session check (signInOffered) and the
// context (a fixed computer and account). Pinned: "signed in" shows only while the page's own read shows the agent signed in; a
// later signed-out page takes it back to the agent's word with Check again, never the sign-in button again.
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type * as Core from '@core';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AgentSignIn, useAgentSignIn, type SignInComp } from './AgentSignIn';
import strings from './agentSignIn.strings.en.json';

const w = vi.hoisted(() => ({
  calls: [] as string[],
  ready: true,
  answer: { kind: 'signedIn' } as unknown,
  setComp: (_: SignInComp) => {},
}));

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const target = () => ({ project: { id: 'p1' }, container: { id: 'c1' } });
  return {
    ...real,
    capture: () => ({ account: 'acct1', target: target(), gen: 1 }),
    useCore: () => ({ target: target(), account: 'acct1' }),
    signInOffered: () => true,
    signInAgent: async () => { w.calls.push('signIn'); return w.answer; },
    checkAgentLogin: async () => { w.calls.push('check'); return 'ready'; },
    watchComputer: () => () => {},
  };
});

const signedOut: SignInComp = { id: 'c1', name: 'atlas', agent: { writer: false, writerWhy: 'login', signIn: 'offer' } };
const signedIn: SignInComp = { id: 'c1', name: 'atlas', agent: { writer: true } };

function Harness() {
  const [comp, setComp] = useState(signedOut);
  w.setComp = setComp;
  const reread = async () => { w.calls.push('reread'); if (w.ready) setTimeout(() => act(() => setComp(signedIn)), 0); return w.ready; };
  const st = useAgentSignIn(comp, null, reread);
  return <AgentSignIn comp={comp} state={st} place="own" need="Its schedules can't be shown." />;
}

beforeEach(() => { w.calls = []; w.ready = true; w.answer = { kind: 'signedIn' }; });

it('keeps writer consent and blocks retry until the writer is ready', async () => {
  function Writer() {
    const state = useAgentSignIn(signedOut, null, async () => false);
    return <AgentSignIn comp={signedOut} state={{ ...state, shown: { kind: 'refused', reason: 'key' } }}
      button="Build it" blocked="Describe the script first." />;
  }
  render(<Writer />);
  expect(screen.getByText('Agent on atlas')).toBeVisible();
  expect(screen.getByText(strings['signin.notSignedIn'])).toBeVisible();
  const consent = screen.getByRole('checkbox');
  expect(consent).toBeChecked();
  expect(consent).toHaveAccessibleDescription(/agent on atlas/);
  expect(screen.getByText(/when you press Build it/)).toBeVisible();
  const retry = screen.getByRole('button', { name: strings['signin.retry'] });
  expect(retry).toBeDisabled();
  expect(retry).toHaveAccessibleDescription('Describe the script first.');
  await userEvent.click(consent);
  expect(consent).not.toBeChecked();
  expect(screen.getByText(strings['signin.off'])).toBeVisible();
  expect(w.calls).toEqual([]);
});

describe('the own-button sign-in (no send)', () => {
  it('a refusal about the key says that much: the agent also refuses a key that was made (core/agent-signin.test: token_rejected), so never "couldn\'t make"', async () => {
    w.answer = { kind: 'refused', reason: 'key' };
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    const box = screen.getByTestId('agent-signin');
    await waitFor(() => expect(box).toHaveTextContent("The agent wasn't signed in. Something went wrong with its sign-in key."));
    expect(box).not.toHaveTextContent(/couldn't make/);
    expect(screen.getByRole('button', { name: strings['signin.retry'] })).toBeEnabled();
  });

  it('signed in once the page shows it; a later signed-out page takes it back to Check again, never a second sign-in', async () => {
    render(<Harness />);
    expect(screen.getByText("Its schedules can't be shown.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    await waitFor(() => expect(screen.getByTestId('agent-signin')).toHaveTextContent(/is signed in to your account/));
    expect(screen.queryByRole('button', { name: strings['signin.check'] })).toBeNull();
    act(() => w.setComp(signedOut));
    expect(await screen.findByRole('button', { name: strings['signin.check'] })).toBeInTheDocument();
    expect(screen.getByTestId('agent-signin')).not.toHaveTextContent(/is signed in to your account/);
    expect(screen.queryByRole('button', { name: strings['signin.press'] })).toBeNull();
    expect(w.calls).toEqual(['signIn', 'reread']);
  });

  it('Check again that reads ready while the page still does not: the agent\'s word, never "signed in"', async () => {
    w.ready = false;
    render(<Harness />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.press'] }));
    await userEvent.click(await screen.findByRole('button', { name: strings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['signIn', 'reread', 'check', 'reread']));
    expect(screen.getByTestId('agent-signin')).not.toHaveTextContent(/is signed in to your account/);
    expect(screen.getByRole('button', { name: strings['signin.check'] })).toBeInTheDocument();
  });
});

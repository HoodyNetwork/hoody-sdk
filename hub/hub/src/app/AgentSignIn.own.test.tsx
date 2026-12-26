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
  /** What Check again reads of the agent's own status. */
  login: 'ready',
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
    checkAgentLogin: async () => { w.calls.push('check'); return w.login; },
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

beforeEach(() => { w.calls = []; w.ready = true; w.answer = { kind: 'signedIn' }; w.login = 'ready'; });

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

  it('nobody knows whether it is signed out, and the status read gets no answer: Check again still asks the page\'s own read', async () => {
    w.login = 'unread';
    const unsure: SignInComp = { ...signedOut, agent: { ...signedOut.agent, unsure: true } };
    function Unsure({ comp }: { comp: SignInComp }) {
      const st = useAgentSignIn(comp, null, async () => { w.calls.push('reread'); return false; });
      return <><AgentSignIn comp={comp} state={st} place="own" /><button type="button" onClick={() => void st.check()}>ask</button></>;
    }
    const { rerender } = render(<Unsure comp={unsure} />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['check', 'reread']));
    // Its words stay, with both ways on.
    expect(screen.getByText(strings['signin.need.unsure'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: strings['signin.press'] })).toBeEnabled();
    // Known as signed out, an unread status is nothing new: the page is not asked.
    rerender(<Unsure comp={signedOut} />);
    await userEvent.click(screen.getByRole('button', { name: 'ask' }));
    await waitFor(() => expect(w.calls).toEqual(['check', 'reread', 'check']));
  });

  it('nobody knows whether it is signed out: the box says that in place of the page\'s words, and Check again stands beside the sign-in', async () => {
    const unsure: SignInComp = { ...signedOut, agent: { ...signedOut.agent, unsure: true } };
    function Unsure() {
      const st = useAgentSignIn(unsure, null, async () => { w.calls.push('reread'); return false; });
      return <AgentSignIn comp={unsure} state={st} place="own" need="The agent is signed out." />;
    }
    render(<Unsure />);
    expect(screen.getByText(strings['signin.need.unsure'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    expect(screen.queryByText('The agent is signed out.')).toBeNull();
    expect(screen.getByRole('button', { name: strings['signin.press'] })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: strings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['check', 'reread']));
  });

  it('nobody knows, the status says signed in and the page\'s own read is refused again: both buttons stay, and nothing says "signed in"', async () => {
    const unsure: SignInComp = { ...signedOut, agent: { ...signedOut.agent, unsure: true } };
    function Unsure() {
      const st = useAgentSignIn(unsure, null, async () => { w.calls.push('reread'); return false; });
      return <AgentSignIn comp={unsure} state={st} place="own" />;
    }
    render(<Unsure />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['check', 'reread']));
    await waitFor(() => expect(screen.getByRole('button', { name: strings['signin.check'] })).toBeEnabled());
    expect(screen.getByRole('button', { name: strings['signin.press'] })).toBeEnabled();
    expect(screen.getByText(strings['signin.need.unsure'].replace('{{computer}}', 'atlas'))).toBeInTheDocument();
    for (const k of ['signin.done', 'signin.unconfirmed.own'] as const) expect(screen.queryByText(strings[k].replace('{{computer}}', 'atlas'))).toBeNull();
  });

  it('nobody knows, on a computer that the Hub does not show: Check again asks the page\'s own read, never that other computer\'s status', async () => {
    const other: SignInComp = { ...signedOut, id: 'c2', name: 'cedar', agent: { ...signedOut.agent, unsure: true } };
    function Unsure({ comp }: { comp: SignInComp }) {
      const st = useAgentSignIn(comp, null, async () => { w.calls.push('reread'); return false; });
      return <><AgentSignIn comp={comp} state={st} place="own" /><button type="button" onClick={() => void st.check()}>ask</button></>;
    }
    const { rerender } = render(<Unsure comp={other} />);
    await userEvent.click(screen.getByRole('button', { name: strings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['reread']));
    // Known as signed out: there is nothing to ask from here.
    rerender(<Unsure comp={{ ...signedOut, id: 'c2', name: 'cedar' }} />);
    await userEvent.click(screen.getByRole('button', { name: 'ask' }));
    expect(w.calls).toEqual(['reread']);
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

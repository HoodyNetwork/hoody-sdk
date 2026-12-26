// Vitest: a computer's Bots read that the agent refuses as signed out (restriction_unknown, kit agentSignedOut) offers the
// shared sign-in (place "own", the Schedules way) in the notes strip, for the computer the Hub shows (where a sign-in acts), with or
// without a group row of its own; the failed line with Try again stays, and on another computer, or for any other failure, it is all
// there is. A sign-in reads that computer's Bots again (the page's own read). A sign-in whose answer was lost holds when the
// note is drawn again (core's hold, signInUnsure: core/agent-signin.test.ts pins core's side). An agent that lost its sign-in while
// it runs still lists its Bots: the same box stands above them (when it is read: agentLogin.live.test.tsx).
import { act, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSignedInSaid } from '@app/AgentSignIn';
import signInStrings from '@app/agentSignIn.strings.en.json';
import type * as Core from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { agentLoginSay, readFailure, type Computer } from './data';
import strings from './strings.en.json';
import read from '@kit/data/GroupNotes.strings.en.json';
import { closeToast, toastQueue } from '@kit/states/Toast.store';
import { ComputerNotesStrip } from './view';

const w = vi.hoisted(() => ({ calls: [] as string[], result: { kind: 'signedIn' } as { kind: string }, unsure: false, status: 'ready', told: new Set<() => void>() }));

vi.mock('@core', async (orig) => {
  const real = await orig<typeof Core>();
  const target = () => ({ project: { id: 'p1' }, container: { id: 'c-shown' } });
  return {
    ...real,
    capture: () => ({ ...real.capture(), account: 'acct1', target: target(), gen: 1 }),
    useCore: () => ({ ...real.useCore(), target: target(), account: 'acct1' }),
    signInOffered: () => true,
    // An unknown answer: core then holds the computer for every place (signInUnsure true, its listeners told).
    signInAgent: async () => {
      w.calls.push('signIn');
      if (w.result.kind === 'unknown') { w.unsure = true; for (const f of [...w.told]) f(); }
      return w.result;
    },
    signInUnsure: () => w.unsure,
    subscribeSignInUnsure: (f: () => void) => { w.told.add(f); return () => { w.told.delete(f); }; },
    checkAgentLogin: async () => { w.calls.push('check'); return w.status; },
    alive: () => true,
    watchComputer: () => () => {},
  };
});

const comp = (id: string, over: Partial<Computer> = {}): Computer => ({ id, name: id.slice(2), server: 'n1', flag: 'SG', state: 'running', listState: 'failed', suspended: 0, hasMore: false, ...over });
// `computers` are the strip's own (no group row); `all` adds the computers whose Bots have group rows in the list.
const strip = (computers: Computer[], all: Computer[] = computers) => (
  <ComputerNotesStrip
    computers={computers}
    allComputers={all}
    holds={[]}
    onRetry={() => w.calls.push('retry')}
    rereadBots={async (id) => { w.calls.push(`reread:${id}`); return true; }}
    onResume={() => undefined}
    resuming={false}
    starting={false}
    onCheckStart={() => undefined}
    onDismissStart={() => undefined}
  />
);

beforeEach(() => { w.calls = []; w.result = { kind: 'signedIn' }; w.unsure = false; w.status = 'ready'; w.told.clear(); for (const x of [...toastQueue().visibleToasts]) closeToast(x.key); });

describe('readFailure', () => {
  it('restriction_unknown or hoody_auth_expired with nothing read is signed out; any other failure is failed only; a read with data is neither', () => {
    expect(readFailure({ isError: true, data: undefined, error: { status: 503, code: 'restriction_unknown' } })).toEqual({ failed: true, agentOut: true });
    expect(readFailure({ isError: true, data: undefined, error: { status: 409, code: 'hoody_auth_expired' } })).toEqual({ failed: true, agentOut: true });
    expect(readFailure({ isError: true, data: undefined, error: { status: 503, code: 'unavailable' } })).toEqual({ failed: true, agentOut: false });
    // The agent could not ask Hoody: a failed read, which Try again may end.
    expect(readFailure({ isError: true, data: undefined, error: { status: 503, code: 'restriction_unknown', details: { cause: 'platform_unavailable' } } })).toEqual({ failed: true, agentOut: false });
    expect(readFailure({ isError: true, data: { items: [] }, error: { code: 'restriction_unknown' } })).toEqual({ failed: false, agentOut: false });
    expect(readFailure(undefined)).toEqual({ failed: false, agentOut: false });
  });
});

describe('a signed-out Bots read in the notes strip', () => {
  it('on the computer the Hub shows: the sign-in box alone (no failed line whose Try again cannot help); a sign-in reads that computer\'s Bots again', async () => {
    render(strip([comp('c-shown', { agentOut: true })]));
    expect(screen.queryByText((text) => text.includes(read['read.signedOut']))).toBeNull();
    expect(screen.queryByRole('button', { name: strings['action.tryAgain'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.press'] }));
    await waitFor(() => expect(w.calls).toEqual(['signIn', 'reread:c-shown']));
  });

  it('with more than one computer, the shown one in a group row of its own: the box still shows in the strip and rereads that computer', async () => {
    const shown = comp('c-shown', { agentOut: true });
    const other = comp('c-other', { listState: 'ok' });
    render(strip([], [other, shown]));
    expect(screen.queryByText((text) => text.includes(read['read.signedOut']))).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.press'] }));
    await waitFor(() => expect(w.calls).toEqual(['signIn', 'reread:c-shown']));
  });

  it('on another computer: the plain failed line with Try again, and no sign-in box', async () => {
    render(strip([comp('c-other', { agentOut: true })]));
    expect(screen.getByText((text) => text.includes(read['read.signedOut']))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: signInStrings['signin.press'] })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: strings['action.tryAgain'] }));
    expect(w.calls).toEqual(['retry']);
  });

  it('an older agent that does not say why: the box says that nobody knows, with the sign-in and Check again; elsewhere the line says the same', async () => {
    const readError = { status: 503, code: 'restriction_unknown' };
    const { unmount } = render(strip([comp('c-shown', { agentOut: true, readError })]));
    expect(screen.getByText(signInStrings['signin.need.unsure'].replace('{{computer}}', 'shown'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: signInStrings['signin.press'] })).toBeEnabled();
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['check', 'reread:c-shown']));
    unmount();
    render(strip([comp('c-other', { agentOut: true, readError })]));
    expect(screen.getByText((text) => text.includes(read['read.signInUnsure']))).toBeInTheDocument();
    expect(screen.queryByText((text) => text.includes(read['read.signedOut']))).toBeNull();
  });

  it('any other failure on the shown computer keeps the failed line and offers no sign-in', () => {
    render(strip([comp('c-shown')]));
    expect(screen.getByText((text) => text.includes(read['read.unknown']))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: signInStrings['signin.press'] })).toBeNull();
  });
});

describe('an agent that lost its sign-in while it runs', () => {
  const READY = { auth_active: true, account_id: 'acct1', owner_fingerprint: 'fp1', restriction: 'none' };
  it('is told from its own status: ended when the platform refuses the sign-in it holds, none when it holds none', () => {
    expect(agentLoginSay(READY, 'acct1')).toBe('ready');
    expect(agentLoginSay({ auth_active: false }, 'acct1')).toBe('login');
    expect(agentLoginSay({ ...READY, last_error: { credential_rejected: true } }, 'acct1')).toBe('ended');
    expect(agentLoginSay({ auth_active: false, last_error: { credential_rejected: true } }, 'acct1')).toBe('ended');
    // Another account's, or an answer that proves nothing: never told as signed out.
    expect(agentLoginSay({ ...READY, account_id: 'other', last_error: { credential_rejected: true } }, 'acct1')).toBe('account');
    expect(agentLoginSay({ ...READY, last_error: { credential_rejected: false } }, 'acct1')).toBe('ready');
    expect(agentLoginSay({}, 'acct1')).toBe('identity');
  });

  const shown = comp('c-shown', { listState: 'ok' });
  const out = { computer: shown, reread: async () => { w.calls.push('reread'); return true; } };
  it('has the same box above its Bots, with what does not work meanwhile; a sign-in reads its status again', async () => {
    render(<ComputerNotesStrip {...strip([], [shown]).props} agentOut={out} />);
    expect(screen.getByText(strings['notice.agentOut'].replace('{{computer}}', 'shown'))).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.press'] }));
    await waitFor(() => expect(w.calls).toEqual(['signIn', 'reread']));
    // The box goes with the lost sign-in, so a toast says that the agent is signed in.
    await waitFor(() => expect(toastQueue().visibleToasts.map((x) => x.content.title)).toEqual(['The agent on shown is signed in to your account.']));
  });
  it('never has two boxes: a computer whose Bots could not be read keeps its own', () => {
    const refused = comp('c-shown', { agentOut: true });
    render(<ComputerNotesStrip {...strip([refused]).props} agentOut={{ ...out, computer: refused }} />);
    expect(screen.getAllByRole('button', { name: signInStrings['signin.press'] })).toHaveLength(1);
    expect(screen.queryByText(strings['notice.agentOut'].replace('{{computer}}', 'shown'))).toBeNull();
  });
});

describe('a sign-in whose answer was lost', () => {
  it('holds when the note is drawn again (the read again clears the refusal while it runs): never a second sign-in', async () => {
    w.result = { kind: 'unknown' };
    const { rerender } = render(strip([comp('c-shown', { agentOut: true })]));
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.press'] }));
    expect(await screen.findByText(signInStrings['signin.unknown.own'])).toBeInTheDocument();
    // While the read runs the computer's Bots are not refused (no agentOut): the note goes.
    rerender(strip([comp('c-shown')]));
    expect(screen.queryByText(signInStrings['signin.unknown.own'])).toBeNull();
    // Refused again: the note is drawn again, held.
    rerender(strip([comp('c-shown', { agentOut: true })]));
    expect(await screen.findByText(signInStrings['signin.unknown.own'])).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: signInStrings['signin.press'] })).toBeNull();
    expect(w.calls.filter((c) => c === 'signIn')).toHaveLength(1);
  });

  // The list of Bots answers without a sign-in, so its answer is no word that the agent is signed in.
  it.each([
    ['signed out', 'login', []],
    ['another account\'s', 'account', []],
    ['not known yet', 'identity', []],
    ['signed in', 'ready', ['The agent on shown is signed in to your account.']],
  ] as const)('Check again finds it %s while the list of Bots answers: said to be signed in only when its own status says so', async (_what, status, said) => {
    w.result = { kind: 'unknown' };
    w.status = status;
    render(strip([comp('c-shown', { agentOut: true })]));
    await userEvent.click(screen.getByRole('button', { name: signInStrings['signin.press'] }));
    await userEvent.click(await screen.findByRole('button', { name: signInStrings['signin.check'] }));
    await waitFor(() => expect(w.calls).toEqual(['signIn', 'check', 'reread:c-shown']));
    // Everything the answer still sets off is done before the toasts are looked at.
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    expect(toastQueue().visibleToasts.map((x) => x.content.title)).toEqual([...said]);
  });
});

describe('one sign-in, pressed in two places (the notice, and New Bot over it)', () => {
  const SAID = 'The agent on shown is signed in to your account.';
  const titles = () => toastQueue().visibleToasts.map((x) => x.content.title);
  const place = (reread: () => Promise<boolean>) => renderHook(() => useSignedInSaid('shown', reread)).result.current;
  const at = { id: 'c-shown', name: 'shown', agent: { writer: false } };

  it('is said once; a later sign-in is said again', async () => {
    let answer: (ready: boolean) => void = () => {};
    const out = new Promise<boolean>((done) => { answer = done; });
    const later = place(() => Promise.resolve(true));
    const both = [place(() => out)(at, true), place(() => out)(at, true)];
    answer(true);
    await act(async () => { expect(await Promise.all(both)).toEqual([true, true]); });
    expect(titles()).toEqual([SAID]);
    await act(async () => { await later(at, true); });
    expect(titles()).toEqual([SAID, SAID]);
  });

  it('is said by the place whose read shows it, when the other\'s does not; a read that fails holds nothing back', async () => {
    let answer: (ready: boolean) => void = () => {};
    const [slow, not, lost, later] = [
      place(() => new Promise<boolean>((done) => { answer = done; })), place(() => Promise.resolve(false)),
      place(() => Promise.reject(new Error('lost'))), place(() => Promise.resolve(true)),
    ];
    const first = slow(at, true);
    await act(async () => { expect(await not(at, true)).toBe(false); });
    expect(titles()).toEqual([]);
    answer(true);
    await act(async () => { await first; });
    expect(titles()).toEqual([SAID]);
    await expect(lost(at, true)).rejects.toThrow('lost');
    await act(async () => { await later(at, true); });
    expect(titles()).toEqual([SAID, SAID]);
  });
});

describe('Try again while its read is out', () => {
  // The failed line stays up while the computer is read again (useBotLists holds the failure), so the press itself shows busy.
  it('shows busy and refuses a second press until the read answers', async () => {
    const { rerender } = render(<ComputerNotesStrip {...strip([comp('c-other')]).props} retrying />);
    const b = screen.getByRole('button', { name: strings['action.tryAgain'] });
    expect(b).toHaveAttribute('data-pending', 'true');
    await userEvent.click(b);
    expect(w.calls).toEqual([]);
    rerender(<ComputerNotesStrip {...strip([comp('c-other')]).props} retrying={false} />);
    await userEvent.click(screen.getByRole('button', { name: strings['action.tryAgain'] }));
    expect(w.calls).toEqual(['retry']);
  });
});

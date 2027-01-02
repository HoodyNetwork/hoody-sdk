// ComputerLogin.tsx over the real core (computer-login.ts) and a stand-in computer with a password rule: the quiet line for
// the picked computer, the form, a wrong login said plainly, and one login for the next read. The failed read's own notice
// (kit ErrorState, Band, ComputerReads) leads to the same form and reads again.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useQuery } from '@tanstack/react-query';
import { api, CoreQueryProvider, defineRoute, loginShown, queryClient, type HubError } from '@core';
import { cryptReady } from '@core/cryptStore';
import { setIdentity, snapshot } from '@core/ctx';
import { signInToComputer } from '@core/shell';
import { boot, calls, onFetch, OTHER, R1, settle, TARGET, tick, UID } from '@core/test/env';
import { ComputerReads } from '@kit/data/ComputerReads';
import { Band } from '@kit/states/Band';
import { ErrorState } from '@kit/states/States';
import { Toaster } from '@kit/states/Toast';
import kitStrings from '@kit/strings.en.json';
import { ComputerLoginBand, ComputerLoginDialog } from './ComputerLogin';
import { NOTE_MS, openingOver, resetLateNotesForTests } from './lateNotes';
import { ShellDataProvider } from './context';

const version = defineRoute({ method: 'GET', path: '/version', scope: 'agent' });
const files = defineRoute({ method: 'GET', path: '/api/v1/files/list', scope: 'kit', kit: 'files', index: 1 });
const RIGHT = 'Basic ' + btoa('ada:navy');
const ASKS = 'atlas asks for a user name and password.';
const PROJECT = /Also use it for the other computers/;
const UNREAD = /couldn’t check who owns this project/;
let answer: number;
/** What the computer's rule takes. */
let right: string;
/** What its Files take, when that is another login. */
let rightFiles: string | null;
/** Whose the project is, as the platform says; null: it does not answer. */
let owner: string | null;

beforeEach(async () => {
  boot({ realm: R1 });
  await cryptReady();
  answer = 200;
  right = RIGHT;
  rightFiles = null;
  owner = snapshot().account;
  onFetch((c) => (c.url.includes('/projects/p1') ? (owner === null ? { status: 500 } : { status: 200, body: { data: { id: 'p1', user_id: owner } } })
    : c.headers.authorization === (c.url.includes('/files/') ? rightFiles ?? right : right) ? { status: answer, body: {} }
    : { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } }));
  calls.length = 0;
});
afterEach(() => {
  cleanup();
  resetLateNotesForTests();
});

const read = () => api(version, {}).then(() => null, (e: HubError) => e);
const draw = (node?: React.ReactNode, computerId = 'c1') =>
  render(
    <ShellDataProvider value={{ realms: [], realmId: R1, computers: [{ id: 'c1', name: 'atlas' }, { id: 'c2', name: 'borealis' }], computerId }}>
      <ComputerLoginBand />
      <ComputerLoginDialog />
      {node}
    </ShellDataProvider>,
  );
const press = (name: string | RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });
const type = (label: string, v: string) => fireEvent.change(screen.getByLabelText(label), { target: { value: v } });
const form = () => screen.queryByRole('dialog', { name: 'Sign in to atlas' });
const fill = async (user: string, password: string) => {
  type('User name', user);
  type('Password', password);
  const all = screen.getAllByRole('button', { name: 'Sign in' });
  await act(async () => { fireEvent.click(all[all.length - 1]!); });
};

describe('the quiet line', () => {
  it('nothing before a computer asked; then one line with its name, and no form over the page by itself', async () => {
    draw();
    expect(screen.queryByText(ASKS)).toBeNull();
    await act(async () => { await read(); });
    expect(screen.getByText(ASKS)).toBeInTheDocument();
    expect(form()).toBeNull();
  });
  it('another computer picked: no line for this one', async () => {
    await read();
    draw(undefined, 'c2');
    expect(screen.queryByText(ASKS)).toBeNull();
  });
  it('Not now takes the line away; a later refusal does not bring it back', async () => {
    await read();
    draw();
    await press('Not now');
    expect(screen.queryByText(ASKS)).toBeNull();
    await act(async () => { await read(); });
    expect(screen.queryByText(ASKS)).toBeNull();
  });
});

describe('a computer that asks once the page stands', () => {
  const note = () => screen.queryByRole('alertdialog');
  const late = async (computerId?: string) => {
    openingOver();
    const view = draw(<Toaster />, computerId);
    await act(async () => { await read(); });
    return view;
  };
  it('a note with the same words, which waits for its button: Sign in opens the form', async () => {
    await late();
    expect(note()).toHaveTextContent(ASKS);
    expect(screen.getAllByText(ASKS)).toHaveLength(1);
    vi.useFakeTimers();
    act(() => void vi.advanceTimersByTime(NOTE_MS * 10));
    vi.useRealTimers();
    expect(note()).not.toBeNull();
    await press('Sign in');
    expect(form()).not.toBeNull();
    expect(screen.queryByText(ASKS)).toBeNull();
  });
  it('the form closed without a login: the note is back, and while the form is open it is not there', async () => {
    await late();
    for (let i = 0; i < 2; i++) {
      await press('Sign in');
      expect(form()).not.toBeNull();
      expect(note()).toBeNull();
      await act(async () => { fireEvent.keyDown(form()!, { key: 'Escape' }); });
      await waitFor(() => expect(form()).toBeNull());
      expect(screen.getAllByText(ASKS)).toHaveLength(1);
      expect(note()).toHaveTextContent(ASKS);
    }
  });
  it('its × is Not now: a later refusal brings neither note nor line', async () => {
    await late();
    await press(kitStrings['toast.dismiss']);
    expect(note()).toBeNull();
    await act(async () => { await read(); });
    expect(screen.queryByText(ASKS)).toBeNull();
  });
  it('it goes with its computer: none while another one is picked, and none once the login is known', async () => {
    const view = await late('c2');
    expect(note()).toBeNull();
    view.unmount();
    draw(<Toaster />);
    expect(note()).toHaveTextContent(ASKS);
    await act(async () => { await signInToComputer({ target: TARGET, program: 'agent-1' }, { user: 'ada', password: 'navy' }, { remember: true, project: false }); });
    expect(note()).toBeNull();
  });
});

describe('a second question in the same visit', () => {
  const note = () => screen.queryByRole('alertdialog');
  const signIn = async (password: string) => {
    await press('Sign in');
    await fill('ada', password);
    await waitFor(() => expect(form()).toBeNull());
    expect(note()).toBeNull();
  };
  beforeEach(async () => {
    openingOver();
    draw(<Toaster />);
    await act(async () => { await read(); });
    expect(note()).toHaveTextContent(ASKS);
  });
  it('another program of the computer with a login of its own asks: it gets its note too', async () => {
    rightFiles = 'Basic ' + btoa('ada:sand');
    await signIn('navy');
    await act(async () => { await api(files, {}).catch(() => null); });
    expect(note()).toHaveTextContent(/atlas/);
    expect(within(note()!).getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });
  it('two programs ask at once: the second has its note after the first was answered', async () => {
    rightFiles = 'Basic ' + btoa('ada:sand');
    await act(async () => { await api(files, {}).catch(() => null); });
    expect(screen.getAllByRole('alertdialog')).toHaveLength(1);
    await signIn('navy');
    await act(async () => { await api(files, {}).catch(() => null); });
    expect(note()).toHaveTextContent(/atlas/);
  });
  it('a login that lapses twice is asked for twice', async () => {
    await signIn('navy');
    for (const next of ['blue', 'green']) {
      right = 'Basic ' + btoa('ada:' + next);
      await act(async () => { await read(); });
      expect(note(), next).toHaveTextContent('The saved login for atlas no longer works.');
      await signIn(next);
    }
  });
});

describe('the form', () => {
  it('a wrong login is said at the field and kept nowhere; the right one closes the form and the line', async () => {
    await read();
    draw();
    await press('Sign in');
    expect(form()).not.toBeNull();
    await fill('ada', 'no');
    await waitFor(() => expect(screen.getByText('Wrong user name or password.')).toBeInTheDocument());
    expect(loginShown(TARGET)).toBeNull();
    await fill('ada', 'navy');
    await waitFor(() => expect(form()).toBeNull());
    expect(screen.queryByText(ASKS)).toBeNull();
    expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'computer', remembered: true });
    calls.length = 0;
    expect(await read()).toBeNull();
    expect(calls.map((c) => c.headers.authorization)).toEqual([RIGHT]);
  });
  it('without the tick it is used but not remembered; with the project tick it is kept for the project', async () => {
    await read();
    draw();
    await press('Sign in');
    fireEvent.click(screen.getByRole('checkbox', { name: /Remember on this device/ }));
    fireEvent.click(await screen.findByRole('checkbox', { name: PROJECT }));
    await fill('ada', 'navy');
    await waitFor(() => expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'project', remembered: false }));
  });
  it.each([['another account\'s project', 'someone-else'], ['a project whose owner the Hub can\'t tell', null]])('%s: no project tick, and the login stays with the one computer', async (_what, whose) => {
    owner = whose;
    await read();
    draw();
    await press('Sign in');
    await waitFor(() => expect(calls.some((c) => c.url.includes('/projects/p1'))).toBe(true));
    await act(async () => { await tick(); });
    expect(screen.getByRole('checkbox', { name: /Remember on this device/ })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: PROJECT })).toBeNull();
    // This login is for the one computer whoever owns the project, so there is nothing to say about it, nor to read again.
    expect(screen.queryByText(UNREAD)).toBeNull();
    const before = calls.filter((c) => c.url.includes('/projects/p1')).length;
    await fill('ada', 'navy');
    await waitFor(() => expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'computer', remembered: true }));
    expect(calls.filter((c) => c.url.includes('/projects/p1'))).toHaveLength(before);
  });
  it.each([['answers when the person signs in: the new one is the project\'s again', true, 'project'], ['still fails then: it is this computer\'s, as the form said', false, 'computer']] as const)('a project\'s login is renewed while its owner could not be read; the read %s', async (_what, answers, scope) => {
    await signInToComputer({ target: TARGET, program: 'agent-1' }, { user: 'ada', password: 'navy' }, { remember: true, project: true });
    right = 'Basic ' + btoa('ada:blue');
    owner = null;
    await read();
    draw();
    await press('Sign in');
    expect(await screen.findByText(UNREAD)).toBeInTheDocument();
    if (answers) owner = snapshot().account;
    await fill('ada', 'blue');
    await waitFor(() => expect(form()).toBeNull());
    expect(loginShown(TARGET)).toEqual({ user: 'ada', scope, remembered: true });
  });
  describe('the owner is read again at the press, and that read stays out', () => {
    let answerNow: () => void;
    /** The renewal of a project's login, pressed. */
    const pressed = async (): Promise<void> => {
      await signInToComputer({ target: TARGET, program: 'agent-1' }, { user: 'ada', password: 'navy' }, { remember: true, project: true });
      right = 'Basic ' + btoa('ada:blue');
      owner = null;
      await read();
      draw();
      await press('Sign in');
      await screen.findByText(UNREAD);
      const out = new Promise<void>((r) => { answerNow = r; });
      onFetch(async (c) => {
        if (c.url.includes('/projects/p1')) { await out; return { status: 200, body: { data: { id: 'p1', user_id: UID } } }; }
        return c.headers.authorization === right ? { status: 200, body: {} } : { status: 401, body: {}, headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } };
      });
      calls.length = 0;
    };
    const tried = () => calls.filter((c) => c.headers.authorization === right).length;
    afterEach(() => { vi.useRealTimers(); });
    it('the login is checked after a few seconds all the same, for this computer', async () => {
      await pressed();
      vi.useFakeTimers();
      await fill('ada', 'blue');
      expect(tried()).toBe(0);
      await act(async () => { await vi.advanceTimersByTimeAsync(5_100); });
      expect(tried()).toBeGreaterThan(0);
      expect(loginShown(TARGET)).toEqual({ user: 'ada', scope: 'computer', remembered: true });
    });
    it('another account is shown meanwhile: the login typed under the one before goes nowhere', async () => {
      await pressed();
      await fill('ada', 'blue');
      await act(async () => { setIdentity({ id: OTHER } as Parameters<typeof setIdentity>[0]); });
      await act(async () => { answerNow(); await settle(); });
      expect(tried()).toBe(0);
      expect(loginShown(TARGET)).toBeNull();
    });
  });
  it('a computer that fails while the login is checked: said so, nothing kept', async () => {
    await read();
    draw();
    await press('Sign in');
    onFetch(() => ({ status: 503 }));
    await fill('ada', 'navy');
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('couldn’t check the login'));
    expect(loginShown(TARGET)).toBeNull();
  });
  it('closed and opened again: the password is gone', async () => {
    await read();
    draw();
    await press('Sign in');
    type('Password', 'navy');
    await press('Cancel');
    await waitFor(() => expect(form()).toBeNull());
    await press('Sign in');
    expect(screen.getByLabelText('Password')).toHaveValue('');
  });
});

describe('the way on from a failed read', () => {
  for (const [what, node] of [
    ['a full error state', (e: HubError, again: () => void) => <ErrorState title="Couldn't load" error={e} onRetry={again} />],
    ['a compact error state', (e: HubError, again: () => void) => <ErrorState size="compact" title="Couldn't load" error={e} onRetry={again} />],
    ['a computer’s row', (e: HubError, again: () => void) => <ComputerReads failures={[{ id: 'c1', name: 'atlas', error: e, retry: again }]} />],
  ] as const) {
    it(`${what}: Sign in opens the form, and the read goes again once`, async () => {
      const e = (await read())!;
      const again = vi.fn();
      draw(node(e, again));
      await press('Not now');
      await press(/^Sign in/);
      expect(form()).not.toBeNull();
      await fill('ada', 'navy');
      await waitFor(() => expect(again).toHaveBeenCalledTimes(1));
    });
  }
  it('a shown read whose notice names no way to read again goes again by itself; one of another computer does not', async () => {
    const wants = (computer: string) => ({ code: 'COMPUTER_LOGIN', loginAt: `${computer}/files-1` });
    const mine = vi.fn(() => Promise.reject(wants('c1'))), other = vi.fn(() => Promise.reject(wants('c2')));
    const Reads = () => { useQuery({ queryKey: ['login-mine'], queryFn: mine }); useQuery({ queryKey: ['login-other'], queryFn: other }); return null; };
    await read();
    draw(<CoreQueryProvider><Reads /></CoreQueryProvider>);
    await waitFor(() => expect(queryClient.getQueryState(['login-other'])?.status).toBe('error'));
    await press('Sign in');
    await fill('ada', 'navy');
    await waitFor(() => expect(mine).toHaveBeenCalledTimes(2));
    expect(other).toHaveBeenCalledTimes(1);
  });
  it('a read refused for another reason, or by another program, offers no Sign in while the computer\'s agent asks for one', async () => {
    await read();
    for (const error of [{ status: 403, kind: 'private', code: 'FORBIDDEN' }, { status: 401, kind: 'private', code: 'COMPUTER_LOGIN', loginAt: 'c1/files-1' }]) {
      render(<><ComputerReads failures={[{ id: 'c1', error }]} /><Band tone="danger" error={error} /><ErrorState error={error} /></>);
      expect(screen.queryByRole('button', { name: 'Sign in' }), error.code).toBeNull();
      cleanup();
    }
  });
  it('a band says it in words and offers Sign in', async () => {
    const e = (await read())!;
    draw(<Band tone="danger" error={e} />);
    await press('Not now');
    expect(screen.getByText(/This computer asks for a user name and password\./)).toBeInTheDocument();
    await press('Sign in');
    expect(form()).not.toBeNull();
  });
});

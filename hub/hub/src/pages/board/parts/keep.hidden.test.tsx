// Vitest: a Board kept loaded on another page sits in a
// hidden React Activity, so its effects stop and run again when it shows. What a tile holds must survive that: a
// loaded frame does not read "loading" or a false "slow", a new src that loaded while hidden included (2), a Start, a Connect over SSH or its Check again that settles while hidden lands on
// return, only for the attempt the form still holds (3). The shell's hold says hidden while the Activity is.
import { act, cleanup, render, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Activity, useState, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PageNavHoldContext, type PageNavHold } from '@kit/nav';
import { boardFixtureRoute, bootFixtureCore, computerLifecycleRoute, CoreQueryProvider, fixtureWorld, reply, answers, type FixtureAnswer, type FixtureRule } from '@core';
import { renderPage } from '@app/testing';
import type { BoardComputer } from '../computers';
import { resetBoardsForTests } from '../data';
import { resetFixtureSessions } from '../fixtures';
import boardPage from '../page';
import { SESSIONS_PATH } from '../termSessions';
import { CAPABILITIES_PATH } from './sshAs';
import { hostKeyRoute } from './sshHostKey';
import { Frame, SLOW_MS, type FrameState } from './Frame';
import { useBoardPower } from './lifecycle';
import { resetSshAttempts, SshForm } from './SshForm';

// The sticky notices, as shown and closed (with their Check again), for the notice hand-offs below.
const T = vi.hoisted(() => ({ shown: [] as Array<{ id: string; check?: () => unknown }>, closed: [] as string[] }));
vi.mock('@kit/states/Toast', async (orig) => {
  const m = await orig<Record<string, unknown>>();
  return {
    ...m,
    showToast: (c: { action?: { onAction: () => unknown } }) => { const id = `t${T.shown.length + 1}`; T.shown.push({ id, ...(c.action ? { check: c.action.onAction } : {}) }); return id; },
    closeToast: (id: string) => { T.closed.push(id); },
  };
});
const openToasts = () => T.shown.filter((x) => !T.closed.includes(x.id));

const SRC = 'https://p-c-terminal-1.n12.fixture.invalid/?parent_keys=true';
const frame = () => document.querySelector('iframe');
// One hold, as the shell's: hidden() reads the page's state when it is read (pageHost reads refs).
const page = { shown: true };
const hold: PageNavHold = { location: null, owns: () => page.shown, hidden: () => !page.shown };
const Shown = ({ on, children }: { on: boolean; children: ReactNode }) => {
  page.shown = on;
  return <PageNavHoldContext value={hold}><Activity mode={on ? 'visible' : 'hidden'}>{children}</Activity></PageNavHoldContext>;
};

afterEach(() => { cleanup(); page.shown = true; T.shown.length = 0; T.closed.length = 0; vi.useRealTimers(); });

describe('kept Board: a loaded frame stays loaded on return', () => {
  const props = (onState: (s: FrameState) => void) => ({ src: SRC, title: 'terminal-1 on atlas', inTabOrder: true, onState, register: () => {} });

  it('loaded, hidden and shown again: "loaded", never "loading" or a false "slow"', () => {
    vi.useFakeTimers();
    const states: FrameState[] = [];
    const v = render(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    expect(states.at(-1)).toBe('loaded');
    v.rerender(<Shown on={false}><Frame {...props((s) => states.push(s))} /></Shown>);
    const at = states.length;
    v.rerender(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { vi.advanceTimersByTime(SLOW_MS + 1000); });
    expect(states.slice(at)).not.toContain('loading');
    expect(states.slice(at)).not.toContain('slow');
    expect(states.at(-1)).toBe('loaded');
  });

  it('hidden before it loaded, loading behind another page: "loaded" on return', () => {
    vi.useFakeTimers();
    const states: FrameState[] = [];
    const v = render(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    expect(states.at(-1)).toBe('loading');
    v.rerender(<Shown on={false}><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    v.rerender(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { vi.advanceTimersByTime(SLOW_MS + 1000); });
    expect(states.at(-1)).toBe('loaded');
  });

  it('a new src set while hidden that loads behind another page: "loaded" on return, and no false "slow"', async () => {
    vi.useFakeTimers();
    const states: FrameState[] = [];
    const v = render(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    v.rerender(<Shown on={false}><Frame {...props((s) => states.push(s))} /></Shown>);
    v.rerender(<Shown on={false}><Frame {...props((s) => states.push(s))} src={SRC + '&x=1'} /></Shown>);
    await act(async () => { await Promise.resolve(); });
    expect(frame()!.getAttribute('src')).toBe(SRC + '&x=1');
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    const at = states.length;
    v.rerender(<Shown on><Frame {...props((s) => states.push(s))} src={SRC + '&x=1'} /></Shown>);
    act(() => { vi.advanceTimersByTime(SLOW_MS + 1000); });
    expect(states.slice(at)).not.toContain('loading');
    expect(states.at(-1)).toBe('loaded');
  });

  it('a new src set while hidden that has not loaded yet: "loading" on return, then "slow"', async () => {
    vi.useFakeTimers();
    const states: FrameState[] = [];
    const v = render(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    v.rerender(<Shown on={false}><Frame {...props((s) => states.push(s))} src={SRC + '&x=1'} /></Shown>);
    await act(async () => { await Promise.resolve(); });
    v.rerender(<Shown on><Frame {...props((s) => states.push(s))} src={SRC + '&x=1'} /></Shown>);
    expect(states.at(-1)).toBe('loading');
    act(() => { vi.advanceTimersByTime(SLOW_MS + 1000); });
    expect(states.at(-1)).toBe('slow');
  });

  it('a new src reads "loading" again, and "slow" when it never loads', () => {
    vi.useFakeTimers();
    const states: FrameState[] = [];
    const v = render(<Shown on><Frame {...props((s) => states.push(s))} /></Shown>);
    act(() => { frame()!.dispatchEvent(new Event('load')); });
    v.rerender(<Shown on><Frame {...props((s) => states.push(s))} src={SRC + '&x=1'} /></Shown>);
    expect(states.at(-1)).toBe('loading');
    act(() => { vi.advanceTimersByTime(SLOW_MS + 1000); });
    expect(states.at(-1)).toBe('slow');
  });
});

describe('kept Board: a Start that settles while hidden lands on return', () => {
  const cedar = { id: 'c0a7150000000000000000c3', name: 'cedar', status: 'stopped', project_id: 'p1' } as unknown as BoardComputer;

  it('a refusal answered while hidden: the tile is no longer busy and shows it once shown again', async () => {
    let release: ((a: FixtureAnswer) => void) | null = null;
    bootFixtureCore({ rules: [reply(computerLifecycleRoute, () => new Promise<FixtureAnswer>((r) => { release = r; }) as unknown as FixtureAnswer)] });
    let on = true;
    const wrapper = ({ children }: { children: ReactNode }) => <Shown on={on}>{children}</Shown>;
    const h = renderHook(() => useBoardPower([cedar], () => undefined), { wrapper });
    await act(async () => { h.result.current(cedar)?.run(); });
    await waitFor(() => expect(h.result.current(cedar)?.busy).toBe(true));
    // The Start request has reached core (busy shows before it is sent).
    await waitFor(() => expect(release).not.toBeNull());
    on = false;
    h.rerender();
    await act(async () => { release!(answers.refused(400, 'BAD_REQUEST')); await new Promise((r) => setTimeout(r, 20)); });
    on = true;
    h.rerender();
    await waitFor(() => expect(h.result.current(cedar)?.busy).toBe(false));
    expect(h.result.current(cedar)?.outcome?.kind).toBe('failed');
  });
});

describe('kept Board: a Connect over SSH that settles while hidden lands on return (the form)', () => {
  const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
  const computer = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
  beforeEach(() => { resetSshAttempts(); });

  it('the session it started is picked once the form shows again', async () => {
    const user = userEvent.setup();
    let release: ((a: FixtureAnswer) => void) | null = null;
    bootFixtureCore({
      rules: [
        reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => answers.ok([])),
        reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), () => new Promise<FixtureAnswer>((r) => { release = r; }) as unknown as FixtureAnswer),
      ],
    });
    const onPick = vi.fn();
    const form = <SshForm computers={[computer]} failed={false} onRetry={vi.fn()} taken={() => []} onPick={onPick} onBack={vi.fn()} />;
    const v = render(<Shown on>{form}</Shown>);
    await user.type(screen.getByRole('textbox', { name: /Host/ }), 'db.example.com');
    await user.type(screen.getByRole('textbox', { name: /User/ }), 'ops');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    // The create has reached core (after the form's read of the sessions).
    await waitFor(() => expect(release).not.toBeNull());
    v.rerender(<Shown on={false}>{form}</Shown>);
    await act(async () => { release!(answers.ok({ success: true })); await new Promise((r) => setTimeout(r, 20)); });
    expect(onPick).not.toHaveBeenCalled();
    v.rerender(<Shown on>{form}</Shown>);
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1));
    expect(onPick.mock.calls[0]![0]).toMatchObject({ program: 'terminal', ssh: { host: 'db.example.com', user: 'ops' } });
  });
});

// Drawn through the Board page itself. What was typed must not wait behind another page: the password and the private key go,
// whichever of them is in view; the server and the user stay.
describe('kept Board: what was typed to sign in over SSH', () => {
  const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
  const KEY = '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEA\n-----END OPENSSH PRIVATE KEY-----';
  let show: (on: boolean) => void = () => undefined;
  beforeEach(() => { resetSshAttempts(); });
  afterEach(() => { vi.restoreAllMocks(); resetBoardsForTests(); resetFixtureSessions(); });

  async function openForm(rules: readonly FixtureRule[] = []) {
    const { default: Page } = await boardPage.load();
    function Kept() {
      const [on, setOn] = useState(true);
      show = setOn;
      return <Shown on={on}><Page /></Shown>;
    }
    await renderPage({ ...boardPage, load: async () => ({ default: Kept }) }, { rules: [...rules], path: `/board?connect=ssh&computer=${atlas.name}.${atlas.id.slice(-4)}&host=db.example.com&user=ops&port=2222` });
    expect(await screen.findByRole('textbox', { name: 'Host' }, { timeout: 15_000 })).toHaveValue('db.example.com');
  }
  const turn = (on: boolean) => act(async () => { show(on); });
  const leaveAndReturn = async () => { await turn(false); await turn(true); };
  const way = async (name: string) => { await userEvent.click(await screen.findByRole('radio', { name })); };
  const password = () => screen.getByLabelText('Password', { selector: 'input:not([type="radio"])' });
  const key = () => screen.getByLabelText('Private key', { selector: 'textarea' });
  const typeKey = async () => {
    await userEvent.click(key());
    await userEvent.paste(KEY);
    expect(key()).not.toHaveValue(''); // the field shows it masked
  };
  const serverStays = () => {
    expect(screen.getByRole('textbox', { name: 'Host' })).toHaveValue('db.example.com');
    expect(screen.getByRole('textbox', { name: 'User' })).toHaveValue('ops');
    expect(screen.getByRole('textbox', { name: 'Port' })).toHaveValue('2222');
  };

  it('a password in view is gone after a visit to another page', async () => {
    await openForm();
    await userEvent.type(password(), 'pw-secret');
    await leaveAndReturn();
    expect(password()).toHaveValue('');
    serverStays();
  }, 60000);

  it('a private key in view is gone after a visit to another page', async () => {
    await openForm();
    await way('Private key');
    await typeKey();
    await leaveAndReturn();
    expect(key()).toHaveValue('');
    serverStays();
  }, 60000);

  it.each([['a visit to another page', leaveAndReturn], ['the page going away', () => act(async () => { window.dispatchEvent(new Event('pagehide')); })]])('a password and a key that are out of view, behind another way to sign in, are gone too: %s', async (_name, leave) => {
    await openForm();
    await userEvent.type(password(), 'pw-secret');
    await way('Private key');
    await typeKey();
    await way('Key on the computer');
    await leave();
    await way('Password');
    expect(password()).toHaveValue('');
    await way('Private key');
    expect(key()).toHaveValue('');
    serverStays();
  }, 60000);

  // The passcode lock wipes by the same signal as the page going away (kit/forms/wipe.lock.test.tsx).
  it.each([['while it is away', 'away'], ['after the return', 'back'], ['after the page went away under the browser', 'pagehide']])('a key file whose reading began before the page was left and ends %s does not land in the form', async (_name, ends) => {
    let read!: (text: string) => void;
    vi.spyOn(Blob.prototype, 'text').mockImplementation(() => new Promise((done) => { read = done; }));
    await openForm();
    await way('Private key');
    // The form's own one: the Board has another, for a Board file.
    const box = screen.getByRole('button', { name: 'Choose a file' }).parentElement!.querySelector<HTMLInputElement>('input[type="file"]')!;
    await userEvent.upload(box, new File([KEY], 'id_ed25519'));
    await waitFor(() => expect(read).toBeDefined());
    const end = () => act(async () => { read(KEY); });
    if (ends === 'pagehide') {
      await act(async () => { window.dispatchEvent(new Event('pagehide')); });
      await end();
    } else {
      await turn(false);
      if (ends === 'away') await end();
      await turn(true);
      if (ends === 'back') await end();
    }
    expect(key()).toHaveValue('');
  }, 60000);

  it('a connection whose outcome is unknown, left and come back to: once nothing is found, the password can be typed again and goes to the same number', async () => {
    const sent: Record<string, unknown>[] = [];
    const host = 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKnown';
    await openForm([
      reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), answers.ok([])),
      reply(hostKeyRoute, answers.ok({ exit_code: 0, stdout_b64: btoa(`K [db.example.com]:2222 ${host}\nS ${host} SHA256:known\n`) })),
      reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), (req) => { sent.push(req.body as Record<string, unknown>); return answers.pending5xx(); }),
    ]);
    const form = () => within(screen.getByRole('textbox', { name: 'Host' }).closest('form')!);
    await userEvent.type(password(), 'pw-first');
    await userEvent.click(form().getByRole('button', { name: 'Connect' }));
    await form().findByRole('button', { name: /Check again/ }, { timeout: 10_000 });
    expect(sent).toHaveLength(1);
    await leaveAndReturn();
    expect(password()).toHaveValue('');
    await userEvent.click(form().getByRole('button', { name: /Check again/ }));
    await waitFor(() => expect(form().getByRole('button', { name: 'Connect' })).toBeEnabled());
    // The same try once more: its server and its way to sign in stay.
    expect(screen.getByRole('textbox', { name: 'Host' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Key on the computer' })).toBeDisabled();
    await userEvent.type(password(), 'pw-again');
    await userEvent.click(form().getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(sent).toHaveLength(2), { timeout: 10_000 });
    expect(sent[1]).toMatchObject({ ssh_password: 'pw-again', terminal_id: sent[0]!.terminal_id });
  }, 60000);

  it('a key file still being read as the last computer stops does not land once one runs again', async () => {
    let read!: (text: string) => void;
    vi.spyOn(Blob.prototype, 'text').mockImplementation(() => new Promise((done) => { read = done; }));
    bootFixtureCore({ rules: [reply(boardFixtureRoute('terminal', 'GET', CAPABILITIES_PATH), answers.ok({ features: { ssh_user_switch: true } }))] });
    const computer = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
    const props = { failed: false, onRetry: vi.fn(), taken: () => [], onPick: vi.fn(), onBack: vi.fn() };
    const v = render(<SshForm computers={[computer]} {...props} />, { wrapper: CoreQueryProvider });
    await way('Private key');
    await screen.findByRole('button', { name: 'Choose a file' });
    await userEvent.upload(v.container.querySelector<HTMLInputElement>('input[type="file"]')!, new File([KEY], 'id_ed25519'));
    await waitFor(() => expect(read).toBeDefined());
    v.rerender(<SshForm computers={[{ ...computer, status: 'stopped' }]} {...props} />);
    await act(async () => { window.dispatchEvent(new Event('pagehide')); });
    v.rerender(<SshForm computers={[computer]} {...props} />);
    await act(async () => { read(KEY); });
    expect(key()).toHaveValue('');
  });

  it('without a visit elsewhere, both stay while the person goes from one way to the other', async () => {
    await openForm();
    await userEvent.type(password(), 'pw-secret');
    await way('Private key');
    await typeKey();
    await way('Password');
    expect(password()).toHaveValue('pw-secret');
    await way('Private key');
    expect(key()).not.toHaveValue('');
  }, 60000);
});

describe('kept Board: a Check again that settles while hidden lands on return (the read back)', () => {
  const atlas = fixtureWorld.computers.find((c) => c.name === 'atlas')!;
  const computer = { id: atlas.id, name: atlas.name, project_id: atlas.project_id, server_name: atlas.server_name, status: 'running' } as BoardComputer;
  const row = (n: number) => ({ terminal_id: String(n), shell: 'bash', is_active: true, daemon_program: false, is_ephemeral: false, is_ssh: true, client_count: 0, ssh_host: 'db.example.com', ssh_user: 'ops', ssh_port: 22 });
  let posts: number[] = [];
  let reads: Array<(a: FixtureAnswer) => void> = [];
  beforeEach(() => {
    resetSshAttempts();
    posts = [];
    reads = [];
    let first = true;
    bootFixtureCore({
      rules: [
        // The form's first read (picking the number) answers at once; each read back waits for the test.
        reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => {
          if (first) { first = false; return answers.ok([]); }
          return new Promise<FixtureAnswer>((r) => { reads.push(r); }) as unknown as FixtureAnswer;
        }),
        reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), (req) => { posts.push(Number((req.body as { terminal_id: number }).terminal_id)); return answers.pending5xx(); }),
      ],
    });
  });
  const unknownThenCheck = async (onPick: () => void) => {
    const user = userEvent.setup();
    const form = <SshForm computers={[computer]} failed={false} onRetry={vi.fn()} taken={() => []} onPick={onPick} onBack={vi.fn()} />;
    const v = render(<Shown on>{form}</Shown>);
    await user.type(screen.getByRole('textbox', { name: /Host/ }), 'db.example.com');
    await user.type(screen.getByRole('textbox', { name: /User/ }), 'ops');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await screen.findByText(/Starting the connection to .* may have gone through/);
    await user.click(screen.getByRole('button', { name: /Check again/ }));
    await waitFor(() => expect(reads).toHaveLength(1));
    v.rerender(<Shown on={false}>{form}</Shown>);
    return { v, form };
  };

  it('started: the session is picked once the form shows again, and nothing is sent again', async () => {
    const onPick = vi.fn();
    const { v, form } = await unknownThenCheck(onPick);
    await act(async () => { reads[0]!(answers.ok([row(posts[0]!)])); await new Promise((r) => setTimeout(r, 20)); });
    expect(onPick).not.toHaveBeenCalled();
    v.rerender(<Shown on>{form}</Shown>);
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1));
    expect(onPick.mock.calls[0]![0]).toMatchObject({ session: posts[0], ssh: { host: 'db.example.com' } });
    expect(posts).toHaveLength(1);
  });

  it('nothing listed: on return it is still unknown and Connect comes back to try the same number', async () => {
    const { v, form } = await unknownThenCheck(vi.fn());
    await act(async () => { reads[0]!(answers.ok([])); await new Promise((r) => setTimeout(r, 20)); });
    v.rerender(<Shown on>{form}</Shown>);
    expect(await screen.findByText(/No session is listed on that number now, but the first try may still land/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Connect' })).toBeEnabled();
    expect(document.querySelector('[data-outcome]')?.getAttribute('data-outcome')).toBe('pending');
    // The Check again that ended while hidden is not left busy.
    expect(screen.getByRole('button', { name: /Check again/ })).toBeEnabled();
  });

  it('a read that could not answer while hidden: Check again is usable on return', async () => {
    const { v, form } = await unknownThenCheck(vi.fn());
    await act(async () => { reads[0]!(answers.refused(500, 'INTERNAL')); await new Promise((r) => setTimeout(r, 20)); });
    v.rerender(<Shown on>{form}</Shown>);
    await waitFor(() => expect(screen.getByRole('button', { name: /Check again/ })).toBeEnabled());
  });

  it('a Check again still out when Connect retries the same number (visible): its answer still counts', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    const { v, form } = await unknownThenCheck(onPick);
    v.rerender(<Shown on>{form}</Shown>);
    await act(async () => { reads[0]!(answers.ok([])); await new Promise((r) => setTimeout(r, 20)); });
    await screen.findByText(/but the first try may still land/);
    await user.click(screen.getByRole('button', { name: /Check again/ }));
    await waitFor(() => expect(reads).toHaveLength(2));
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(posts).toHaveLength(2));
    await screen.findByText(/Starting the connection to .* may have gone through/);
    expect(new Set(posts).size).toBe(1);
    await act(async () => { reads[1]!(answers.ok([row(posts[0]!)])); await new Promise((r) => setTimeout(r, 20)); });
    await waitFor(() => expect(onPick).toHaveBeenCalledTimes(1));
    expect(onPick.mock.calls[0]![0]).toMatchObject({ session: posts[0] });
  });

  it('the sticky notice\'s Check again proves it started while hidden: on return the pick closes the form and no new notice opens', async () => {
    const user = userEvent.setup();
    const props = { failed: false, onRetry: vi.fn(), taken: () => [], onBack: vi.fn() };
    // A parent that closes the form once it picks, as the picker does.
    function Host({ on }: { on: boolean }) {
      const [picked, setPicked] = useState(false);
      return <Shown on={on}>{picked ? <p>picked</p> : <SshForm computers={[computer]} {...props} onPick={() => setPicked(true)} />}</Shown>;
    }
    const v = render(<Host on />);
    await user.type(screen.getByRole('textbox', { name: /Host/ }), 'db.example.com');
    await user.type(screen.getByRole('textbox', { name: /User/ }), 'ops');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await screen.findByText(/Starting the connection to .* may have gone through/);
    v.rerender(<Host on={false} />);
    await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(openToasts().map((x) => x.id)).toEqual(['t1']);
    let proved: unknown;
    await act(async () => { void Promise.resolve(T.shown[0]!.check!()).then((x) => { proved = x; }); await new Promise((r) => setTimeout(r, 10)); });
    await waitFor(() => expect(reads).toHaveLength(1));
    await act(async () => { reads[0]!(answers.ok([row(posts[0]!)])); await new Promise((r) => setTimeout(r, 20)); });
    expect(proved).toBe(true);
    v.rerender(<Host on />);
    expect(await screen.findByText('picked')).toBeInTheDocument();
    await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
    expect(T.shown.map((x) => x.id)).toEqual(['t1']);
    expect(openToasts()).toEqual([]);
  });

  it('answered unknown while hidden, shown again with no running computer: the outcome line is there, with Check again', async () => {
    const user = userEvent.setup();
    let release: ((a: FixtureAnswer) => void) | null = null;
    bootFixtureCore({
      rules: [
        reply(boardFixtureRoute('terminal', 'GET', SESSIONS_PATH), () => answers.ok([])),
        reply(boardFixtureRoute('terminal', 'POST', '/api/v1/terminal/create'), () => new Promise<FixtureAnswer>((r) => { release = r; }) as unknown as FixtureAnswer),
      ],
    });
    const props = { failed: false, onRetry: vi.fn(), taken: () => [], onPick: vi.fn(), onBack: vi.fn() };
    // With no computer at all the form also asks what the account can do next.
    const v = render(<Shown on><SshForm computers={[computer]} {...props} /></Shown>, { wrapper: CoreQueryProvider });
    await user.type(screen.getByRole('textbox', { name: /Host/ }), 'db.example.com');
    await user.type(screen.getByRole('textbox', { name: /User/ }), 'ops');
    await user.click(screen.getByRole('button', { name: 'Connect' }));
    await waitFor(() => expect(release).not.toBeNull());
    v.rerender(<Shown on={false}><SshForm computers={[computer]} {...props} /></Shown>);
    await act(async () => { release!(answers.pending5xx()); await new Promise((r) => setTimeout(r, 20)); });
    v.rerender(<Shown on><SshForm computers={[]} {...props} /></Shown>);
    expect(await screen.findByText(/Starting the connection to .* may have gone through/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Check again/ })).toBeInTheDocument();
  });

  it('unloaded for good (not kept): the read back settles the attempt and shows nothing', async () => {
    const onPick = vi.fn();
    const { v } = await unknownThenCheck(onPick);
    page.shown = true;
    v.unmount();
    await act(async () => { reads[0]!(answers.ok([row(posts[0]!)])); await new Promise((r) => setTimeout(r, 20)); });
    expect(onPick).not.toHaveBeenCalled();
  });
});

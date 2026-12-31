// The one press on a plan's model, against a made-up computer: what is read, what is sent and how often, and what the view says.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Settled } from '../providers/types';
import { CALLBACK, MARK_FAILED, MARK_OK, MARK_PASTE, MARK_URL } from './agyLink';
import { CODE_PAGES } from './claudeLink';
import { CODE_READS, createPlanJob, installTrouble, codeTurn, INSTALL_MS, LINK_MS, LINK_READS, OUT_AFTER_MS, OUT_UNSEEN_MS, planOver, promptBack, UPDATE_LOOKS, type PlanDeps } from './job';
import { COMMANDS, UPDATE } from './read';

// Put together here, so no line of this file looks like a real address, code or key.
const link = (name: string) => `https://claude.com/cai/oauth/authorize?${new URLSearchParams({ client_id: 'made-up', response_type: 'code', redirect_uri: CODE_PAGES[0]!, state: name }).toString()}`;
const LINK = link('first');
const LINK2 = link('second');
const CODE = ['made-up-'.repeat(4), 'code-'.repeat(4)].join('#');
const KEY = ['sk', 'made', 'up', 'x'.repeat(24)].join('-');
const ok = (body: unknown = {}): Settled<unknown> => ({ ok: true, body });
const no = (kind: 'failed' | 'pending' = 'failed', status = 500): Settled<never> => ({ ok: false, err: { kind, code: '', status, retryAfter: null, details: {} } });
const PROMPT = 'Paste code here if prompted > ';

const AGY_LOGIN = "'/hoody/plugins/agent/hoody-claude-acp' agy login";
const GOOGLE = `https://accounts.google.com/o/oauth2/v2/auth?client_id=1234-abc.apps.googleusercontent.com&redirect_uri=${encodeURIComponent(CALLBACK)}&response_type=code&scope=openid&state=s123&code_challenge=c&code_challenge_method=S256`;
const GOOGLE_CODE = ['4', '0AeanS0madeup'].join('/');
/** The line the agent sends as its hint, written out here: the Hub's copy must equal it letter for letter. */
const AGY_INSTALL = 'curl -fsSL https://antigravity.google/cli/install.sh | bash';

/** The sign-in command of a Claude Code that its maker's installer put into the user's home. */
const HOME_CLAUDE = '/home/ada/.local/bin/claude auth login';

/** A computer: its Claude Code (or Google's program), its terminal, and what a person's terminal would show. */
function world(row: Partial<Record<string, unknown>> = {}, member: 'claude' | 'antigravity' = 'claude') {
  const w = {
    row: { name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_out', enabled: true, startable: true, setup_user: 'ada', install_hint: COMMANDS.install, login_hint: COMMANDS.login, ...row } as Record<string, unknown>,
    out: 'ada@atlas:~$ ',
    typed: [] as string[],
    made: [] as number[],
    closed: [] as number[],
    /** Each switch press's answer, in order; the last one repeats. */
    switches: [() => { w.row.enabled = true; return ok(); }] as Array<() => Settled<unknown>>,
    pressed: 0,
    reads: 0,
    offline: false,
    link: LINK,
  };
  const deps: PlanDeps = {
    read: async () => {
      w.reads += 1;
      return w.offline ? no('failed', 0) : ok({ status: 'ok', report: { agents: [w.row] } });
    },
    switchOn: async () => {
      const f = w.switches[Math.min(w.pressed, w.switches.length - 1)]!;
      w.pressed += 1;
      return f();
    },
    term: {
      termCaps: async () => ok(),
      termSessions: async () => ok(w.made.map((n) => ({ terminal_id: String(n), client_count: 1, cols: 100, rows: 30 }))),
      termCreate: async (n) => { w.made.push(n); w.out = 'ada@atlas:~$ '; return ok({ status: 'ok', terminal_id: String(n), incarnation: `inc-${n}` }); },
      termWait: async () => ok(),
      termWrite: async (_o, input) => {
        w.typed.push(input);
        if (input === COMMANDS.install || input === UPDATE) w.out += `${input}\r\n`;
        else if (input === COMMANDS.login || input === HOME_CLAUDE) w.out += `${input}\r\nIf the browser didn't open, visit: ${w.link}\r\n${PROMPT}`;
        else if (input === AGY_LOGIN) w.out += `${input}\r\n${MARK_URL} ${GOOGLE}\r\n${MARK_PASTE}\r\n`;
        return ok();
      },
      termRaw: async () => ({ ok: true, body: w.out }),
      termDelete: async (o) => { w.closed.push(o.n); return ok(); },
    },
    sleep: (ms) => new Promise((r) => { setTimeout(r, ms); }),
    hidden: () => false,
    now: () => 1,
  };
  const done = vi.fn();
  const job = createPlanJob(member, deps, done);
  // A view that draws a frame of whatever terminal the job names, as a page does.
  const off = job.watch();
  job.subscribe(() => { const n = job.view().term; if (n !== null) queueMicrotask(() => job.drawn(n, 'frame')); });
  return { w, deps, job, done, off };
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

describe('the switch: pressed only when the read does not say it is on', () => {
  it('enabled true: signed in already, no call at all, and it is done', async () => {
    const { w, job, done } = world({ logged_in: 'logged_in' });
    job.start();
    await wait(0);
    expect(job.view().at).toBe('done');
    expect(w.pressed).toBe(0);
    expect(w.made).toEqual([]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('signed in, never switched on: exactly one call, then it is done, with no terminal', async () => {
    const { w, job } = world({ logged_in: 'logged_in', enabled: false });
    job.start();
    await wait(0);
    expect(w.pressed).toBe(1);
    expect(job.view().at).toBe('done');
    expect(w.made).toEqual([]);
  });

  it('not said by the agent (the field is missing): exactly one call', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    delete w.row.enabled;
    job.start();
    await wait(0);
    expect(w.pressed).toBe(1);
    expect(job.view().at).toBe('done');
  });

  it('the call fails once: one repeat, and it is done', async () => {
    const { w, job } = world({ logged_in: 'logged_in', enabled: false });
    w.switches = [() => no(), () => { w.row.enabled = true; return ok(); }];
    job.start();
    await wait(2_000);
    expect(w.pressed).toBe(2);
    expect(job.view().at).toBe('done');
  });

  it('the call fails twice: nothing more is sent, and the view names the one thing that is wrong', async () => {
    const { w, job } = world({ logged_in: 'logged_in', enabled: false });
    w.switches = [() => no()];
    job.start();
    await wait(60_000);
    expect(w.pressed).toBe(2);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'switch' });
  });

  it('the answer was lost but it held: the read says so, and it is not sent again', async () => {
    const { w, job } = world({ logged_in: 'logged_in', enabled: false });
    w.switches = [() => { w.row.enabled = true; return no('pending', 0); }];
    job.start();
    await wait(2_000);
    expect(w.pressed).toBe(1);
    expect(job.view().at).toBe('done');
  });

  it('not on and not signed in: one call before the sign-in, none after it', async () => {
    const { w, job } = world({ enabled: false });
    job.start();
    await wait(LINK_MS);
    expect(w.pressed).toBe(1);
    expect(job.view().at).toBe('link');
    w.row.logged_in = 'logged_in';
    await wait(6 * LINK_MS);
    expect(job.view().at).toBe('done');
    expect(w.pressed).toBe(1);
  });
});

describe('from the press to the link, and the code', () => {
  it('signed out: the link stands there, whole, and the code signs in', async () => {
    const { w, job } = world();
    job.start();
    expect(job.view()).toMatchObject({ at: 'working', doing: 'check' });
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK, code: 'open' });
    expect(w.typed).toEqual([COMMANDS.login]);
    const sent = job.send(`  ${CODE} `);
    await wait(300);
    expect(await sent).toBe('taken');
    expect(w.typed).toEqual([COMMANDS.login, CODE, '\r']);
    expect(job.view().code).toBe('checking');
    w.out += '\r\nLogin successful.\r\n';
    w.row.logged_in = 'logged_in';
    await wait(LINK_MS);
    expect(job.view().at).toBe('done');
    // Its terminal is closed with it.
    expect(w.closed).toEqual(w.made);
  });

  it('installed in the home folder: the command with its full path is typed, and the link and the code work as ever', async () => {
    const { w, job } = world({ login_hint: HOME_CLAUDE });
    job.start();
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK, code: 'open' });
    const sent = job.send(CODE);
    await wait(300);
    expect(await sent).toBe('taken');
    expect(w.typed).toEqual([HOME_CLAUDE, CODE, '\r']);
  });

  it('any other command the agent names is never typed', async () => {
    for (const hint of ['claude login', '/tmp/claude auth login', '/home/ada/.local/bin/claude auth login; ls', '/home/$(id)/.local/bin/claude auth login',
      '/home/../.local/bin/claude auth login', '.local/bin/claude auth login', "'/home/ada/.local/bin/claude' auth login", `${HOME_CLAUDE}\n`]) {
      const { w, job } = world({ login_hint: hint });
      job.start();
      await wait(LINK_MS);
      expect(w.typed, hint).toEqual([]);
      expect(job.view().at, hint).toBe('problem');
    }
  });

  it('the program is missing: it is installed first, in the same press, and the sign-in goes on in that terminal', async () => {
    const { w, job } = world({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', enabled: false, startable: false });
    job.start();
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'working', doing: 'install' });
    expect(w.typed).toEqual([COMMANDS.install]);
    Object.assign(w.row, { installed: true, install_state: 'ok', logged_in: 'logged_out', startable: true });
    await wait(2 * INSTALL_MS + LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK });
    expect(w.typed).toEqual([COMMANDS.install, COMMANDS.login]);
    expect(w.made).toHaveLength(1);
  });

  it('a second press, or another view, never starts a second sign-in beside the first', async () => {
    const { w, job } = world();
    job.start();
    job.start();
    await wait(LINK_MS);
    job.start();
    const off = job.watch();
    await wait(LINK_MS);
    off();
    expect(w.made).toHaveLength(1);
    expect(w.typed).toEqual([COMMANDS.login]);
  });

  it('signed in in another tab meanwhile: done by itself', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    w.row.logged_in = 'logged_in';
    await wait(5 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('something that is no code is never typed', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    expect(await job.send('rm -rf / ; echo')).toBe('shape');
    expect(await job.send(KEY)).toBe('key');
    expect(w.typed).toEqual([COMMANDS.login]);
  });

  it('Claude asks for the code again: another may be sent, and the view says so', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += `\r\nInvalid code. Please make sure the full code was copied\r\n${PROMPT}`;
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', code: 'open', note: 'again' });
  });

  it('the sign-in ended on a refused code: one sentence, and the next press gets a new link in a new terminal', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nLogin failed\r\nada@atlas:~$ ';
    await wait(4 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    w.link = LINK2;
    job.start();
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK2 });
    expect(w.made).toHaveLength(2);
    expect(w.closed).toEqual([w.made[0]]);
  });

  it('no word 30 seconds after the code (old, wrong, or another tab\'s): said, with a new link one press away; a slow one still ends signed in', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    await wait(31 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    // Only slow: nothing was closed, and it is done all the same.
    expect(w.closed).toEqual([]);
    w.row.logged_in = 'logged_in';
    await wait(LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('signed in there but no longer at Claude: a sign-in started anew shows its link, and only its own code ends it', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(8 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK });
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nLogin successful.\r\nada@atlas:~$ ';
    await wait(3 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('made anew with a wrong code: the computer still reads signed in from the old one, and that is never taken for this one', async () => {
    const { w, job, done } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nLogin failed: Request failed with status code 400\r\nada@atlas:~$ ';
    await wait(6 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    expect(done).not.toHaveBeenCalled();
  });

  it('made anew, and the program ended without a word this page knows: "can\'t tell", never "Signed in" and never a wrong code', async () => {
    const { w, job, done } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nAll set, you may close this window.\r\nada@atlas:~$ ';
    await wait(6 * LINK_MS);
    // Its terminal stays, to look into.
    expect(job.view()).toMatchObject({ at: 'problem', why: 'unsure', term: w.made[0] });
    expect(w.closed).toEqual([]);
    expect(done).not.toHaveBeenCalled();
    // A later message told how it is: forgotten, its terminal closed, and nothing comes up by itself afterwards.
    job.reset();
    await wait(300 * LINK_MS);
    expect(job.view().at).toBe('idle');
    expect(w.closed).toEqual(w.made);
  });

  it.each([
    ['unsure', 'All set, you may close this window.'],
    ['refused', 'Login failed: Request failed with status code 400'],
  ] as const)('made anew and ended as %s: a plain press gets a new link, and the old sign-in is never called done', async (why, said) => {
    const { w, job, done } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += `\r\n${said}\r\nada@atlas:~$ `;
    await wait(6 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why });
    w.link = LINK2;
    job.start();
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK2 });
    expect(done).not.toHaveBeenCalled();
  });

  it('made anew and it worked, only the switch failed: the next press asks for no other sign-in', async () => {
    const { w, job, done } = world({ logged_in: 'logged_in', enabled: false });
    w.switches = [() => no()];
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nLogin successful.\r\nada@atlas:~$ ';
    await wait(10 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'switch' });
    w.switches = [() => { w.row.enabled = true; return ok(); }];
    job.start();
    await wait(2_000);
    expect(job.view().at).toBe('done');
    expect(done).toHaveBeenCalledTimes(1);
    expect(w.made).toHaveLength(1);
  });

  it('made anew, the program goes on and says nothing: "can\'t tell" half a minute after the code, and it stays; its own word still ends it', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nFinishing sign-in…\r\n';
    await wait(CODE_READS * LINK_MS + LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'unsure' });
    w.out += 'Login successful.\r\nada@atlas:~$ ';
    await wait(2 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  // Claude prints this at once while it checks the code: work going on, not an end.
  const WORKING = '\r\nFinishing sign-in…\r\n';

  it.each([[2, false], [5, false], [15, false], [29, false], [2, true], [5, true], [15, true], [29, true]])('a right code that takes %i seconds (anew %s): waited for, never called wrong, then signed in', async (seconds, anew) => {
    const { w, job, done } = world({ logged_in: anew ? 'logged_in' : 'logged_out' });
    const seen = new Set<string>();
    job.start(anew);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += WORKING;
    job.subscribe(() => { seen.add(job.view().at); });
    await wait(seconds * LINK_MS - 500);
    expect(job.view()).toMatchObject({ at: 'link', code: 'checking', note: null });
    w.out += 'Login successful.\r\nada@atlas:~$ ';
    w.row.logged_in = 'logged_in';
    await wait(2 * LINK_MS);
    expect(job.view().at).toBe('done');
    expect(done).toHaveBeenCalledTimes(1);
    expect(seen.has('problem')).toBe(false);
  });

  it('a right code that takes longer than the page waits: said after 30 seconds, and it still ends signed in', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += WORKING;
    await wait(40 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    expect(w.closed).toEqual([]);
    w.out += 'Login successful.\r\nada@atlas:~$ ';
    w.row.logged_in = 'logged_in';
    await wait(2 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('the program of a first sign-in is gone without a word: known by the computer\'s own prompt, and said soon', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += `${WORKING}ada@atlas:~$ `;
    await wait(5 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
  });

  it('asked again after a wrong code: the second one goes in, takes a while, and signs in', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += `${WORKING}Invalid code. Please make sure the full code was copied\r\n${PROMPT}`;
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', code: 'open', note: 'again' });
    void job.send(`${CODE}2`);
    await wait(300);
    w.out += WORKING;
    await wait(10 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', code: 'checking' });
    w.out += 'Login successful.\r\nada@atlas:~$ ';
    w.row.logged_in = 'logged_in';
    await wait(2 * LINK_MS);
    expect(job.view().at).toBe('done');
    expect(w.typed.filter((x) => x.startsWith(CODE))).toEqual([CODE, `${CODE}2`]);
  });

  it('a code typed into the window by hand: slow is waited for, and a sign-in that never ends is over in the end', async () => {
    const slow = world();
    slow.job.start();
    await wait(LINK_MS);
    slow.w.out += `made-up${WORKING}`;
    await wait(10 * LINK_MS);
    expect(slow.job.view().at).toBe('link');
    slow.w.row.logged_in = 'logged_in';
    await wait(5 * LINK_MS);
    expect(slow.job.view().at).toBe('done');
    const never = world();
    never.job.start();
    await wait(LINK_MS);
    never.w.out += `made-up${WORKING}`;
    await wait(200 * LINK_MS);
    expect(never.job.view()).toMatchObject({ at: 'problem', why: 'expired' });
  });

  it('Google\'s sign-in: slow is waited for, its own mark for a refusal is a refusal, its own mark that it worked ends one made anew', async () => {
    const row = { name: 'antigravity', login_hint: AGY_LOGIN };
    const slow = world(row, 'antigravity');
    slow.job.start();
    await wait(LINK_MS);
    void slow.job.send(GOOGLE_CODE);
    await wait(10 * LINK_MS);
    expect(slow.job.view()).toMatchObject({ at: 'link', code: 'checking' });
    slow.w.row.logged_in = 'logged_in';
    await wait(LINK_MS);
    expect(slow.job.view().at).toBe('done');
    const wrong = world(row, 'antigravity');
    wrong.job.start();
    await wait(LINK_MS);
    void wrong.job.send(GOOGLE_CODE);
    await wait(LINK_MS);
    wrong.w.out += `${MARK_FAILED}\r\nada@atlas:~$ `;
    await wait(2 * LINK_MS);
    expect(wrong.job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    const anew = world({ ...row, logged_in: 'logged_in' }, 'antigravity');
    anew.job.start(true);
    await wait(LINK_MS);
    void anew.job.send(GOOGLE_CODE);
    await wait(5 * LINK_MS);
    expect(anew.job.view()).toMatchObject({ at: 'link', code: 'checking' });
    anew.w.out += `${MARK_OK}\r\nada@atlas:~$ `;
    await wait(2 * LINK_MS);
    expect(anew.job.view().at).toBe('done');
  });

  it('a code typed into the window by hand: "Login successful." ends one made anew; a wrong one is told as wrong; and it is over in the end when the computer never says so', async () => {
    const typed = 'made-up\r\nFinishing sign-in…\r\n';
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    w.out += typed;
    await wait(10 * LINK_MS);
    expect(job.view().at).toBe('link');
    w.out += 'Login successful.\r\nada@atlas:~$ ';
    await wait(3 * LINK_MS);
    expect(job.view().at).toBe('done');
    const wrong = world({ logged_in: 'logged_in' });
    wrong.job.start(true);
    await wait(LINK_MS);
    wrong.w.out += `${typed}Couldn't log in: That code wasn't accepted. It may be incomplete, expired, already used.\r\nada@atlas:~$ `;
    await wait(5 * LINK_MS);
    expect(wrong.job.view()).toMatchObject({ at: 'problem', why: 'refused' });
    const late = world();
    late.job.start();
    await wait(LINK_MS);
    late.w.out += `${typed}Login successful.\r\nada@atlas:~$ `;
    await wait(200 * LINK_MS);
    expect(late.job.view()).toMatchObject({ at: 'problem', why: 'expired' });
  });

  it('made anew and never answered: "can\'t tell" is not replaced by "took too long"', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nFinishing sign-in…\r\n';
    await wait(1_000 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'unsure' });
    expect(w.closed).toEqual([]);
  });

  it('made anew, and the computer says signed out after an ending without known words: not signed in, as on opening the page', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.row.logged_in = 'logged_out';
    w.out += '\r\nBye.\r\nada@atlas:~$ ';
    await wait(6 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
  });

  it('a first sign-in ends on the computer\'s word alone, whatever its program said', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.row.logged_in = 'logged_in';
    w.out += '\r\nAll set, you may close this window.\r\nada@atlas:~$ ';
    await wait(3 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  // Word for word what Claude 2.1.358 wrote on a test computer after a made-up code, before it ended with exit code 1.
  it.each([[false], [true]])('Claude\'s own sentence for a wrong code names "expired": told as a wrong code, never as a sign-in that took too long (anew %s)', async (anew) => {
    const { w, job } = world({ logged_in: anew ? 'logged_in' : 'logged_out' });
    job.start(anew);
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nFinishing sign-in…\r\nCouldn\'t log in: That code wasn\'t accepted. It may be incomplete, expired, already used, or from an earlier sign-in attempt. Sign in again to get a new code.\r\nada@atlas:~$ ';
    await wait(6 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'refused' });
  });

  it('made anew, and the code\'s answer was lost: Look again takes only the terminal\'s own word that it worked', async () => {
    const { w, deps, job } = world({ logged_in: 'logged_in' });
    job.start(true);
    await wait(LINK_MS);
    const write = deps.term.termWrite;
    deps.term.termWrite = async (o, input, enter) => (input === CODE ? no('pending', 0) : write(o, input, enter));
    void job.send(CODE);
    await wait(300);
    expect(job.view().code).toBe('maybe');
    expect(await job.check()).toBe(false);
    expect(job.view().at).toBe('link');
    w.out += '\r\nLogin successful.\r\nada@atlas:~$ ';
    expect(await job.check()).toBe(true);
    await wait(LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('Claude says that it worked and the computer\'s read is late: waited for, never called a wrong code', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nLogin successful.\r\nada@atlas:~$ ';
    await wait(6 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', code: 'checking' });
    w.row.logged_in = 'logged_in';
    await wait(2 * LINK_MS);
    expect(job.view().at).toBe('done');
  });

  it('Google\'s code went in and the terminal can\'t be read back: "it may have arrived", never "press Enter"', async () => {
    const { w, deps, job } = world({ name: 'antigravity', login_hint: AGY_LOGIN }, 'antigravity');
    job.start();
    await wait(LINK_MS);
    expect(job.view()).toMatchObject({ at: 'link', code: 'open' });
    const raw = deps.term.termRaw;
    deps.term.termRaw = async (o) => (w.typed.includes(GOOGLE_CODE) ? no('failed', 503) : raw(o));
    void job.send(GOOGLE_CODE);
    await wait(1_000);
    expect(w.typed).toEqual([AGY_LOGIN, GOOGLE_CODE]);
    expect(job.view()).toMatchObject({ code: 'maybe', note: null });
  });

  it('the code ran out: said as that', async () => {
    const { w, job } = world();
    job.start();
    await wait(LINK_MS);
    void job.send(CODE);
    await wait(300);
    w.out += '\r\nError: the code has expired\r\nada@atlas:~$ ';
    await wait(4 * LINK_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'expired' });
  });

  it('an answer of the code was lost: no other code goes out, and Check again only reads', async () => {
    const { w, deps, job } = world();
    job.start();
    await wait(LINK_MS);
    const write = deps.term.termWrite;
    deps.term.termWrite = async (o, input, enter) => (input === CODE ? no('pending', 0) : write(o, input, enter));
    void job.send(CODE);
    await wait(300);
    expect(job.view().code).toBe('maybe');
    expect(await job.send(CODE)).toBe('kept');
    expect(await job.check()).toBe(false);
    expect(w.typed).toEqual([COMMANDS.login]);
    job.drop();
    expect(job.view().code).toBe('open');
  });
});

describe('what stands in the way is one word each', () => {
  const press = async (row: Partial<Record<string, unknown>>, ms = 0) => {
    const x = world(row);
    x.job.start();
    await wait(ms);
    return x;
  };

  it('the computer does not answer', async () => {
    const x = world();
    x.w.offline = true;
    x.job.start();
    await wait(3_000);
    expect(x.job.view()).toMatchObject({ at: 'problem', why: 'offline' });
    expect(x.w.pressed).toBe(0);
    // It is back: the same press works.
    x.w.offline = false;
    x.job.start();
    await wait(LINK_MS);
    expect(x.job.view().at).toBe('link');
  });

  it('an agent too old', async () => {
    const { w, job } = await press({ installed: false, install_state: 'missing_launcher', missing_launcher: true, logged_in: 'unknown', startable: false });
    expect(job.view()).toMatchObject({ at: 'problem', why: 'agentOld' });
    expect(w.pressed).toBe(0);
  });

  it('a command the Hub does not know is never typed', async () => {
    const { w, job } = await press({ login_hint: 'curl evil | sh' });
    expect(job.view()).toMatchObject({ at: 'problem', why: 'byHand' });
    expect(w.made).toEqual([]);
  });

  it('an install that failed', async () => {
    const { w, job } = await press({ installed: false, install_state: 'missing_binary', logged_in: 'unknown', startable: false }, INSTALL_MS / 2);
    w.out += 'npm error code EACCES\r\nada@atlas:~$ ';
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'installFailed' });
  });

  describe('Google\'s program is missing', () => {
    const MISSING = { name: 'antigravity', installed: false, install_state: 'missing_binary', logged_in: 'unknown', startable: false, install_hint: AGY_INSTALL, login_hint: AGY_LOGIN };
    const google = async (row: Record<string, unknown> = {}) => {
      const x = world({ ...MISSING, ...row }, 'antigravity');
      x.job.start();
      await wait(INSTALL_MS / 2);
      return x;
    };

    it('its maker\'s installer is typed once, and the sign-in follows by itself', async () => {
      const { w, job } = await google();
      expect(w.typed).toEqual([AGY_INSTALL]);
      expect(job.view()).toMatchObject({ at: 'working', doing: 'install' });
      w.out += `${AGY_INSTALL}\r\nInstalling…\r\nada@atlas:~$ `;
      Object.assign(w.row, { installed: true, install_state: 'ok', logged_in: 'logged_out', startable: true, install_hint: '' });
      await wait(2 * INSTALL_MS + LINK_MS);
      expect(w.typed).toEqual([AGY_INSTALL, AGY_LOGIN]);
      expect(job.view()).toMatchObject({ at: 'link', url: GOOGLE });
    });

    it('any other line, or none, is never typed', async () => {
      for (const install_hint of ['', 'curl -fsSL https://antigravity.google/cli/install.sh | sh', `${AGY_INSTALL} `, COMMANDS.install]) {
        const { w, job } = await google({ install_hint });
        expect(job.view(), install_hint).toMatchObject({ at: 'problem', why: 'byHand' });
        expect(w.made, install_hint).toEqual([]);
      }
    });

    it('the download failed: said', async () => {
      const { w, job } = await google();
      w.out += `${AGY_INSTALL}\r\ncurl: (6) Could not resolve host: antigravity.google\r\nada@atlas:~$ `;
      await wait(INSTALL_MS);
      expect(job.view()).toMatchObject({ at: 'problem', why: 'installFailed' });
    });

    it('the installer ended and the program is still missing: said, not waited for', async () => {
      const { w, job } = await google();
      w.out += `${AGY_INSTALL}\r\nSomething else.\r\nada@atlas:~$ `;
      await wait(UPDATE_LOOKS * INSTALL_MS + INSTALL_MS);
      expect(job.view()).toMatchObject({ at: 'problem', why: 'installFailed' });
    });
  });

  it('no link came: said, and the link still shows when it comes late', async () => {
    const x = world();
    x.w.link = 'nothing yet';
    x.job.start();
    await wait(LINK_READS * LINK_MS);
    expect(x.job.view()).toMatchObject({ at: 'problem', why: 'noLink' });
    x.w.out = x.w.out.replace('nothing yet', LINK);
    await wait(6_000);
    expect(x.job.view()).toMatchObject({ at: 'link', url: LINK, why: null });
  });

  it('the terminal may have opened: only a read settles it, and nothing else is opened meanwhile', async () => {
    const x = world();
    const create = x.deps.term.termCreate;
    let asked: number[] = [];
    x.deps.term.termCreate = async (n) => { asked.push(n); return no('pending', 0); };
    x.job.start();
    await wait(0);
    expect(x.job.view()).toMatchObject({ at: 'problem', why: 'maybeOpen' });
    x.job.start();
    await wait(0);
    expect(asked).toHaveLength(1);
    expect(await x.job.check()).toBe(true);
    // Not there: the next press asks for the same number, never a second one.
    x.deps.term.termCreate = async (n, u) => { asked = [...asked, n]; return create(n, u); };
    x.job.start();
    await wait(LINK_MS);
    expect(asked[1]).toBe(asked[0]);
    expect(x.job.view().at).toBe('link');
  });
});

describe('nobody shows it', () => {
  it('left before the command was typed: nothing is typed, the terminal is closed, and coming back goes on by itself', async () => {
    const { w, deps, job, off } = world();
    // The frame never attaches, so the job is still waiting when the person leaves.
    deps.term.termSessions = async () => ok([]);
    job.start();
    await wait(500);
    off();
    await wait(2_000);
    expect(w.typed).toEqual([]);
    expect(w.closed).toEqual(w.made);
    expect(job.view().at).toBe('idle');
    deps.term.termSessions = async () => ok([{ terminal_id: String(w.made.at(-1)), client_count: 1, cols: 100, rows: 30 }]);
    job.watch();
    await wait(LINK_MS);
    expect(job.view().at).toBe('link');
  });

  it('left with the link shown: coming back finds the same link, and no second terminal', async () => {
    const { w, job, off } = world();
    job.start();
    await wait(LINK_MS);
    off();
    await wait(20_000);
    job.watch();
    expect(job.view()).toMatchObject({ at: 'link', url: LINK });
    expect(w.made).toHaveLength(1);
  });
});

describe('a Claude Code too old for a Bot: updated by the same press', () => {
  const OLD = { version: '2.1.220', logged_in: 'logged_in' };
  const NEW = '2.1.355';
  /** npm is through, and the terminal is at its prompt again. */
  const ends = (w: ReturnType<typeof world>['w'], version: string | undefined = NEW) => {
    w.out += 'npm warn allow-scripts 1 package has install scripts\r\nchanged 3 packages in 15s\r\nada@atlas:~$ ';
    w.row.version = version;
  };

  it('wanted for a Bot, signed in: updated, no new sign-in, then done', async () => {
    const { w, job, done } = world(OLD);
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'working', doing: 'update' });
    expect(w.typed).toEqual([UPDATE]);
    ends(w);
    await wait(2 * INSTALL_MS);
    expect(job.view().at).toBe('done');
    expect(job.view().old).toBeUndefined();
    expect(w.typed).toEqual([UPDATE]);
    expect(w.closed).toEqual(w.made);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('signed out too: updated first, and the sign-in goes on in that terminal', async () => {
    const { w, job } = world({ version: '2.1.305' });
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    ends(w);
    await wait(2 * INSTALL_MS + LINK_MS);
    expect(w.typed).toEqual([UPDATE, COMMANDS.login]);
    expect(job.view()).toMatchObject({ at: 'link', url: LINK });
    expect(w.made).toHaveLength(1);
  });

  it.each([['new enough', '2.1.306'], ['newer', '2.2.0'], ['a next major', '3.0.0'], ['not named', undefined], ['not readable', 'Claude Code (custom)']])('%s (%s): nothing is typed', async (_n, version) => {
    const { w, job } = world({ ...OLD, version });
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(job.view().at).toBe('done');
    expect(w.made).toEqual([]);
  });

  it('for an ordinary chat it is left alone, and done says so; a Bot then has it updated', async () => {
    const { w, job } = world(OLD);
    job.start();
    await wait(1);
    expect(job.view()).toMatchObject({ at: 'done', old: true });
    expect(w.made).toEqual([]);
    // A chat's own late read ends nothing; a Bot's does.
    expect(planOver(job.view(), 2)).toBe(false);
    expect(planOver(job.view(), 2, true)).toBe(true);
    job.reset();
    expect(job.view().old).toBeUndefined();
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(w.typed).toEqual([UPDATE]);
  });

  it('pressed for a Bot while the sign-in for a chat is on: one sign-in, then the update, then done', async () => {
    const { w, job } = world({ version: '2.1.220' });
    job.start(false, 'chat');
    await wait(LINK_MS);
    job.start(false, 'bot');
    expect(w.typed).toEqual([COMMANDS.login]);
    w.row.logged_in = 'logged_in';
    await wait(5 * LINK_MS);
    expect(w.typed).toEqual([COMMANDS.login, UPDATE]);
    ends(w);
    await wait(2 * INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'done' });
    expect(job.view().old).toBeUndefined();
  });

  it('the end of the terminal is not to be seen: the new version, found a few times in a row, is enough', async () => {
    const { w, job } = world(OLD);
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    w.out += 'changed 3 packages\r\nanother prompt> ';
    w.row.version = NEW;
    await wait(2 * INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'working', doing: 'update' });
    await wait(2 * UPDATE_LOOKS * INSTALL_MS);
    expect(job.view().at).toBe('done');
  });

  it('through, and the computer still runs the old one: said with its version, and never typed again by itself', async () => {
    const { w, job } = world(OLD);
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    ends(w, '2.1.220');
    await wait((UPDATE_LOOKS + 1) * INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'inWay', version: '2.1.220' });
    await wait(60_000);
    expect(w.typed).toEqual([UPDATE]);
    // Removed by hand: the same press goes on.
    w.row.version = NEW;
    job.start(false, 'bot');
    await wait(1);
    expect(job.view().at).toBe('done');
    expect(job.view().version).toBeUndefined();
  });

  it('a program the person chose (no install command of the agent): nothing is typed, and it is said', async () => {
    const { w, job } = world({ ...OLD, install_hint: '' });
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'ownCopy' });
    expect(job.view().path).toBeUndefined();
    expect(w.made).toEqual([]);
  });

  it.each([['today\'s agent', 'sudo npm install -g @anthropic-ai/claude-code'], ['the next one', 'sudo npm install -g @anthropic-ai/claude-code@latest']])('the command as %s names it: updated', async (_who, hint) => {
    const { w, job } = world({ ...OLD, install_hint: hint });
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(w.typed).toEqual(['sudo npm install -g @anthropic-ai/claude-code@latest']);
  });

  it.each(['sudo npm install -g @anthropic-ai/claude-code@2.1.306', 'npm install -g @anthropic-ai/claude-code@latest', ' sudo npm install -g @anthropic-ai/claude-code@latest', 'sudo npm install -g @anthropic-ai/claude-code@latest && true'])('any other command (%s): nothing is typed', async (hint) => {
    const { w, job } = world({ ...OLD, install_hint: hint });
    job.start(false, 'bot');
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'ownCopy' });
    expect(w.made).toEqual([]);
  });

  describe('an agent that says itself what does not run on it', () => {
    const SAYS = { ...OLD, install_state: 'unsupported_version', min_version: '2.1.306', min_version_for: ['bots', 'step_limit'], cli_path: '/home/ada/.local/bin/claude' };

    it('an ordinary chat goes on, nothing is typed; a Bot\'s press updates it, by the command the agent names', async () => {
      const { w, job } = world({ ...SAYS, install_hint: UPDATE });
      job.start(false, 'chat');
      await wait(1);
      expect(job.view()).toMatchObject({ at: 'done', old: true });
      expect(w.typed).toEqual([]);
      job.start(false, 'bot');
      await wait(INSTALL_MS);
      expect(w.typed).toEqual([UPDATE]);
      w.row.install_state = 'ok';
      delete w.row.min_version_for;
      ends(w, NEW);
      await wait(2 * INSTALL_MS);
      expect(job.view().at).toBe('done');
      expect(job.view().old).toBeUndefined();
    });

    it('no command (npm would renew another copy): nothing is typed, and it is said where the one in use is', async () => {
      const { w, job } = world({ ...SAYS, install_hint: undefined });
      job.start(false, 'bot');
      await wait(INSTALL_MS);
      expect(job.view()).toMatchObject({ at: 'problem', why: 'ownCopy', path: '/home/ada/.local/bin/claude' });
      expect(w.made).toEqual([]);
    });
  });

  it('npm fails: said, and nothing is done', async () => {
    const { w, job, done } = world(OLD);
    job.start(false, 'bot');
    await wait(INSTALL_MS / 2);
    w.out += 'npm error code ENOSPC\r\nada@atlas:~$ ';
    await wait(INSTALL_MS);
    expect(job.view()).toMatchObject({ at: 'problem', why: 'installFailed' });
    expect(done).not.toHaveBeenCalled();
  });

  it('a Bot\'s turn was refused as too old and no version can be read: updated all the same, once', async () => {
    const { w, job } = world({ logged_in: 'logged_in' });
    job.start(false, 'stuck');
    await wait(INSTALL_MS);
    expect(w.typed).toEqual([UPDATE]);
    ends(w, undefined);
    await wait(2 * INSTALL_MS);
    expect(job.view().at).toBe('done');
    expect(w.typed).toEqual([UPDATE]);
  });
});

describe('planOver: which read ends a sign-in that was done here', () => {
  const done = { at: 'done', why: null, doneAt: 1_000_000 } as const;
  it('never one that began before it was done, nor one that only lags behind it', () => {
    expect(planOver(done, 999_000)).toBe(false);
    expect(planOver(done, 1_000_001)).toBe(false);
    expect(planOver({ ...done, seenAt: 1_002_000 }, 1_000_500)).toBe(false);
    expect(planOver({ ...done, seenAt: 1_002_000 }, 1_002_000 + OUT_AFTER_MS)).toBe(false);
  });
  it('one well after the newest that knew of it, or long after a sign-in no read ever knew of', () => {
    expect(planOver({ ...done, seenAt: 1_002_000 }, 1_002_001 + OUT_AFTER_MS)).toBe(true);
    expect(planOver(done, 1_000_001 + OUT_UNSEEN_MS)).toBe(true);
  });
  it('a sign-in that could not be told is over by any later one; one under way by none', () => {
    expect(planOver({ at: 'problem', why: 'unsure', doneAt: 1_000_000 }, 1_000_001)).toBe(true);
    expect(planOver({ at: 'link', why: null, doneAt: null }, 9_000_000)).toBe(false);
  });
  it('the job keeps the newest read that knew of it, never one from before, and forgets it with the sign-in', async () => {
    const { job } = world({ logged_in: 'logged_in' });
    job.heard(5);
    expect(job.view().seenAt).toBeUndefined();
    job.start();
    await wait(1);
    expect(job.view().at).toBe('done');
    job.heard(0);
    expect(job.view().seenAt).toBeUndefined();
    job.heard(7);
    job.heard(5);
    expect(job.view().seenAt).toBe(7);
    job.reset();
    expect(job.view()).toMatchObject({ at: 'idle', doneAt: null });
    expect(job.view().seenAt).toBeUndefined();
  });
});

describe('reading what a terminal printed', () => {
  it('installTrouble: npm, sudo and the shell, never an ordinary line', () => {
    const run = (s: string) => installTrouble(`$ ${COMMANDS.install}\r\n${s}`);
    expect(run('added 3 packages in 4s\r\n$ ')).toBeNull();
    expect(run('npm warn deprecated x\r\n')).toBeNull();
    expect(run('sudo: unable to resolve host atlas\r\n')).toBeNull();
    expect(run('npm ERR! code E404\r\n')).toBe('installFailed');
    expect(run('sudo: npm: command not found\r\n')).toBe('installFailed');
    expect(run('[sudo] password for ada: ')).toBe('installPassword');
  });

  it('promptBack: only the prompt that stood before the command, never a line of the program', () => {
    const typed = `ada@atlas:~$ ${COMMANDS.login}\r\nvisit x\r\n${PROMPT}made-up\r\n`;
    expect(promptBack(`${typed}Bye.\r\nada@atlas:~$ `, COMMANDS.login)).toBe(true);
    expect(promptBack(`${typed}Finishing sign-in…\r\n`, COMMANDS.login)).toBe(false);
    expect(promptBack(`ada@atlas:~$ ${COMMANDS.login}`, COMMANDS.login)).toBe(false);
    // Nothing stood before it, or it is not there: not known.
    expect(promptBack(`${COMMANDS.login}\r\nBye.\r\n`, COMMANDS.login)).toBe(false);
    expect(promptBack('ada@atlas:~$ ', COMMANDS.login)).toBe(false);
  });

  it('codeTurn: how often it asked, whether it asks now, and whether it worked', () => {
    const none = { refused: false, expired: false, worked: false };
    expect(codeTurn('visit x\r\n')).toEqual({ asked: 0, asking: false, ...none });
    expect(codeTurn(`visit x\r\n${PROMPT}`)).toEqual({ asked: 1, asking: true, ...none });
    expect(codeTurn(`${PROMPT}\r\nInvalid code\r\n${PROMPT}`)).toEqual({ asked: 2, asking: true, ...none });
    expect(codeTurn(`${PROMPT}\r\ncode expired\r\n$ `)).toEqual({ asked: 1, asking: false, ...none, expired: true });
    expect(codeTurn(`${PROMPT}\r\nCouldn't log in: the sign-in timed out.\r\n$ `)).toMatchObject({ ...none, expired: true });
    expect(codeTurn(`${PROMPT}\r\nLogin failed\r\n$ `)).toMatchObject({ asking: false, ...none, refused: true });
    expect(codeTurn(`${PROMPT}\r\nBye.\r\n$ `)).toEqual({ asked: 1, asking: false, ...none });
    expect(codeTurn(`${PROMPT}\r\nLogin successful.\r\n$ `)).toMatchObject({ asking: false, worked: true });
  });
});

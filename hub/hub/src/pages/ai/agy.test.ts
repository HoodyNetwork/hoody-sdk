// Antigravity beside Claude Code: the shared GET /acp/agents parser keeps both agents (acp.ts), Antigravity's reading
// (logic.ts agyOf), and its sign-in profile in the setup terminal (agyLink.ts and the Antigravity terminal flows).
import { chatRows, sessionOf as chatSessionOf } from './parts/chats.logic';
import { beforeEach, describe, expect, it } from 'vitest';
import { agent } from '@core';
import { agyInfoOf, parseAcpAgents } from './acp';
import { agyCodeOf, agyCommandsOf, agyLinkOf, agyLoginOf, agyLogoutOf, CALLBACK, loginCommandOf, MARK_FAILED, MARK_OK, MARK_OUT_FAILED, MARK_OUT_OK, MARK_PASTE, MARK_URL } from './agyLink';
import { agyCodeSpent, agyRunKey, agySendOpen, agySpent, readAgyLogin, sendAgyCode } from './flows-agy';
import { setBackend, setEnabled } from './flows-claude';
import { agyOf, claudeOf, defaultVia, headline, helperBackend, problemOf, t as tt, usable } from './logic';
import type { Defaults } from './types';
import type { Api, TermOwned } from './api';

const claudeRow = { name: 'claude', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, login_verified: true };
const agyRow = (over: Record<string, unknown> = {}) => ({ name: 'antigravity', installed: true, install_state: 'ok', logged_in: 'logged_in', enabled: true, startable: true, ...over });
const INFO = {
  models: [{ id: 'gemini-3-pro', display_name: 'Gemini 3 Pro' }, { id: 'claude-opus-5-5-high', display_name: 'Claude Opus 5.5 (high)' }],
  efforts: ['low', 'medium', 'high', 'xhigh'],
  tier: 'Pro',
  quota: [{ pool: 'Gemini', window: 'weekly', remaining_pct: 82, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'Gemini', window: 'five_hour', remaining_pct: 40, resets_at: '2026-12-04T19:00:00Z' }],
  importable: true,
};
const body = (agents: unknown[], extra: Record<string, unknown> = {}) => ({ status: 'ok', report: { agents }, claude_code: { models: [] }, ...extra });
const ok = (b: unknown) => ({ ok: true as const, body: b });

describe('parseAcpAgents keeps both delegated agents', () => {
  it('reads the Antigravity row and its top-level member beside Claude Code', () => {
    const p = parseAcpAgents(body([claudeRow, agyRow()], { antigravity: INFO }));
    expect(p?.claude?.loggedIn).toBe('logged_in');
    expect(p?.antigravity?.kind).toBe('row');
    if (p?.antigravity?.kind !== 'row') return;
    expect(p.antigravity.row.enabled).toBe(true);
    expect(p.antigravity.info?.models?.map((m) => m.id)).toEqual(['gemini-3-pro', 'claude-opus-5-5-high']);
    expect(p.antigravity.info?.tier).toBe('Pro');
    expect(p.antigravity.info?.quota?.[0]).toEqual({ pool: 'Gemini', window: 'weekly', remainingPct: 82, resetsAt: Date.parse('2026-12-08T00:00:00Z') });
    expect(p.antigravity.info?.importable).toBe(true);
  });

  it('an absent Antigravity row is absent, and Claude Code reads as before', () => {
    const p = parseAcpAgents(body([claudeRow]));
    expect(p).not.toBeNull();
    expect(p && 'antigravity' in p).toBe(false);
    expect(p?.claude?.enabled).toBe(true);
  });

  it('a malformed or repeated Antigravity row makes only Antigravity unknown', () => {
    for (const rows of [[claudeRow, agyRow({ logged_in: 'yes' })], [claudeRow, agyRow(), agyRow()], [claudeRow, agyRow({ installed: 'true' })], [claudeRow, agyRow({ login_verified: true, logged_in: 'logged_out' })]]) {
      const p = parseAcpAgents(body(rows));
      expect(p?.antigravity).toEqual({ kind: 'unreadable' });
      expect(p?.claude?.loggedIn).toBe('logged_in');
    }
  });

  it('Antigravity alone (no Claude Code row) still reads', () => {
    const p = parseAcpAgents(body([agyRow()], { antigravity: INFO }));
    expect(p?.claude).toBeNull();
    expect(p?.antigravity?.kind).toBe('row');
  });

  it('an error envelope proves nothing for either agent', () => {
    expect(parseAcpAgents({ status: 'error', report: { agents: [agyRow()] } })).toBeNull();
  });
});

describe('agyInfoOf reads the top-level antigravity member', () => {
  it('null lists stay null (not read yet), never empty', () => {
    expect(agyInfoOf({ ...INFO, models: null, quota: null, tier: null })).toEqual({ models: null, efforts: ['low', 'medium', 'high', 'xhigh'], tier: null, quota: null, importable: true });
  });
  it('keeps as many models as the gateway publishes (200), not more', () => {
    const models = Array.from({ length: 201 }, (_, i) => ({ id: `gemini-m${i}`, display_name: `M${i}` }));
    expect(agyInfoOf({ ...INFO, models })?.models).toHaveLength(200);
  });
  it('refuses a member that is not its shape', () => {
    for (const bad of [null, [], { ...INFO, importable: 'yes' }, { ...INFO, efforts: null }, { ...INFO, models: {} }, { ...INFO, quota: 'none' }, { ...INFO, tier: 3 }, (({ tier: _t, ...rest }) => rest)(INFO)]) {
      expect(agyInfoOf(bad)).toBeNull();
    }
  });
  it('drops a model, effort or quota line it cannot read, never guessing', () => {
    const i = agyInfoOf({
      ...INFO,
      models: [{ id: 'Bad Id', display_name: 'x' }, { id: 'ok-1', display_name: 'O\u202ek' }, { id: 'ok-1', display_name: 'twice' }, { id: 'ok-2' }],
      efforts: ['max', 'high', 'bogus', 'low'],
      quota: [{ pool: 'P', window: 'monthly', remaining_pct: 5, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'P', window: 'weekly', remaining_pct: 101, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'P', window: 'weekly', remaining_pct: 5.5, resets_at: '2026-12-08T00:00:00Z' }, { pool: 'P', window: 'weekly', remaining_pct: 5, resets_at: 'soon' }, { pool: 'P', window: 'weekly', remaining_pct: 0, resets_at: '2026-12-08T00:00:00Z' }],
    });
    expect(i?.models).toEqual([{ id: 'ok-1', label: 'O k' }, { id: 'ok-2', label: 'ok-2' }]);
    expect(i?.efforts).toEqual(['low', 'high']);
    expect(i?.quota).toEqual([{ pool: 'P', window: 'weekly', remainingPct: 0, resetsAt: Date.parse('2026-12-08T00:00:00Z') }]);
  });
});

describe('agyOf: Antigravity by Claude Code\'s rules', () => {
  const def = (v: string) => ok({ delegated_agent: v });
  it('signed in, on and the realm default: in use', () => {
    const a = agyOf(ok(body([claudeRow, agyRow()], { antigravity: INFO })), def('antigravity'));
    expect(a).toMatchObject({ state: 'signed_in', enabled: true, selected: true, inUse: true });
    expect(a.info?.tier).toBe('Pro');
    // The same realm default is not Claude Code's.
    expect(claudeOf(ok(body([claudeRow, agyRow()])), def('antigravity')).selected).toBe(false);
  });
  it('signed out, not installed, unavailable and unknown', () => {
    expect(agyOf(ok(body([agyRow({ logged_in: 'logged_out', startable: false })])), def('')).state).toBe('signed_out');
    expect(agyOf(ok(body([agyRow({ installed: false, install_state: 'missing_binary' })])), def('')).state).toBe('not_installed');
    expect(agyOf(ok(body([claudeRow])), def('')).state).toBe('unavailable');
    expect(agyOf(ok(body([claudeRow, agyRow({ enabled: 'on' })])), def('')).state).toBe('unknown');
    expect(agyOf({ ok: false, err: { kind: 'failed', code: 'unknown_agent', status: 404, retryAfter: null, details: {} } }, null).state).toBe('unavailable');
  });
  it('an unreadable realm default leaves the choice unknown', () => {
    expect(agyOf(ok(body([agyRow()])), ok({ delegated_agent: 'codex' })).selected).toBeNull();
    expect(agent.delegatedOf({ delegated_agent: 'antigravity' })).toBe('antigravity');
  });
});

describe('the sign-in command the Hub types', () => {
  it('takes only the bridge\'s own Antigravity login command', () => {
    expect(loginCommandOf("'/hoody/plugins/agent/hoody-claude-acp' agy login")).toBe("'/hoody/plugins/agent/hoody-claude-acp' agy login");
    expect(loginCommandOf("'/usr/local/bin/hoody-claude-acp' agy login --agy-bin '/opt/agy/bin/agy'")).not.toBeNull();
    // The daemon's own single-quoting: a space, an apostrophe written '\''.
    for (const ok of ["'/home/ada/My Tools/hoody-claude-acp' agy login", "'/usr/local/bin/hoody-claude-acp' agy login --agy-bin '/home/o'\\''brien/agy'", "'/opt/'\\''x/b' agy login"]) expect(loginCommandOf(ok), ok).toBe(ok);
    for (const bad of ["'/a'\\''/../b' agy login", "'/x/'\\'' ; id' agy login", "'/x/b'' agy login", "'/x/b' agy login --agy-bin '/a'\\''$(id)'"]) expect(loginCommandOf(bad), bad).toBeNull();
    for (const bad of ['claude auth login', "'/x/b' agy login; rm -rf ~", "'/x/b' agy login --import", "'/x/b' agy login --agy-bin '/a' --x", "'rel/b' agy login", "'/x/../b' agy login", "'/x/b'\nagy login", "'/x/b' agy login --agy-bin '$(id)'", "/x/b agy login", null, '']) {
      expect(loginCommandOf(bad as string)).toBeNull();
    }
  });
});

const GOOGLE = `https://accounts.google.com/o/oauth2/v2/auth?client_id=1234-abc.apps.googleusercontent.com&redirect_uri=${encodeURIComponent(CALLBACK)}&response_type=code&scope=openid&state=s123&code_challenge=c&code_challenge_method=S256`;
const CMD = "'/hoody/plugins/agent/hoody-claude-acp' agy login";

describe('agyCommandsOf: the bridge\'s own import and sign-out, from its checked sign-in command', () => {
  it('keeps the hint\'s quoted bridge path exactly, and nothing else', () => {
    expect(agyCommandsOf(CMD)).toEqual({ login: CMD, import: `${CMD} --import`, logout: "'/hoody/plugins/agent/hoody-claude-acp' agy logout" });
    const bin = "'/home/o'\\''brien/My Tools/hoody-claude-acp' agy login --agy-bin '/opt/agy/bin/agy'";
    expect(agyCommandsOf(bin)).toEqual({ login: bin, import: "'/home/o'\\''brien/My Tools/hoody-claude-acp' agy login --import", logout: "'/home/o'\\''brien/My Tools/hoody-claude-acp' agy logout" });
  });
  it('null for any hint loginCommandOf refuses', () => {
    for (const bad of ['claude auth login', "'/x/b' agy login; rm -rf ~", "'/x/b' agy login --import", "'/x/../b' agy login", null, '']) expect(agyCommandsOf(bad as string)).toBeNull();
  });
});

describe('agyLinkOf: only Google\'s sign-in for Antigravity', () => {
  it('accepts the shape the sign-in prints', () => {
    expect(agyLinkOf(GOOGLE)).toBe(GOOGLE);
  });
  it('refuses any other address', () => {
    for (const bad of [
      GOOGLE.replace('https://', 'http://'),
      GOOGLE.replace('accounts.google.com', 'accounts.google.com.evil.example'),
      GOOGLE.replace('accounts.google.com', 'user@accounts.google.com'),
      GOOGLE.replace('accounts.google.com', 'accounts.google.com:8443'),
      GOOGLE.replace('/o/oauth2/v2/auth', '/signin'),
      GOOGLE + '#x',
      GOOGLE + '&state=again',
      GOOGLE.replace(encodeURIComponent(CALLBACK), encodeURIComponent('https://evil.example/cb')),
      GOOGLE.replace('response_type=code', 'response_type=token'),
      GOOGLE.replace('client_id=1234-abc.apps.googleusercontent.com&', ''),
      GOOGLE.replace('https://', 'https:\\\\'),
    ]) expect(agyLinkOf(bad)).toBeNull();
  });
});

describe('agyLoginOf: the marker lines of the newest run', () => {
  const run = (...lines: string[]) => `ada@atlas:~$ ${CMD}\r\n${lines.join('\r\n')}`;
  it('finds the address once its line ended, and the paste prompt', () => {
    expect(agyLoginOf(run(`${MARK_URL} ${GOOGLE}`), CMD)).toEqual({ url: null, atPaste: false, outcome: null });
    expect(agyLoginOf(run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE), CMD)).toEqual({ url: GOOGLE, atPaste: true, outcome: null });
    expect(agyLoginOf(run(`\u001b[1m${MARK_URL} ${GOOGLE}\u001b[0m`, `${MARK_PASTE} `), CMD).atPaste).toBe(true);
  });
  it('reads the outcome, and a later run starts over', () => {
    expect(agyLoginOf(run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, '', MARK_OK, 'ada@atlas:~$ '), CMD)).toEqual({ url: GOOGLE, atPaste: false, outcome: 'ok' });
    expect(agyLoginOf(run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, `${MARK_FAILED} bad_code`, ''), CMD).outcome).toBe('failed');
    const again = `${run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, `${MARK_FAILED} bad_code`, 'ada@atlas:~$ ')}${CMD}\r\n`;
    expect(agyLoginOf(again, CMD)).toEqual({ url: null, atPaste: false, outcome: null });
  });
  it('a new run whose echo the terminal wrapped never shows the previous run\'s address or outcome', () => {
    const before = run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, `${MARK_FAILED} bad_code`, 'ada@atlas:~$ ');
    // The shell wraps the long echo: a line break, a carriage return and an erase in the middle of the command.
    const cut = 20;
    const wrapped = `${CMD.slice(0, cut)}\r\n\u001b[K${CMD.slice(cut, cut + 10)} \r${CMD.slice(cut + 10)}\r\n`;
    expect(agyLoginOf(`${before}${wrapped}`, CMD)).toEqual({ url: null, atPaste: false, outcome: null });
    const next = GOOGLE.replace('s123', 's456');
    expect(agyLoginOf(`${before}${wrapped}${MARK_URL} ${next}\r\n${MARK_PASTE}\r\n`, CMD)).toEqual({ url: next, atPaste: true, outcome: null });
  });
  it('the import run is read under its own command, beside an earlier sign-in run', () => {
    const cmds = agyCommandsOf(CMD);
    if (!cmds) throw new Error('commands');
    const out = `${run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, `${MARK_FAILED} timeout`, 'ada@atlas:~$ ')}${cmds.import}\r\n${MARK_OK}\r\nada@atlas:~$ `;
    expect(agyLoginOf(out, cmds.import)).toEqual({ url: null, atPaste: false, outcome: 'ok' });
    expect(agyLoginOf(`${run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, MARK_OK, '')}${cmds.import}\r\n`, cmds.import).outcome).toBeNull();
  });
  it('the sign-in\'s command is the start of its import\'s: an import typed after a sign-in is the newest run, never the sign-in\'s', () => {
    const cmds = agyCommandsOf(CMD);
    if (!cmds) throw new Error('commands');
    const out = `${run(`${MARK_URL} ${GOOGLE}`, MARK_PASTE, `${MARK_FAILED} timeout`, 'ada@atlas:~$ ')}${cmds.import}\r\n${MARK_FAILED} no_source\r\nada@atlas:~$ `;
    expect(agyLoginOf(out, CMD)).toEqual({ url: null, atPaste: false, outcome: null });
    expect(agyLoginOf(out, cmds.import).outcome).toBe('failed');
  });
  it('no echo of the command, no run of it: an import typed without the sign-in\'s binary option is never the sign-in\'s', () => {
    const withBin = `${CMD} --agy-bin 'agy'`;
    const cmds = agyCommandsOf(withBin);
    if (!cmds) throw new Error('commands');
    const out = `ada@atlas:~$ ${cmds.import}\r\n${MARK_FAILED} no_source\r\nada@atlas:~$ `;
    expect(agyLoginOf(out, withBin)).toEqual({ url: null, atPaste: false, outcome: null });
    expect(agyLoginOf(out, cmds.import).outcome).toBe('failed');
  });
  it('never shows an address that is not Google\'s sign-in', () => {
    expect(agyLoginOf(run(`${MARK_URL} https://evil.example/o/oauth2/v2/auth?x=1`, MARK_PASTE), CMD).url).toBeNull();
  });
});

describe('agyCodeOf: a code or Antigravity\'s callback address', () => {
  it('accepts a code and the callback page', () => {
    expect(agyCodeOf('  4/0AeanS0abcDEF_ghi-jkl  ')).toBe('4/0AeanS0abcDEF_ghi-jkl');
    expect(agyCodeOf(`${CALLBACK}?state=s123&code=4/0AeanS0abcDEF&scope=openid`)).toBe(`${CALLBACK}?state=s123&code=4/0AeanS0abcDEF&scope=openid`);
  });
  it('refuses a callback address whose code is not a code\'s shape (a key, too short, other characters)', () => {
    for (const code of ['sk' + '-ant-api03-abcdefghijklmnop', 'AIzaSyA-abcdefghijk', '4/0Aean', 'abc%20def%20ghijkl']) expect(agyCodeOf(`${CALLBACK}?state=s123&code=${code}`), code).toBeNull();
  });
  it('refuses everything else', () => {
    for (const bad of ['short', 'has space inside it', 'sk' + '-ant-api03-abcdefghijklmnop', 'ya29.a0AfH6SM-abcdefghijk', 'AIzaSyA-abcdefghijk', `rm -rf ~ #`, `${CALLBACK}?state=s`, `https://evil.example/oauth-callback?code=1`, `${CALLBACK}?code=1&code=2`, `${CALLBACK}?code=1#f`, `http://antigravity.google/oauth-callback?code=1`, 'abc;def_1234567']) {
      expect(agyCodeOf(bad)).toBeNull();
    }
  });
});

const OWNED: TermOwned = { n: 4242, inc: 'i1' };
function termFake(raw: string, writes: { ok: boolean }[] = [{ ok: true }, { ok: true }]) {
  const written: Array<[string, boolean | undefined]> = [];
  const t = {
    termRaw: async () => ({ ok: true as const, body: raw }),
    termWrite: async (_o: TermOwned, input: string, enter?: boolean) => {
      written.push([input, enter]);
      const w = writes.shift() ?? { ok: true };
      return w.ok ? { ok: true as const, body: {} } : { ok: false as const, err: { kind: 'failed' as const, code: 'refused', status: 400, retryAfter: null, details: {} } };
    },
  } as unknown as Pick<Api, 'termWrite' | 'termRaw'>;
  return { t, written };
}
const nap = async () => undefined;

describe('sendAgyCode types the code once, only at the paste prompt', () => {
  beforeEach(() => { agySpent.delete(OWNED); });
  const waiting = `${CMD}\r\n${MARK_URL} ${GOOGLE}\r\n${MARK_PASTE}\r\n`;
  it('types the code, then Enter as its own key', async () => {
    const f = termFake(waiting);
    expect(await sendAgyCode(f.t, OWNED, CMD, ' 4/0AeanS0abcDEF ', nap)).toEqual({ r: 'sent', run: agyRunKey(GOOGLE) });
    expect(f.written).toEqual([['4/0AeanS0abcDEF', false], ['\r', false]]);
  });
  it('types nothing at a shell prompt, or for a value that is not a code', async () => {
    const f = termFake(`${CMD}\r\n${MARK_URL} ${GOOGLE}\r\n${MARK_PASTE}\r\n${MARK_OK}\r\nada@atlas:~$ `);
    expect((await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).r).toBe('noPrompt');
    const g = termFake(waiting);
    expect((await sendAgyCode(g.t, OWNED, CMD, 'sk' + '-ant-api03-abcdefghij', nap)).r).toBe('failed');
    expect(f.written).toEqual([]);
    expect(g.written).toEqual([]);
  });
  it('no Enter when the sign-in ended while the code was typed (the second read finds a shell prompt): ended, never noPrompt', async () => {
    const reads = [waiting, `${waiting}${MARK_FAILED} timeout\r\nada@atlas:~$ 4/0AeanS0abcDEF`];
    const f = termFake(waiting);
    (f.t as unknown as { termRaw: () => Promise<unknown> }).termRaw = async () => ({ ok: true as const, body: reads.shift() ?? '' });
    const { r } = await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap);
    expect(r).toBe('ended');
    expect(agyCodeSpent(r)).toBe(true);
    expect(f.written).toEqual([['4/0AeanS0abcDEF', false]]);
  });
  it('another run at its paste prompt by Enter (the code\'s run ended, a new one started): ended, no Enter into the new run', async () => {
    const next = GOOGLE.replace('s123', 's456');
    const reads = [waiting, `${waiting}${MARK_FAILED} timeout\r\nada@atlas:~$ ${CMD}\r\n${MARK_URL} ${next}\r\n${MARK_PASTE}\r\n`];
    const f = termFake(waiting);
    (f.t as unknown as { termRaw: () => Promise<unknown> }).termRaw = async () => ({ ok: true as const, body: reads.shift() ?? '' });
    expect(await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).toEqual({ r: 'ended', run: agyRunKey(GOOGLE) });
    expect(f.written).toEqual([['4/0AeanS0abcDEF', false]]);
  });
  it('the read before Enter fails after the code was written: unread (the field is emptied, its words never say press Enter), never noPrompt, no Enter', async () => {
    const reads: unknown[] = [{ ok: true as const, body: waiting }, { ok: false as const, err: { kind: 'failed' as const, code: 'unavailable', status: 503, retryAfter: null, details: {} } }];
    const f = termFake(waiting);
    (f.t as unknown as { termRaw: () => Promise<unknown> }).termRaw = async () => reads.shift();
    const { r } = await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap);
    expect(r).toBe('unread');
    expect(agyCodeSpent(r)).toBe(true);
    expect(f.written).toEqual([['4/0AeanS0abcDEF', false]]);
  });
  it('one code per sign-in run: Send closes for the run the send read, and only another run\'s address opens it again', () => {
    const run = agyRunKey(GOOGLE);
    expect(agySendOpen(undefined, GOOGLE)).toBe(true);
    expect(agySendOpen(undefined, null)).toBe(true);
    expect(agySendOpen(run, GOOGLE)).toBe(false);
    expect(agySendOpen(agyRunKey(null), null)).toBe(false);
    expect(agySendOpen(run, GOOGLE.replace('s123', 's456'))).toBe(true);
    // Before the watch shows the address the button may be on: the send's own read refuses that run (below).
    expect(agySendOpen(run, null)).toBe(true);
    expect(agyRunKey(GOOGLE)).not.toContain('s123');
    for (const r of ['sent', 'typed', 'ended', 'unread', 'unknown'] as const) expect(agyCodeSpent(r), r).toBe(true);
    for (const r of ['noPrompt', 'failed', 'stale', 'spent'] as const) expect(agyCodeSpent(r), r).toBe(false);
  });
  it('a second code for the run a code already reached types nothing, whatever the page shows (the send\'s own read decides)', async () => {
    const f = termFake(waiting);
    agySpent.set(OWNED, agyRunKey(GOOGLE));
    expect(await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).toEqual({ r: 'spent', run: null });
    expect(f.written).toEqual([]);
    expect(agyCodeSpent('spent')).toBe(false);
    const next = termFake(`${CMD}\r\n${MARK_URL} ${GOOGLE.replace('s123', 's456')}\r\n${MARK_PASTE}\r\n`);
    expect((await sendAgyCode(next.t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).r).toBe('sent');
  });
  it('the run is claimed before the code is written: a send left mid-way (the field remounted) still closes it; a refused write gives it back', async () => {
    let gone = false;
    const f = termFake(waiting);
    const w = f.t.termWrite;
    (f.t as unknown as { termWrite: typeof w }).termWrite = async (...a: Parameters<typeof w>) => { const r = await w(...a); gone = true; return r; };
    expect(await sendAgyCode(f.t, OWNED, CMD, '4/0AeanS0abcDEF', nap, () => gone)).toEqual({ r: 'stale', run: agyRunKey(GOOGLE) });
    expect(agySpent.get(OWNED)).toBe(agyRunKey(GOOGLE));
    expect((await sendAgyCode(termFake(waiting).t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).r).toBe('spent');
    agySpent.delete(OWNED);
    const refused = termFake(waiting, [{ ok: false }]);
    expect((await sendAgyCode(refused.t, OWNED, CMD, '4/0AeanS0abcDEF', nap)).r).toBe('failed');
    expect(agySpent.get(OWNED)).toBeUndefined();
  });
  it('reads the sign-out\'s own outcome, never the sign-in\'s', () => {
    const cmds = agyCommandsOf(CMD);
    if (!cmds) throw new Error('commands');
    const signed = `ada@atlas:~$ ${CMD}\r\n${MARK_OK}\r\nada@atlas:~$ `;
    expect(agyLogoutOf(signed, cmds.logout)).toBeNull();
    expect(agyLogoutOf(`${signed}${cmds.logout}\r\n`, cmds.logout)).toBeNull();
    expect(agyLogoutOf(`${signed}${cmds.logout}\r\n${MARK_OUT_OK}\r\nada@atlas:~$ `, cmds.logout)).toBe('ok');
    expect(agyLogoutOf(`${signed}${cmds.logout}\r\n${MARK_OUT_FAILED} locked\r\nada@atlas:~$ `, cmds.logout)).toBe('failed');
  });
  it('reads what the sign-in printed', async () => {
    const f = termFake(waiting);
    expect(await readAgyLogin(f.t, OWNED, CMD)).toEqual({ state: 'read', login: { url: GOOGLE, atPaste: true, outcome: null } });
  });
});

describe('turning Antigravity on and choosing it for new chats', () => {
  function apiFake(acpAnswer: unknown, defAnswer: unknown) {
    const calls: string[] = [];
    const api = {
      acpEnabled: async () => { calls.push('claude'); return { ok: true, body: {} }; },
      acpAgyEnabled: async (_r: string, on: boolean) => { calls.push(`agy:${on}`); return { ok: true, body: {} }; },
      acp: async () => ({ ok: true, body: acpAnswer }),
      acpDefaultPut: async (_r: string, a: string) => { calls.push(`default:${a}`); return { ok: true, body: {} }; },
      acpDefault: async () => ({ ok: true, body: defAnswer }),
    } as unknown as Api;
    return { api, calls };
  }
  it('sends to Antigravity\'s own route and reads its own row back', async () => {
    const f = apiFake(body([claudeRow, agyRow({ enabled: true })]), {});
    expect(await setEnabled(f.api, 'global', true, 'antigravity')).toEqual({ state: 'saved' });
    expect(f.calls).toEqual(['agy:true']);
    // Claude Code on, Antigravity still off: not confirmed.
    const g = apiFake(body([claudeRow, agyRow({ enabled: false })]), {});
    expect(await setEnabled(g.api, 'global', true, 'antigravity')).toEqual({ state: 'not_confirmed' });
  });
  it('the realm default reads back as antigravity', async () => {
    const f = apiFake(body([]), { delegated_agent: 'antigravity' });
    expect(await setBackend(f.api, 'global', 'antigravity')).toEqual({ state: 'saved' });
    expect(f.calls).toEqual(['default:antigravity']);
    const g = apiFake(body([]), { delegated_agent: 'claude' });
    expect(await setBackend(g.api, 'global', 'antigravity')).toEqual({ state: 'not_confirmed' });
  });
});

describe('Chats list: an Antigravity chat is tagged Antigravity, never Claude Code', () => {
  const raw = (id: string, o: Record<string, unknown>) => ({ id, realm: 'global', cwd: '/home/ada', first_message: `do ${id}`, started_at: '2026-12-01T00:00:00Z', ...o });
  it('backend acp + delegated_agent antigravity is Antigravity; acp alone or claude is Claude Code', () => {
    const agyS = chatSessionOf(raw('a', { backend_kind: 'acp', delegated_agent: 'antigravity' }))!;
    expect(agyS).toMatchObject({ claude: false, agy: true });
    for (const da of [undefined, '', 'claude']) {
      const c = chatSessionOf(raw('c', { backend_kind: 'acp', delegated_agent: da }))!;
      expect(c.claude).toBe(true);
      expect(c).not.toHaveProperty('agy');
    }
    const rows = chatRows({ sessions: [agyS], gates: [], bots: [], delegates: new Map(), states: new Map(), now: Date.parse('2026-12-02T00:00:00Z') });
    expect(rows[0]).toMatchObject({ claude: false, agy: true });
  });
});

describe('AI page with Antigravity as the realm default', () => {
  const d: Defaults = { helper: { agent: 'general', model: 'hoody-ai/hoody-free', effective: 'hoody-ai/hoody-free' }, bots: { model: 'hoody-ai/hoody-free', effective: 'hoody-ai/hoody-free' }, others: [] };
  const read = (rows: unknown[]) => ok(body([claudeRow, ...rows], { antigravity: INFO }));
  const def = (v: string) => ok({ delegated_agent: v });
  it('ready: the headline says chats are Antigravity\'s, paid by its Google sign-in, and no problem stands', () => {
    const cc = claudeOf(read([agyRow()]), def('antigravity'));
    const ag = agyOf(read([agyRow()]), def('antigravity'));
    expect(helperBackend(cc, ag)).toBe('antigravity');
    expect(headline({ ...d, helperBackend: helperBackend(cc, ag) }, [], 'box')).toMatch(/^box chats with Antigravity and runs Bots on /);
    expect(defaultVia({ ...d, helperBackend: 'antigravity' }, [])).toBe(tt('page.agyPlan'));
    expect(usable(d, null, cc, ag)).toMatchObject({ ok: true, reason: 'ready' });
  });
  it('selected but not ready: Antigravity\'s problem, its unready headline; Claude Code\'s default as before', () => {
    const cc = claudeOf(read([agyRow({ logged_in: 'logged_out', startable: false })]), def('antigravity'));
    const ag = agyOf(read([agyRow({ logged_in: 'logged_out', startable: false })]), def('antigravity'));
    const u = usable(d, null, cc, ag);
    expect(u.reason).toBe('agy_not_ready');
    expect(problemOf(u, d, [])).toEqual({ kind: 'agy' });
    expect(helperBackend(cc, ag)).toBe('hoody');
    expect(headline({ ...d, helperBackend: 'hoody' }, [], 'box', false, true)).toContain('Antigravity');
    const c2 = claudeOf(read([agyRow()]), def('claude'));
    expect(helperBackend(c2, agyOf(read([agyRow()]), def('claude')))).toBe('claude_code');
  });
});


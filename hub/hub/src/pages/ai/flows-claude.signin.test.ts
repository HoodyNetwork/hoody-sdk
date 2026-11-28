// The Claude Code sign-in step's flows (flows-claude.ts): the command is typed only after the section has drawn the
// terminal and its frame is attached (the reported link was cut because the command ran first); the link is read from
// the terminal's byte output; the code is typed once, then Enter once, and a lost answer is never sent again.
import { describe, expect, it } from 'vitest';
import { GONE, type Api, type TermOwned } from './api';
import { ATTACH_MAX, ATTACH_MS, attachedCount, attachedOf, ENTER_PAUSE_MS, readSignInLink, sendCode, signInCodeOf, typeSetup, waitAttached } from './flows-claude';
import { COMMANDS } from './logic';
import type { Outcome, Settled } from './types';

const ok = (body: unknown = {}): Settled<unknown> => ({ ok: true, body });
const out = (kind: Outcome['kind'], status = 0): Settled<unknown> => ({ ok: false, err: { kind, code: '', status, retryAfter: null, details: {} } });
const lost = () => out('pending');
const refused = () => out('failed', 500);
const stale = (): Settled<unknown> => ({ ok: false, err: GONE });
const OWNED: TermOwned = { n: 8123, inc: 'inc-1' };
const LINK = 'https://claude.com/cai/oauth/authorize?code=true&client_id=11111111-2222-4333-8444-555555555555&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&state=ZyXwVuTsRqPoNmLkJiHgFeDcBa9876543210_-ZyXwV';
const CODE = 'AbCdEfGhIjKlMnOpQrStUvWxYz012345#ZyXwVuTsRqPoNmLkJiHgFeDcBa98';

function term(over: Partial<Record<'termCaps' | 'termCreate' | 'termWait' | 'termWrite' | 'termSessions' | 'termRaw' | 'termDelete', (...a: unknown[]) => Settled<unknown>>> = {}) {
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const call = (name: keyof typeof over, def: (...a: unknown[]) => Settled<unknown>) => (...args: unknown[]) => {
    calls.push({ name, args });
    return Promise.resolve((over[name] ?? def)(...args));
  };
  const api = {
    termCaps: call('termCaps', () => ok()),
    termCreate: call('termCreate', (n) => ok({ status: 'ok', terminal_id: String(n), incarnation: 'inc-1' })),
    termWait: call('termWait', () => ok()),
    termWrite: call('termWrite', () => ok()),
    termSessions: call('termSessions', () => ok([])),
    termRaw: call('termRaw', () => ok(AT_PROMPT)),
    termDelete: call('termDelete', () => ok()),
  } as unknown as Api;
  return { api, calls, names: () => calls.map((c) => c.name), of: (name: string) => calls.filter((c) => c.name === name).map((c) => c.args) };
}
const noSleep = () => Promise.resolve();
// The terminal as Claude leaves it while it waits for the code.
const AT_PROMPT = `ada@atlas:~$ claude auth login\r\nIf the browser didn't open, visit:\r\n${'https://claude.ai/oauth/authorize?z-' + 'a'.repeat(43)}\r\nPaste code here if prompted > `;

describe('typeSetup: the terminal is drawn before its command is typed', () => {
  it('a new terminal: made, waited for, handed to `ready`, and only then the command (Enter included), once', async () => {
    const f = term();
    const order: string[] = [];
    const r = await typeSetup(f.api, 'login', 'ada', null, () => false, null, undefined, async (o) => {
      order.push(`ready:${f.names().join(',')}`);
      expect(o.inc).toBe('inc-1');
      await Promise.resolve();
      order.push('ready-done');
    });
    expect(r.state).toBe('typed');
    expect(order).toEqual(['ready:termCaps,termCreate,termWait', 'ready-done']);
    expect(f.names()).toEqual(['termCaps', 'termCreate', 'termWait', 'termWrite']);
    expect(f.of('termWrite')).toEqual([[r.state === 'typed' ? r.owned : null, COMMANDS.login]]);
  });

  it('a terminal it already has: `ready` still comes first (its frame is drawn again), then the one write', async () => {
    const f = term();
    const seen: string[] = [];
    const r = await typeSetup(f.api, 'login', 'ada', OWNED, () => false, null, undefined, async (o) => { seen.push(`${o.n}:${f.names().length}`); });
    expect(r).toEqual({ state: 'typed', owned: OWNED });
    expect(seen).toEqual(['8123:0']);
    expect(f.names()).toEqual(['termWrite']);
  });

  it('left while the terminal was being drawn: nothing is typed, and a terminal this press made is closed', async () => {
    let gone = false;
    const f = term();
    const r = await typeSetup(f.api, 'login', 'ada', null, () => gone, null, undefined, async () => { gone = true; });
    expect(r).toEqual({ state: 'stale' });
    expect(f.names()).toEqual(['termCaps', 'termCreate', 'termWait', 'termDelete']);
    // A terminal it was handed is not this press's to close.
    gone = false;
    const kept = term();
    expect(await typeSetup(kept.api, 'login', 'ada', OWNED, () => gone, null, undefined, async () => { gone = true; })).toEqual({ state: 'stale' });
    expect(kept.names()).toEqual([]);
  });

  it('without `ready` the calls are as before', async () => {
    const f = term();
    expect((await typeSetup(f.api, 'install', 'ada', null)).state).toBe('typed');
    expect(f.names()).toEqual(['termCaps', 'termCreate', 'termWait', 'termWrite']);
  });
});

describe('attachedOf: one parser for the terminal list\'s row', () => {
  const row = (over: Record<string, unknown> = {}) => ({ id: '8123', terminal_id: '8123', is_active: true, cols: 79, rows: 17, client_count: 1, ...over });
  it('attached: the row counts a client and names the size it gave', () => {
    expect(attachedOf([row()], 8123)).toBe(true);
    expect(attachedOf({ sessions: [row({ terminal_id: 8123 })] }, 8123)).toBe(true);
    expect(attachedOf({ status: 'ok', items: [row({ client_count: 2 })] }, 8123)).toBe(true);
    expect(attachedOf([row({ terminal_id: '1' }), row()], 8123)).toBe(true);
  });
  it.each([
    ['no client yet', row({ client_count: 0 })],
    ['a client that has not sized it', row({ cols: null, rows: null })],
    ['no rows', row({ rows: null })],
    ['a count that is not a number', row({ client_count: '1' })],
    ['a size that is not a whole number', row({ cols: 79.5 })],
    ['a size of 0', row({ cols: 0 })],
    ['no count at all', { terminal_id: '8123', cols: 79, rows: 17 }],
  ])('not attached: %s', (_why, r) => {
    expect(attachedOf([r], 8123)).toBe(false);
  });
  it('unknown: not listed, or a list that cannot be read', () => {
    expect(attachedOf([row({ terminal_id: '8124', id: '8124' })], 8123)).toBeNull();
    expect(attachedOf([], 8123)).toBeNull();
    for (const body of [null, 'x', 7, {}, { status: 'error', sessions: [row()] }, { sessions: 'x' }]) expect(attachedOf(body, 8123)).toBeNull();
    // A row that names no terminal is not this one's.
    expect(attachedOf([{ cols: 79, rows: 17, client_count: 1 }], 8123)).toBeNull();
  });
});

describe('a terminal that already had a screen: the new frame is one more', () => {
  const rows = (n: number) => ok([{ terminal_id: '8123', cols: 160, rows: 45, client_count: n }]);
  it('attachedCount reads the screens attached now; 0 when not listed or not read', async () => {
    expect(await attachedCount(term({ termSessions: () => rows(2) }).api, 8123)).toBe(2);
    expect(await attachedCount(term({ termSessions: () => rows(0) }).api, 8123)).toBe(0);
    expect(await attachedCount(term({ termSessions: () => ok([]) }).api, 8123)).toBe(0);
    expect(await attachedCount(term({ termSessions: refused }).api, 8123)).toBe(0);
    expect(await attachedCount(term({ termSessions: () => ok([{ terminal_id: '8123', client_count: 'many' }]) }).api, 8123)).toBe(0);
  });
  it('the screen that was already there is not the frame: the wait goes on until one more attaches', async () => {
    expect(attachedOf([{ terminal_id: '8123', cols: 160, rows: 45, client_count: 1 }], 8123, 1)).toBe(false);
    expect(attachedOf([{ terminal_id: '8123', cols: 79, rows: 17, client_count: 2 }], 8123, 1)).toBe(true);
    let n = 0;
    const f = term({ termSessions: () => { n += 1; return rows(n < 4 ? 1 : 2); } });
    expect(await waitAttached(f.api, 8123, noSleep, () => false, 1)).toBe(true);
    expect(f.names()).toHaveLength(4);
    // The screen that was there leaves (the frame of the step before, closing), then the new frame attaches: one
    // fewer and then one more is the frame, at once.
    const seq = [1, 1, 0, 1];
    let k = 0;
    const closing = term({ termSessions: () => rows(seq[Math.min(k++, seq.length - 1)]!) });
    expect(await waitAttached(closing.api, 8123, noSleep, () => false, 1)).toBe(true);
    expect(closing.names()).toHaveLength(4);
    const two = [2, 1, 2];
    k = 0;
    const tab = term({ termSessions: () => rows(two[Math.min(k++, two.length - 1)]!) });
    expect(await waitAttached(tab.api, 8123, noSleep, () => false, 2)).toBe(true);
    expect(tab.names()).toHaveLength(3);
    // It never comes: bounded as ever.
    const never = term({ termSessions: () => rows(1) });
    expect(await waitAttached(never.api, 8123, noSleep, () => false, 1)).toBe(false);
    expect(never.names()).toHaveLength(ATTACH_MAX);
  });
});

describe('waitAttached: reads only, bounded', () => {
  const attached = () => ok([{ terminal_id: '8123', cols: 79, rows: 17, client_count: 1 }]);
  it('attached at the first read: no wait', async () => {
    const f = term({ termSessions: attached });
    const naps: number[] = [];
    expect(await waitAttached(f.api, 8123, (ms) => { naps.push(ms); return Promise.resolve(); })).toBe(true);
    expect(f.names()).toEqual(['termSessions']);
    expect(naps).toEqual([]);
  });
  it('attached later: one read every ATTACH_MS until then; a lost or refused read is only "not yet"', async () => {
    let n = 0;
    const f = term({ termSessions: () => { n += 1; return n === 1 ? ok([{ terminal_id: '8123', cols: null, rows: null, client_count: 0 }]) : n === 2 ? lost() : n === 3 ? refused() : attached(); } });
    const naps: number[] = [];
    expect(await waitAttached(f.api, 8123, (ms) => { naps.push(ms); return Promise.resolve(); })).toBe(true);
    expect(f.names()).toEqual(['termSessions', 'termSessions', 'termSessions', 'termSessions']);
    expect(naps).toEqual([ATTACH_MS, ATTACH_MS, ATTACH_MS]);
  });
  it('never attached: gives up after ATTACH_MAX reads (the caller types anyway)', async () => {
    const f = term();
    expect(await waitAttached(f.api, 8123, noSleep)).toBe(false);
    expect(f.names()).toHaveLength(ATTACH_MAX);
    expect(new Set(f.names())).toEqual(new Set(['termSessions']));
  });
  it('a stale answer, or the person leaving, ends it at once', async () => {
    const s = term({ termSessions: stale });
    expect(await waitAttached(s.api, 8123, noSleep)).toBe(false);
    expect(s.names()).toEqual(['termSessions']);
    let gone = false;
    const l = term({ termSessions: () => { gone = true; return ok([]); } });
    expect(await waitAttached(l.api, 8123, noSleep, () => gone)).toBe(false);
    expect(l.names()).toEqual(['termSessions']);
  });
});

describe('readSignInLink: one read of the terminal\'s output', () => {
  it('the link Claude printed, from the output; nothing else is called', async () => {
    const f = term({ termRaw: () => ok(`$ claude auth login\r\nIf the browser didn't open, visit: \u001b[34m${LINK}\u001b[39m\r\nPaste code here if prompted > `) });
    expect(await readSignInLink(f.api, OWNED)).toEqual({ state: 'link', url: LINK });
    expect(f.calls).toEqual([{ name: 'termRaw', args: [OWNED] }]);
  });
  it('no link in the output, another site\'s link: none; an unreadable, refused or lost read: unread', async () => {
    for (const answer of [ok(''), ok('$ claude auth login\r\n'), ok(`visit: ${LINK.replace('claude.com', 'claude.example')}\r\n`)]) {
      expect(await readSignInLink(term({ termRaw: () => answer }).api, OWNED)).toEqual({ state: 'none' });
    }
    for (const answer of [ok({ text: LINK }), ok(null), lost(), refused()]) {
      expect(await readSignInLink(term({ termRaw: () => answer }).api, OWNED)).toEqual({ state: 'unread' });
    }
  });
  it('the command typed again in the same terminal: the earlier run\'s link is not this run\'s', async () => {
    const first = `$ claude auth login\r\nvisit: ${LINK}\r\nPaste code here if prompted > `;
    const NEW = LINK.replace('ZyXwV', 'NewSt');
    expect(await readSignInLink(term({ termRaw: () => ok(`${first}^C\r\n$ claude auth login\r\nOpening browser to sign in…\r\n`) }).api, OWNED)).toEqual({ state: 'none' });
    expect(await readSignInLink(term({ termRaw: () => ok(`${first}^C\r\n$ claude auth login\r\nvisit: ${NEW}\r\nPaste code here if prompted > `) }).api, OWNED)).toEqual({ state: 'link', url: NEW });
  });
  it('a stale answer is stale', async () => {
    expect(await readSignInLink(term({ termRaw: stale }).api, OWNED)).toEqual({ state: 'stale' });
  });
});

describe('signInCodeOf: only a code\'s shape reaches the terminal', () => {
  it('a code, with the spaces around it dropped', () => {
    expect(signInCodeOf(CODE)).toBe(CODE);
    expect(signInCodeOf(`  ${CODE}\n`)).toBe(CODE);
    expect(signInCodeOf('AbCdEfGhIjKlMnOpQrStUvWxYz')).toBe('AbCdEfGhIjKlMnOpQrStUvWxYz');
  });
  it.each([
    ['sk', '-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_AbCdEf'].join(''),
    ['sk', '-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'].join(''),
    'SK-ANT-API03-AbCdEfGhIjKlMnOpQrStUvWxYz',
    ['sk', '_live_AbCdEfGhIjKlMnOpQrStUvWxYz0123'].join(''),
    ['gh', 'p_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'].join(''),
    'github_pat_AbCdEfGhIjKlMnOpQrStUvWxYz',
    ['xo', 'xb-123456789012-AbCdEfGhIjKlMnOp'].join(''),
    ['AK', 'IAIOSFODNN7EXAMPLEKEY'].join(''),
    'hf_AbCdEfGhIjKlMnOpQrStUvWxYz012345',
  ])('a key pasted by mistake is never a code: %s', (key) => {
    expect(signInCodeOf(key)).toBeNull();
  });
  it.each([
    ['nothing', ''],
    ['too short', 'abc#def'],
    ['a short word', 'reboot'],
    ['a command', 'rm -rf ~/projects/everything'],
    ['a space inside', 'AbCdEfGhIjKlMnOp QrStUvWxYz012345'],
    ['a line break inside', 'AbCdEfGhIjKlMnOp\nQrStUvWxYz012345'],
    ['a carriage return inside', 'AbCdEfGhIjKlMnOp\rQrStUvWxYz012345'],
    ['a semicolon', 'AbCdEfGhIjKlMnOpQrSt;UvWxYz012345'],
    ['a pipe', 'AbCdEfGhIjKlMnOpQrSt|UvWxYz012345'],
    ['a dollar', 'AbCdEfGhIjKlMnOpQrSt$UvWxYz012345'],
    ['a backtick', 'AbCdEfGhIjKlMnOpQrSt`UvWxYz012345'],
    ['a slash (an address, not a code)', 'https://claude.com/cai/oauth/authorize'],
    ['two #', 'AbCdEfGhIjKl#MnOpQrStUvWx#Yz012345'],
    ['a # at the start', '#AbCdEfGhIjKlMnOpQrStUvWxYz012345'],
    ['an escape character', 'AbCdEfGhIjKlMnOpQrSt\u001bUvWxYz012345'],
    ['too long', 'a'.repeat(1025)],
  ])('refuses %s', (_why, text) => {
    expect(signInCodeOf(text)).toBeNull();
  });
});

describe('sendCode: the code once, then Enter once', () => {
  it('writes the code without Enter, pauses, then presses Enter as a key of its own', async () => {
    const f = term();
    const naps: number[] = [];
    expect(await sendCode(f.api, OWNED, CODE, (ms) => { naps.push(ms); return Promise.resolve(); })).toBe('sent');
    expect(f.calls).toEqual([{ name: 'termRaw', args: [OWNED] }, { name: 'termWrite', args: [OWNED, CODE, false] }, { name: 'termWrite', args: [OWNED, '\r', false] }]);
    expect(naps).toEqual([ENTER_PAUSE_MS]);
  });
  it('a code whose answer was lost is never written again, and no Enter follows it', async () => {
    const f = term({ termWrite: lost });
    expect(await sendCode(f.api, OWNED, CODE, noSleep)).toBe('unknown');
    expect(f.names()).toEqual(['termRaw', 'termWrite']);
  });
  it('a refused code: nothing went in, no Enter', async () => {
    const f = term({ termWrite: refused });
    expect(await sendCode(f.api, OWNED, CODE, noSleep)).toBe('failed');
    expect(f.names()).toEqual(['termRaw', 'termWrite']);
  });
  it('the code went in and Enter was lost: unknown, each written once; Enter refused: typed', async () => {
    let n = 0;
    const l = term({ termWrite: () => { n += 1; return n === 1 ? ok() : lost(); } });
    expect(await sendCode(l.api, OWNED, CODE, noSleep)).toBe('unknown');
    expect(l.of('termWrite').map((a) => a[1])).toEqual([CODE, '\r']);
    n = 0;
    const r = term({ termWrite: () => { n += 1; return n === 1 ? ok() : refused(); } });
    expect(await sendCode(r.api, OWNED, CODE, noSleep)).toBe('typed');
    expect(r.of('termWrite')).toHaveLength(2);
  });
  it('left before the send: nothing is written; left after the code: no Enter; a stale answer is stale', async () => {
    const before = term();
    expect(await sendCode(before.api, OWNED, CODE, noSleep, () => true)).toBe('stale');
    expect(before.names()).toEqual([]);
    let gone = false;
    const mid = term({ termWrite: () => { gone = true; return ok(); } });
    expect(await sendCode(mid.api, OWNED, CODE, noSleep, () => gone)).toBe('stale');
    expect(mid.names()).toEqual(['termRaw', 'termWrite']);
    expect(await sendCode(term({ termWrite: stale }).api, OWNED, CODE, noSleep)).toBe('stale');
    const read = term({ termRaw: stale });
    expect(await sendCode(read.api, OWNED, CODE, noSleep)).toBe('stale');
    expect(read.names()).toEqual(['termRaw']);
  });
  it('the terminal is not at Claude\'s prompt for the code, or its output cannot be read: nothing is typed', async () => {
    for (const answer of [ok(''), ok('ada@atlas:~$ '), ok(`${AT_PROMPT}\r\nLogin successful.\r\nada@atlas:~$ `), ok('ada@atlas:~$ claude auth login\r\nOpening browser to sign in…\r\n'), ok(null), lost(), refused()]) {
      const f = term({ termRaw: () => answer });
      expect(await sendCode(f.api, OWNED, CODE, noSleep)).toBe('noPrompt');
      expect(f.names()).toEqual(['termRaw']);
    }
  });
});

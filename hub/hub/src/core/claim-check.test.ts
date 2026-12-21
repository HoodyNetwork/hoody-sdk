// claim-check.test.ts: the free-server check's client (start, poll, no phone): the answers it reads field by field, the
// line each answer leads to, and that the check's link, token and secrets never reach what a page sees.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A start answer is read field by field; a malformed field or a link for another token is no check | 'checkOf …' |
// | 2 | A poll answer: 200 with a claim state moved on, 202 pending (phone asked or not); anything else unknown | 'pollOf …' |
// | 3 | Start: the check opens in a new tab, the page sees the code only, the poll follows | 'a start opens …' |
// | 4 | Start refusals: off, unavailable (both codes), limited with its time, state moved on (read again), lost answer | 'a start refused …' |
// | 5 | Poll: moved on ends the run and reads the setup state again; phone asked; failed and expired end (phone kept) | 'the poll …' |
// | 6 | No phone: sent once; done reads the setup state again; refused shows its line | 'no phone …' |
// | 7 | An account change forgets the run; a token session sends nothing | 'one run per account …' |
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { bump } from './ctx';
import { checkOf, claimCheckView, openClaimCheck, pollOf, reportNoPhone, resetClaimCheck, startClaimCheck } from './claim-check';
import { queryClient } from './query';
import { boot, calls, onFetch, type Call, type Reply } from './test/env';

const TOKEN = 'tokTOKENtokenAAAA', BROWSER = 'brwBROWSERsecretB', CALLER = 'calCALLERsecretCC';
const started = (o: Record<string, unknown> = {}) => ({ status: 200, body: { statusCode: 200, message: 'ok', data: { token: TOKEN, secret: CALLER, verification_url: `https://elsewhere.example/auth/challenge#${TOKEN}.${BROWSER}`, match_code: 'K7Q2', expires_in: 900, interval: 2, ...o } } });
const pending = (o: Record<string, unknown> = {}) => ({ status: 202, body: { statusCode: 202, error: 'CLAIM_CHECK_PENDING', data: { state: 'begun', expires_in: 800, interval: 2, ...o } } });
const moved = (state = 'hold') => ({ status: 200, body: { statusCode: 200, message: 'ok', data: { claim_check: { state } } } });
const refused = (status: number, code: string, headers?: Record<string, string>): Reply => ({ status, body: { error: code }, ...(headers ? { headers } : {}) });
const isStart = (c: Call) => c.method === 'POST' && c.url.endsWith('/challenges/claim');
const isPoll = (c: Call) => c.method === 'POST' && c.url.endsWith('/challenges/claim/poll');
const isNoPhone = (c: Call) => c.method === 'POST' && c.url.endsWith('/challenges/claim/no-phone');
let opened: string[] = [];

function serve(o: { start?: Reply | (() => Reply); poll?: Reply | (() => Reply); noPhone?: Reply }): void {
  onFetch((c) => {
    if (isStart(c)) return typeof o.start === 'function' ? o.start() : o.start ?? started();
    if (isPoll(c)) return typeof o.poll === 'function' ? o.poll() : o.poll ?? pending();
    if (isNoPhone(c)) return o.noPhone ?? moved('review');
    return { status: 404, body: {} };
  });
}
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const tickPoll = async (ms = 2100) => { await vi.advanceTimersByTimeAsync(ms); await flush(); };

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  boot();
  opened = [];
  vi.spyOn(window, 'open').mockImplementation(((url: string) => { opened.push(String(url)); return null; }) as typeof window.open);
});
afterEach(() => { resetClaimCheck(); vi.restoreAllMocks(); vi.useRealTimers(); });

describe('checkOf (the start answer)', () => {
  const ok = started().body;
  it('reads a whole answer and rebuilds the link on the given origin from the fragment', () => {
    expect(checkOf(ok, 'https://api.cloud.test')).toEqual({ token: TOKEN, secret: CALLER, url: `https://api.cloud.test/auth/challenge#${TOKEN}.${BROWSER}`, matchCode: 'K7Q2', intervalMs: 2000 });
  });
  it.each([
    ['no data', { statusCode: 200, message: 'ok' }],
    ['a token that is no token', started({ token: 'a b' }).body],
    ['no caller secret', started({ secret: undefined }).body],
    ['a link without a fragment', started({ verification_url: 'https://x/auth/challenge' }).body],
    ['a link for another token (contradiction)', started({ verification_url: `https://x/auth/challenge#otherTOKENxxxxxx.${BROWSER}` }).body],
    ['a match code that is not letters and digits', started({ match_code: '<b>' }).body],
    ['no match code', started({ match_code: undefined }).body],
  ])('%s: no check', (_n, body) => {
    expect(checkOf(body, 'https://api.cloud.test')).toBeNull();
  });
  it('keeps the poll interval within 2-30 s', () => {
    expect(checkOf(started({ interval: 0 }).body, 'https://a.test')?.intervalMs).toBe(2000);
    expect(checkOf(started({ interval: 300 }).body, 'https://a.test')?.intervalMs).toBe(30000);
    expect(checkOf(started({ interval: 'x' }).body, 'https://a.test')?.intervalMs).toBe(5000);
  });
});

describe('pollOf (the poll answer)', () => {
  it.each([
    ['moved on: hold', moved('hold').body, { kind: 'moved' }],
    ['moved on: review', moved('review').body, { kind: 'moved' }],
    ['moved on: delivered (the free server is there)', moved('delivered').body, { kind: 'moved' }],
    ['pending, begun', pending().body, { kind: 'pending', phone: false }],
    ['pending, phone asked', pending({ state: 'issued', phone_required: true }).body, { kind: 'pending', phone: true }],
    ['pending with a state it does not know', pending({ state: 'later' }).body, null],
    ['pending with a phone flag that is not a boolean', pending({ phone_required: 'yes' }).body, null],
    ['pending with no data', { error: 'CLAIM_CHECK_PENDING' }, null],
    ['a 200 with a claim state it does not know', moved('somewhere').body, null],
    ['a 200 with no claim object', { statusCode: 200, message: 'ok', data: {} }, null],
    ['another code on a 2xx', { error: 'SOMETHING', data: { claim_check: { state: 'hold' } } }, null],
    ['no body', null, null],
  ])('%s', (_n, body, want) => {
    expect(pollOf(body)).toEqual(want);
  });
});

describe('a start opens the check and the page sees the code only', () => {
  it('opens the link on the API origin, shows the code, and polls with the token and caller secret', async () => {
    serve({});
    await startClaimCheck();
    const v = claimCheckView();
    expect(v).toEqual({ phase: 'running', matchCode: 'K7Q2', phone: false });
    // Nothing a page reads holds the token or a secret.
    expect(JSON.stringify(v)).not.toMatch(new RegExp(`${TOKEN}|${BROWSER}|${CALLER}`));
    expect(opened).toHaveLength(1);
    expect(opened[0]).toBe(`${location.origin}/auth/challenge#${TOKEN}.${BROWSER}`);
    expect(calls.filter(isStart)).toHaveLength(1);
    expect(calls.find(isStart)!.body).toEqual({});
    await tickPoll();
    const poll = calls.filter(isPoll);
    expect(poll).toHaveLength(1);
    expect(poll[0]!.body).toEqual({ token: TOKEN, secret: CALLER });
    // Open the check again: the same link, from a press.
    expect(openClaimCheck()).toBe(true);
    expect(opened).toEqual([opened[0], opened[0]]);
  });
  it('a second press while the start is out sends nothing more', async () => {
    serve({ start: { ...started(), delayMs: 50 } });
    const a = startClaimCheck();
    const b = startClaimCheck();
    await vi.advanceTimersByTimeAsync(60);
    await Promise.all([a, b]);
    expect(calls.filter(isStart)).toHaveLength(1);
  });
  it('an answer that is no check is unavailable, and nothing opens', async () => {
    serve({ start: started({ token: 'x' }) });
    await startClaimCheck();
    expect(claimCheckView().phase).toBe('unavailable');
    expect(opened).toEqual([]);
    expect(openClaimCheck()).toBe(false);
  });
});

describe('a start refused', () => {
  it.each([
    ['switched off', refused(409, 'CLAIM_CHECK_OFF'), { phase: 'off' }],
    ['the check cannot start now', refused(503, 'CLAIM_CHECK_UNAVAILABLE'), { phase: 'unavailable' }],
    ['the settings cannot be read', refused(503, 'CLAIM_SETTINGS_UNAVAILABLE'), { phase: 'unavailable' }],
    ['a limit without its wait', refused(429, 'RATE_LIMITED'), { phase: 'limited' }],
    ['a server fault', refused(500, 'INTERNAL'), { phase: 'unavailable' }],
    ['a lost answer', { status: 0, network: true }, { phase: 'unavailable' }],
  ] as const)('%s', async (_n, r, want) => {
    serve({ start: r as Reply });
    await startClaimCheck();
    expect(claimCheckView()).toEqual(want);
    expect(opened).toEqual([]);
    await tickPoll();
    expect(calls.filter(isPoll)).toHaveLength(0);
  });
  it('a limit says when the wait ends', async () => {
    serve({ start: refused(429, 'RATE_LIMITED', { 'retry-after': '600' }) });
    const before = Date.now();
    await startClaimCheck();
    const v = claimCheckView();
    expect(v.phase).toBe('limited');
    const at = Date.parse(v.retryAt ?? '');
    expect(at).toBeGreaterThanOrEqual(before + 600_000);
    expect(at).toBeLessThan(before + 602_000);
  });
  it.each([[403, 'FREE_TIER_NOT_ELIGIBLE'], [409, 'FREE_SERVER_REPLACEMENT_PENDING'], [503, 'FREE_TIER_STATUS_UNAVAILABLE']] as const)(
    'discards the browser link before refreshing on %i %s', async (status, code) => {
      const read = vi.spyOn(queryClient, 'invalidateQueries');
      serve({ noPhone: refused(status, code) });
      await startClaimCheck();
      await reportNoPhone();
      expect(openClaimCheck()).toBe(false);
      expect(claimCheckView()).toEqual({ phase: 'idle' });
      expect(read).toHaveBeenCalledTimes(1);
      await tickPoll();
      expect(calls.filter(isStart)).toHaveLength(1);
    },
  );
  it('a claim that moved on (CLAIM_CHECK_STATE) reads the setup state again and shows no line', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    serve({ start: refused(409, 'CLAIM_CHECK_STATE') });
    await startClaimCheck();
    expect(claimCheckView()).toEqual({ phase: 'idle' });
    expect(spy).toHaveBeenCalledTimes(1);
  });
});

describe('the poll', () => {
  it('a claim that moved on ends the run and reads the setup state again', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    let n = 0;
    serve({ poll: () => (++n < 2 ? pending() : moved('hold')) });
    await startClaimCheck();
    await tickPoll();
    expect(claimCheckView().phase).toBe('running');
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'idle' });
    expect(spy).toHaveBeenCalled();
    await tickPoll(10_000);
    expect(calls.filter(isPoll)).toHaveLength(2);
    expect(openClaimCheck()).toBe(false);
  });
  it('the phone step asked shows at once, with the code', async () => {
    serve({ poll: pending({ state: 'issued', phone_required: true }) });
    await startClaimCheck();
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'running', matchCode: 'K7Q2', phone: true });
  });
  it('a try that did not go through shows its line and ends the run (the failed check is not read again)', async () => {
    let n = 0;
    serve({ poll: () => { n += 1; return refused(409, 'CLAIM_CHECK_FAILED'); } });
    await startClaimCheck();
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'failed', phone: false });
    await tickPoll(); await tickPoll(); await tickPoll(31_000);
    expect(n).toBe(1);
    expect(claimCheckView().phase).toBe('failed');
  });
  it('a try that did not go through after the phone step was asked keeps the phone step', async () => {
    let n = 0;
    serve({ poll: () => (++n === 1 ? pending({ state: 'issued', phone_required: true }) : refused(409, 'CLAIM_CHECK_FAILED')) });
    await startClaimCheck();
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'running', matchCode: 'K7Q2', phone: true });
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'failed', phone: true });
    await tickPoll(); await tickPoll();
    expect(n).toBe(2);
  });
  it('an expired check ends the run', async () => {
    serve({ poll: refused(410, 'CLAIM_CHECK_EXPIRED') });
    await startClaimCheck();
    await tickPoll();
    expect(claimCheckView().phase).toBe('expired');
    await tickPoll(10_000);
    expect(calls.filter(isPoll)).toHaveLength(1);
  });
  it('a lost or busy poll waits for the next round and shows nothing new', async () => {
    let n = 0;
    serve({ poll: () => (++n === 1 ? { status: 0, network: true } : n === 2 ? refused(503, 'BUSY') : pending()) });
    await startClaimCheck();
    await tickPoll();
    await tickPoll();
    await tickPoll();
    expect(calls.filter(isPoll).length).toBe(3);
    expect(claimCheckView().phase).toBe('running');
  });
  it('stops after 31 minutes from the start and says the check expired', async () => {
    serve({});
    await startClaimCheck();
    await vi.advanceTimersByTimeAsync(31 * 60 * 1000 + 5000);
    await flush();
    expect(claimCheckView().phase).toBe('expired');
  });
  it('a 410 refreshes and drops the link while retaining the phone choice, as on a local timeout', async () => {
    const read = vi.spyOn(queryClient, 'invalidateQueries');
    let n = 0;
    serve({ poll: () => (++n === 1 ? pending({ state: 'issued', phone_required: true }) : refused(410, 'CLAIM_CHECK_EXPIRED')) });
    await startClaimCheck();
    await tickPoll();
    await tickPoll();
    expect(claimCheckView()).toEqual({ phase: 'expired', phone: true });
    expect(read).toHaveBeenCalledTimes(1);
    expect(openClaimCheck()).toBe(false);
    resetClaimCheck();
    serve({ poll: pending({ state: 'issued', phone_required: true }) });
    await startClaimCheck();
    await vi.advanceTimersByTimeAsync(31 * 60 * 1000 + 5000);
    await flush();
    expect(claimCheckView()).toEqual({ phase: 'expired', phone: true });
  });
});

describe('no phone', () => {
  it('is sent once; done reads the setup state again', async () => {
    const spy = vi.spyOn(queryClient, 'invalidateQueries');
    serve({ noPhone: { ...moved('review'), delayMs: 30 } });
    const a = reportNoPhone();
    expect(claimCheckView().noPhoneSending).toBe(true);
    const b = reportNoPhone();
    await vi.advanceTimersByTimeAsync(40);
    await Promise.all([a, b]);
    expect(calls.filter(isNoPhone)).toHaveLength(1);
    expect(claimCheckView()).toEqual({ phase: 'idle' });
    expect(spy).toHaveBeenCalled();
  });
  it('ends a running check (the claim goes to review)', async () => {
    serve({});
    await startClaimCheck();
    await reportNoPhone();
    await tickPoll(10_000);
    expect(calls.filter(isPoll)).toHaveLength(0);
  });
  it('refused: its line', async () => {
    serve({ noPhone: refused(503, 'CLAIM_CHECK_UNAVAILABLE') });
    await reportNoPhone();
    expect(claimCheckView()).toEqual({ phase: 'unavailable' });
  });
});

describe('a realm switch (a bump that keeps account state) never leaves the check stuck', () => {
  it('a running check keeps polling in the new context', async () => {
    serve({});
    await startClaimCheck();
    expect(claimCheckView().phase).toBe('running');
    bump('switch');
    await tickPoll();
    await tickPoll();
    expect(calls.filter(isPoll).length, 'the poll stopped after a realm switch').toBeGreaterThanOrEqual(1);
    expect(claimCheckView().phase).toBe('running');
    expect(openClaimCheck()).toBe(true);
  });
  it('a start out during the switch settles (unavailable), so Try again works', async () => {
    serve({ start: { ...started(), delayMs: 50 } });
    const a = startClaimCheck();
    await flush();
    bump('switch');
    await vi.advanceTimersByTimeAsync(60);
    await a;
    expect(claimCheckView().phase, 'the start stayed busy').not.toBe('starting');
    serve({});
    await startClaimCheck();
    expect(claimCheckView().phase).toBe('running');
  });
});

describe('the no-phone report is one attempt: its sending flag, its unknown answer, its own run', () => {
  it('an answer its realm switch left unread keeps it sending: no second report goes', async () => {
    serve({ noPhone: { ...moved('review'), delayMs: 30 } });
    const a = reportNoPhone();
    await flush();
    bump('switch');
    await vi.advanceTimersByTimeAsync(40);
    await a;
    expect(claimCheckView().noPhoneSending, 'a report whose outcome is unknown stopped showing as sending').toBe(true);
    await reportNoPhone();
    expect(calls.filter(isNoPhone)).toHaveLength(1);
  });
  it('a reset of the check (an unavailable or replacing setup status) keeps a report out sending, and its answer still ends it', async () => {
    serve({ noPhone: { ...moved('review'), delayMs: 30 } });
    const a = reportNoPhone();
    await flush();
    resetClaimCheck();
    expect(claimCheckView().noPhoneSending, 'the reset released the report').toBe(true);
    await reportNoPhone();
    expect(calls.filter(isNoPhone)).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(40);
    await a;
    expect(claimCheckView()).toEqual({ phase: 'idle' });
  });
  it('an account change forgets a report out', async () => {
    serve({ noPhone: { ...moved('review'), delayMs: 30 } });
    void reportNoPhone();
    await flush();
    bump('account');
    expect(claimCheckView().noPhoneSending).toBeFalsy();
  });
  it('a poll answered while the report is out keeps it sending', async () => {
    serve({ poll: pending({ state: 'issued', phone_required: true }), noPhone: { ...moved('review'), delayMs: 10_000 } });
    await startClaimCheck();
    void reportNoPhone();
    await flush();
    await tickPoll();
    expect(claimCheckView()).toMatchObject({ phase: 'running', phone: true });
    expect(claimCheckView().noPhoneSending, 'a poll cleared the sending flag').toBe(true);
  });
  it('its late answer ends only the run it was sent for, never a check started after it', async () => {
    let poll: Reply = pending();
    serve({ poll: () => poll, noPhone: { ...refused(503, 'CLAIM_CHECK_UNAVAILABLE'), delayMs: 10_000 } });
    await startClaimCheck();
    void reportNoPhone();
    await flush();
    poll = refused(409, 'CLAIM_CHECK_FAILED');
    await tickPoll();
    expect(claimCheckView().phase).toBe('failed');
    poll = pending();
    await startClaimCheck();
    expect(claimCheckView().phase).toBe('running');
    await vi.advanceTimersByTimeAsync(10_000);
    await flush();
    expect(claimCheckView().phase, 'the old report\'s answer ended the new check').toBe('running');
    expect(claimCheckView().noPhoneSending).toBeFalsy();
  });
});

describe('only a realm switch or fallback carries a run on', () => {
  it('a lost session (no switch) stops the poll, also once the same session is back', async () => {
    serve({});
    await startClaimCheck();
    const token = localStorage.getItem('access_token');
    expect(token).toBeTruthy();
    localStorage.removeItem('access_token');
    const before = calls.filter(isPoll).length;
    await tickPoll(5_000);
    localStorage.setItem('access_token', token!);
    await tickPoll(10_000);
    expect(calls.filter(isPoll).length - before, 'the poll went on after its session was lost').toBe(0);
  });
  it('a suspension stops the poll', async () => {
    serve({});
    await startClaimCheck();
    bump('suspended');
    const before = calls.filter(isPoll).length;
    await tickPoll(10_000);
    expect(calls.filter(isPoll).length - before, 'the poll went on after a suspension').toBe(0);
  });
});

describe('one run per account', () => {
  it('an account change forgets the run: the next account sees nothing and no poll goes out', async () => {
    serve({});
    await startClaimCheck();
    expect(claimCheckView().phase).toBe('running');
    bump('account');
    expect(claimCheckView()).toEqual({ phase: 'idle' });
    await tickPoll(10_000);
    expect(calls.filter(isPoll)).toHaveLength(0);
    expect(openClaimCheck()).toBe(false);
  });
});

// mail-summary.test.ts: the Email page's counts poller (GET /mail/summary), keyed by account and realm view.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setIdentity } from './ctx';
import { mailSummary, mailSummaryPollerState, onMailSummary, refreshMailSummary } from './mail-summary';
import { switchTo } from './realm';
import { readPage } from './session';
import { bootToken, resetToken } from './token';
import { boot, calls, onFetch, R1, R2, settle, UID } from './test/env';

const key = (part: string, kind = 'summary') => `hub_mail:${UID}:${part}:${kind}`;
const summaryCalls = () => calls.filter((c) => c.url.includes('/mail/summary'));
const answer = (unread: number, extra: Record<string, unknown> = {}) => ({ status: 200, body: { data: { unread_total: unread, mailboxes: [], poll_seconds: 60, ...extra } } });
async function flush(): Promise<void> { for (let i = 0; i < 20; i++) await settle(); }
function visibility(v: 'visible' | 'hidden'): void { Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => v }); }

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
  vi.setSystemTime(Date.parse('2026-12-06T09:00:00Z'));
  visibility('visible');
});
afterEach(() => { vi.useRealTimers(); });

describe('the mail counts poller', () => {
  it('starts with its first listener: one GET on the realm host, the raw data painted and cached under account and realm', async () => {
    boot({ realm: R1 });
    onFetch(() => answer(4));
    const seen: unknown[] = [];
    onMailSummary(() => seen.push(mailSummary().data));
    await flush();
    expect(summaryCalls()).toHaveLength(1);
    expect(summaryCalls()[0]!.url).toContain(R1);
    expect(mailSummary().data).toEqual({ unread_total: 4, mailboxes: [], poll_seconds: 60 });
    expect(mailSummary().error).toBeNull();
    expect(seen.length).toBeGreaterThan(0);
    expect(JSON.parse(localStorage.getItem(key(R1))!)).toMatchObject({ user_id: UID, part: R1, data: { unread_total: 4 } });
    expect(Number(localStorage.getItem(key(R1, 'attempt')))).toBe(Date.now());
  });
  it('nobody listening: no poll', async () => {
    boot({ realm: R1 });
    onFetch(() => answer(1));
    mailSummary();
    await flush();
    expect(summaryCalls()).toHaveLength(0);
  });
  it('the answer sets the period, bounded to 15 s..15 min', async () => {
    boot();
    onFetch(() => answer(1, { poll_seconds: 1 }));
    onMailSummary(() => {});
    await flush();
    expect(mailSummaryPollerState()).toMatchObject({ part: 'base', periodMs: 15_000 });
    vi.advanceTimersByTime(15_000); await flush();
    expect(summaryCalls()).toHaveLength(2);
    onFetch(() => answer(1, { poll_seconds: 86_400 }));
    refreshMailSummary(); await flush();
    expect(mailSummaryPollerState().periodMs).toBe(900_000);
  });
  it('a realm switch clears the painted counts at once and reads the new realm', async () => {
    boot({ realm: R1 });
    onFetch((c) => (c.url.includes('/mail/summary') ? answer(c.url.includes(R2) ? 9 : 2) : { status: 200, body: { data: [] } }));
    onMailSummary(() => {});
    await flush();
    expect((mailSummary().data as { unread_total: number }).unread_total).toBe(2);
    let release!: () => void;
    const held = new Promise<void>((r) => { release = r; });
    onFetch(async (c) => { if (!c.url.includes('/mail/summary')) return { status: 200, body: { data: [] } }; await held; return answer(9); });
    await switchTo(R2);
    await flush();
    expect(mailSummaryPollerState().part).toBe(R2);
    expect(mailSummary().data).toBeNull();
    release();
    await flush();
    expect((mailSummary().data as { unread_total: number }).unread_total).toBe(9);
    expect(summaryCalls().at(-1)!.url).toContain(R2);
    expect(localStorage.getItem(key(R1))).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(key(R2))!)).toMatchObject({ part: R2 });
  });
  it('another tab\'s cached answer for this account and realm paints at once', async () => {
    boot({ realm: R1, storage: { [key(R1)]: JSON.stringify({ user_id: UID, part: R1, data: { unread_total: 7 }, poll_seconds: 60 }), [key(R1, 'attempt')]: String(Date.parse('2026-12-06T09:00:00Z')) } });
    onFetch(() => answer(8));
    onMailSummary(() => {});
    expect(mailSummary().data).toEqual({ unread_total: 7 });
    await flush();
    // the shared clock says another tab polled just now: this one waits for the period
    expect(summaryCalls()).toHaveLength(0);
  });
  it('a refusal of access stops it, clears the painted counts and the cache, and keeps the error; refetch() polls again', async () => {
    boot({ realm: R1 });
    onFetch(() => answer(3));
    onMailSummary(() => {});
    await flush();
    onFetch(() => ({ status: 403, body: { error: 'INSUFFICIENT_PERMISSIONS' } }));
    refreshMailSummary(); await flush();
    expect(mailSummary()).toMatchObject({ data: null, error: { status: 403, code: 'INSUFFICIENT_PERMISSIONS' } });
    expect(mailSummaryPollerState().stopped).toBe(true);
    vi.advanceTimersByTime(120_000); await flush();
    expect(summaryCalls()).toHaveLength(2);
    onFetch(() => answer(5));
    refreshMailSummary(); await flush();
    expect(mailSummary()).toMatchObject({ data: { unread_total: 5 }, error: null });
  });
  it('another tab removing the cached answer (its refusal of access) clears the painted counts here too', async () => {
    boot({ realm: R1 });
    onFetch(() => answer(3));
    onMailSummary(() => {});
    await flush();
    expect(mailSummary().data).toMatchObject({ unread_total: 3 });
    localStorage.removeItem(key(R1));
    window.dispatchEvent(new StorageEvent('storage', { key: key(R1), storageArea: localStorage }));
    expect(mailSummary().data).toBeNull();
  });
  it('a 5xx backs off and keeps the painted counts', async () => {
    boot({ realm: R1 });
    onFetch(() => answer(3));
    onMailSummary(() => {});
    await flush();
    onFetch(() => ({ status: 503, body: { error: 'MAIL_UNAVAILABLE' } }));
    refreshMailSummary(); await flush();
    expect(mailSummary().data).toEqual({ unread_total: 3, mailboxes: [], poll_seconds: 60 });
    expect(mailSummaryPollerState()).toMatchObject({ stopped: false, backoffLevel: 1 });
  });
  it('works in a token session, on its pinned realm', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R2, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
    setIdentity({ id: UID, banned: false });
    onFetch(() => answer(6));
    onMailSummary(() => {});
    await flush();
    expect(summaryCalls()).toHaveLength(1);
    expect(summaryCalls()[0]!.url).toContain(R2);
    expect(mailSummaryPollerState().part).toBe(R2);
    expect(localStorage.getItem(key(R2))).not.toBeNull();
  });
  it('a token without mail.read never paints the counts another session cached, and asks for none', async () => {
    const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: R2, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
    const cached = JSON.stringify({ user_id: UID, part: R2, data: { unread_total: 7 }, poll_seconds: 60 });
    boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec, [key(R2)]: cached } });
    setIdentity({ id: UID, banned: false });
    onFetch((c) => (c.url.includes('/auth/tokens/me')
      ? { status: 200, body: { data: { token: { id: 'tok1', alias: 'reader', realm_ids: [R2], allow_no_realm: false, permissions: { computers: { read: true }, projects: { read: true } } } } } }
      : answer(9)));
    const page = readPage();
    let started = false;
    await bootToken({
      page: page!, realm: R2, end: () => undefined, panel: () => undefined, notice: () => undefined,
      me: async () => ({ id: UID, username: 'owner' }), started: () => { started = true; }, shown: () => UID,
    });
    expect(started).toBe(true);
    onMailSummary(() => {});
    expect(mailSummary().data).toBeNull();
    await flush();
    expect(mailSummary().data).toBeNull();
    expect(summaryCalls()).toHaveLength(0);
    resetToken();
  });
  it('a hidden tab sends nothing', async () => {
    boot({ realm: R1 });
    visibility('hidden');
    onFetch(() => answer(1));
    onMailSummary(() => {});
    await flush();
    expect(summaryCalls()).toHaveLength(0);
  });
});

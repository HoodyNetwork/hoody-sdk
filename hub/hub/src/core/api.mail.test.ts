// The Hoody API legs the Email page needs, over the real shared.js apiCall: an Idempotency-Key on a base/realm create,
// a byte read and a raw-body upload (kit-io.ts downloadApi / uploadApi), a mailbox's and a domain's realm set and a
// mailbox's project on the base host, and a token session pinned to one realm refusing account-wide routes unsent.
import { describe, expect, it } from 'vitest';
import { api, setOtpPrompt, type HubError } from './api';
import { setIdentity } from './ctx';
import { newKey } from './kit';
import { downloadApi, uploadApi } from './kit-io';
import { defineMutation } from './query';
import { defineRoute } from './routes';
import { shared } from './session';
import { boot, calls, hostOf, onFetch, R1, settle, UID } from './test/env';

const outcome = (p: Promise<unknown>) => p.then(() => 'done', (e: HubError) => e);

const create = defineRoute({ method: 'POST', path: '/mail/addresses', scope: 'realm', idem: 'Idempotency-Key', body: ['kind'] });
const createBase = defineRoute({ method: 'POST', path: '/mail/domains', scope: 'base', baseOnly: true, idem: true, body: ['name', 'otp_code'] });
const plainWrite = defineRoute({ method: 'POST', path: '/mail/mailboxes/:id/restore', scope: 'realm', body: [] });
const raw = defineRoute({ method: 'GET', path: '/mail/mailboxes/:id/messages/:mid/raw', scope: 'realm', bytes: true, maxBytes: 16 });
const upload = defineRoute<{ data: { upload_id: string } }>({ method: 'POST', path: '/mail/mailboxes/:id/attachments', scope: 'realm', query: ['filename'], rawBody: true, maxBytes: 8 });
const mailboxSet = defineRoute({ method: 'PATCH', path: '/mail/mailboxes/:id', scope: 'realm', body: ['display_name', 'realm_ids', 'project_id'] });
const domainSet = defineRoute({ method: 'PATCH', path: '/mail/domains/:id', scope: 'base', baseOnly: true, body: ['realm_ids', 'catch_all_enabled'] });
const hooks = defineRoute({ method: 'GET', path: '/mail/hooks', scope: 'base', baseOnly: true });
const summary = defineRoute({ method: 'GET', path: '/mail/usage', scope: 'realm' });
const myIp = defineRoute({ method: 'GET', path: '/ip', scope: 'base', baseOnly: true });

function tokenBoot(pin: string): void {
  const rec = JSON.stringify({ v: 1, token: 'hdy_' + 'a'.repeat(24) + '_' + 'b'.repeat(48), realm: pin, sid: 'tsid000000000001', at: 1, owner: { id: UID, username: 'owner' } });
  boot({ signedIn: false, identity: false, storage: { hub_token_session_v1: rec } });
  setIdentity({ id: UID, banned: false });
}

describe('defineRoute: what a Hoody API route may declare', () => {
  it('idem on a Hoody API change: Idempotency-Key only, never on a read', () => {
    expect(create.idem).toBe('Idempotency-Key');
    expect(createBase.idem).toBe('Idempotency-Key');
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'base', idem: 'X-Idempotency-Key', body: [] })).toThrow(/ROUTE_INVALID: idem/);
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'realm', idem: true })).toThrow(/ROUTE_INVALID/);
  });
  it('maxBytes and timeoutMs only on a bytes or rawBody route; each leg its own shape', () => {
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'realm', maxBytes: 10 })).toThrow(/maxBytes on a Hoody API route/);
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'realm', timeoutMs: 10 })).toThrow(/timeoutMs on a Hoody API route/);
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'realm', bytes: true })).toThrow(/ROUTE_INVALID: bytes/); // no bound
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'realm', bytes: true, maxBytes: 1, body: [] })).toThrow(/ROUTE_INVALID: bytes/);
    expect(() => defineRoute({ method: 'GET', path: '/x', scope: 'realm', rawBody: true, maxBytes: 1 })).toThrow(/ROUTE_INVALID: rawBody/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'realm', rawBody: true, maxBytes: 1, body: ['a'] })).toThrow(/ROUTE_INVALID: rawBody/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'realm', rawBody: true })).toThrow(/ROUTE_INVALID: rawBody/);
    expect(() => defineRoute({ method: 'POST', path: '/x', scope: 'kit', kit: 'files', index: 0, rawBody: true, maxBytes: 1 })).toThrow(/ROUTE_INVALID: rawBody/);
    expect(raw.maxBytes).toBe(16);
    expect(upload.rawBody).toBe(true);
  });
  it('api() never sends a bytes or rawBody route', async () => {
    boot({ realm: R1 });
    expect(await outcome(api(raw, { params: { id: 'm1', mid: 'x1' } }))).toMatchObject({ code: 'ROUTE_NOT_ALLOWED', notSent: true });
    expect(await outcome(api(upload, { params: { id: 'm1' } }))).toMatchObject({ code: 'ROUTE_NOT_ALLOWED', notSent: true });
    expect(calls).toHaveLength(0);
  });
});

describe('Idempotency-Key on a base/realm create', () => {
  it('the key goes out as Idempotency-Key, the same on the 2FA retry', async () => {
    boot({ realm: R1 });
    const key = newKey();
    let n = 0;
    onFetch(() => (++n === 1 ? { status: 403, body: { error: 'OTP_REQUIRED' } } : { status: 201, body: { data: { id: 'd1' } } }));
    setOtpPrompt({ ask: async () => '123456', cancel: () => {} });
    await api(createBase, { body: { name: 'example.test' }, idem: key });
    setOtpPrompt(null);
    expect(calls.map((c) => c.headers['idempotency-key'])).toEqual([key, key]);
    expect(calls[1]!.body).toEqual({ name: 'example.test', otp_code: '123456' });
    expect(hostOf(calls[0]!.url)).toBe('base');
  });
  it('a realm create carries its key to the realm host', async () => {
    boot({ realm: R1 });
    const key = newKey();
    onFetch(() => ({ status: 201, body: { data: {} } }));
    await api(create, { body: { kind: 'throwaway' }, idem: key });
    expect(calls).toHaveLength(1);
    expect(hostOf(calls[0]!.url)).not.toBe('base');
    expect(calls[0]!.headers['idempotency-key']).toBe(key);
  });
  it('no key, a key of another shape, or a key on a route without idem: refused unsent', async () => {
    boot({ realm: R1 });
    expect(await outcome(api(create, { body: { kind: 'alias' } }))).toMatchObject({ code: 'IDEMPOTENCY_KEY_INVALID', notSent: true });
    expect(await outcome(api(create, { body: { kind: 'alias' }, idem: 'has space' }))).toMatchObject({ code: 'IDEMPOTENCY_KEY_INVALID' });
    expect(await outcome(api(plainWrite, { params: { id: 'm1' }, body: {}, idem: newKey() }))).toMatchObject({ code: 'IDEMPOTENCY_KEY_INVALID' });
    expect(calls).toHaveLength(0);
  });
  it('a route without idem sends no Idempotency-Key', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await api(plainWrite, { params: { id: 'm1' }, body: {} });
    expect(calls[0]!.headers['idempotency-key']).toBeUndefined();
  });
});

describe('a press keeps its key until the change is resolved', () => {
  const addAddress = defineMutation(create, { input: (v: { kind: string }) => ({ body: { kind: v.kind } }), name: 'mail-test.address' });
  it('a lost answer is pending with its key; the held row names it; the replay after Dismiss sends the same key', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 0, network: true }));
    const first = await addAddress.run({ kind: 'throwaway' });
    expect(first.outcome).toBe('pending');
    expect(first.idem).toMatch(/^hub-/);
    const rows = addAddress.heldAny();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.key).toBe(first.idem);
    expect(calls[0]!.headers['idempotency-key']).toBe(first.idem);
    // Check again (REQ-1 by key) found nothing: the person's Dismiss keeps the key, so Create again replays it.
    expect(await addAddress.dismiss({ kind: 'throwaway' }, first.hold!)).toBe(true);
    onFetch(() => ({ status: 201, body: { data: { id: 'a1' } } }));
    const again = await addAddress.run({ kind: 'throwaway' });
    await settle();
    expect(again.outcome).toBe('done');
    expect(again.idem).toBe(first.idem);
    expect(calls.at(-1)!.headers['idempotency-key']).toBe(first.idem);
    // Done: the next press is a new change with a new key.
    const next = await addAddress.run({ kind: 'throwaway' });
    expect(next.idem).not.toBe(first.idem);
  });
});

describe('the framed lock covers the mail routes that reveal a secret or send mail out', () => {
  it('lists hook create/edit/rotate, the mailbox settings, the render link and forwarding writes; not the plain reads', () => {
    boot();
    const s = shared();
    for (const [m, p] of [['POST', '/mail/hooks'], ['PATCH', '/mail/hooks/h1'], ['POST', '/mail/hooks/h1/rotate-secret'], ['PATCH', '/mail/mailboxes/m1'],
      ['POST', '/mail/mailboxes/m1/messages/x1/view'], ['POST', '/mail/forwarding/destinations'], ['POST', '/mail/forwarding/destinations/d1/resend-confirmation'],
      ['POST', '/mail/forwarding/destinations/d1/resume'], ['POST', '/mail/forwarding/rules'], ['PATCH', '/mail/forwarding/rules/r1']] as const) {
      expect(s.framedSensitiveRoute(m, p), m + ' ' + p).toBeTruthy();
    }
    for (const [m, p] of [['GET', '/mail/hooks'], ['GET', '/mail/mailboxes/m1'], ['DELETE', '/mail/hooks/h1'], ['GET', '/mail/forwarding/rules']] as const) {
      expect(s.framedSensitiveRoute(m, p), m + ' ' + p).toBeFalsy();
    }
  });
});

describe('downloadApi', () => {
  it('resolves the bytes, media type and server name; a 2xx over the bound is TOO_LARGE', async () => {
    boot({ realm: R1 });
    const bytes = new TextEncoder().encode('From: a@b\r\n\r\nhi');
    onFetch(() => ({ status: 200, bytes, headers: { 'content-type': 'message/rfc822; charset=utf-8', 'content-disposition': 'attachment; filename="hello.eml"' } }));
    const f = await downloadApi(raw, { params: { id: 'm1', mid: 'x1' } });
    expect([...f.bytes]).toEqual([...bytes]);
    expect(f.type).toBe('message/rfc822');
    expect(f.name).toBe('hello.eml');
    expect(typeof f.save).toBe('function');
    expect(hostOf(calls[0]!.url)).not.toBe('base');
    onFetch(() => ({ status: 200, bytes: new Uint8Array(17) }));
    expect(await outcome(downloadApi(raw, { params: { id: 'm1', mid: 'x1' } }))).toMatchObject({ code: 'TOO_LARGE' });
    // a smaller bound of the caller's own
    onFetch(() => ({ status: 200, bytes: new Uint8Array(5) }));
    expect(await outcome(downloadApi(raw, { params: { id: 'm1', mid: 'x1' }, maxBytes: 4 }))).toMatchObject({ code: 'TOO_LARGE' });
  });
  it('an error answer is the API envelope; a route that is not a bytes route is refused unsent', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 404, body: { error: 'NOT_FOUND' } }));
    expect(await outcome(downloadApi(raw, { params: { id: 'm1', mid: 'x1' } }))).toMatchObject({ status: 404, code: 'NOT_FOUND' });
    const n = calls.length;
    expect(await outcome(downloadApi(summary, {}))).toMatchObject({ code: 'ROUTE_NOT_ALLOWED' });
    expect(calls).toHaveLength(n);
  });
  it('a framed page may read the bytes (a GET that is not on the sensitive list)', async () => {
    boot({ realm: R1, framed: true });
    onFetch(() => ({ status: 200, bytes: new Uint8Array(3) }));
    expect((await downloadApi(raw, { params: { id: 'm1', mid: 'x1' } })).bytes.length).toBe(3);
  });
});

describe('uploadApi', () => {
  it('sends the bytes as application/octet-stream and resolves the JSON answer', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 201, body: { data: { upload_id: 'u1' } } }));
    const r = await uploadApi(upload, { params: { id: 'm1' }, query: { filename: 'a.txt' }, body: new Uint8Array([1, 2, 3]) });
    expect(r).toEqual({ data: { upload_id: 'u1' } });
    expect(calls).toHaveLength(1);
    expect(calls[0]!.method).toBe('POST');
    expect(calls[0]!.url).toMatch(/\/mail\/mailboxes\/m1\/attachments\?filename=a\.txt$/);
    expect(calls[0]!.headers['content-type']).toBe('application/octet-stream');
    expect(calls[0]!.raw).toBeInstanceOf(Uint8Array);
  });
  it('over the bound, or not bytes: refused unsent; a lost answer is pending', async () => {
    boot({ realm: R1 });
    expect(await outcome(uploadApi(upload, { params: { id: 'm1' }, body: new Uint8Array(9) }))).toMatchObject({ code: 'TOO_LARGE', notSent: true });
    expect(await outcome(uploadApi(upload, { params: { id: 'm1' }, body: 'text' as never }))).toMatchObject({ code: 'BODY_INVALID' });
    expect(calls).toHaveLength(0);
    onFetch(() => ({ status: 0, network: true }));
    expect(await outcome(uploadApi(upload, { params: { id: 'm1' }, body: new Uint8Array(2) }))).toMatchObject({ kind: 'pending' });
  });
  it('a framed page sends no upload', async () => {
    boot({ realm: R1, framed: true });
    expect(await outcome(uploadApi(upload, { params: { id: 'm1' }, body: new Uint8Array(2) }))).toMatchObject({ code: 'FRAMED_ACTION_REFUSED' });
    expect(calls).toHaveLength(0);
  });
});

describe('a mailbox or domain realm set, a mailbox project', () => {
  it('goes to the base host whatever the scope; an empty set is valid for mail', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await api(mailboxSet, { params: { id: 'm1' }, body: { realm_ids: [] } });
    await api(mailboxSet, { params: { id: 'm1' }, body: { realm_ids: [R1] } });
    await api(mailboxSet, { params: { id: 'm1' }, body: { project_id: null } });
    await api(domainSet, { params: { id: 'd1' }, body: { realm_ids: [] } });
    expect(calls.map((c) => hostOf(c.url))).toEqual(['base', 'base', 'base', 'base']);
  });
  it('other settings follow the realm; a malformed set is refused unsent', async () => {
    boot({ realm: R1 });
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await api(mailboxSet, { params: { id: 'm1' }, body: { display_name: 'Maya' } });
    expect(hostOf(calls[0]!.url)).not.toBe('base');
    expect(await outcome(api(mailboxSet, { params: { id: 'm1' }, body: { realm_ids: ['nope'] } }))).toMatchObject({ code: 'MEMBERSHIP_SET_INVALID', notSent: true });
    expect(calls).toHaveLength(1);
  });
  it('a token session never moves a realm set; pinned to a realm, never a project either', async () => {
    tokenBoot(R1);
    onFetch(() => ({ status: 200, body: { data: {} } }));
    expect(await outcome(api(mailboxSet, { params: { id: 'm1' }, body: { realm_ids: [R1] } }))).toMatchObject({ code: 'TOKEN_SESSION_REFUSED', notSent: true });
    expect(await outcome(api(domainSet, { params: { id: 'd1' }, body: { realm_ids: [] } }))).toMatchObject({ code: 'TOKEN_SESSION_REFUSED' });
    expect(await outcome(api(mailboxSet, { params: { id: 'm1' }, body: { project_id: 'p1' } }))).toMatchObject({ code: 'TOKEN_SESSION_REFUSED' });
    expect(calls).toHaveLength(0);
    await api(mailboxSet, { params: { id: 'm1' }, body: { display_name: 'Maya' } });
    expect(hostOf(calls[0]!.url)).not.toBe('base');
  });
  it('a token session on all realms sends a project change to the base host', async () => {
    tokenBoot('all');
    onFetch(() => ({ status: 200, body: { data: {} } }));
    await api(mailboxSet, { params: { id: 'm1' }, body: { project_id: 'p1' } });
    expect(calls.map((c) => hostOf(c.url))).toEqual(['base']);
  });
});

describe('a token session pinned to a realm refuses a base-only route unsent', () => {
  it('account-wide mail routes are refused; mailbox routes go to the pinned host', async () => {
    tokenBoot(R1);
    onFetch(() => ({ status: 200, body: { data: {} } }));
    expect(await outcome(api(hooks))).toMatchObject({ code: 'TOKEN_SESSION_REFUSED', notSent: true });
    expect(await outcome(api(createBase, { body: { name: 'x.test' }, idem: newKey() }))).toMatchObject({ code: 'TOKEN_SESSION_REFUSED' });
    expect(calls).toHaveLength(0);
    await api(summary);
    expect(hostOf(calls[0]!.url)).not.toBe('base');
  });
  it('a base-only route that needs no leaf (the caller\'s own address) keeps the pinned host', async () => {
    tokenBoot(R1);
    onFetch(() => ({ status: 200, body: { data: { ip: '203.0.113.9' } } }));
    await api(myIp);
    expect(calls).toHaveLength(1);
  });
  it('pinned to all realms, a base-only route goes to the base host', async () => {
    tokenBoot('all');
    onFetch(() => ({ status: 200, body: { data: [] } }));
    await api(hooks);
    expect(calls.map((c) => hostOf(c.url))).toEqual(['base']);
  });
});

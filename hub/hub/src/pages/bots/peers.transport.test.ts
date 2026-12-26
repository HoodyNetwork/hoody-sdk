// Vitest: the Hub's transport for the Bot-to-Bot helper, as the helper's error contract reads it: a refusal keeps its status
// and code; a change whose answer never came is "no answer" (status 0), never a refusal; a call refused unsent is a 4xx
// (403 when this session may not make it); a cancelled two-factor prompt is the code the step needed; and a computer the
// page cannot route to is refused at the lookup, before any request.
import { describe, expect, it } from 'vitest';
import { asHelperError, endOfPairing, hubPeerTransport, PEER_ROUTES } from './peers.data';
import { BotPeerError } from './peers.helper';

const fields = (e: Error) => ({ status: (e as { status?: unknown }).status, code: (e as { code?: unknown }).code });

describe('asHelperError', () => {
  it('a refusal keeps its status and code', () => {
    expect(fields(asHelperError({ kind: 'refused', status: 409, code: 'BOT_PEER_STATE' }))).toEqual({ status: 409, code: 'BOT_PEER_STATE' });
  });
  it('no answer is status 0 unless api() knows it was not applied', () => {
    expect(fields(asHelperError({ kind: 'pending', code: 'x' }))).toEqual({ status: 0, code: 'x' });
    expect(fields(asHelperError({ kind: 'pending', notApplied: true, status: 503, code: 'y' }))).toEqual({ status: 503, code: 'y' });
  });
  it('refused unsent: 403 when the session may not make it, else 400; a cancelled code prompt is OTP_REQUIRED', () => {
    expect(fields(asHelperError({ kind: 'not_sent', code: 'TOKEN_LACKS' }))).toEqual({ status: 403, code: 'TOKEN_LACKS' });
    expect(fields(asHelperError({ kind: 'not_sent', code: 'ROUTE_NOT_DECLARED' }))).toEqual({ status: 400, code: 'ROUTE_NOT_DECLARED' });
    expect(fields(asHelperError({ cancelled: true }))).toEqual({ status: 403, code: 'OTP_REQUIRED' });
  });
  it('an agent whose Hoody login ended no longer knows its owner; the same code from the account means nothing here', () => {
    const e = { kind: 'refused', status: 409, code: 'hoody_auth_expired' };
    for (const method of ['GET', 'PUT', 'POST'] as const) {
      expect(asHelperError(e, 'agent', method)).toMatchObject({ status: 409, code: 'messaging_unavailable', details: { reason: 'owner_unknown' } });
    }
    expect(fields(asHelperError(e, 'api'))).toEqual({ status: 409, code: 'hoody_auth_expired' });
    // A change whose answer was lost stays "no answer".
    expect(fields(asHelperError({ ...e, kind: 'pending' }, 'agent', 'PUT'))).toEqual({ status: 0, code: 'hoody_auth_expired' });
    // The contact write rebuilds its refusal from listed codes only: this one must be among them.
    expect((PEER_ROUTES.contactPut as { codes?: readonly string[] }).codes).toContain('hoody_auth_expired');
  });
  it('anything else is no answer', () => {
    expect(fields(asHelperError(new Error('boom')))).toEqual({ status: 0, code: '' });
  });
});

describe('hubPeerTransport', () => {
  it('a computer the page cannot route to is refused at the lookup, as unreachable', () => {
    expect(() => hubPeerTransport().agent('c'.repeat(24))).toThrow(expect.objectContaining({ status: 503, code: 'NO_AGENT_URL' }));
  });
  it('a request the Hub has no route for is refused unsent, as a definite refusal', async () => {
    await expect(hubPeerTransport().api.request({ method: 'GET', path: '/api/v1/somewhere-else' })).rejects.toMatchObject({ status: 400, code: 'ROUTE_NOT_DECLARED' });
  });
});

describe('what the page keeps from a refusal and a half-finished run', () => {
  const field = (e: Error) => (e as { data?: unknown }).data;
  it('a refusal naming a Bot (data.field asker.… / answerer.…, own or nested) keeps only that field for the helper', () => {
    expect(field(asHelperError({ kind: 'refused', status: 400, code: 'BOT_FIELD_INVALID', data: { field: 'asker.bot_uid' } }))).toEqual({ field: 'asker.bot_uid' });
    expect(field(asHelperError({ kind: 'refused', status: 400, code: 'BOT_FIELD_INVALID', data: { data: { field: 'answerer.bot_id', secret: 'x' } } }))).toEqual({ field: 'answerer.bot_id' });
    expect(field(asHelperError({ kind: 'refused', status: 400, code: 'BOT_FIELD_INVALID', data: { field: 'otp_code' } }))).toBeUndefined();
    expect(field(asHelperError({ kind: 'refused', status: 400, code: 'BOT_FIELD_INVALID', data: { field: 'asker.' + 'x'.repeat(40) } }))).toBeUndefined();
    expect(field(asHelperError({ kind: 'refused', status: 400, code: 'BOT_FIELD_INVALID' }))).toBeUndefined();
  });
  it('create refuses BOT_LABEL_GENERATION_FAILED unapplied (no Bot URL name could be made: nothing was created)', () => {
    expect((PEER_ROUTES.create as { refuses?: readonly string[] }).refuses).toContain('BOT_LABEL_GENERATION_FAILED');
  });
  it('a run stopped because Hoody holds the key is half-finished, never "waiting for the servers"', () => {
    const pair = { id: 'bp_' + 'a'.repeat(24) } as never;
    const half = (error: BotPeerError) => endOfPairing({ outcome: 'half_finished', step: 'wait_hosts', stepNumber: 7, error, pair, next: ['wait', 'finish', 'remove'] });
    expect(half(new BotPeerError('REQUEST_FAILED', 'held', { where: 'api', reason: 'key_held' }))).toMatchObject({ end: 'half', step: 'wait_hosts', failure: { code: 'REQUEST_FAILED', reason: 'key_held' } });
    // The hosts still taking it, with the key switched on: the "almost ready" wait, as before.
    expect(half(new BotPeerError('REQUEST_FAILED', 'slow', { where: 'api' }))).toMatchObject({ end: 'waiting' });
  });
});

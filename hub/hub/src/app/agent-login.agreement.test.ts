// One agent status, one answer: core's agentLoginOf (pages, the sign-in hold) and Ask's readiness (the dock) classify
// the same parsed status alike. Ask's extra states (unsupported, the replace offer) need the version read; given a
// version Ask supports, each of its states maps to exactly one of core's.
import { describe, expect, it } from 'vitest';
import { readiness } from '../ask/logic';
import { agentLoginOf } from '../core/agent-signin';
import { parseAgentStatus } from '@core';

const ACCT = '64f0c0ffee0000000000c0de', OTHER = '64f0c0ffee0000000000beef', REALM = 'a'.repeat(24);
const CAPS = ['turn_idempotency', 'session_state', 'gate_envelope', 'computer_binding'].map((name) => ({ name, supported: true, available: true }));
const VERSION = { api_version: '1.1.0', pinned_realm: null, capabilities: CAPS, session_protocol_version: 3 };
const READY = { connected: true, source: 'login', account_id: ACCT, auth_active: true, owner_fingerprint: 'fp-1', restriction: 'none', realm: { id: '', pinned: false } };
const REJECTED = { last_error: { credential_rejected: true } };
const AS_CORE: Record<string, string> = { ready: 'ready', login: 'login', otherAccount: 'account', identity: 'identity' };

const TABLE: ReadonlyArray<readonly [string, unknown, string]> = [
  ['ready', READY, 'ready'],
  ['realm-limited with a realm id', { ...READY, restriction: 'realms', realm_ids: [REALM] }, 'ready'],
  ['realm-limited without realm ids', { ...READY, restriction: 'realms' }, 'identity'],
  ['realm-limited with no valid realm id', { ...READY, restriction: 'realms', realm_ids: ['x'] }, 'identity'],
  ['signed out', { auth_active: false }, 'login'],
  ['signed out naming this account', { ...READY, auth_active: false }, 'login'],
  ['rejected, this account', { ...READY, ...REJECTED }, 'login'],
  ['rejected, no account id', { ...READY, account_id: undefined, ...REJECTED }, 'identity'],
  ['rejected, null account id', { ...READY, account_id: null, ...REJECTED }, 'identity'],
  ['rejected and signed out, no account id', { auth_active: false, ...REJECTED }, 'login'],
  ['rejected, another account', { ...READY, account_id: OTHER, ...REJECTED }, 'account'],
  ['another account', { ...READY, account_id: OTHER }, 'account'],
  ['no account id', { ...READY, account_id: undefined }, 'identity'],
  ['identity unavailable', { ...READY, identity_unavailable: true }, 'identity'],
  ['no owner fingerprint', { ...READY, owner_fingerprint: '' }, 'identity'],
  ['unknown restriction', { ...READY, restriction: 'later' }, 'identity'],
  ['not a status', 'ok', 'identity'],
  ['an array', [], 'identity'],
  ['an array holding a signed-out status', [{ auth_active: false }], 'identity'],
  ['an empty object', {}, 'identity'],
  ['auth_active a string', { auth_active: 'false' }, 'identity'],
  ['a numeric account id', { ...READY, account_id: 7 }, 'identity'],
  ['a numeric account id, signed out', { auth_active: false, account_id: 7 }, 'identity'],
];

// The statuses neither reader can read: no sign-in is offered on any (unknown, never "signed out").
const UNREADABLE: ReadonlyArray<readonly [string, unknown]> = [
  ['an array', []], ['an empty object', {}], ['auth_active a string', { auth_active: 'false' }], ['null', null],
];

describe('core and Ask read an agent status alike', () => {
  it.each(TABLE)('%s', (_n, status, want) => {
    expect(agentLoginOf(status, ACCT)).toBe(want);
    expect(AS_CORE[readiness(VERSION, status, ACCT).state]).toBe(want);
  });
});

describe('an unreadable status offers no sign-in, in core or in Ask', () => {
  it.each(UNREADABLE)('%s', (_n, status) => {
    expect(agentLoginOf(status, ACCT)).not.toBe('login');
    expect(readiness(VERSION, status, ACCT).state).toBe('identity');
  });
  it('a ready realm-limited login: Ask takes the owner and realms the parser read (invalid ids dropped)', () => {
    const st = { ...READY, restriction: 'realms', realm_ids: [REALM, 'x', 7] };
    expect(parseAgentStatus(st, ACCT)).toEqual({ login: 'ready', owner: 'fp-1', restricted: true, realmIds: [REALM] });
    expect(readiness(VERSION, st, ACCT)).toMatchObject({ state: 'ready', owner: 'fp-1', restricted: true, loginRealms: [REALM] });
  });
});

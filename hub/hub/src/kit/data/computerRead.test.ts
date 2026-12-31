import { describe, expect, it } from 'vitest';
import { groupReads, readReason, type ReadReason } from './computerRead';

const failed = { status: null, code: null, outcome: 'failed' as const, perm: null };

describe('computer read reasons', () => {
  const answers: [number, string | null, ReadReason][] = [
    [403, 'REALM_SCOPE_FORBIDDEN', 'realm'], [403, 'realm_not_allowed', 'realm'], [403, 'realm_blocked', 'realm'],
    [401, null, 'password'], [403, null, 'access'], [403, 'INSUFFICIENT_PERMISSIONS', 'access'],
    [503, 'restriction_unknown', 'signInUnsure'], [409, 'hoody_auth_expired', 'signedOut'], [503, 'daemon_paused', 'paused'],
    [426, null, 'update'], [409, 'needs_update', 'update'], [429, null, 'rate'], [400, 'RATE_LIMITED', 'rate'],
    [408, null, 'timeout'], [504, null, 'timeout'], [502, null, 'service'], [503, null, 'service'],
    [409, 'DAEMON_PROGRAM_NOT_RUNNING', 'service'], [500, 'COMPUTER_HOST_UNAVAILABLE', 'service'],
    [403, 'daemon_paused', 'paused'], [403, 'COMPUTER_ACCESS_SUSPENDED', 'access'],
    [404, null, 'unknown'], [422, 'BAD_ANSWER', 'unknown'], [500, null, 'unknown'],
  ];
  for (const [status, code, reason] of answers) {
    it('classifies ' + status + ' ' + (code ?? 'without a code'), () => {
      expect(readReason({ ...failed, status, code }, 'reachable')).toBe(reason);
    });
  }

  it('an agent that says why it cannot tell which realms its login may use is read by that', () => {
    const at = { ...failed, status: 503, code: 'restriction_unknown' };
    expect(readReason({ ...at, loginCause: 'login_refused' }, 'reachable', 'program')).toBe('signedOut');
    expect(readReason({ ...at, loginCause: 'platform_unavailable' }, 'reachable', 'program')).toBe('hoodyAway');
  });

  it('takes only the code of the address itself for an access rule: a program that refuses for itself is another reason', () => {
    for (const code of ['ACCESS_DENIED', 'ACCESS_DENIED_BY_RULE']) expect(readReason({ ...failed, status: 403, code }, 'reachable', 'program')).toBe('locked');
    for (const code of [null, 'FORBIDDEN', 'forbidden', 'INSUFFICIENT_PERMISSIONS']) expect(readReason({ ...failed, status: 403, code }, 'reachable', 'program')).toBe('refused');
    // Rules that are saved and not in force yet are a moment to wait for, no service that fails.
    expect(readReason({ ...failed, status: 503, code: 'ACCESS_RULES_PENDING' }, 'unreachable', 'program')).toBe('rulesPending');
  });

  it('never says "sign in again" for a refusal by a program on the computer', () => {
    expect(readReason({ ...failed, status: 401 }, 'reachable', 'program')).toBe('password');
    // Only the Hoody API's own 401 is the Hoody sign-in; who refused unknown is never taken for it.
    expect(readReason({ ...failed, status: 401 }, 'reachable', 'hoody')).toBe('signIn');
    expect(readReason({ ...failed, status: 401 }, 'reachable', null)).toBe('password');
    expect(readReason({ ...failed, status: 403 }, 'reachable', 'hoody')).toBe('access');
    // A realm refusal or a paused service keeps its own reason whoever answered.
    expect(readReason({ ...failed, status: 403, code: 'REALM_SCOPE_FORBIDDEN' }, 'reachable', 'program')).toBe('realm');
    expect(readReason({ ...failed, status: 403, code: 'daemon_paused' }, 'reachable', 'program')).toBe('paused');
  });

  it('distinguishes an unsent read from a refusal and keeps checked permission facts', () => {
    const unsent = { ...failed, status: 403, outcome: 'not_sent' as const };
    expect(readReason(unsent, 'unknown')).toBe('unknown');
    expect(readReason({ ...unsent, code: 'NO_AGENT_URL' }, 'unknown')).toBe('address');
    expect(readReason({ ...unsent, code: 'AGENT_REALM_REQUIRED' }, 'unknown')).toBe('chooseRealm');
    expect(readReason({ ...unsent, code: 'TOKEN_LACKS' }, 'unknown')).toBe('permission');
    expect(readReason({ ...failed, status: 403, code: 'INSUFFICIENT_PERMISSIONS', perm: 'resources.bot_urls' }, 'reachable')).toBe('permission');
  });

  it('requires transport evidence for no reply, including a timeout with no status', () => {
    expect(readReason({ ...failed, code: 'TIMEOUT' }, 'unknown')).toBe('unknown');
    expect(readReason({ ...failed, code: 'NETWORK' }, 'unknown')).toBe('unknown');
    expect(readReason({ ...failed, code: 'TIMEOUT' }, 'unreachable')).toBe('timeout');
    expect(readReason({ ...failed, code: 'NETWORK' }, 'unreachable')).toBe('unreachable');
    for (const outcome of ['stale', 'pending', 'cancelled'] as const) {
      expect(readReason({ ...failed, status: 401, outcome }, 'unknown')).toBe('unknown');
    }
  });

  it('groups in first-seen order without dropping duplicate names or their actions', () => {
    const rows = (['starting', 'stopped', 'attention', 'stopped'] as const).map((reason, id) => ({ id, name: 'atlas', reason }));
    const groups = groupReads(rows);
    expect([...groups.keys()]).toEqual(['starting', 'stopped', 'attention']);
    expect(groups.get('stopped')).toEqual([rows[1], rows[3]]);
    expect(groupReads([]).size).toBe(0);
  });
});

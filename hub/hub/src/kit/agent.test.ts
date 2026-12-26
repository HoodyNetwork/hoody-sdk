import { describe, expect, it } from 'vitest';
import { agentLogin, agentSignedOut } from './agent';

const unknown = (cause?: unknown) => ({ status: 503, code: 'restriction_unknown', ...(cause === undefined ? {} : { details: { cause } }) });

describe('agentLogin', () => {
  it('a login that Hoody refused is signed out, by either code', () => {
    expect(agentLogin({ status: 409, code: 'hoody_auth_expired' })).toBe('signedOut');
    expect(agentLogin(unknown('login_refused'))).toBe('signedOut');
  });
  it('an agent that names no cause, or a word nobody knows, leaves it open: never signed out as a fact', () => {
    for (const e of [unknown(), unknown('something_new'), unknown(7), { status: 503, code: 'restriction_unknown', details: null }]) expect(agentLogin(e)).toBe('unsure');
  });
  it('Hoody could not be asked: nothing about the sign-in', () => {
    expect(agentLogin(unknown('platform_unavailable'))).toBe('away');
  });
  it('reads the cause of an answer that core rebuilt without its details', () => {
    expect(agentLogin({ status: 503, code: 'restriction_unknown', loginCause: 'login_refused' })).toBe('signedOut');
    expect(agentLogin({ status: 503, code: 'restriction_unknown', loginCause: 'platform_unavailable' })).toBe('away');
  });
  it('says nothing for any other refusal, whatever its details say', () => {
    for (const e of [{ status: 503 }, { status: 503, code: 'unavailable', details: { cause: 'login_refused' } }, { status: 403, code: 'realm_not_allowed' }, null, 'restriction_unknown', undefined]) {
      expect(agentLogin(e)).toBeNull();
    }
  });
});

describe('agentSignedOut', () => {
  it('a sign-in is what to offer when the login is gone, and when nobody knows', () => {
    expect(agentSignedOut({ status: 409, code: 'hoody_auth_expired' })).toBe(true);
    expect(agentSignedOut(unknown('login_refused'))).toBe(true);
    expect(agentSignedOut(unknown())).toBe(true);
  });
  it('no sign-in for a Hoody that is away, nor for any other refusal', () => {
    for (const e of [unknown('platform_unavailable'), { status: 503 }, { status: 503, code: 'unavailable' }, { status: 403, code: 'realm_not_allowed' }, null, 'restriction_unknown', undefined]) {
      expect(agentSignedOut(e)).toBe(false);
    }
  });
});

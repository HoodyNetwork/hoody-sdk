// @vitest-environment node
// The security history names every event in the page's own words. The API serves the two sign-in events plus its list
// of security events (pinned below); a name the page does not know is shown as its cleaned event word.
import { describe, expect, it } from 'vitest';
import { KNOWN_EVENTS, historyEventKey } from './logic';
import strings from './strings.en.json';

const words = strings as Record<string, string>;
// The API's list, plus login and login_failed.
const PINNED = [
  'login', 'login_failed', 'logout', 'otp_setup_initiated', 'otp_enabled', 'otp_disabled', 'otp_verify_success', 'otp_verify_failed',
  'otp_backup_code_used', 'otp_backup_codes_regenerated', 'token_gate_enabled', 'token_gate_disabled', 'session_refreshed', 'session_revoked',
  'password_reset', 'password_changed', 'auth_token_created', 'auth_token_revoked', 'oauth_linked', 'email_change_requested',
  'email_change_cancelled', 'email_changed', 'email_change_reverted', 'two_factor_undone', 'signup_disowned',
];

describe('security history events', () => {
  it('every pinned event has its own words', () => {
    for (const e of PINNED) {
      const key = historyEventKey(e);
      expect([e, key]).toEqual([e, `h.e.${e}`]);
      expect([e, typeof words[key!]]).toEqual([e, 'string']);
    }
    expect([...KNOWN_EVENTS].sort()).toEqual([...PINNED].sort());
  });

  it('the words name no mechanism: no OAuth, token, OTP or raw event name', () => {
    for (const e of KNOWN_EVENTS) {
      const text = words[`h.e.${e}`]!;
      expect([e, /oauth|token|otp|_/i.test(text)]).toEqual([e, false]);
      expect([e, text.length > 0 && text.length <= 60]).toEqual([e, true]);
    }
  });

  it('an event the page does not know has no key (the row shows its cleaned name)', () => {
    expect(historyEventKey('something_new')).toBeNull();
    expect(historyEventKey('')).toBeNull();
    expect(historyEventKey('toString')).toBeNull();
  });
});

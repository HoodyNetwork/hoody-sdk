// Vitest: the password's length is counted one way everywhere (in characters, as the server's request check counts
// them): the form check, the live checklist and the refusal reading agree on a password whose emoji makes its UTF-16
// length 12 but its character count 11.
import { describe, expect, it } from 'vitest';
import { isWeakPassword, passwordChecks, passwordErrors, weakPasswordRefusal } from './logic';

const ELEVEN = 'Abcdefghi1\u{1F600}'; // 12 UTF-16 units, 11 characters, three classes
const TWELVE = 'Abcdefghij1\u{1F600}'; // 12 characters

describe('password length in characters', () => {
  it('an 11-character password with an emoji is too short in the form and the checklist', () => {
    expect(ELEVEN.length).toBe(12);
    expect(isWeakPassword(ELEVEN)).toBe(true);
    expect(passwordErrors('Old-password-1', ELEVEN, ELEVEN)).toEqual({ password: 'weak' });
    expect(passwordChecks('Old-password-1', ELEVEN, ELEVEN).length).toBe(false);
  });
  it('the refusal reading agrees: a plain 400 for it is not read as the server rule refusing a long-enough one', () => {
    const r = { outcome: 'failed', status: 400 };
    expect(weakPasswordRefusal(r, { current: 'Old-password-1', next: ELEVEN, hasPassword: true })).toBe(false);
    expect(weakPasswordRefusal(r, { current: 'Old-password-1', next: TWELVE, hasPassword: true })).toBe(true);
  });
  it('12 characters with an emoji is long enough everywhere', () => {
    expect(isWeakPassword(TWELVE)).toBe(false);
    expect(passwordErrors('Old-password-1', TWELVE, TWELVE)).toBeNull();
    expect(passwordChecks('Old-password-1', TWELVE, TWELVE).length).toBe(true);
  });
});

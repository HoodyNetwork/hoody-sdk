import { describe, expect, it } from 'vitest';
import { errorInfo, type ErrorInfo } from '@core';
import { ERROR_WORD_KEYS, errorWords } from './errorWords';
import strings from './strings.en.json';

const at = new Date('2026-10-24T14:00:00Z');
const info = (e: Record<string, unknown>): ErrorInfo => errorInfo(e, { page: 'keys', now: at });
const key = (e: Record<string, unknown>, o?: Parameters<typeof errorWords>[1]) => errorWords(info(e), o).key;

describe('a realm mismatch (the API sends no code of its own yet)', () => {
  it('reads as the general 403: core keeps no API message, so the words never read it', () => {
    const realm = 'Project is not in requested realm 0123456789abcdef01234567';
    expect(info({ status: 403, code: 'INSUFFICIENT_PERMISSIONS', message: realm }).message).toBeNull();
    expect(key({ status: 403, code: 'INSUFFICIENT_PERMISSIONS', message: realm })).toBe('err.forbidden');
    expect(key({ status: 403, message: realm })).toBe('err.forbidden');
    expect(ERROR_WORD_KEYS).not.toContain('err.realm' as never);
  });
});

describe('errorWords', () => {
  it('maps the API codes', () => {
    expect(key({ status: 401, code: 'INVALID_TOKEN' })).toBe('err.signedOut');
    expect(key({ status: 404, code: 'NOT_FOUND' })).toBe('err.notFound');
    expect(key({ status: 409, code: 'CONFLICT' })).toBe('err.conflict');
    expect(key({ status: 400, code: 'VALIDATION_ERROR' })).toBe('err.invalid');
    expect(key({ status: 403, code: 'ACCOUNT_BANNED' })).toBe('err.banned');
    expect(key({ status: 500, code: 'INTERNAL_SERVER_ERROR' })).toBe('err.server');
  });
  // host_reinstalled: a start/stop of a computer whose server ended or was reinstalled (409 COMPUTER_EXPIRED)
  // says it can only be deleted, not "it changed in the meantime"; a pending outcome still wins.
  it('an expired computer says it can no longer be used and can be deleted', () => {
    expect(info({ status: 409, code: 'COMPUTER_EXPIRED' }).code).toBe('COMPUTER_EXPIRED');
    expect(key({ status: 409, code: 'COMPUTER_EXPIRED' })).toBe('err.computerExpired');
    expect(strings['err.computerExpired']).toMatch(/reinstalled/);
    expect(strings['err.computerExpired']).toMatch(/delete it/);
    expect(key({ pending: true, status: 409, code: 'COMPUTER_EXPIRED' })).toBe('err.pending');
  });
  // A rename, change or delete refused for a reason the API names: the person reads it, never only "it changed in the
  // meantime" or a bare "This didn't go through". The codes are put in as core keeps them once a route declares them.
  it('a computer or project refused for a reason of its own says which', () => {
    const refused = (code: string, over: Partial<ErrorInfo> = {}) => errorWords({ ...info({ status: 409 }), code, ...over }).key;
    const words = strings as Record<string, string>;
    expect(refused('COMPUTER_FINALIZING')).toBe('err.computerFinalizing');
    expect(refused('COMPUTER_QUARANTINED')).toBe('err.computerQuarantined');
    expect(refused('COMPUTER_OPERATION_IN_PROGRESS')).toBe('err.computerBusy');
    expect(refused('COMPUTER_NAME_IN_USE')).toBe('err.computerNameInUse');
    expect(refused('PROJECT_DELETION_IN_PROGRESS')).toBe('err.projectDeleting');
    expect(refused('COMPUTER_OPERATION_IN_PROGRESS', { outcome: 'pending' })).toBe('err.pending');
    expect(words['err.computerBusy']).toMatch(/still running on this computer.*try again/);
    expect(words['err.computerNameInUse']).toMatch(/already has a computer with that name/);
    expect(words['err.projectDeleting']).toMatch(/already being deleted/);
  });
  // A start on a server whose rental ended (409 RENTAL_ON_HOLD): that the rental is the reason and what starts it again,
  // read from the API's answer itself, so a code missing from the published list fails here too.
  it('a start refused because the rental of the server ended names the rental, in every language', () => {
    const answer = errorInfo({ outcome: 'failed', status: 409, code: 'RENTAL_ON_HOLD' });
    expect(answer.code).toBe('RENTAL_ON_HOLD');
    expect(errorWords(answer).key).toBe('err.rentalOnHold');
    // Any other 409, named or not, keeps the general sentence.
    expect(errorWords(errorInfo({ outcome: 'failed', status: 409, code: 'NOT_A_KNOWN_CODE' })).key).toBe('err.conflict');
    expect(errorWords(errorInfo({ outcome: 'failed', status: 409 })).key).toBe('err.conflict');
    const files = import.meta.glob<Record<string, string>>('./strings.*.json', { eager: true, import: 'default' });
    expect(Object.keys(files)).toHaveLength(12);
    for (const [file, words] of Object.entries(files)) expect(words['err.rentalOnHold'], file).toBeTruthy();
    expect((strings as Record<string, string>)['err.rentalOnHold']).toMatch(/rental has ended.*Once the rental is extended/);
  });

  // A restore refused because the computer gives a shared folder (409 COMPUTER_SHARES_FOLDERS): that nothing was
  // restored, why, and both ways on, never "it changed in the meantime"; a pending outcome still wins. The code is
  // put in here as core keeps it once a route declares it (the snapshots tab's restore does).
  it('a restore refused for a shared folder says nothing was restored, why and what to do', () => {
    const refused = (over: Partial<ErrorInfo> = {}) => errorWords({ ...info({ status: 409 }), code: 'COMPUTER_SHARES_FOLDERS', ...over }).key;
    expect(refused()).toBe('err.computerSharesFolders');
    expect(refused({ outcome: 'pending' })).toBe('err.pending');
    expect(ERROR_WORD_KEYS).toContain('err.computerSharesFolders');
    const words = (strings as Record<string, string>)['err.computerSharesFolders'];
    expect(words).toMatch(/^Nothing was restored: this computer shares a folder/);
    expect(words).toMatch(/Make a new computer from the snapshot\. Or turn off sharing, wait.*take a new snapshot.*then restore the earlier one\.$/);
  });
  // API maintenance (503 API_MAINTENANCE): its own words whether the call was answered or a refresh before it was
  // (not_sent); a plain 503 keeps the server words, and a pending outcome still wins.
  it('the Hoody under maintenance says so, answered or unsent', () => {
    expect(info({ status: 503, code: 'API_MAINTENANCE' }).code).toBe('API_MAINTENANCE');
    expect(key({ status: 503, code: 'API_MAINTENANCE' })).toBe('err.maintenance');
    expect(key({ status: 503, code: 'API_MAINTENANCE', notSent: true })).toBe('err.maintenance');
    expect(key({ status: 503 })).toBe('err.server');
    expect(key({ pending: true, status: 503, code: 'API_MAINTENANCE' })).toBe('err.pending');
    expect(strings['err.maintenance']).toBe('Hoody is under maintenance. Try again later.');
  });
  // The agent's 503 restriction_unknown: with the cause platform_unavailable the computer has no way to Hoody just now; without
  // one (an older agent) nothing more is known than that the call failed, and a pending outcome still wins.
  it('an agent that could not ask Hoody says so, and only then', () => {
    const e = { status: 503, code: 'restriction_unknown' };
    expect(key({ ...e, details: { cause: 'platform_unavailable' } })).toBe('err.hoodyAway');
    expect(key({ ...e, details: { cause: 'login_refused' } })).toBe('err.server');
    expect(key(e)).toBe('err.server');
    expect(key({ status: 503, code: 'SOMETHING_NEW', details: { cause: 'platform_unavailable' } })).toBe('err.server');
    expect(key({ ...e, pending: true, details: { cause: 'platform_unavailable' } })).toBe('err.pending');
    expect(strings['err.hoodyAway']).toBe("This computer can't reach Hoody right now. Try again in a moment.");
  });
  it('says how long to wait when the API said so', () => {
    expect(errorWords(info({ status: 429, code: 'RATE_LIMITED', retryAfter: 12 }))).toEqual({ key: 'err.rateLimitedIn', vars: { seconds: 12 } });
    expect(errorWords(info({ status: 429, code: 'TOO_MANY_REQUESTS', retryAfterMs: 1500 }))).toEqual({ key: 'err.rateLimitedIn', vars: { seconds: 2 } });
    expect(key({ status: 429 })).toBe('err.rateLimited');
  });
  it('reads a gateway answer as "still starting" only on a program URL', () => {
    expect(key({ status: 502, code: 'BAD_GATEWAY' }, { program: true })).toBe('err.starting');
    expect(key({ status: 502, code: 'BAD_GATEWAY' })).toBe('err.server');
    expect(key({ status: 502 }, { program: true })).toBe('err.starting');
  });
  it('falls back to the status class, then no answer, then the generic line', () => {
    expect(key({ status: 404, code: 'SOMETHING_NEW' })).toBe('err.notFound');
    expect(key({ status: 418 })).toBe('err.invalid');
    expect(key({ status: 503 })).toBe('err.server');
    expect(key({ status: 504 })).toBe('err.slow');
    expect(key({ code: 'X' })).toBe('err.noAnswer');
    expect(key({ status: 302 })).toBe('err.generic');
  });
  it('a pending outcome gets the pending words whatever its code or status', () => {
    for (const e of [
      { pending: true, status: 500, code: 'INTERNAL_SERVER_ERROR' },
      { kind: 'pending', status: 403, code: 'INSUFFICIENT_PERMISSIONS' },
      { kind: 'pending' },
      { pending: true, status: 429, code: 'RATE_LIMITED' },
    ]) expect(key(e)).toBe('err.pending');
  });
  it('stale, cancelled and not_sent carry their own words; not_sent names only the Hub\'s own refusals', () => {
    expect(key({ kind: 'stale', stale: true, status: 500 })).toBe('err.stale');
    expect(key({ cancelled: true })).toBe('err.cancelled');
    expect(key({ kind: 'not_sent', notSent: true, code: 'TOKEN_SESSION_REFUSED' })).toBe('err.tokenSession');
    expect(key({ kind: 'not_sent', notSent: true, code: 'FRAMED_ACTION_REFUSED' })).toBe('err.framed');
    expect(key({ kind: 'not_sent', notSent: true, code: 'NOT_FOUND' })).toBe('err.notSent');
  });
  it('the terminal demo\'s refusal of a change says it is the demo, never that something failed', () => {
    // demo-client.ts refuses every change unsent with this code; core keeps it (CORE_CODES).
    const refused = { status: 0, notSent: true, code: 'DEMO_READ_ONLY' };
    expect(info(refused)).toMatchObject({ outcome: 'not_sent', code: 'DEMO_READ_ONLY' });
    expect(key(refused)).toBe('err.demoReadOnly');
    expect(ERROR_WORD_KEYS).toContain('err.demoReadOnly');
    const table = strings as Record<string, string>;
    expect(table['err.demoReadOnly']).toBe('This is the demo: nothing is changed.');
    expect(table['err.demoReadOnly']).not.toMatch(/fail|error|couldn't|could not|refused/i);
    // Answered, the same code is not the Hub's own refusal: it gets no demo words.
    expect(key({ status: 403, code: 'DEMO_READ_ONLY' })).toBe('err.forbidden');
  });
  it('a Hub that cannot keep a record, or is open read-only, says why changes are off and what helps, never "try again"', () => {
    // core/attempts.ts and the terminal's live-policy.ts row 6 refuse every change unsent with these codes.
    for (const [code, word, helps] of [
      ['NOT_DURABLE', 'err.notKept', /open the Hub again/],
      ['TERM_READ_ONLY', 'err.readOnlyHub', /Another Hub is open .* read-only/],
    ] as const) {
      const refused = { status: 0, notSent: true, code };
      expect(info(refused)).toMatchObject({ outcome: 'not_sent', code });
      expect(key(refused)).toBe(word);
      expect(ERROR_WORD_KEYS).toContain(word);
      const words = (strings as Record<string, string>)[word];
      expect(words).toMatch(/^Nothing was sent/);
      expect(words).toMatch(helps);
      expect(words).not.toMatch(/try again/i);
    }
  });
  it('a page override replaces one code, never an outcome\'s words', () => {
    const words = { NOT_FOUND: 'err.conflict' } as const;
    expect(key({ status: 404, code: 'NOT_FOUND' }, { words })).toBe('err.conflict');
    expect(key({ status: 403, code: 'INSUFFICIENT_PERMISSIONS' }, { words })).toBe('err.forbidden');
    expect(key({ pending: true, status: 404, code: 'NOT_FOUND' }, { words })).toBe('err.pending');
  });
  it('every key the map can answer has a sentence, and no pending word says it failed', () => {
    const table = strings as Record<string, string>;
    for (const k of ERROR_WORD_KEYS) expect(table[k], k).toBeTruthy();
    expect(table['err.pending']).not.toMatch(/fail|error|didn't|did not|wasn't|couldn't/i);
    expect(table['err.o.pending']).not.toMatch(/fail|error/i);
  });
});

describe('kit terminal refusals', () => {
  it('keeps the terminal kit codes: both are published fixed codes', () => {
    expect(info({ status: 403, code: 'CWD_PERMISSION_DENIED' }).code).toBe('CWD_PERMISSION_DENIED');
    expect(info({ status: 409, code: 'SHELL_UNSUPPORTED' }).code).toBe('SHELL_UNSUPPORTED');
  });
  it('a folder that cannot be entered says to pick another folder, not the realm permission line', () => {
    expect(key({ status: 403, code: 'CWD_PERMISSION_DENIED' })).toBe('err.folderRefused');
    expect(strings['err.folderRefused']).toMatch(/another folder/);
  });
  it('a shell that cannot run commands says which shells work, not "it changed in the meantime"', () => {
    expect(key({ status: 409, code: 'SHELL_UNSUPPORTED' })).toBe('err.shellUnsupported');
    expect(strings['err.shellUnsupported']).toMatch(/bash or zsh/);
  });
  it('the unknown outcome still wins over both codes', () => {
    expect(key({ pending: true, status: 409, code: 'SHELL_UNSUPPORTED' })).toBe('err.pending');
    expect(key({ kind: 'not_sent', notSent: true, code: 'CWD_PERMISSION_DENIED' })).toBe('err.notSent');
  });
  // Every code x outcome pair: the outcome's words, whatever the code, even when the page gives
  // that code words of its own. The code really reaches the words (info keeps it), so the outcome is what decides.
  // Each outcome as core is told it: a decided outcome, except cancelled, which is the rejection's own flag (core/errors.ts).
  const OUTCOME_WORDS = [
    ['pending', { outcome: 'pending' }, 'err.pending'],
    ['stale', { outcome: 'stale' }, 'err.stale'],
    ['not_sent', { outcome: 'not_sent' }, 'err.notSent'],
    ['cancelled', { cancelled: true }, 'err.cancelled'],
  ] as const;
  const TERMINAL = { CWD_PERMISSION_DENIED: 403, SHELL_UNSUPPORTED: 409 } as const;
  for (const [code, status] of Object.entries(TERMINAL)) {
    for (const [outcome, told, word] of OUTCOME_WORDS) {
      it(`${outcome} beats ${code}`, () => {
        const e = { status, code, ...told };
        expect(info(e).outcome).toBe(outcome);
        expect(info(e).code).toBe(code);
        expect(key(e)).toBe(word);
        expect(key(e, { words: { [code]: 'err.conflict' } })).toBe(word);
        expect(key(e, { program: true })).toBe(word);
      });
    }
  }
  // On a program URL a gateway answer reads "still starting" (the code, or a bare 502 by its status): the outcome beats that too.
  for (const [name, gw] of [['BAD_GATEWAY', { status: 502, code: 'BAD_GATEWAY' }], ['a bare 502', { status: 502 }]] as const) {
    for (const [outcome, told, word] of OUTCOME_WORDS) {
      it(`${outcome} beats ${name} on a program URL`, () => {
        const e = { ...gw, ...told };
        expect(info(e).outcome).toBe(outcome);
        expect(info(e).status).toBe(502);
        expect(key({ ...gw }, { program: true })).toBe('err.starting');
        expect(key(e, { program: true })).toBe(word);
      });
    }
  }
});

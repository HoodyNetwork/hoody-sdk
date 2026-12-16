// customDomainRowsOf: the one parse of an alias's custom-domain HTTPS list. A list that does not read is a read error
// (never "no domains"); a row whose fields do not read, or contradict each other, is that domain's unknown row.
import { describe, expect, it } from 'vitest';
import { aliasRoutes, customDomainRowsOf, type CustomDomainRow } from './index';

const READY = { domain: 'app.example.com', state: 'ok', reason_code: 'https_ready', retry_at: null, not_after: '2027-03-01T00:00:00Z', last_attempt_at: '2026-12-01T09:00:00Z', can_check_again: false };
const LIMIT = { domain: 'shop.example.net', state: 'backoff', reason_code: 'weekly_limit', retry_at: '2026-12-08T10:00:00Z', not_after: null, last_attempt_at: '2026-12-05T08:00:00Z', can_check_again: false };
const CNAME = { domain: 'docs.example.org', state: 'pending', reason_code: 'cname_not_here', retry_at: null, not_after: null, last_attempt_at: null, can_check_again: true };
const unknownOf = (domain: string): CustomDomainRow => ({ domain, state: 'unknown', reason: 'unknown', retryAt: null, notAfter: null, lastAttemptAt: null, canCheckAgain: false });

describe('custom domain HTTPS list', () => {
  it('the routes: a realm GET of the alias\'s list and a realm POST taking only the domain', () => {
    expect(`${aliasRoutes.customDomains.method} ${aliasRoutes.customDomains.path}`).toBe('GET /proxy/aliases/:id/custom-domains');
    expect(`${aliasRoutes.customDomainCheck.method} ${aliasRoutes.customDomainCheck.path}`).toBe('POST /proxy/aliases/:id/custom-domains/check');
    expect(aliasRoutes.customDomains.scope).toBe('realm');
    expect(aliasRoutes.customDomainCheck.scope).toBe('realm');
  });

  it('reads the API\'s rows as typed values, every reason and state of the contract', () => {
    expect(customDomainRowsOf({ data: [READY, LIMIT, CNAME] })).toEqual([
      { domain: 'app.example.com', state: 'ok', reason: 'https_ready', retryAt: null, notAfter: '2027-03-01T00:00:00Z', lastAttemptAt: '2026-12-01T09:00:00Z', canCheckAgain: false },
      { domain: 'shop.example.net', state: 'backoff', reason: 'weekly_limit', retryAt: '2026-12-08T10:00:00Z', notAfter: null, lastAttemptAt: '2026-12-05T08:00:00Z', canCheckAgain: false },
      { domain: 'docs.example.org', state: 'pending', reason: 'cname_not_here', retryAt: null, notAfter: null, lastAttemptAt: null, canCheckAgain: true },
    ]);
    for (const [state, reason] of [['pending', 'setting_up'], ['failed', 'cloudflare_proxy'], ['failed', 'alias_off'], ['failed', 'ca_refused'], ['backoff', 'temporary_problem'], ['unknown', 'unknown']] as const) {
      expect(customDomainRowsOf({ data: [{ ...CNAME, state, reason_code: reason }] })[0], reason).toMatchObject({ state, reason });
    }
    expect(customDomainRowsOf({ data: [] })).toEqual([]);
    // Absent time fields read as none.
    const { retry_at: _r, not_after: _n, last_attempt_at: _l, ...bare } = CNAME;
    expect(customDomainRowsOf({ data: [bare] })[0]).toMatchObject({ retryAt: null, notAfter: null, lastAttemptAt: null });
  });

  it('an answer without the list, a row without a host name, or a domain twice is unreadable (a read error)', () => {
    for (const raw of [null, {}, { data: null }, { data: { rows: [] } }, { data: [null] }, { data: ['app.example.com'] }, { data: [{ ...READY, domain: undefined }] }, { data: [{ ...READY, domain: '' }] }, { data: [{ ...READY, domain: 'a b.example.com' }] }, { data: [{ ...READY, domain: 7 }] }, { data: [READY, { ...LIMIT, domain: 'APP.example.com' }] }]) {
      expect(() => customDomainRowsOf(raw), JSON.stringify(raw)).toThrow();
    }
  });

  it('a row with a field that does not read is that domain\'s unknown row (one malformed row per field read)', () => {
    const bad: Record<string, unknown>[] = [
      { state: 'broken' }, { state: undefined }, { reason_code: 'nope' }, { reason_code: null },
      { retry_at: 'soon' }, { retry_at: 5 }, { not_after: 'never' }, { not_after: {} }, { last_attempt_at: 'yesterday' }, { last_attempt_at: true },
      { can_check_again: 'yes' }, { can_check_again: undefined }, { can_check_again: null },
    ];
    for (const b of bad) expect(customDomainRowsOf({ data: [{ ...CNAME, ...b }] }), JSON.stringify(b)).toEqual([unknownOf('docs.example.org')]);
  });

  it('ok with alias_off reads: a turned-off alias may still hold a valid certificate', () => {
    expect(customDomainRowsOf({ data: [{ ...READY, reason_code: 'alias_off' }] })[0]).toMatchObject({ state: 'ok', reason: 'alias_off' });
  });

  it('a contradiction is unknown: ok with a reason other than ready or alias_off, or the ready reason in another state', () => {
    expect(customDomainRowsOf({ data: [{ ...READY, reason_code: 'weekly_limit' }] })).toEqual([unknownOf('app.example.com')]);
    expect(customDomainRowsOf({ data: [{ ...LIMIT, reason_code: 'https_ready' }] })).toEqual([unknownOf('shop.example.net')]);
    // An unknown row never offers a check, whatever the flag said.
    expect(customDomainRowsOf({ data: [{ ...CNAME, state: 'ok', can_check_again: true }] })[0]!.canCheckAgain).toBe(false);
  });
});

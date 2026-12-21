// The billing-documents refusals (Billing > Documents) each read in their own words wherever a page has none of its own:
// the code decides, never the status class (a stale save is not "it changed in the meantime" in general words, a
// replaced document is not "conflict"), and a pending outcome still wins. The codes reach the words only once core
// keeps them: until the Hub's code list is regenerated from the API spec, a route declares them (`codes`); the test
// stands in for that by mapping through errorWords with the code already kept.
import { describe, expect, it } from 'vitest';
import type { ErrorInfo } from '@core';
import { ERROR_WORD_KEYS, errorWords } from './errorWords';
import strings from './strings.en.json';

const S = strings as Record<string, string>;
const info = (code: string, status: number, over: Partial<ErrorInfo> = {}): ErrorInfo =>
  ({ status, code, outcome: 'failed', perm: null, retryAfterMs: null, page: 'billing', ...over }) as unknown as ErrorInfo;

const ROWS: ReadonlyArray<readonly [string, number, string, RegExp]> = [
  ['BILLING_PROFILE_INVALID', 400, 'err.billingDetailsInvalid', /billing details aren't valid/],
  ['BILLING_PROFILE_CHANGED', 409, 'err.billingDetailsChanged', /changed somewhere else\. Reload/],
  ['BILLING_PROFILE_REQUIRED', 409, 'err.billingDetailsRequired', /^Save your billing details first\.$/],
  ['INVOICE_NOT_ELIGIBLE', 400, 'err.invoiceNotEligible', /can't get an invoice/],
  ['INVOICE_DETAILS_UNCHANGED', 409, 'err.invoiceUnchanged', /already shows your current billing details/],
  ['INVOICE_SUPERSEDED', 409, 'err.invoiceReplaced', /was replaced\. Open its replacement/],
  ['INVOICE_REISSUE_REVIEW_REQUIRED', 409, 'err.invoiceReview', /Contact support/],
  ['DOCUMENT_RENDER_UNAVAILABLE', 503, 'err.documentPdfUnavailable', /PDF can't be made right now/],
];

describe('billing documents: the API codes read in their own words', () => {
  for (const [code, status, key, words] of ROWS) {
    it(`${code} (${status}) says ${key}, never the status class`, () => {
      const w = errorWords(info(code, status));
      expect(w.key).toBe(key);
      expect(S[key]).toMatch(words);
      expect(ERROR_WORD_KEYS).toContain(key as never);
      // the same status without the code keeps the general words
      expect(errorWords(info('SOMETHING_ELSE', status)).key).not.toBe(key);
      // a pending outcome is never read as this failure
      expect(errorWords(info(code, status, { outcome: 'pending' })).key).toBe('err.pending');
    });
  }
  it('no word names a provider, a host or an internal step', () => {
    // Any domain counts as a host. The crypto provider's name is the publish guard's own check over this strings file.
    for (const [, , key] of ROWS) expect(S[key]).not.toMatch(/stripe|\.[a-z]{2,}|admin|internal|reissue|REALM|_/i);
  });
});

// Billing documents in shared.js's one list of sensitive requests (FRAMED_SENSITIVE_ROUTES), on the real file:
//   - in a frame, the billing-details read, a document's detail and PDF, and the three changes (save or clear the
//     details, create an invoice for a past purchase, replace an invoice) are refused before anything is sent, JSON and
//     bytes alike; the summary list is not on the list;
//   - the one-file Hub's default build reads them itself and hands the changes to the served Hub with settings words;
//     the 'sensitive' build hands off the reads too, with read words; 'none' hands off nothing (frames still refuse);
//   - a path matches as the server routes it: query, fragment, repeated slashes and one trailing slash change nothing.
import sharedSource from '../../../public/auth/shared.js?raw';
import { afterEach, describe, expect, it } from 'vitest';
import { api, type HubError } from './api';
import { downloadApi } from './kit-io';
import { defineRoute } from './routes';
import { boot, calls, onFetch, R1 } from './test/env';

type Entry = { pay?: boolean; setting?: boolean; read?: boolean } | null;
interface Seam {
  framedSensitiveRoute(method: string, path: string): Entry;
  standaloneHandoffRoute(method: string, path: string): Entry;
  standaloneHandoffError(r: Entry): { status: number; code: string; handoff: boolean; notSent: boolean };
}
/** shared.js loaded with the page attribute `standalone` (absent: a served page), as the browser loads it. */
function load(standalone?: string): Seam {
  if (standalone === undefined) document.documentElement.removeAttribute('data-hub-standalone');
  else document.documentElement.setAttribute('data-hub-standalone', standalone);
  const src = sharedSource.replace(/^'use strict';/, '');
  const tail = '\n;return { framedSensitiveRoute: framedSensitiveRoute, standaloneHandoffRoute: standaloneHandoffRoute, standaloneHandoffError: standaloneHandoffError };';
  return (new Function(src + tail) as () => Seam)();
}
afterEach(() => document.documentElement.removeAttribute('data-hub-standalone'));

const ID = '0123456789abcdef01234567';
const READS: ReadonlyArray<readonly [string, string]> = [
  ['GET', '/wallet/billing-profile'],
  ['GET', `/wallet/invoices/${ID}`],
  ['GET', `/wallet/invoices/${ID}/pdf`],
];
const CHANGES: ReadonlyArray<readonly [string, string]> = [
  ['PATCH', '/wallet/billing-profile'],
  ['PUT', '/wallet/billing-profile'],
  ['POST', `/wallet/invoices/generate/${ID}`],
  ['POST', `/wallet/invoices/${ID}/reissue`],
];
/** Not sensitive: the summaries, the purchase history, a transaction, and paths that only look alike. */
const ORDINARY: ReadonlyArray<readonly [string, string]> = [
  ['GET', '/wallet/invoices'],
  ['GET', '/wallet/invoices/'],
  ['GET', '/wallet/invoices?document_kind=invoice&page=2'],
  ['GET', '/wallet/transactions?purchases_only=true&document_status=missing'],
  ['GET', `/wallet/transactions/${ID}`],
  ['GET', `/wallet/invoices/${ID}/pdfx`],
  ['GET', '/wallet/billing-profiles'],
  ['GET', `/wallet/invoices/${ID}/reissue`],
  ['GET', `/wallet/invoices/generate/${ID}/x`],
];

describe('the list: billing identity is sensitive, the summaries are not', () => {
  const s = load();
  it('every read and every change is listed; the reads carry no pay, the changes pay + setting', () => {
    for (const [m, p] of READS) expect(s.framedSensitiveRoute(m, p), `${m} ${p}`).toMatchObject({ read: true });
    for (const [m, p] of READS) expect(s.framedSensitiveRoute(m, p)?.pay, `${m} ${p}`).toBeUndefined();
    for (const [m, p] of CHANGES) expect(s.framedSensitiveRoute(m, p), `${m} ${p}`).toMatchObject({ pay: true, setting: true });
    for (const [m, p] of CHANGES) expect(s.framedSensitiveRoute(m, p)?.read, `${m} ${p}`).toBeUndefined();
  });
  it('the summaries, the purchase history and look-alike paths are not', () => {
    for (const [m, p] of ORDINARY) expect(s.framedSensitiveRoute(m, p), `${m} ${p}`).toBeNull();
  });
  it('query, fragment, repeated slashes and one trailing slash match as the server routes them', () => {
    for (const p of ['/wallet/billing-profile/', '/wallet//billing-profile', '//wallet/billing-profile', '/wallet/billing-profile?x=1', '/wallet/billing-profile#a', `/wallet/invoices/${ID}/pdf/?download=1`, `/wallet///invoices/${ID}//pdf`])
      expect(s.framedSensitiveRoute('GET', p), p).not.toBeNull();
    expect(s.framedSensitiveRoute('PATCH', '/wallet/billing-profile/'), 'a change with a trailing slash').toMatchObject({ pay: true });
    expect(s.framedSensitiveRoute('post', `/wallet/invoices/${ID}/reissue?x`), 'method case and a query').toMatchObject({ pay: true });
    // the list with a trailing slash is still the list
    expect(s.framedSensitiveRoute('GET', '/wallet/invoices//')).toBeNull();
  });
});

describe('the one-file Hub: which build hands what off', () => {
  it('a served page hands off nothing', () => {
    const s = load();
    for (const [m, p] of [...READS, ...CHANGES]) expect(s.standaloneHandoffRoute(m, p), `${m} ${p}`).toBeNull();
  });
  it("the default build ('payments') reads documents itself and hands off the changes with the settings code", () => {
    for (const attr of ['', 'payments', 'anything-else']) {
      const s = load(attr);
      for (const [m, p] of READS) expect(s.standaloneHandoffRoute(m, p), `${attr}: ${m} ${p}`).toBeNull();
      for (const [m, p] of CHANGES) {
        const r = s.standaloneHandoffRoute(m, p);
        expect(r, `${attr}: ${m} ${p}`).not.toBeNull();
        expect(s.standaloneHandoffError(r)).toMatchObject({ status: 403, code: 'STANDALONE_SETTINGS_HANDOFF', handoff: true, notSent: true });
      }
      for (const [m, p] of ORDINARY) expect(s.standaloneHandoffRoute(m, p), `${attr}: ${m} ${p}`).toBeNull();
    }
  });
  it("the 'sensitive' build hands off the reads too, with the read code (open, not change)", () => {
    const s = load('sensitive');
    for (const [m, p] of READS) expect(s.standaloneHandoffError(s.standaloneHandoffRoute(m, p)).code, `${m} ${p}`).toBe('STANDALONE_READ_HANDOFF');
    for (const [m, p] of CHANGES) expect(s.standaloneHandoffError(s.standaloneHandoffRoute(m, p)).code, `${m} ${p}`).toBe('STANDALONE_SETTINGS_HANDOFF');
    for (const [m, p] of ORDINARY) expect(s.standaloneHandoffRoute(m, p), `${m} ${p}`).toBeNull();
    // the other sensitive reads keep their settings words (vault), and a payment its payment code
    expect(s.standaloneHandoffError(s.standaloneHandoffRoute('GET', '/vault/keys/x')).code).toBe('STANDALONE_SETTINGS_HANDOFF');
    expect(s.standaloneHandoffError(s.standaloneHandoffRoute('POST', '/wallet/payments/card/checkout')).code).toBe('STANDALONE_HANDOFF');
  });
  it("'none' hands off nothing; the frame protection stays", () => {
    const s = load('none');
    for (const [m, p] of [...READS, ...CHANGES]) {
      expect(s.standaloneHandoffRoute(m, p), `${m} ${p}`).toBeNull();
      expect(s.framedSensitiveRoute(m, p), `${m} ${p}`).not.toBeNull();
    }
  });
});

// The Hub's own request helpers reuse that list: in a frame a declared JSON read and a byte read are both refused
// unsent, and the summary list goes out.
const profile = defineRoute({ method: 'GET', path: '/wallet/billing-profile', scope: 'base' });
const detail = defineRoute({ method: 'GET', path: '/wallet/invoices/:id', scope: 'base' });
const pdf = defineRoute({ method: 'GET', path: '/wallet/invoices/:id/pdf', scope: 'base', bytes: true, maxBytes: 4096 });
const list = defineRoute({ method: 'GET', path: '/wallet/invoices', scope: 'base', query: ['page'] });
const outcome = (p: Promise<unknown>) => p.then(() => 'done', (e: HubError) => e);

describe('core: framed protection for JSON and bytes', () => {
  it('a framed page sends neither the details, a document detail nor its PDF; the list goes out', async () => {
    boot({ realm: R1, framed: true });
    onFetch(() => ({ status: 200, body: { data: { invoices: [] } } }));
    expect(await outcome(api(profile))).toMatchObject({ code: 'FRAMED_ACTION_REFUSED', notSent: true, kind: 'not_sent' });
    expect(await outcome(api(detail, { params: { id: ID } }))).toMatchObject({ code: 'FRAMED_ACTION_REFUSED', notSent: true });
    expect(await outcome(downloadApi(pdf, { params: { id: ID } }))).toMatchObject({ code: 'FRAMED_ACTION_REFUSED', notSent: true });
    expect(calls).toHaveLength(0);
    expect(await outcome(api(list, { query: { page: 1 } }))).toBe('done');
    expect(calls).toHaveLength(1);
  });
  it('a top-level page sends them', async () => {
    boot({ realm: R1 });
    onFetch((c) => (c.url.endsWith('/pdf') ? { status: 200, bytes: new Uint8Array([37, 80, 68, 70]), headers: { 'content-type': 'application/pdf' } } : { status: 200, body: { data: {} } }));
    expect(await outcome(api(profile))).toBe('done');
    expect((await downloadApi(pdf, { params: { id: ID } })).bytes.length).toBe(4);
    expect(calls.map((c) => c.url.replace(/^.*\/api\/v1/, ''))).toEqual(['/wallet/billing-profile', `/wallet/invoices/${ID}/pdf`]);
  });
});

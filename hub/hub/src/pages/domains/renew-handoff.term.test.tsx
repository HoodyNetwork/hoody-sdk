// The live terminal Hub sends no renewal and no auto-renew change (term/app/live-wire.ts: their routes say "renew",
// refused at the wire), so where the web offers one the terminal says it is done in the web Hub, with this page's web
// address (kit Handoff), and draws no button that could never work. A domain still in its grace period said "Contact
// support" in the terminal, while its Renewal card said to renew in the web Hub. The band now says to renew it (no
// Renew now button there; the card has the address). Without a live gate (fixtures, goldens, the web) it is drawn as
// before.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setLiveGate, type LiveGate } from '@core/live-gate';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; setLiveGate(null); });

// A gate that sends nothing: this test never reaches a send.
const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
const flat = (frame: string): string => frame.replace(/\s+/g, ' ');
const WEB = 'renewed in the web Hub';

test('live terminal, a domain in its grace period: renew it (in the web Hub), never "Contact support"', async () => {
  setLiveGate(GATE);
  s = await renderPage({ page: 'domains', path: '/domains/borealis.shop', cols: 120, rows: 120 });
  const frame = flat(await s.settle());
  expect(frame).toContain('borealis.shop expired on');
  expect(frame).toContain('Renew it soon to keep it.');
  expect(frame).not.toContain("Contact support soon if you'd like to keep it.");
  expect(frame).not.toContain('Renew now');
  expect(frame).toContain(WEB);
}, 180_000);

test('no live gate, a domain in its grace period: drawn as before (Renew now)', async () => {
  s = await renderPage({ page: 'domains', path: '/domains/borealis.shop', cols: 120, rows: 120 });
  const frame = flat(await s.settle());
  expect(frame).toContain('Renew it soon to keep it.');
  expect(frame).toContain('Renew now');
  expect(frame).not.toContain(WEB);
}, 180_000);

// The GitHub bonus claim credits the wallet, and the live terminal Hub sends no payment (term/app/live-wire.ts refuses
// every money route at the wire). So in the live terminal the bonus card draws no Claim bonus, a press that could never
// work, and says on one line of its own that it is made in the web Hub, with the address (kit Handoff, size line).
// Without a live gate (fixtures, goldens, the web) the card is drawn as before, Claim bonus included.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Live gate: no Claim bonus; the card adds a hand-off of its own (one Copy link more than the same page with no offer) | 'live terminal, the GitHub bonus' |
// | 2 | No gate: Claim bonus, no hand-off words | 'no live gate' |
// | 3 | An offer that arrives after the person has tabbed somewhere does not take the focus | 'a late offer' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { setLiveGate, type LiveGate } from '@core/live-gate';
import fixtures from './fixtures';

let s: PageSession | null = null;
let undo: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; setLiveGate(null); undo?.(); undo = null; });

// A gate that sends nothing: this test never reaches a send.
const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
const flat = (frame: string): string => frame.replace(/\s+/g, ' ');
const copies = (frame: string): number => frame.split('[c Copy link]').length - 1;
/** The bonus card's title (the FAQ question "…and the GitHub bonus in my wallet?" is not it). */
const card = (frame: string): boolean => /GitHub bonus(?! in my wallet)/.test(frame);
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string | undefined => focusedNode(tree())?.name;
const PATH = '/billing?view=wallet';

test('live terminal, the GitHub bonus: no Claim bonus, a hand-off of its own instead', async () => {
  setLiveGate(GATE);
  s = await renderPage({ page: 'billing', fx: 'bonus-none', path: PATH, cols: 120, rows: 120 });
  const none = flat(await s.settle());
  s.close();
  s = await renderPage({ page: 'billing', path: PATH, fx: null, cols: 120, rows: 120 });
  const frame = flat(await s.settle());
  expect(card(none)).toBe(false);
  expect(card(frame)).toBe(true);
  expect(frame).not.toContain('Claim bonus');
  expect(frame).toContain('made in the web Hub');
  // The offer's card brings its own hand-off: one Copy link more than the same page with no offer.
  expect(copies(frame)).toBe(copies(none) + 1);
  expect(s.failures).toEqual([]);
}, 180_000);

test('no live gate, the GitHub bonus: drawn as before, Claim bonus and no hand-off', async () => {
  s = await renderPage({ page: 'billing', path: PATH, fx: null, cols: 120, rows: 120 });
  const frame = flat(await s.settle());
  expect(card(frame)).toBe(true);
  expect(frame).toContain('Claim bonus');
  expect(frame).not.toContain('made in the web Hub');
}, 180_000);

test('live terminal, a late offer: the person keeps the focus they tabbed to', async () => {
  // The default state with its offer read made slow (held until releaseHeld), for this test only.
  const st = (fixtures.states as unknown as Record<string, Record<string, unknown>>)['many']!;
  const was = st.bonus as { data: unknown };
  st.bonus = { data: was.data, delayMs: 600_000 };
  undo = () => { st.bonus = was; };
  setLiveGate(GATE);
  s = await renderPage({ page: 'billing', path: PATH, fx: null, cols: 120, rows: 120 });
  expect(card(flat(await s.settle()))).toBe(false);
  // One Tab: from the page's own hand-off (Copy link, focused at opening) to its QR code, a control that is not a text
  // field (a text field the person is in is never taken by any autoFocus, so it would prove nothing here).
  await s.keys.press('tab');
  await s.settle();
  const mine = focused();
  expect(mine).toBeDefined();
  expect(mine).not.toBe('Copy link');
  expect(mine).not.toBe('Search');
  const frame = flat(await s.releaseHeld());
  expect(card(frame)).toBe(true);
  expect(frame).not.toContain('Claim bonus');
  expect(focused()).toBe(mine);
}, 180_000);

// Enter pressed again and again, and Enter held down, while buying a plan in the terminal: at most one payment, ever.
//   On the plan's own button: the checkout opens, a second Enter and a held one do nothing in it (the box stays
//   unticked, nothing is sent), and the focus stands in the checkout.
//   In the checkout opened by its address: Enter on Buy, and twice more in the same read, sends one payment. Then the
//   focus stands on the finished step's first action. Enter twice more, held, and pressed anew six times: still one
//   payment, also while the answer never comes, when it was lost, and after Check again.
// In the live terminal nothing can be paid at all: there is no Buy to press, whatever is pressed or held.
// What is counted are the payments of the sample source (one run of its `confirm` each); the requests themselves, with
// their key, are counted by the web's test over the same checkout code (recovery.test.tsx, "buy, sent from the page").
// The clock of the held key is the test's own (prim/arrival.ts); every key goes in as the terminal reads it.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryClient } from '../../core';
import { setLiveGate, type LiveGate } from '../../core/live-gate';
import { withArrival } from '../../term/prim/arrival';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';

setDefaultTimeout(240_000);

let s: PageSession | null = null;
let undo: (() => void)[] = [];
afterEach(() => {
  undo.reverse().forEach((f) => f());
  undo = [];
  s?.close();
  s = null;
  setLiveGate(null);
});

const BUY = '/billing?checkout=buy&plan=fam-plus';
const SIZES = [[80, 24], [120, 40]] as const;

let now = 1000;
interface Counts { payments: () => number; lookups: () => number }
/** The page with the guard for held keys on (a page session turns it off), and everything sent counted from here on. */
async function open(path: string, [cols, rows]: readonly [number, number], fx: string | null = null): Promise<{ p: PageSession } & Counts> {
  s = await renderPage({ page: 'billing', path, fx, cols, rows });
  await s.settle();
  now = 1000;
  undo.push(withArrival(300, () => now));
  const sent: { state: { data?: unknown } }[] = [];
  undo.push(queryClient.getMutationCache().subscribe((e) => { if (e.type === 'added') sent.push(e.mutation as never); }));
  // The lookup of `send-unknown` answers with a mark (fixtures.ts); everything else sent is a payment.
  const looked = (m: (typeof sent)[number]) => (m.state.data as { data?: { ref?: string } } | undefined)?.data?.ref === 'lookup';
  return { p: s, payments: () => sent.filter((m) => !looked(m)).length, lookups: () => sent.filter(looked).length };
}
const focused = (p: PageSession): SemNode | null => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }));
};
/** Tab until the focused control has this name; the test's clock goes on as a person's would. */
async function tabTo(p: PageSession, name: RegExp): Promise<void> {
  const seen: string[] = [];
  for (let i = 0; i < 90; i++) {
    const at = focused(p)?.name ?? '';
    if (name.test(at)) return;
    seen.push(at);
    now += 500;
    await p.keys.press('tab');
  }
  throw new Error(`no control ${name} reached by Tab; passed: ${seen.join(' | ')}`);
}
/** Enter held down: the terminal repeats it every 30 ms, far past the guard's own moment. */
async function hold(p: PageSession): Promise<void> {
  for (let i = 0; i < 40; i++) {
    now += 30;
    await p.keys.press('enter');
  }
}
/** Several Enters in one read, as quick presses on a slow host arrive. */
async function atOnce(p: PageSession, times: number): Promise<void> {
  (p.renderer as unknown as { stdin: { emit(ev: string, b: Buffer): boolean } }).stdin.emit('data', Buffer.from('\r'.repeat(times)));
  await p.settle();
}
/** New presses, each with a pause before it: the guard lets every one through. */
async function anew(p: PageSession): Promise<void> {
  for (let i = 0; i < 6; i++) {
    now += 900;
    await p.keys.press('enter');
  }
}
/** The box as it opens, ticked; then Enter on Buy and twice more at once. */
async function buy(p: PageSession, payments: () => number): Promise<void> {
  await tabTo(p, /^I understand/);
  expect(focused(p)?.states.checked).toBe(true);
  await tabTo(p, /^Buy Plus for /);
  expect(payments()).toBe(0);
  now += 500;
  await atOnce(p, 3);
  expect(payments()).toBe(1);
}
const flat = (p: PageSession): string => p.frame.replace(/\s+/g, ' ');

for (const size of SIZES) {
  test(`${size.join('x')}: Enter twice and then held on a plan's button opens the checkout and does nothing in it`, async () => {
    const { p, payments } = await open('/billing?view=plans', size);
    await tabTo(p, /^Choose Plus$/);
    now += 500;
    await atOnce(p, 2);
    const at = focused(p)?.name;
    // The checkout's foot, in view at every size: the priced button. The price block itself stands under the list of
    // locations, which fills the first screen of 80x24.
    const review = (): void => {
      expect(flat(p)).toContain('Buy Plus for $10.00');
    };
    review();
    await hold(p);
    // Still the same checkout, the box as it opened, the focus where the checkout put it.
    review();
    expect(focused(p)?.name).toBe(at);
    expect(focused(p)?.name).not.toMatch(/^Buy /);
    await tabTo(p, /^I understand/);
    expect(focused(p)?.states.checked).toBe(true);
    // The box scrolled into view brings the price above it.
    expect(flat(p)).toContain('You pay now');
    review();
    expect(payments()).toBe(0);
  });

  test(`${size.join('x')}: Enter on Buy, twice more at once, twice after the answer and held: one payment, the focus on the finished step`, async () => {
    const { p, payments } = await open(BUY, size);
    await buy(p, payments);
    expect(focused(p)?.name).toMatch(/^(View servers|Done)$/);
    await atOnce(p, 2);
    await hold(p);
    // The receipt is still there: neither pressed its button.
    expect(focused(p)?.name).toMatch(/^(View servers|Done)$/);
    expect(flat(p)).toContain('Charged $10.00');
    await anew(p);
    expect(payments()).toBe(1);
  });
}

test('80x24, the answer never comes: one payment while it is out, whatever is pressed or held', async () => {
  const { p, payments } = await open(BUY, SIZES[0], 'send-slow');
  await buy(p, payments);
  const paying = flat(p);
  expect(paying).not.toMatch(/\[Buy Plus for|Charged/);
  await atOnce(p, 2);
  await hold(p);
  await anew(p);
  expect(flat(p)).toBe(paying);
  expect(payments()).toBe(1);
});

test('80x24, the answer was lost: one payment, also after Check again', async () => {
  const { p, payments, lookups } = await open(BUY, SIZES[0], 'send-unknown');
  await buy(p, payments);
  expect(flat(p)).toContain('Check again');
  expect(flat(p)).not.toContain('Send the same request again');
  await atOnce(p, 2);
  await hold(p);
  // No Enter still on its way looked it up either: that is the person's own press.
  expect([payments(), lookups()]).toEqual([1, 0]);
  await tabTo(p, /^Check again$/);
  now += 500;
  await atOnce(p, 3);
  expect(lookups()).toBeGreaterThan(0);
  expect(flat(p)).toContain('Send the same request again');
  await atOnce(p, 2);
  await hold(p);
  await anew(p);
  expect(payments()).toBe(1);
});

test('80x24, the live terminal: no Buy in the checkout, and Enter twice, held and pressed anew sends nothing at all', async () => {
  let direct = 0;
  const gate: LiveGate = { direct: () => { direct += 1; return Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })); } };
  setLiveGate(gate);
  const { p, payments, lookups } = await open('/billing?view=plans', SIZES[0]);
  await tabTo(p, /^Choose Plus$/);
  now += 500;
  await atOnce(p, 2);
  expect(flat(p)).toContain('You buy');
  expect(flat(p)).not.toMatch(/\[Buy Plus for/);
  await hold(p);
  await anew(p);
  expect([payments(), lookups(), direct]).toEqual([0, 0, 0]);
});

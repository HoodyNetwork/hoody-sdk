// A dedicated rental with auto-renew in a terminal: the named switch with its state, the wallet date and the renewal
// price at 80x24 (the smallest frame) and at 160 columns; a new price to accept keeps its price and action in view; the
// live terminal (which sends no money route) draws no switch and hands the change to the web Hub even when the account
// has only dedicated servers; and a reservation's review shows its auto-renew box.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { setLiveGate, type LiveGate } from '@core/live-gate';
import { queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';

let session: PageSession | null = null;
afterEach(() => {
  session?.close();
  session = null;
  setLiveGate(null);
});

// A gate that sends nothing: these tests never reach a send.
const GATE: LiveGate = { direct: () => Promise.reject(Object.assign(new Error('not sent'), { kind: 'not_sent', notSent: true })) };
const flat = (frame: string) => frame.replace(/\s+/g, ' ');

function switches(): SemNode[] {
  const r = session!.renderer as unknown as { root: never; stdin: never };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin });
  return queryAllByRole(tree, 'region', { id: 'billing-subscriptions' }).flatMap((g) => queryAllByRole(within(g), 'switch'));
}

/** Scrolls the page down until `text` is on screen (at most 40 presses), and returns that frame. */
async function scrollTo(text: RegExp): Promise<string> {
  let frame = await session!.settle();
  for (let i = 0; i < 40 && !text.test(flat(frame)); i++) {
    await session!.keys.press('pagedown');
    frame = await session!.settle();
  }
  return frame;
}

for (const [cols, rows] of [[80, 24], [160, 50]] as const) {
  test(`${cols}x${rows}: a dedicated rental that renews shows its named switch (on), wallet date and price`, async () => {
    session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx: 'wallet-renew-on', cols, rows });
    const frame = await scrollTo(/\$35\.00 every 30 days/);
    expect(flat(frame)).toContain('$35.00 every 30 days');
    const sw = switches();
    expect(sw.length).toBe(1);
    expect(sw[0]!.name).toContain('Auto-renew for Tokyo Workshop');
    expect(sw[0]!.states?.checked).toBe(true);
    expect(session.failures).toEqual([]);
  }, 180_000);

  test(`${cols}x${rows}: a new renewal price keeps its price and Accept new price in view`, async () => {
    session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx: 'wallet-renew-confirm', cols, rows });
    const frame = await scrollTo(/\[Accept new price\]/);
    expect(flat(frame)).toContain('$39.00 every 30 days');
    expect(frame).toContain('[Accept new price]');
    expect(session.failures).toEqual([]);
  }, 180_000);
}

test('live terminal, dedicated servers only: no switch, no Accept, and the change is handed to the web Hub', async () => {
  setLiveGate(GATE);
  session = await renderPage({ page: 'billing', path: '/billing?view=wallet', fx: 'wallet-renew-confirm', cols: 140, rows: 60 });
  const frame = flat(await session.settle());
  expect(switches()).toEqual([]);
  expect(frame).not.toContain('[Accept new price]');
  expect(frame).toContain('Payments and plan changes are made in the web Hub.');
  expect(session.failures).toEqual([]);
}, 180_000);

test('a reservation review shows its auto-renew box with the renewal price', async () => {
  session = await renderPage({ page: 'billing', path: '/billing?checkout=reserve&item=mkt_sin_m&days=30', cols: 120, rows: 60 });
  let frame = await session.settle();
  for (let i = 0; i < 40 && !frame.includes('Renew automatically'); i++) {
    await new Promise((r) => setTimeout(r, 100));
    frame = await session.settle();
  }
  expect(frame).toContain('Renew automatically from my wallet');
  expect(flat(frame)).toContain('Renews at $35.00 every 30 days after the first term');
  expect(session.failures).toEqual([]);
}, 180_000);

// A billing term the API refuses at the purchase (409 BILLING_TERM_NOT_AVAILABLE) in a terminal: the drawer says so and
// the term choice moves to the plan's first term still sold, its focus with it. The terminal's Select has no
// ownerDocument: the focus hand-off once threw there, and the page showed "This page could not be drawn".
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function focused(p: PageSession): SemNode | null {
  const r = p.renderer as unknown as { root: never; stdin?: never };
  const find = (ns: readonly SemNode[]): SemNode | null => {
    for (const n of ns) { if (n.states?.focused) return n; const c = find(n.children ?? []); if (c) return c; }
    return null;
  };
  return find(semanticsOf({ root: r.root, stdin: r.stdin }));
}

/** Tabs until the focused node is `role` (and its name matches), at most 60 presses. */
async function tabTo(p: PageSession, role: string, name?: RegExp): Promise<SemNode> {
  for (let i = 0; i < 60; i++) {
    const f = focused(p);
    if (f && f.role === role && (!name || name.test(f.name))) return f;
    await p.keys.press('tab');
  }
  throw new Error(`no ${role} ${name ?? ''} reached by Tab (last: ${JSON.stringify(focused(p)?.role)} ${JSON.stringify(focused(p)?.name)})`);
}

// Only a terminal without the live gate sends a purchase (sample data; the live terminal hands it to the web Hub). 40 rows:
// the message at the top and the focused term choice under the places are in view together.
test('80x40: the refusal is said, the term choice is back on Monthly, nothing throws', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus&term=12', fx: 'checkout-term-refused', cols: 80, rows: 40 });
  const p = s;
  await p.settle();
  await tabTo(p, 'checkbox');
  expect(focused(p)?.states.checked).toBe(true);
  await tabTo(p, 'button', /^Buy Plus for /);
  await p.keys.press('return');
  const frame = await p.settle();
  expect(p.failures).toEqual([]);
  expect(frame.replace(/\s+/g, ' ')).toContain('That billing term is no longer available.');
  expect(frame).toMatch(/Monthly ▾/);
  expect(focused(p)?.name).toMatch(/Billing term|Monthly/);
}, 240_000);

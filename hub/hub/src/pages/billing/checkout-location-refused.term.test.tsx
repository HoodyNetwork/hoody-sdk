// A location the API refuses at the purchase (409 NO_PAID_CAPACITY_IN_REGION, PAID_REGION_UNKNOWN) in a terminal: the
// drawer says so and the focus moves to the location question. Moving the focus to it once threw in the terminal (its nodes
// have no ownerDocument), and the page showed "This page could not be drawn".
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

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

// With Automatic chosen: a full answer says no location has room, an unknown one that the location is gone.
const CASES = [
  ['send-region-full', 'loc.refusedAuto'],
  ['send-region-unknown', 'loc.refusedUnknown'],
] as const;
for (const [fx, key] of CASES) {
  test(`80x24, ${fx}: the refusal is said, the page still draws, nothing throws`, async () => {
    s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus', fx, cols: 80, rows: 24 });
    const p = s;
    await p.settle();
    await tabTo(p, 'checkbox');
    expect(focused(p)?.states.checked).toBe(true);
    await tabTo(p, 'button', /^Buy Plus/);
    await p.keys.press('return');
    const frame = await p.settle();
    expect(p.failures).toEqual([]);
    expect(frame).not.toContain('could not be drawn');
    // The refusal's words, nothing charged; the drawer's borders and wraps aside.
    expect(frame.replace(/[┃│]/g, ' ').replace(/\s+/g, ' ')).toContain(strings[key].split('. ')[0]!);
    // The choice is still there and answers the refusal: the focus is on it.
    expect(frame).toContain('Where should your server be?');
    for (let i = 0; i < 20 && focused(p)?.role !== 'radio' && focused(p)?.role !== 'radiogroup'; i++) await p.settle();
    expect(['radio', 'radiogroup']).toContain(focused(p)?.role ?? 'nothing');
  }, 240_000);
}

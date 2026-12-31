// A purchase whose outcome stays unknown after Check again: the note that says what sending again may charge stands under
// the outcome as one muted sentence. It is given to the kit's RowNote as words: a component there would count as a part of
// its own and lose the note's colour.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { colour } from '../../term/prim';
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
async function tabTo(p: PageSession, role: string, name: RegExp): Promise<void> {
  for (let i = 0; i < 60; i++) {
    const f = focused(p);
    if (f && f.role === role && name.test(f.name)) return;
    await p.keys.press('tab');
  }
  throw new Error(`no ${role} ${name} reached by Tab`);
}
async function until(p: PageSession, ok: () => boolean, ms = 40_000): Promise<void> {
  const end = performance.now() + ms;
  while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await p.settle(); }
}
interface Span { text: string; fg: { toInts(): number[] } }

test('unknown after Check again: what sending again may charge is one muted sentence', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus', fx: 'send-unknown', cols: 120, rows: 40 });
  const p = s;
  await p.settle();
  await tabTo(p, 'checkbox', /^I understand/);
  expect(focused(p)?.states.checked).toBe(true);
  await tabTo(p, 'button', /^Buy Plus for /);
  await p.keys.press('return');
  await until(p, () => p.frame.includes('This may have gone through'));
  await tabTo(p, 'button', /^Check again/);
  await p.keys.press('return');
  await until(p, () => p.frame.includes('If the first request arrived'));
  // Without the menu at the left: its names would stand between two lines of one sentence.
  expect(p.frame.replace(/^.{23}│/gm, '').replace(/[│\s]+/g, ' ')).toContain('Otherwise this one goes through now and charges up to $');
  const spans = (p.renderer as unknown as { currentRenderBuffer: { getSpanLines(): { spans: Span[] }[] } }).currentRenderBuffer.getSpanLines().flatMap((l) => l.spans);
  const muted = [1, 3, 5].map((i) => parseInt((colour('muted') as string).slice(i, i + 2), 16));
  expect(spans.find((x) => x.text.includes('If the first request arrived'))?.fg.toInts().slice(0, 3)).toEqual(muted);
  expect(p.failures).toEqual([]);
}, 240_000);

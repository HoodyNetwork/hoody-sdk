// The Security checklist in the terminal while a two-step change may have gone through, as the web's line
// (SecuritySummary.tsx): "may have gone through" with Check again, never the status read before it ("on") and never
// Turn on or Start setup again over it. The terminal line ignored the held change.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

const S = strings;
let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
function all(nodes: readonly SemNode[], pred: (n: SemNode) => boolean, out: SemNode[] = []): SemNode[] {
  for (const n of nodes) {
    if (pred(n)) out.push(n);
    all(n.children, pred, out);
  }
  return out;
}
const region = (): SemNode => {
  const r = all(tree(), (n) => n.role === 'region' && n.name === S['sum.railTitle'])[0];
  if (!r) throw new Error(`no Security region\n${s!.frame}`);
  return r;
};
const says = (root: SemNode, text: string): SemNode | undefined => all([root], (n) => n.name === text && n.role !== 'button')[0];
const buttons = (root: SemNode, name: string): SemNode[] => all([root], (n) => n.role === 'button' && n.name === name);

test('a held Turn off: the checklist line says it may have gone through and offers Check again', async () => {
  s = await renderPage({ page: 'account', fx: 'twofa-pending', cols: 120, rows: 40, path: '/account?sheet=off&section=two-step' });
  await s.settle();
  await s.keys.type('pw');
  await s.keys.press('tab');
  await s.keys.type('123456');
  await s.keys.press('enter');
  await s.releaseHeld();
  await s.keys.press('escape');
  await s.settle();
  const r = region();
  expect(says(r, S['sum.twofaPending']), s.frame).toBeDefined();
  expect(says(r, S['sum.twofaOn']), s.frame).toBeUndefined();
  expect(buttons(r, S['check.again']), s.frame).toHaveLength(1);
  expect(buttons(r, S['2fa.turnOn']), s.frame).toHaveLength(0);
  expect(s.failures).toEqual([]);
}, 240_000);

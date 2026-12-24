// A purchase with too little in the wallet, at 80x24: the footer says what to do, and one press on it opens Add funds
// (the button in the price block can be out of view there).
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

function tree(): SemNode[] {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
}

test('80x24, buy a plan: the footer line is on the first screen and opens Add funds', async () => {
  s = await renderPage({ page: 'billing', path: '/billing?checkout=buy&plan=fam-plus', fx: 'wallet-short', cols: 80, rows: 24 });
  expect(await s.settle()).toContain('Add $1.20 to your wallet first.');
  const line = queryAllByRole(tree(), 'button', { name: 'Add $1.20 to your wallet first.' })[0];
  expect(line).toBeDefined();
  act(line!, 'press');
  await s.settle();
  expect(queryAllByRole(tree(), 'button', { name: 'Back to checkout' }).length).toBeGreaterThan(0);
}, 180_000);

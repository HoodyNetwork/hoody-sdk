// A page's own late part (kit lazyPanel, React.lazy) is drawn, never its stand-in: a page is not settled while an import()
// of its code is under way (loader.ts lateImports). Before, the first case of a process that opened such a part drew
// "Loading…" and stood still, and whether a frame was right hung on which case came before it: in a page drawn in parts
// (goldens-parts.ts), on the number of parts. `bun test` itself shows a late part at once (React holds a stand-in up only
// outside of act), so the wait is tested here, and the ready-made Bots' frames by the page gate, in parts.
import { afterAll, expect, test } from 'bun:test';
afterAll(async () => { (await import('./clock')).thawClock(); });
import path from 'node:path';
import { lateImports, rewriteImports } from './loader';

const HUB = path.join(import.meta.dir, '..', '..');

test('a page is settled only when the code its own import() asked for has come', async () => {
  const { renderPage } = await import('./render');
  const { freezeClock } = await import('./clock');
  freezeClock();
  // The page's modules are loaded by a first render, so that the second one waits for nothing but the code named here.
  const first = await renderPage({ page: 'demo', fx: null, cols: 80, rows: 24 });
  const frame = first.frame;
  first.close();
  expect(lateImports()).toBe(0);
  const { countLate } = await import('./loader');
  let came = false;
  countLate(new Promise<void>((r) => { setTimeout(() => { came = true; r(); }, 2500); }));
  expect(lateImports()).toBe(1);
  const s = await renderPage({ page: 'demo', fx: null, cols: 80, rows: 24 });
  try {
    expect(came).toBe(true);
    expect(lateImports()).toBe(0);
    expect(s.settled).toBe(true);
    expect(s.frame).toBe(frame);
  } finally { s.close(); }
}, 120_000);

test('code that never comes: the page does not settle, and says what it waits for', async () => {
  const { countLate } = await import('./loader');
  const { renderPage } = await import('./render');
  let giveUp = (): void => {};
  countLate(new Promise<void>((_, no) => { giveUp = () => no(new Error('gone')); }));
  const s = await renderPage({ page: 'demo', fx: null, cols: 80, rows: 24, settleMs: 1500 });
  try {
    expect(s.settled).toBe(false);
    expect(s.pendingText).toContain('importing');
  } finally { s.close(); }
  giveUp();
  await new Promise((r) => setTimeout(r, 600));
  expect(lateImports()).toBe(0);
}, 120_000);

test('only the runners count import(): the ship build gets it as written', () => {
  const file = path.join(HUB, 'src/pages/bots/view.tsx');
  const code = "const load = () => import('./ready/Ready');\n";
  const ship = rewriteImports(file, code);
  expect(ship).toMatch(/^const load = \(\) => import\("[^"]+\/ready\/Ready[^"]*"\);\n$/);
  const counted = rewriteImports(file, code, undefined, true);
  expect(counted).toContain('globalThis.__hubLate?.(p)');
  expect(counted).toContain(/import\("[^"]+"\)/.exec(ship)![0]);
});

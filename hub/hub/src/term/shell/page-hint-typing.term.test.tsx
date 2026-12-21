// A page surface's hint while a text field has the focus (TermShell StatusLine, hintScope.ts). On the page the
// surface's words come first, then the shell's own keys; but while typing, `?` and `q` are text, so the line must
// not offer "? keys · q quit" after the surface's typing words: only "Ctrl+K commands", which still works there.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import type { PageManifest } from '@kit/page';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { drawTest, type TestTerm } from '../prim/testing';
import { useKeyHint } from '../prim/hintScope';

setDefaultTimeout(60_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;

beforeAll(async () => {
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'keys', fx: null });
  await boot.start(session, () => {});
});
afterAll(async () => {
  await t?.dispose();
  await boot?.dispose('term-quit');
  session?.end();
});

async function until(ok: (f: string) => boolean, ms = 4000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}
const lastRow = (f: string): string => f.split('\n').filter((l, i, a) => i < a.length - 1 || l !== '').at(-1) ?? '';

/** A page surface publishing on the page's key source (as a table does while it has the focus). */
function Surface(): null {
  useKeyHint({ keys: ['↑↓ rows'], typing: ['Typing a filter', 'Esc clear'] });
  return null;
}

test('page words while typing: the surface\'s typing words, then Ctrl+K only', async () => {
  const app = createTermApp({ pages, queryClient, path: '/keys', onQuit: () => {} });
  t = await drawTest(<>{app.element}<Surface /></>, { width: 120, height: 40 });
  let f = await until((x) => x.includes('HOODY') && lastRow(x).includes('↑↓ rows'));
  expect(lastRow(f), f).toContain('↑↓ rows · Ctrl+K commands · ? keys · q quit');
  // `/` puts the focus in the page's search field: typing (asked again until the page's field has registered).
  for (let i = 0; i < 20 && !lastRow(f).includes('Typing a filter'); i++) {
    t.mockInput.pressKey('/');
    f = await until((x) => lastRow(x).includes('Typing a filter'), 300);
  }
  expect(lastRow(f), f).toContain('Typing a filter · Esc clear · Ctrl+K commands');
  expect(lastRow(f)).not.toContain('? keys');
  expect(lastRow(f)).not.toContain('q quit');
});

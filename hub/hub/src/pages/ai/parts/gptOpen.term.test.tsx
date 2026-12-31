// Both actions on the terminal device step must work without browser globals.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';
import { copiesOf } from '../../../term/prim/testing';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}
async function press(text: string): Promise<void> {
  await until((f) => f.includes(text));
  const rows = s!.frame.split('\n');
  const y = rows.findIndex((r) => r.includes(text));
  expect(y, `"${text}" not on screen:\n${s!.frame}`).toBeGreaterThanOrEqual(0);
  await s!.click(rows[y]!.indexOf(text) + 1, y);
}

test('Sign in with ChatGPT, then "Open the sign-in page": no browser global is read', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models?connect=openai', cols: 120, rows: 40, settleMs: 3000 });
  // The window asks once, account or key; the answer leads to the sign-in at once.
  await press('Use your ChatGPT account');
  const copied = copiesOf(s.renderer);
  await press('Copy link');
  expect(copied).toEqual(['https://auth.openai.com/codex/device']);
  expect(s.frame).toContain('auth.openai.com/codex/device');
  await press('Open the sign-in page');
  await s.settle();
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 180_000);

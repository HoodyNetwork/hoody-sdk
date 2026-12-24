// The connect drawer's fall-back in the terminal Hub: opened at Anthropic while Claude Code's read is out, it shows the
// plan; when the agent then says it has no Claude Code the drawer goes to the key step. The web moves focus to the key
// field there (document); the terminal has no document (even `typeof document` traps), so that move must not run.
import { afterEach, expect, test } from 'bun:test';
import { renderPage } from '../../../../scripts/term/render';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
afterEach(() => { s?.close(); s = null; });

async function until(ok: (f: string) => boolean, ms = 30_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('read in flight, then no Claude Code: the plan step gives way to the key step and no browser global is read', async () => {
  s = await renderPage({ page: 'ai', path: '/ai/models?connect=anthropic', fx: 'claudeLate', cols: 120, rows: 40, settleMs: 500 });
  // Opened before the read answered: on the plan, the key beside it.
  expect(await until((f) => f.includes('Use your Claude account'))).toContain('Use your Claude account');
  // The read lands (no Claude Code on this agent): the key alone.
  await s.releaseHeld();
  const f = await until((x) => x.includes('Anthropic API key') && !x.includes('Use your Claude account'));
  expect(f).toContain('Anthropic API key');
  expect(f).not.toContain('Use your Claude account');
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
}, 180_000);

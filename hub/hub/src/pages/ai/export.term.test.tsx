import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../term/prim/semantics';
import { activeStrictGlobals } from '../../term/env/strict-globals';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const REALM = 'f1f1f1f1f1f1f1f1f1f1f1f1';

async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}
async function press(role: Role, name: string | RegExp): Promise<void> {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  let n;
  for (let i = 0; i < 8 && !n; i++) {
    [n] = queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
    if (!n) await s!.settle();
  }
  expect(n, `${role} "${String(name)}" not found:\n${s!.frame}`).toBeDefined();
  act(n!, 'press');
  await s!.settle();
}

test('The terminal offers Copy as Markdown and tells me whether the clipboard took the chat', async () => {
  activeStrictGlobals()?.clear();
  const taken: string[] = [];
  let takes = true;
  const copy = (text: string): boolean => { if (takes) taken.push(text); return takes; };
  s = await renderPage({ page: 'ai', path: `/ai/c/s-old?computer=atlas.00a1&realm=${REALM}`, cols: 120, rows: 40, settleMs: 3000, copy });
  await until((f) => f.includes('Plan the backup job'));
  await press('button', 'Export');
  const dialog = await until(x => x.includes('Copy as Markdown'));
  // The words of the terminal: its host says "web Hub" where the page says "browser" (src/term/app/termWords.ts).
  expect(dialog).toContain('You can save files in the web Hub.');
  expect(dialog).not.toContain('Save file');
  await press('button', 'Copy as Markdown');
  const f = await until((x) => x.includes('Copied as Markdown') || x.includes('Could not copy'));
  expect(f).toContain('Copied as Markdown');
  expect(f).not.toContain('Could not copy');
  // The whole chat, once: its title, what the person wrote and what the agent answered.
  expect(taken).toHaveLength(1);
  expect(taken[0]).toStartWith('# Plan the backup job\n');
  expect(taken[0]).toContain('## Person\n\n> Plan the backup job\n');
  expect(taken[0]).toContain('## Agent\n\n> I added the regression test.');
  // A clipboard that refuses: said so, and "Copied" does not stay.
  takes = false;
  await press('button', 'Copy as Markdown');
  const refused = await until((x) => x.includes('Could not copy'));
  expect(refused).toContain('Could not copy');
  expect(refused).not.toContain('Copied as Markdown');
  expect(taken).toHaveLength(1);
  expect(s.trapsAt).toEqual([]);
  expect(s.failures).toEqual([]);
  expect(s.errors.filter((e) => e.includes('TERM_GLOBAL'))).toEqual([]);
  const traps = (activeStrictGlobals()?.ledger() ?? []).filter((r) => /src\/pages\/ai\//.test(r.stack)).map((r) => r.name);
  expect(traps).toEqual([]);
  expect(refused).not.toContain('could not be drawn');
}, 180_000);

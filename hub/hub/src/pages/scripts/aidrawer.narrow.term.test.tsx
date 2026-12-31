// Terminal: the Ask drawer with a proposal at its 45-column minimum. The three footer actions do not fit on one line, so
// the footer wraps (Use this change on a line of its own) and no action is cut off the panel.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role } from '../../term/prim/semantics';
import { layoutFaults } from '../../term/prim/layoutcheck';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const sem = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const nodes = (role: Role, name: string | RegExp) => queryAllByRole(sem(), role, { name });
async function until(ok: (f: string) => boolean, ms = 30_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('the Ask drawer footer with a proposal at 45 columns: wrapped, nothing cut', async () => {
  s = await renderPage({ page: 'scripts', path: '/scripts?sel=atlas.00a1~weather.ts&ai=1', cols: 120, rows: 40, settleMs: 3000 });
  await until(() => nodes('textbox', 'What should change?').length > 0);
  const [field] = nodes('textbox', 'What should change?');
  expect(field, s.frame).toBeDefined();
  expect(await until((f) => f.includes('Hoody Free'))).toMatch(/Model[\s\S]*Hoody Free/);
  act(field!, 'focus');
  await s.settle();
  act(field!, 'type', 'return 404 for unknown cities');
  await s.settle();
  const [model] = nodes('button', /^Hoody Free/);
  expect(model, s.frame).toBeDefined();
  act(model!, 'press');
  // The picker names the ways to a model; its first one stands for the open window.
  expect(await until((f) => f.includes('[Hoody (Included)]'))).toContain('[Hoody (Included)]');
  await s.keys.press('escape');
  expect(await until((f) => !f.includes('[Hoody (Included)]'))).toContain('return 404 for unknown cities');
  const [send] = nodes('button', 'Send');
  expect(send, s.frame).toBeDefined();
  act(send!, 'press');
  await until((f) => f.includes('Adds a 404'));
  await until(() => nodes('button', 'Use this change').some((n) => !n.states.disabled));
  // The narrowest drawer: Tab to the width handle (it draws ◂ when focused), then Home.
  for (let i = 0; i < 40 && !s.frame.includes('◂'); i++) { await s.keys.press('tab'); await s.settle(); }
  expect(s.frame.includes('◂'), s.frame).toBe(true);
  await s.keys.press('home');
  await s.settle();
  const f = s.frame;
  expect(layoutFaults((s.renderer as unknown as { root: never }).root, { cols: 120, rows: 40 }), f).toEqual([]);
  expect(f).toContain('Use this change');
  expect(f).toContain('[Close agent]');
  expect(f).toContain('Send]');
}, 240_000);

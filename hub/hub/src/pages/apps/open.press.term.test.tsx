// Open on the Apps page of a terminal, by Enter and by the mouse: an app and a coding agent both start and stand among the opened
// ones. A terminal has no Board that draws an app, so Open starts it here.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { semanticsOf, type SemNode } from '../../term/prim/semantics';
import { ops } from './parts/ops';
import shelf from './shelf/strings.en.json';

let s: PageSession | null = null;
beforeEach(() => ops.reset());
afterEach(() => { s?.close(); s = null; ops.reset(); });

const flat = (ns: readonly SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const nodes = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return flat(semanticsOf({ root: r.root, stdin: r.stdin })); };
const nameOf = (app: string) => shelf.openName.replace('{{name}}', app);
const button = (app: string) => nodes().find((n) => n.role === 'button' && n.name === nameOf(app));
async function until(ok: () => boolean): Promise<void> { for (let i = 0; i < 40 && !ok(); i++) { await new Promise((r) => setTimeout(r, 100)); await s!.settle(); } }
const focused = () => nodes().filter((n) => n.states.focused).at(-1)?.name;

/** Where the row's own [Open] stands on the screen. */
function place(app: string): { x: number; y: number } {
  const lines = s!.frame.split('\n');
  for (const [y, line] of lines.entries()) {
    const at = line.indexOf(app), x = line.indexOf(`[${shelf.open}]`, at);
    if (at > 0 && x > at) return { x: x + 2, y };
  }
  throw new Error(`no [${shelf.open}] beside ${app}:\n${s!.frame}`);
}

async function pressOpen(app: string, how: 'Enter' | 'the mouse'): Promise<void> {
  s = await renderPage({ page: 'apps', fx: 'no-open', path: '/apps', cols: 140, rows: 60 });
  await until(() => button(app) !== undefined);
  expect(button(app), s.frame).toBeDefined();
  if (how === 'the mouse') { const p = place(app); return s.click(p.x, p.y); }
  for (let i = 0; i < 80 && focused() !== nameOf(app); i++) await s.keys.press('tab');
  expect(focused(), s.frame).toBe(nameOf(app));
  await s.keys.press('enter');
}
const clean = () => { expect(s!.failures).toEqual([]); expect(s!.trapsAt).toEqual([]); };

for (const how of ['Enter', 'the mouse'] as const) {
  for (const app of ['btop', 'Claude Code']) test(`${app}, by ${how}: it starts, once`, async () => {
    await pressOpen(app, how);
    await until(() => ops.get().launches.length > 0);
    expect(ops.get().launches.map((x) => x.name), s!.frame).toEqual([app]);
    clean();
  }, 240_000);

  // Its program could not be looked up: nothing starts, and the press is answered with why and a way to look again.
  test(`Gemini CLI, which could not be checked, by ${how}: the page says so`, async () => {
    await pressOpen('Gemini CLI', how);
    const why = shelf['view.unsureWhy'].slice(0, 40);
    await until(() => s!.frame.includes(why));
    expect(s!.frame).toContain(why);
    expect(nodes().some((n) => n.role === 'button' && n.name === shelf['view.look'])).toBe(true);
    expect(ops.get().launches).toEqual([]);
    clean();
  }, 240_000);
}

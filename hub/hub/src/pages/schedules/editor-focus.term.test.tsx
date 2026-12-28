// Schedules, New schedule in the terminal: the keyboard starts in the window's one box, and choosing another answer to "Who does it"
// puts it in that kind's box (parts/NewParts.tsx What: each kind's field takes the focus as it comes). The steps of what will happen
// stand below. Nothing is sent on the way.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = () => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const focused = (): string => focusedNode(tree())?.name ?? '(nothing focused)';
async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the keyboard starts in the box, and choosing Command puts it in the command`, async () => {
    s = await renderPage({ page: 'schedules', path: '/schedules?edit=new', cols, rows, settleMs: 2000 });
    await until(() => focused() === strings['nw.ai.what']);
    expect(focused()).toBe(strings['nw.ai.what']);
    const [who] = queryAllByRole(tree(), 'button', { name: new RegExp(`^${strings['nw.kind']}`) });
    expect(who, s.frame).toBeDefined();
    act(who!, 'press');
    await s.settle();
    const [command] = queryAllByRole(tree(), 'menuitemradio', { name: strings['kind.cron'] });
    expect(command, s.frame).toBeDefined();
    act(command!, 'press');
    await s.settle();
    await until(() => focused() === strings['nw.cmd']);
    expect(focused()).toBe(strings['nw.cmd']);
    expect(s.trapsAt).toEqual([]);
    expect(s.failures).toEqual([]);
    expect(s.frame).not.toContain('could not be drawn');
  }, 180_000);
}

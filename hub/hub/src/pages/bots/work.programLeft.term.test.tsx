// After "Stop task" in the terminal: the notice about a background program that may still run is drawn whole, with its link to the
// AI page and its close.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/strings.en.json';
import S from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const all = (role: Role, name: string): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return queryAllByRole(semanticsOf({ root: r.root, stdin: r.stdin }), role, { name });
};
async function find(role: Role, name: string): Promise<SemNode> {
  for (let i = 0; i < 20 && all(role, name).length === 0; i++) await s!.settle();
  const n = all(role, name)[0];
  expect(n, `${role} "${name}" not on screen:\n${s!.frame}`).toBeDefined();
  return n!;
}

for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`the notice of a program that may still run (${cols}x${rows})`, async () => {
    s = await renderPage({ page: 'bots', fx: 'stopLeft', path: '/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&tab=work&wsel=sess-a1', cols, rows, settleMs: 3000 });
    act(await find('button', S['work.stopMenu']), 'press');
    await s.settle();
    act(await find('button', S['work.stopGo']), 'press');
    await s.settle();
    // Over the open task (its head has the link to the AI page) with its close, then on the Tasks tab with a link of its own. The
    // buttons stand beside the first line, so a narrow terminal breaks the sentence around them.
    expect(s.frame).toMatch(/a program this task started may still[^[]*\[Close\]/);
    await s.keys.press('escape');
    await s.settle();
    expect(s.frame).not.toContain('Task for Chief');
    expect(s.frame).toMatch(/a program this task started.*\[See its programs\] +\[Close\]/);
    expect(s.frame).toMatch(/running\./);
    act(all('button', kit['action.close']).at(-1)!, 'press');
    await s.settle();
    expect(s.frame).not.toContain('a program this task started');
    expect(s.failures).toEqual([]);
  }, 180_000);
}

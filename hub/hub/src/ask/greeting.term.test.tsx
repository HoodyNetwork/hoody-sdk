// The Agent dock's first sentence and its Allow everything switch in the terminal: they say the same, before and after the
// person turns the switch off.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { focusedNode, semanticsOf } from '../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const focused = (p: PageSession): { role: string; name: string; checked?: unknown } | null => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin })) as { role: string; name: string; checked?: unknown } | null;
};
async function tabTo(p: PageSession, name: RegExp): Promise<void> {
  for (let i = 0; i < 160 && !name.test(focused(p)?.name ?? ''); i++) await p.keys.press('tab');
  expect(focused(p)?.name ?? '(nothing focused)').toMatch(name);
}
// The sentence wraps in the pane: its words are read without the breaks and the pane's edge.
const words = (screen: string) => screen.replace(/[│┃|]/g, ' ').replace(/\s+/g, ' ');

test('the greeting says what the switch shows, and changes with it', async () => {
  s = await renderPage({ page: 'home', cols: 80, rows: 45 });
  await s.settle();
  await tabTo(s, /^Ask$/);
  await s.keys.press('enter');
  let seen = words(await s.settle());
  expect(seen).toContain('without asking you first');
  expect(seen).not.toContain('asks before some steps');
  await tabTo(s, /^Allow everything/);
  await s.keys.press('enter');
  seen = words(await s.settle());
  expect(seen).toContain('asks before some steps');
  expect(seen).not.toContain('without asking you first');
  expect(s.trapsAt).toEqual([]);
  // The dock's open state outlives the render: close it for the next test file.
  await tabTo(s, /^Close Agent$/);
  await s.keys.press('enter');
  await s.settle();
}, 240_000);

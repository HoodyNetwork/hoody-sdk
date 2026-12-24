// Terminal: Esc in the message box of an open Bot leaves the box and nothing else, as the status line says ("Esc leaves the
// field"). The half-typed message stays, and Tab goes back into the box. Only a second Esc closes the Bot.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const box = (): SemNode | undefined => queryAllByRole(tree(), 'textbox', { name: 'Message the Bot' })[0];

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`Esc leaves the message box first and closes the Bot second, ${cols}x${rows}`, async () => {
    s = await renderPage({ page: 'bots', fx: 'many', path: '/bots', cols, rows });
    await s.settle();
    for (let i = 0; i < 60 && !/chief/i.test(focusedNode(tree())?.name ?? ''); i++) await s.keys.press('tab');
    await s.keys.press('enter');
    await s.settle();
    expect(box()).toBeDefined();
    act(box()!, 'focus'); // chief has an approval waiting here: opening it does not put the keyboard in the box
    await s.keys.type('half a message');
    expect(s.frame).toContain('half a message');

    await s.keys.press('escape');
    await s.settle();
    expect(box()).toBeDefined();
    expect(s.frame).toContain('half a message');
    expect(focusedNode(tree())?.role).not.toBe('textbox');

    // The box moved when its key line went; Tab still goes to it, not to the list or the thread beside it.
    await s.keys.press('tab');
    await s.settle();
    expect(focusedNode(tree())?.name).toBe('Message the Bot');
    await s.keys.press('escape');
    await s.settle();

    await s.keys.press('escape');
    await s.settle();
    expect(box()).toBeUndefined();
    expect(s.frame).toContain('23 Bots');
  }, 240_000);
}

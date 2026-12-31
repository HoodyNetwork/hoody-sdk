// Terminal: outside the message box `/` opens the chat's commands, or, where "/ Search" stands on the screen, is the search's: the
// commands have `:` then, and nothing on the screen names `/` for them.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const inBox = (): boolean => { const n = focusedNode(tree()); return n?.role === 'textbox' && /^Message /.test(n.name); };
const chat = (sid: string): string => `/ai/c/${sid}?computer=atlas.00a1&realm=f1f1f1f1f1f1f1f1f1f1f1f1`;

/** The chat by its address, read, and the opening's own delay (80 ms) let pass. */
async function open(sid: string, cols: number, rows: number): Promise<void> {
  s = await renderPage({ page: 'ai', path: chat(sid), cols, rows, settleMs: 5000 });
  await s.settle();
  await new Promise((r) => setTimeout(r, 300));
  await s.settle();
}

/** The words stand on the screen, at the latest after 5 s; else the picture is the error. */
async function shows(words: string): Promise<void> {
  for (let i = 0; i < 50 && !s!.frame.includes(words); i++) {
    await new Promise((r) => setTimeout(r, 100));
    await s!.settle();
  }
  if (!s!.frame.includes(words)) throw new Error(`"${words}" is not on the screen:\n${s!.frame}`);
}

test('no search on the screen: `/` outside the box opens the commands', async () => {
  await open('s-old', 80, 24);
  await shows('/ Commands');
  await s!.keys.press('tab');
  expect(inBox()).toBe(false);
  // The key sheet says the same as the button.
  await s!.keys.type('?');
  await s!.settle();
  expect(s!.frame).not.toContain("Search this page's list");
  await s!.keys.press('escape');
  await s!.settle();
  await s!.keys.type('/');
  await shows('/compact');
  expect(s!.frame).not.toContain('This page has no search field');
  expect(inBox()).toBe(true);
  // The box keeps its text for the next case, and with text in it the list cannot open.
  await s!.keys.press('backspace');
}, 240_000);

test('a search on the screen: `/` is the search\'s, `:` opens the commands', async () => {
  await open('s-old', 200, 60);
  await shows('/ Search');
  // The keyboard is in the box, where `:` is text: the button names no key.
  await shows('[Commands]');
  expect(s!.frame).not.toContain('/ commands');
  await s!.keys.press('tab');
  await shows('[: Commands]');
  expect(s!.frame).not.toContain('/ Commands');
  await s!.keys.type(':');
  await shows('/compact');
  await s!.keys.press('escape');
  await s!.settle();
}, 240_000);

// Renew sign-in in the terminal: the Access tab shows it for the shown computer's signed-in agent, and the press renews.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { frameShows } from '../../../scripts/term/wait-text';
import { act, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './AgentRenew.strings.en.json';

// A page, its window and a press: longer than the 5 s a test has by itself, and one cut off leaves its session open for the next.
setDefaultTimeout(120_000);

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => semanticsOf({ root: (p.renderer as never as { root: unknown }).root, stdin: (p.renderer as never as { stdin: unknown }).stdin } as never);
const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const find = (p: PageSession, role: string, name: string): SemNode | undefined => flat(tree(p)).find((n) => n.role === role && n.name === name);
async function until(p: PageSession, ok: () => boolean): Promise<void> {
  const end = performance.now() + 20_000;
  while (!ok() && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await p.settle(); }
  expect(ok(), p.frame).toBe(true);
}
async function press(p: PageSession, role: string, name: string): Promise<void> {
  await until(p, () => !!find(p, role, name));
  act(getByRef(tree(p), find(p, role, name)!.ref)!, 'press');
  await p.settle();
}
const words = (f: string): string => f.split('\n').map((l) => l.replace(/[│┃║█▀▄]/g, ' ')).join(' ').replace(/\s+/g, ' ');
/** A sentence is on screen: in one strip of the frame, or inside the words of something drawn (the menu stands beside the window's lines). */
const says = (p: PageSession, text: string): boolean => frameShows(p.frame, text) || flat(tree(p)).some((n) => `${n.name} ${n.description ?? ''}`.replace(/\s+/g, ' ').includes(text));

async function access(state: string): Promise<PageSession> {
  const p = await renderPage({ page: 'scripts', fx: state, path: '/scripts', cols: 140, rows: 60, settleMs: 3000 });
  s = p;
  await press(p, 'button', 'Use with your agent');
  await press(p, 'tab', 'Access');
  return p;
}

test('a signed-in agent: the line, the button, and what the press came to', async () => {
  const p = await access('aiLogin');
  await until(p, () => !!find(p, 'button', strings['renew.press']));
  expect(says(p, 'the same access as a new sign-in, for example email and domains'), p.frame).toBe(true);
  expect(says(p, strings['renew.done'])).toBe(false);
  await press(p, 'button', strings['renew.press']);
  await until(p, () => says(p, strings['renew.done']));
});

test('an agent that is signed out: no button', async () => {
  const p = await access('aiLoginUnknown');
  await new Promise((r) => setTimeout(r, 1500));
  await p.settle();
  expect(find(p, 'button', strings['renew.press']), p.frame).toBeUndefined();
  expect(words(p.frame)).toContain('Browser sign-in');
});

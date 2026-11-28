// Bots in the terminal: no Save as HTML. A terminal cannot save a file (core's save refuses there), so the chat page's
// row on the Link tab offers Open the chat page and no Save as HTML, its How to use drawer neither offers nor mentions a
// file, and a new key's one-time view offers none either, with no DOM global read (strict globals: a read is a trap). The web side is savehtml.link.test.tsx and
// keyshare.savehtml.test.tsx.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, getByRef, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = () => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const all = (role: Role, name: string | RegExp) => queryAllByRole(tree(), role, { name });
const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const saveAnywhere = () => flat(tree()).filter((n) => /Save as HTML/.test(n.name ?? ''));

test('the chat page row: Open the chat page, and no Save as HTML', async () => {
  s = await renderPage({ page: 'bots', fx: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link`, cols: 140, rows: 70, strictGlobals: true });
  await s.settle();
  const seen = s.traps.length;
  // The Addresses rows are the last five row menus, the chat page's first (opened.term.test.tsx).
  const menus = all('button', 'Row actions');
  expect(menus.length).toBeGreaterThanOrEqual(5);
  act(menus[menus.length - 5]!, 'press');
  await s.settle();
  // Control: the menu is open, and it is the chat page's (its Open is there).
  expect(all('menuitem' as Role, 'Open the chat page').length).toBe(1);
  expect(all('menuitem' as Role, /Save as HTML/)).toEqual([]);
  expect(saveAnywhere()).toEqual([]);
  expect(s.failures).toEqual([]);
  expect(s.traps.slice(seen)).toEqual([]);
}, 180_000);

test('the chat page\'s How to use drawer: no Save as HTML, and its line names no file', async () => {
  s = await renderPage({ page: 'bots', fx: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link`, cols: 140, rows: 70, strictGlobals: true });
  await s.settle();
  const seen = s.traps.length;
  const menus = all('button', 'Row actions');
  act(menus[menus.length - 5]!, 'press');
  await s.settle();
  const [how] = all('menuitem' as Role, /How to use the Chat page address/);
  expect(how).toBeDefined();
  act(how!, 'press');
  await s.settle(); await s.releaseHeld();
  const frame = (await s.settle()).replace(/\s+/g, ' ');
  // Control: the drawer is open on the chat page (its title).
  expect(frame).toContain('Chat page address');
  // The drawer's line wraps beside the list, so it is read in pieces: the old line has ", or scan", the web one does not.
  expect(frame).toContain('Open it in a browser, or scan the code');
  expect(frame).toContain('with a phone.');
  expect(frame).not.toMatch(/save a\b|opens it\./);
  expect(saveAnywhere()).toEqual([]);
  expect(s.failures).toEqual([]);
  expect(s.traps.slice(seen)).toEqual([]);
}, 180_000);

test('a new key\'s one-time view: the codes and I\'ve stored it, and no Save as HTML', async () => {
  s = await renderPage({ page: 'bots', fx: 'idle', path: `/bots?sel=${encodeURIComponent(CHIEF)}&tab=link&drawer=key`, cols: 120, rows: 40, strictGlobals: true });
  await s.settle();
  const seen = s.traps.length;
  const button = (name: string) => flat(tree()).find((n) => n.role === 'button' && n.name === name);
  const make = button('Make key');
  expect(make).toBeDefined();
  act(getByRef(tree(), make!.ref)!, 'press');
  await s.settle(); await s.releaseHeld();
  const frame = await s.settle();
  // Control: the key's view is drawn (the web offers Save as HTML right here).
  expect(frame).toContain('This is the only time');
  expect(button("I've stored it")).toBeDefined();
  expect(saveAnywhere()).toEqual([]);
  expect(frame).not.toContain('Save as HTML');
  expect(frame).not.toContain('holds this key');
  expect(s.failures).toEqual([]);
  expect(s.traps.slice(seen)).toEqual([]);
}, 180_000);

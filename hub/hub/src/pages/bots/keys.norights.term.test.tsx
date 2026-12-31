// Bots in the terminal with an API that says nothing of what a key can do: the key list, New key and New Bot show no choice, no
// word about a right and no notice about full keys, and leave no gap where it would stand. Where a key is made, one sentence says
// what it opens.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { act, getByRef, getByRole, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import { withoutKeyRights } from './keys.norights.testing';
import access from './parts/link/Access.strings.en.json';
import calm from './parts/link/calm.strings.en.json';
import newBot from './parts/newbot2/strings.en.json';
import strings from './strings.en.json';

type S = Awaited<ReturnType<typeof renderPage>>;
let s: S | null = null;
let putBack: () => void = () => undefined;
beforeAll(() => { putBack = withoutKeyRights(); });
afterEach(() => { s?.close(); s = null; });
afterAll(() => putBack());

const KEY = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
/** The frame as one line of words: a sentence may wrap anywhere. */
const flat = (frame: string) => frame.replace(/[│┃▌]/g, ' ').replace(/\s+/g, ' ');
/** The sentences and buttons about a key's right ("Choose" alone is also a word of other parts of these pages). */
const SAID = Object.values(access).map((w) => w.replace(/^\{\{count\}\} /, '')).filter((w) => !w.includes('{{') && w !== access['old.choose']);
const said = (frame: string): string[] => SAID.filter((w) => flat(frame).includes(w));
/** The drawer's own words as one line: what stands left of it (the navigation) is dropped. Then how often the sentence that says
 *  what a key opens stands there, and every other word about a right. */
const besides = (frame: string): { opens: number; more: string[] } => {
  const parts = flat(frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1)).join(' ').replace(/[█▀▄░]/g, ' ')).split(access.opens);
  return { opens: parts.length - 1, more: SAID.filter((w) => parts.some((p) => p.includes(w))) };
};
/** The most empty lines below each other in the drawer's own part (right of the navigation), up to where its content ends: the free
 *  room between a short form and the buttons at the foot of the window does not count. */
const gap = (frame: string): number => {
  const right = frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1).replace(/[│┃█▀▄]/g, ' ').trim());
  const foot = right.findLastIndex((l) => /^─{20,}$/.test(l));
  const body = right.slice(right.findIndex((l) => l !== ''), foot);
  while (body.at(-1) === '') body.pop();
  let most = 0, run = 0;
  for (const l of body) { run = l === '' ? run + 1 : 0; most = Math.max(most, run); }
  return most;
};
const show = (name: string, frame: string): void => { if (process.env.SHOW_FRAMES) console.log(`== ${name}\n${frame}`); };

async function press(text: string): Promise<void> {
  const rows = s!.frame.split('\n');
  const y = rows.findLastIndex((r) => r.includes(text));
  expect(y, `"${text}" not on screen:\n${s!.frame}`).toBeGreaterThanOrEqual(0);
  await s!.click(rows[y]!.lastIndexOf(text) + 1, y);
  await s!.settle();
}
const treeNow = (): SemNode[] => {
  const r = s!.renderer as never as { root: unknown; stdin: unknown };
  return semanticsOf({ root: r.root, stdin: r.stdin } as never);
};
/** Opens the one closed part of this drawer whose head starts with this name. */
async function unfold(drawer: string, name: string): Promise<void> {
  const tree = treeNow();
  const heads = queryAllByRole(within(getByRole(tree, 'dialog', { name: drawer })), 'button')
    .filter((n) => n.states.expanded === false && (n.name === name || n.name.startsWith(`${name} `)));
  expect(heads.map((n) => n.name), `the closed part "${name}" of "${drawer}":\n${s!.frame}`).toHaveLength(1);
  act(getByRef(tree, heads[0]!.ref), 'press');
  await s!.settle();
}
/** Types into the drawer's field with this name. An input takes keys only on the frame after it got the focus. */
async function fill(drawer: string, name: string, text: string): Promise<void> {
  act(getByRole(within(getByRole(treeNow(), 'dialog', { name: drawer })), 'textbox', { name }), 'focus');
  await s!.settle();
  await s!.keys.type(text);
  expect(getByRole(within(getByRole(treeNow(), 'dialog', { name: drawer })), 'textbox', { name }).value).toBe(text);
}
/** Turns the switch with this name on. */
async function turnOn(name: string): Promise<void> {
  const tree = treeNow();
  const flatten = (ns: SemNode[]): SemNode[] => ns.flatMap((n) => [n, ...flatten(n.children)]);
  const sw = flatten(tree).find((n) => n.role === 'switch' && n.name === name);
  expect(sw, `the switch "${name}"`).toBeDefined();
  if (sw!.states.checked !== true) act(getByRef(tree, sw!.ref)!, 'press');
  await s!.settle();
}
async function until(ok: (f: string) => boolean, ms = 20_000): Promise<string> {
  const end = performance.now() + ms;
  while (!ok(s!.frame) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  return s!.frame;
}

test('the key list, also with keys from before', async () => {
  for (const fx of ['idle', 'oldKeys']) {
    s = await renderPage({ page: 'bots', fx, path: `/bots?sel=${KEY}&tab=link`, cols: 120, rows: 60, settleMs: 3000 });
    const f = await until((x) => x.includes('my-app chat'));
    show(`list ${fx}`, f);
    expect(f).toContain('my-app chat');
    expect(said(f)).toEqual([]);
    s.close(); s = null;
  }
}, 120_000);

test('New key', async () => {
  s = await renderPage({ page: 'bots', fx: 'idle', path: `/bots?sel=${KEY}&tab=link&drawer=key`, cols: 120, rows: 60, settleMs: 3000 });
  const f = await until((x) => x.includes('Make key'));
  show('new key', f);
  expect(f).toContain('Make key');
  expect(besides(f), f).toEqual({ opens: 1, more: [] });
  // The choice would stand between the sentence and the name. Every part there stands one empty line below the last: a part
  // with nothing in it would leave a second one.
  const more = `${calm.more}  ${calm.moreWhat}`;
  const opens = f.indexOf('Full access:'), from = f.indexOf('Name', opens), to = f.indexOf(more, from);
  expect(opens).toBeGreaterThan(-1);
  expect(from).toBeGreaterThan(opens);
  expect(to, f).toBeGreaterThan(from);
  expect(gap(`${f.slice(0, to)}\n│ ${'─'.repeat(30)}`), f).toBe(1);
  // The switch for files would be the first row under "More", above the one that holds "Allowed addresses".
  const title = strings['keyForm.newTitle'];
  await unfold(title, calm.more);
  const rows = s.frame;
  const where = rows.indexOf(calm.where, rows.indexOf(more) + more.length);
  expect(where, rows).toBeGreaterThan(-1);
  expect(besides(rows), rows).toEqual({ opens: 1, more: [] });
  expect(gap(`${rows.slice(0, where)}\n│ ${'─'.repeat(30)}`), rows).toBe(1);
  const group = getByRole(within(getByRole(treeNow(), 'dialog', { name: title })), 'group', { name: strings['keyForm.sec.access'] });
  const heads = queryAllByRole(within(group), 'button').map((n) => n.name);
  expect(heads.length, heads.join(' | ')).toBe(2);
  expect(heads[0]).toStartWith(calm.where);
  expect(heads[1]).toStartWith(calm.notes);
  await unfold(title, calm.where);
  expect(s.frame).toContain('Allowed addresses');
  expect(besides(s.frame), s.frame).toEqual({ opens: 1, more: [] });
}, 120_000);

test('New Bot with a link and its first key', async () => {
  // many: the page's own sample, which has the computer c-atlas.
  s = await renderPage({ page: 'bots', fx: 'many', path: '/bots?drawer=new&initial=c-atlas', cols: 120, rows: 60, settleMs: 3000 });
  await until((x) => x.includes(newBot.job) && x.includes('Create Bot'));
  // Create Bot first asks for what the Bot should do; the link's switch stands under "More".
  await fill(strings['newBot.title'], newBot.job, 'Look at new issues.');
  await unfold(strings['newBot.title'], newBot.more);
  expect(said(s.frame), s.frame).toEqual([]);
  await turnOn('Public link');
  show('new bot before', s.frame);
  await press('Create Bot');
  const f = await until((x) => x.includes('The Bot is ready'));
  show('new bot done', f);
  expect(f).toContain('The Bot is ready');
  expect(f).toContain("This is the only time you'll see it.");
  expect(besides(f), f).toEqual({ opens: 1, more: [] });
}, 180_000);

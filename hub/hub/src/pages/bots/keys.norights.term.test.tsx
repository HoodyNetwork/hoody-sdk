// Bots in the terminal with an API that says nothing of what a key can do: the key list, New key and New Bot show no choice, no
// word about a right and no notice about full keys, and leave no gap where it would stand. Where a key is made, one sentence says
// what it opens.
import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test';
import { renderPage } from '../../../scripts/term/render';
import { act, getByRef, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { withoutKeyRights } from './keys.norights.testing';
import access from './parts/link/Access.strings.en.json';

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
/** Turns the switch with this name on. */
async function turnOn(name: string): Promise<void> {
  const r = s!.renderer as never as { root: unknown; stdin: unknown };
  const tree = semanticsOf({ root: r.root, stdin: r.stdin } as never);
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
    const f = await until((x) => x.includes('website widget'));
    show(`list ${fx}`, f);
    expect(f).toContain('website widget');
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
  // The choice would stand between the name and "Allowed addresses". Every part there stands one empty line below the last: a part
  // with nothing in it would leave a second one. (Further down are fields of three lines, two of them empty.)
  const from = f.indexOf('Name'), to = f.indexOf('Allowed addresses');
  expect(from).toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  expect(gap(`${f.slice(0, to)}\n│ ${'─'.repeat(30)}`)).toBe(1);
}, 120_000);

test('New Bot with a link and its first key', async () => {
  s = await renderPage({ page: 'bots', path: '/bots?drawer=new&initial=c-atlas', cols: 120, rows: 60, settleMs: 3000 });
  await until((x) => x.includes('Public link'));
  await turnOn('Public link');
  show('new bot before', s.frame);
  await press('Create Bot');
  const f = await until((x) => x.includes('The Bot is ready'));
  show('new bot done', f);
  expect(f).toContain('The Bot is ready');
  expect(f).toContain("This is the only time you'll see it.");
  expect(besides(f), f).toEqual({ opens: 1, more: [] });
}, 180_000);

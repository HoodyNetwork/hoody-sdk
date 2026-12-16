// Logs in the terminal: the page keys, the bands over the list and the Explain drawer, as a person meets them.
//
// | # | What | Pins |
// |---|---|---|
// | 1 | k with the focus off the list | the cursor stays on the newest row: it never jumps to the oldest one |
// | 1b | j with the focus off the list | steps to the second row, from the cursor the list draws on the first |
// | 2 | p on a narrow page | the folded problem strip opens (the key and the strip's heading are one switch) |
// | 3 | the strip folded | its one line is the only count of kinds: the header does not repeat it |
// | 3b | a short terminal (80x24) | the strip starts folded to its one line, p opens it; at 120x40 it starts open |
// | 3c | nothing happened | the state is the kit's own block: each sentence whole on its line, the action a row apart |
// | 4 | a read told to slow down | the page says it is still reading, then settles on the "too many reads" band |
// | 5 | reads stopped for a while | the band says until when; the actions that only read again are not offered |
// | 6 | a computer that needs an update | the band opens the Guide; Try again stays beside it |
// | 7 | only the changes could be read | the band says the rows are the changes made to the computer |
// | 8 | Explain, no answer (80x24) | "No answer came back" is on the screen, above what was read |
// | 9 | Explain, Change (80x24) | the focus is in the model chooser, which is on the screen |
// | 9b | Explain, Change, then Ask with no answer (80x24) | the outcome is brought back on the screen |
// | 9c | a row open at 80x24 | the header keeps the count of kinds, since no strip line is drawn there |
// | 10 | no computer | the header does not speak of "this computer" |
// | 11 | a tall terminal | one blank row sets the list apart from the bands above it; See what failed is the accent |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { rendererHitAt, replay, shotSteps, type Node } from '../../../scripts/term/shot-replay';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import './fixtures';
import shots from './shots';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const EVERYTHING = '/logs?src=everything';
const ALT = { meta: true } as never;
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const fill = (x: string, v: Record<string, string | number>): string => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
/** A sentence as one frame line may hold it: its first words (the rest may wrap). */
const head = (x: string, words = 4): string => x.split(' ').slice(0, words).join(' ');
const buttons = (p: PageSession, name: string | RegExp) => queryAllByRole(tree(p), 'button', { name });
/** The clock time of the row the list's cursor is on (focused bar or resting mark). */
const cursorTime = (frame: string): string | undefined => /^\s*(?:│\s+)?[▌›] (\d\d:\d\d:\d\d)/m.exec(frame.split('\n').map((l) => l.replace(/^.*?│ {2}/, ' ')).join('\n'))?.[1];
/** The clock time of the first data row drawn. */
const firstTime = (frame: string): string | undefined => /(\d\d:\d\d:\d\d)/.exec(frame.slice(frame.indexOf(strings['col.time'])))?.[1];

/** The pane's rows (right of the sidebar's rule) as one run of words: the header's sentence stands at a reading width and may wrap. */
const flat = (frame: string): string => frame.split('\n').map((l) => l.slice(l.indexOf('│') + 1)).join(' ').replace(/\s+/g, ' ');

/** A shot's steps replayed on the page in the given state and size. */
async function shot(name: string, fx: string | null, cols: number, rows: number): Promise<PageSession> {
  const sh = shots.find((x) => x.name === name)!;
  const p = await renderPage({ page: 'logs', ...(fx ? { fx } : {}), cols, rows, path: `/logs${sh.path ?? ''}` });
  s = p;
  const r = p.renderer as unknown as { root: unknown; stdin: never };
  const hitAt = rendererHitAt(p.renderer);
  const why = await replay(p, shotSteps(sh), { tree: () => semanticsOf({ root: r.root as never, stdin: r.stdin }) as unknown as Node[], cols, rows, ...(hitAt ? { hitAt } : {}) });
  expect(why).toBeNull();
  return p;
}

test('k with the focus off the list keeps the cursor on the newest row', async () => {
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  let frame = await until(p, () => firstTime(p.frame) !== undefined);
  const newest = firstTime(frame);
  expect(newest).toBeDefined();
  // Off the list, onto a button of the bar: the keys are the page's now, not the list's own.
  const refresh = buttons(p, strings['act.refresh'])[0];
  expect(refresh).toBeDefined();
  act(refresh!, 'focus');
  frame = await p.settle();
  expect(focusedNode(tree(p))?.name).toBe(strings['act.refresh']);
  await p.keys.press('k');
  frame = await p.settle();
  expect(cursorTime(frame)).toBe(newest);
  // j then steps to the second row, from the cursor the list draws.
  await p.keys.press('j');
  frame = await p.settle();
  // The second row drawn, and no other: the time of the row right under the newest one.
  const times = [...frame.slice(frame.indexOf(strings['col.time'])).matchAll(/(\d\d:\d\d:\d\d)/g)].map((m) => m[1]);
  expect(times[0]).toBe(newest);
  expect(cursorTime(frame)).toBe(times[1]);
  expect(times[1]).not.toBe(newest);
  await p.keys.press('k');
  frame = await p.settle();
  expect(cursorTime(frame)).toBe(newest);
  expect(p.failures).toEqual([]);
}, 240_000);

test('j with the focus off the list steps from the cursor the list draws, to the second row', async () => {
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  let frame = await until(p, () => firstTime(p.frame) !== undefined);
  const newest = firstTime(frame);
  act(buttons(p, strings['act.refresh'])[0]!, 'focus');
  frame = await p.settle();
  // The list draws its cursor on the newest row before any key moved it.
  expect(cursorTime(frame)).toBe(newest);
  await p.keys.press('j');
  frame = await p.settle();
  // The second row drawn, and no other: the time of the row right under the newest one.
  const times = [...frame.slice(frame.indexOf(strings['col.time'])).matchAll(/(\d\d:\d\d:\d\d)/g)].map((m) => m[1]);
  expect(times[0]).toBe(newest);
  expect(cursorTime(frame)).toBe(times[1]);
  expect(times[1]).not.toBe(newest);
  expect(p.failures).toEqual([]);
}, 240_000);

test('p opens the folded problem strip while the Ask dock narrows the page', async () => {
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  let frame = await until(p, () => p.frame.includes(strings['g.title']));
  expect(flat(frame).match(/kinds? of problem/g)?.length).toBe(1);
  // Alt+J opens the Ask dock beside the page: the page is now narrow, and the strip folds to its one line.
  await p.keys.press('j', ALT);
  frame = await until(p, () => !p.frame.includes(strings['g.title']), 12);
  expect(frame).not.toContain(strings['g.title']);
  expect(frame).toMatch(/kinds? of problem/);
  // Folded, the strip's line is the one place the kinds are counted (the header had said it a second time).
  expect(flat(frame).match(/kinds? of problem/g)?.length).toBe(1);
  // Back on the page (the dock took the focus): p is a page key.
  act(buttons(p, strings['act.refresh'])[0]!, 'focus');
  await p.settle();
  await p.keys.press('p');
  frame = await until(p, () => p.frame.includes(strings['g.title']), 8);
  expect(frame).toContain(strings['g.title']);
  await p.keys.press('p');
  frame = await until(p, () => !p.frame.includes(strings['g.title']), 8);
  expect(frame).not.toContain(strings['g.title']);
  // The dock's open state outlives the render: close it for the next test.
  await p.keys.press('j', ALT);
  await p.settle();
  expect(p.failures).toEqual([]);
}, 240_000);

test('a short terminal folds the strip to one line, p opens it; a tall one starts open', async () => {
  s = await renderPage({ page: 'logs', cols: 80, rows: 24, path: EVERYTHING });
  let p = s;
  const kinds = /\d+ kinds? of problem/;
  let frame = await until(p, () => kinds.test(p.frame));
  expect(frame).toMatch(kinds);
  expect(frame).not.toContain(strings['g.title']);
  expect(flat(frame).match(/kinds? of problem/g)?.length).toBe(1);
  await p.keys.press('p');
  frame = await until(p, () => p.frame.includes(strings['g.title']), 8);
  expect(frame).toContain(strings['g.title']);
  expect(p.failures).toEqual([]);
  p.close();
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  p = s;
  frame = await until(p, () => p.frame.includes(strings['g.title']));
  expect(frame).toContain(strings['g.title']);
}, 240_000);

test('nothing happened: the state is the kit\'s own block, each sentence whole on its line', async () => {
  s = await renderPage({ page: 'logs', fx: 'empty', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const frame = await until(p, () => p.frame.includes(strings['st.emptyTitle']));
  // The kit's own empty block: title, body sentences whole across the measure, with its action a row apart.
  expect(flat(frame)).toContain(strings['st.emptyTitle']);
  expect(flat(frame)).toContain(strings['lk.empty']);
  const lines = frame.split('\n');
  const actAt = lines.findIndex((l) => l.includes(strings['lk.openPrograms']));
  expect(actAt).toBeGreaterThan(0);
  expect(lines[actAt - 1]!.slice(lines[actAt - 1]!.indexOf('│') + 1).trim()).toBe('');
  expect(p.failures).toEqual([]);
}, 240_000);

test('a read told to slow down: the page says it is still reading', async () => {
  s = await renderPage({ page: 'logs', fx: 'rate', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const frame = await until(p, () => p.frame.includes(head(strings['st.rateWait'], 6)));
  // The first rows are the changes: until the computer's own activity answers, the page says it is still reading.
  // (The read is sent again after a wait the fixture clock never ends; controller.waiting.test.ts follows it to the
  // "too many reads" band.)
  expect(frame).toContain(strings['st.rateWait']);
  expect(frame).toContain(strings['src.changes']);
  expect(p.failures).toEqual([]);
}, 240_000);

test('reads stopped for a while: the band says until when, and nothing offers to read again at once', async () => {
  s = await renderPage({ page: 'logs', fx: 'quota', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const until10 = fill(strings['st.quotaIn'], { when: fill(strings['wait.minutes_other'], { n: 10 }) });
  const frame = await until(p, () => p.frame.includes(head(until10, 6)));
  expect(frame.replace(/\s+/g, ' ')).toContain(fill(strings['wait.minutes_other'], { n: 10 }));
  expect(frame).not.toContain('Try again in a while');
  expect(buttons(p, strings['act.seeFailed'])).toEqual([]);
  expect(buttons(p, strings['act.around'])).toEqual([]);
  expect(p.failures).toEqual([]);
}, 240_000);

test('a computer that needs an update: the band opens the Guide, Try again beside it', async () => {
  s = await renderPage({ page: 'logs', fx: 'oldKit', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  await until(p, () => buttons(p, strings['act.retry']).length > 0);
  expect(buttons(p, strings['act.guide']).length).toBe(1);
  expect(buttons(p, strings['act.retry']).length).toBe(1);
  act(buttons(p, strings['act.guide'])[0]!, 'press');
  const frame = await until(p, () => !p.frame.includes(strings['col.what']), 20);
  // The Guide is open: the Logs list is gone.
  expect(frame).not.toContain(strings['col.what']);
  expect(p.failures).toEqual([]);
}, 240_000);

test('only the changes could be read: the band says what the rows are', async () => {
  s = await renderPage({ page: 'logs', fx: 'blocked', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const frame = await until(p, () => p.frame.includes(head(strings['st.blocked'], 5)));
  expect(frame).toContain(head(strings['st.changesOnly'], 5));
  expect(p.failures).toEqual([]);
}, 240_000);

test('Explain with no answer: the outcome is on the screen at 80x24, above what was read', async () => {
  const p = await shot('explain-lost', 'explainLost', 80, 24);
  const lost = head(strings['explain.out.lost'], 5);
  const frame = await until(p, () => p.frame.includes(lost));
  expect(frame).toContain(lost);
  expect(frame.indexOf(lost)).toBeLessThan(frame.indexOf(strings['explain.exactly']) < 0 ? Infinity : frame.indexOf(strings['explain.exactly']));
  expect(p.failures).toEqual([]);
}, 240_000);

/** Every node under `n`, itself first. */
const under = (n: SemNode): SemNode[] => [n, ...((n as unknown as { children?: SemNode[] }).children ?? []).flatMap(under)];

test('Explain, Change: the focus goes into the model chooser, which is on the screen at 80x24', async () => {
  const p = await shot('explain-model', null, 80, 24);
  const chooser = () => queryAllByRole(tree(p), 'group', { name: strings['explain.pick.label'] })[0];
  const inChooser = () => { const c = chooser(), at = focusedNode(tree(p)); return !!c && !!at && under(c).some((x) => x.ref === at.ref); };
  const frame = await until(p, inChooser, 12);
  // Not left on Change, and not on the drawer's own Close: on a control of the chooser, whose words are on the screen.
  expect(chooser()).toBeDefined();
  expect(inChooser()).toBe(true);
  const at = focusedNode(tree(p))!;
  expect(at.name).not.toBe(strings['explain.model.change']);
  expect(frame).toContain(at.name);
  expect(p.failures).toEqual([]);
}, 240_000);

test('Explain, Change, then Ask with no answer: the outcome is brought back on screen at 80x24', async () => {
  // Change opens the chooser; the outcome of the request stands first in the drawer.
  const p = await shot('explain-model', 'explainLost', 80, 24);
  const lost = head(strings['explain.out.lost'], 4);
  expect(p.frame).toContain('Set up a provider');
  const ask = buttons(p, strings['explain.ask'])[0];
  expect(ask).toBeDefined();
  act(ask!, 'press');
  const frame = await until(p, () => p.frame.includes(lost), 24);
  expect(frame).toContain(lost);
  expect(p.failures).toEqual([]);
}, 240_000);

test('a row open at 80x24: the header still counts the kinds of problem (no strip line is drawn to say it)', async () => {
  s = await renderPage({ page: 'logs', cols: 80, rows: 24, path: '/logs?src=everything&sel=k300' });
  const p = s;
  const kinds = / kinds of problem\./;
  const frame = await until(p, () => kinds.test(flat(p.frame)), 24);
  expect(flat(frame)).toMatch(kinds);
  expect(strings.kinds_other).toMatch(kinds);
  expect(p.failures).toEqual([]);
}, 240_000);

test('no computer: the header does not speak of this computer', async () => {
  s = await renderPage({ page: 'logs', fx: 'noComputer', cols: 80, rows: 24, path: EVERYTHING });
  const frame = await s.settle();
  expect(frame).toContain(strings.title);
  expect(frame).not.toContain(head(strings.subtitle, 5));
  expect(s.failures).toEqual([]);
}, 240_000);

test('a tall terminal keeps one blank row between the bands and the list', async () => {
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const frame = await until(p, () => p.frame.includes(strings['col.what']));
  const lines = frame.split('\n');
  const headAt = lines.findIndex((l) => l.includes(strings['col.time']) && l.includes(strings['col.what']));
  expect(headAt).toBeGreaterThan(0);
  // The pane's own text on the row above the list head (the sidebar is left of the first │).
  expect(lines[headAt - 1]!.replace(/^.*?│/, '').replace(/[█░▀▄]/g, '').trim()).toBe('');
  expect(lines[headAt - 2]!.replace(/^.*?│/, '').replace(/[█░▀▄]/g, '').trim()).not.toBe('');
  // With no row open, the header's See what failed is the screen's one accent: not the quiet bracket form.
  expect(frame).toContain(strings['act.seeFailed']);
  expect(frame).not.toContain(`[${strings['act.seeFailed']}]`);
  expect(p.failures).toEqual([]);
}, 240_000);

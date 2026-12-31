// Logs in the terminal: the page keys, the bands over the list and the Explain drawer, as a person meets them.
//
// | # | What | Pins |
// |---|---|---|
// | 1 | k with the focus off the list | the cursor stays on the newest row: it never jumps to the oldest one |
// | 1b | j with the focus off the list | steps to the second row, from the cursor the list draws on the first |
// | 2 | p, twice | the kinds of problem under the time line fold to one line that counts them, and open again |
// | 3 | a short terminal (80x24) | they start folded, p opens them; at 120x40 they start open |
// | 3c | nothing happened | the state is the kit's own block: each sentence whole on its line, the action a row apart |
// | 4 | a read told to slow down | the page says it is still reading, then settles on the "too many reads" band |
// | 5 | reads stopped for a while | the band says until when; the actions that only read again are not offered |
// | 6 | a computer that needs an update | the band opens the Guide; Try again stays beside it |
// | 7 | only the changes could be read | the band says the rows are the changes made to the computer |
// | 8 | Explain, no answer (80x24) | "No answer came back" is on the screen, above what was read |
// | 9 | Explain, the model (80x24) | the focus is in the open list, which is on the screen and names every service |
// | 9b | Explain, the model, then Ask with no answer (80x24) | the outcome is brought back on the screen |
// | 9c | a row open at 80x24 | the header keeps the count of kinds, since no strip line is drawn there |
// | 10 | no computer | the header does not speak of "this computer" |
// | 11 | a tall terminal | one blank row sets the list apart from the bands above it; Let an agent look at it is the accent |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { rendererHitAt, replay, shotSteps, type Node } from '../../../scripts/term/shot-replay';
import { act, focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import './fixtures';
import shots from './shots';
import { interpolate } from '@kit';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const EVERYTHING = '/logs?src=everything';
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

/** The kinds of problem drawn under the time line, a line each. */
const kindLines = (p: PageSession): number => buttons(p, /Show these lines$/).length;

test('p folds the kinds of problem to one line that counts them, and opens them again', async () => {
  s = await renderPage({ page: 'logs', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  await until(p, () => kindLines(p) > 0);
  expect(kindLines(p)).toBe(3);
  expect(flat(p.frame)).not.toMatch(/kinds? of problem/);
  await p.keys.press('p');
  await until(p, () => kindLines(p) === 0, 8);
  expect(kindLines(p)).toBe(0);
  // Folded, that line is the one place the kinds are counted.
  expect(flat(p.frame).match(/\d+ kinds? of problem/g)?.length).toBe(1);
  await p.keys.press('p');
  await until(p, () => kindLines(p) > 0, 8);
  expect(kindLines(p)).toBe(3);
  expect(p.failures).toEqual([]);
}, 240_000);

test('a short terminal starts with the kinds of problem folded, and p opens them', async () => {
  s = await renderPage({ page: 'logs', cols: 80, rows: 24, path: EVERYTHING });
  const p = s;
  await until(p, () => /\d+ kinds? of problem/.test(p.frame));
  expect(flat(p.frame).match(/\d+ kinds? of problem/g)?.length).toBe(1);
  expect(kindLines(p)).toBe(0);
  await p.keys.press('p');
  await until(p, () => kindLines(p) > 0, 8);
  expect(kindLines(p)).toBe(3);
  expect(p.failures).toEqual([]);
}, 240_000);

test('nothing happened: the state is the kit\'s own block, each sentence whole on its line', async () => {
  s = await renderPage({ page: 'logs', fx: 'empty', cols: 120, rows: 40, path: EVERYTHING });
  const p = s;
  const title = fill(strings['st.empty'], { when: strings['when.1h'] });
  const frame = await until(p, () => p.frame.includes(title));
  // The kit's own empty block: title, body sentences whole across the measure, with its action a row apart.
  expect(flat(frame)).toContain(title);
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
  const waiting = interpolate(strings['st.rateWait'], { computer: 'atlas' });
  const frame = await until(p, () => p.frame.includes(head(waiting, 6)));
  // The first rows are the changes: until the computer's own activity answers, the page says it is still reading.
  // (The read is sent again after a wait the fixture clock never ends; controller.waiting.test.ts follows it to the
  // "too many reads" band.)
  expect(frame).toContain(waiting);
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
  expect(frame.indexOf(lost)).toBeLessThan(frame.indexOf(strings['explain.shown']) < 0 ? Infinity : frame.indexOf(strings['explain.shown']));
  expect(p.failures).toEqual([]);
}, 240_000);

/** Every node under `n`, itself first. */
const under = (n: SemNode): SemNode[] => [n, ...((n as unknown as { children?: SemNode[] }).children ?? []).flatMap(under)];

test('Explain, the model: the focus goes into the open list, which is on the screen at 80x24', async () => {
  const p = await shot('explain-model', null, 80, 24);
  const frame = await until(p, () => focusedNode(tree(p))?.role === 'searchbox', 12);
  const at = focusedNode(tree(p));
  expect(at?.role).toBe('searchbox');
  expect(frame).toContain(at!.name);
  for (const service of ['Hoody', 'Claude', 'OpenAI', 'Google']) expect(frame).toContain(`[${service} (`);
  expect(p.failures).toEqual([]);
}, 240_000);

test('Explain, the model, then Ask with no answer: the outcome is brought back on screen at 80x24', async () => {
  // The list closes; the outcome of the request stands first in the drawer.
  const p = await shot('explain-model', 'explainLost', 80, 24);
  const lost = head(strings['explain.out.lost'], 4);
  await p.keys.press('escape');
  await p.settle();
  expect(p.frame).not.toContain('All models');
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
  expect(frame).not.toContain(head(interpolate(strings.subtitle, { computer: strings['explain.judge.thisComputer'] }), 5));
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
  // With no row open, the header's Let an agent look at it is the screen's one accent: not the quiet bracket form.
  expect(frame).toContain(strings['agent.look']);
  expect(frame).not.toContain(`[${strings['agent.look']}]`);
  expect(p.failures).toEqual([]);
}, 240_000);

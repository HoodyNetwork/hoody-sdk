// Files in the terminal: a pane while the list of computers is read in parts, stopped at its limit, or missing a part.
//
// | # | State and address | Pins |
// |---|---|---|
// | 1 | more pages still loading, the pane names a computer | "Looking for that computer", never failure words |
// | 2 | more pages still loading, no computer named | the pick prompt says the list is still being read |
// | 3 | a page failed, the pane names a computer | no "yet", and a single Try again inside the pane (no duplicate stale band) |
// | 4 | the list stopped at its limit, the pane names a computer | no "yet", and a way to Computers |
// | 5 | the list stopped at its limit, no computer named | the pick prompt says how many computers Files lists |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';
import { ALL_PAGES_MAX } from '@core';
import { formatNumber } from '@kit';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flat = (frame: string): string => frame.replace(/\s+/g, ' ');
const NAMED = '/files?a=atlas.00a1&ap=%2Fsrv';
async function shown(fx: string, path: string | undefined, want: string): Promise<{ p: PageSession; frame: string }> {
  s = await renderPage({ page: 'files', fx, cols: 120, rows: 40, ...(path ? { path } : {}) });
  let frame = flat(await s.settle());
  for (let i = 0; i < 40 && !frame.includes(want); i++) { await pause(250); frame = flat(await s.settle()); }
  return { p: s, frame };
}
const buttons = (p: PageSession, name: string): number => queryAllByRole(tree(p), 'button').filter((b) => b.name === name).length;

test('still reading, a computer named: looking, not a failure', async () => {
  const { frame } = await shown('pagesSlow', NAMED, strings['pick.unknownMore']);
  expect(frame).toContain(strings['pick.looking']);
  expect(frame).not.toContain(strings['pick.unknown']);
  expect(frame).not.toContain(strings['pick.notFound']);
}, 240_000);

test('still reading, no computer named: the prompt says the list is still read', async () => {
  const { frame } = await shown('pagesSlow', undefined, strings['pick.title']);
  expect(frame).toContain(strings['pick.title']);
  expect(frame).toContain(strings['pick.unknownMore']);
}, 240_000);

test('a part of the list failed, a computer named: one failure state with Try again in the pane', async () => {
  const { p, frame } = await shown('pagesFailed', NAMED, strings['pick.unknownFailed']);
  expect(frame).toContain(strings['pick.notFound']);
  expect(frame).not.toContain(strings['pick.unknown']);
  expect(buttons(p, strings['list.retry'])).toBe(1);
}, 240_000);

test('the list stopped at its limit, a computer named: a way to Computers', async () => {
  const { p, frame } = await shown('pagesCapped', '/files?a=nowhere.0000', strings['pick.notFound']);
  expect(frame).toContain(strings['pick.notFound']);
  expect(frame).not.toContain(strings['pick.unknown']);
  expect(buttons(p, strings['action.openComputers'])).toBe(1);
}, 240_000);

test('the list stopped at its limit, no computer named: the prompt says how many are listed', async () => {
  const { frame } = await shown('pagesCapped', '/files', strings['pick.title']);
  expect(frame).toContain(strings['pick.title']);
  // The sentence wraps beside the sidebar: its opening words stand for it.
  expect(frame).toContain(strings['pick.cappedBody'].split('{{max}}')[0]!.trim());
  // And the number itself, as the page formats it (the list stops at ALL_PAGES_MAX pages of 100).
  expect(frame).toContain(formatNumber(ALL_PAGES_MAX * 100));
}, 240_000);

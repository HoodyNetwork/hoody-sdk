// A Bot's settings in the terminal have the web page's groups in the web page's order, and the old address of Advanced opens
// Your own programs.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Where each of `words` first stands, in one tall window. */
async function rowsOf(section: string, words: readonly string[]): Promise<number[]> {
  s = await renderPage({ page: 'bots', fx: 'idle', cols: 120, rows: 90, path: `/bots?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief&settings=${section}` });
  let frame = await s.settle();
  for (let i = 0; i < 20 && !words.every((w) => frame.includes(w)); i++) { await pause(250); frame = await s.settle(); }
  const lines = frame.split('\n');
  for (const w of words) expect(lines.some((l) => l.includes(w)), `${w}\n${frame}`).toBe(true);
  expect(s.failures).toEqual([]);
  return words.map((w) => lines.findLastIndex((l) => l.includes(w)));
}
const inOrder = (at: number[]) => expect(at).toEqual([...at].sort((a, b) => a - b));

test('Helpers: the model, what they may do, then the limits', async () => {
  inOrder(await rowsOf('workers', [strings['helpers.whose'], strings['helpers.g.may'], strings['helpers.g.limits']]));
}, 240_000);

test('Your own programs, at the address of the old page Advanced: the way to connect one, then how they get their answers', async () => {
  inOrder(await rowsOf('advanced', [strings['program.pageDesc'].slice(0, 30), strings['program.connect'], strings['program.title'], strings['program.wait']]));
}, 240_000);

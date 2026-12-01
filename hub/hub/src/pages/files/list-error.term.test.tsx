// Files in the terminal: the list of computers failed with nothing kept.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | listError state (HTTP 500) | the failure says the read's own reason and offers Details (the read's rejection reaches the state) beside Try again |
// | 2 | listMalformed state (an answer that is no list: no HTTP status) | the page's own sentence, never "No answer from the server", and Details still |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import kit from '../../kit/states/strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const flat = (f: string) => f.replace(/\s+/g, ' ');
const first = (sentence: string) => sentence.split('.')[0]!;
async function failed(fx: string): Promise<{ p: PageSession; frame: string }> {
  s = await renderPage({ page: 'files', fx, cols: 120, rows: 40 });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes(strings['list.failed']); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(strings['list.failed']);
  return { p, frame };
}

test('the computer list failed: Try again and Details', async () => {
  const { p, frame } = await failed('listError');
  const buttons = queryAllByRole(tree(p), 'button').map((b) => b.name);
  expect(buttons.some((n) => /^try again/i.test(n))).toBe(true);
  expect(buttons.some((n) => /^details/i.test(n))).toBe(true);
  // The read's own reason is the body: the page's fixed sentence would take its place, so it is not passed with an error.
  expect(flat(frame)).toContain(first(kit['err.server']));
  expect(frame).not.toContain(first(strings['list.failedBody']));
}, 240_000);

test('an answer that is no list: the page says it, not "no answer"', async () => {
  const { p, frame } = await failed('listMalformed');
  // The server did answer: no HTTP status is no reason to tell the person to check their connection.
  expect(flat(frame)).not.toContain(first(kit['err.noAnswer']));
  expect(flat(frame)).toContain(first(strings['list.failedBody']));
  expect(queryAllByRole(tree(p), 'button').map((b) => b.name).some((n) => /^details/i.test(n))).toBe(true);
}, 240_000);

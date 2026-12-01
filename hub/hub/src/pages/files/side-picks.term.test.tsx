// Files in the terminal, two panes shown one at a time (From / To, where two do not fit side by side).
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | 80 columns, Two panes; pick notes.txt and report.pdf in From → To → From | both are still picked and the bulk bar still counts 2: looking at the other side does not drop a transfer's picks |
// | 2 | as 1, then From opens another folder and comes back | the picks belong to the folder they were made in: none come back |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const TWO = '/files?a=atlas.00a1&ap=%2Fhome%2Fada&b=atlas.00a1&bp=%2Fsrv&panes=two';
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const rowNamed = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'row').find((r) => r.name.split(/\s+/).includes(name));
const boxOf = (p: PageSession, name: string): SemNode | undefined => { const r = rowNamed(p, name); return r ? queryAllByRole(within(r), 'checkbox')[0] : undefined; };
const picked = (p: PageSession, name: string): boolean => boxOf(p, name)?.states.checked === true;
const side = (p: PageSession, which: 'a' | 'b'): SemNode | undefined => queryAllByRole(tree(p), 'radio', { name: strings[which === 'a' ? 'side.a' : 'side.b'] })[0];

async function pickTwo(p: PageSession): Promise<void> {
  await until(p, () => boxOf(p, 'report.pdf') !== undefined);
  for (const name of ['notes.txt', 'report.pdf']) {
    act(boxOf(p, name)!, 'press');
    await until(p, () => picked(p, name));
    expect(picked(p, name)).toBe(true);
  }
}

test('From / To: the picks in From are still there after a look at To', async () => {
  s = await renderPage({ page: 'files', cols: 80, rows: 24, path: TWO });
  const p = s;
  await pickTwo(p);
  expect(side(p, 'b')).toBeDefined();
  act(side(p, 'b')!, 'press');
  // To shows /srv: its own rows, none of From's.
  await until(p, () => rowNamed(p, 'media') !== undefined && rowNamed(p, 'notes.txt') === undefined);
  expect(rowNamed(p, 'notes.txt')).toBeUndefined();
  act(side(p, 'a')!, 'press');
  const frame = await until(p, () => boxOf(p, 'report.pdf') !== undefined);
  expect(picked(p, 'notes.txt')).toBe(true);
  expect(picked(p, 'report.pdf')).toBe(true);
  expect(picked(p, 'hosts-link')).toBe(false);
  expect(frame).toContain('2 selected');
  expect(p.failures).toEqual([]);
}, 240_000);

test('From / To: picks belong to their folder and do not follow the pane to another one', async () => {
  s = await renderPage({ page: 'files', cols: 80, rows: 24, path: TWO });
  const p = s;
  await pickTwo(p);
  // Into projects and back up: another folder, then the first one again.
  act(rowNamed(p, 'projects')!, 'press');
  await until(p, () => rowNamed(p, 'README.md') !== undefined);
  expect(rowNamed(p, 'README.md')).toBeDefined();
  await p.keys.press('backspace');
  await until(p, () => boxOf(p, 'report.pdf') !== undefined);
  // The rows are back with their checkboxes (a row that never came back would also read "not picked").
  expect(boxOf(p, 'notes.txt')).toBeDefined();
  expect(boxOf(p, 'report.pdf')).toBeDefined();
  expect(picked(p, 'notes.txt')).toBe(false);
  expect(picked(p, 'report.pdf')).toBe(false);
  // And a look at To and back revives nothing.
  act(side(p, 'b')!, 'press');
  await until(p, () => rowNamed(p, 'media') !== undefined);
  expect(rowNamed(p, 'media')).toBeDefined();
  act(side(p, 'a')!, 'press');
  await until(p, () => boxOf(p, 'report.pdf') !== undefined);
  expect(boxOf(p, 'notes.txt')).toBeDefined();
  expect(picked(p, 'notes.txt')).toBe(false);
  expect(boxOf(p, 'report.pdf')).toBeDefined();
  expect(picked(p, 'report.pdf')).toBe(false);
  expect(p.failures).toEqual([]);
}, 240_000);

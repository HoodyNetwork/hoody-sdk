// Files in the terminal: a paused computer is worded as paused, never as stopped.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | pane A on fjord (paused) | the pane says fjord is paused and to resume it, not "Start fjord"; |
// | 2 | pane A on cedar (stopped) | still "Start cedar to see its files." |
// | 3 | pane A on atlas, the computer picker open | fjord's row says Paused, cedar's says Stopped |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const fill = (x: string, v: Record<string, string | number>): string => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: (frame: string) => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(frame); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const flat = (frame: string): string => frame.replace(/\s+/g, ' ');

test('a paused computer: the pane says paused and Resume, never Start', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=fjord.00f6' });
  const want = fill(strings['st.paused'], { name: 'fjord' });
  const frame = flat(await until(s, (f) => flat(f).includes(want)));
  expect(frame).toContain(want);
  expect(frame).not.toContain(fill(strings['st.stopped'], { name: 'fjord' }));
  expect(s.failures).toEqual([]);
}, 240_000);

test('a stopped computer still says Start', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=cedar.00c3' });
  const want = fill(strings['st.stopped'], { name: 'cedar' });
  const frame = flat(await until(s, (f) => flat(f).includes(want)));
  expect(frame).toContain(want);
  expect(frame).not.toContain(fill(strings['st.paused'], { name: 'cedar' }));
}, 240_000);

test('the computer picker words fjord as Paused and cedar as Stopped', async () => {
  s = await renderPage({ page: 'files', cols: 120, rows: 40, path: '/files?a=atlas.00a1&ap=%2Fsrv' });
  const p = s;
  const label = fill(strings['pick.label'], { pane: strings['pane.a'] });
  const trigger = () => queryAllByRole(tree(p), 'button').find((b) => b.name.endsWith(label));
  await until(p, () => trigger() !== undefined);
  expect(trigger()).toBeDefined();
  act(trigger()!, 'press');
  const option = (name: string) => queryAllByRole(tree(p), 'radio').find((o) => o.name.split(/\s+/).includes(name));
  await until(p, () => option('fjord') !== undefined);
  expect(option('fjord')?.name).toContain(strings['pick.paused']);
  expect(option('fjord')?.name).not.toContain(strings['pick.stopped']);
  expect(option('cedar')?.name).toContain(strings['pick.stopped']);
}, 240_000);

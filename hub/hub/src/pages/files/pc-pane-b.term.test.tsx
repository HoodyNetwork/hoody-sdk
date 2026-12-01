// Files in the terminal: Use from your PC pressed in the second pane. The PC tab reads the first pane, so the press puts
// this pane's computer and folder there.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | two panes, both too big (A /srv, B /var/log), press B's Use from your PC | the PC tab is open and its mount lines name /var/log, not /srv |
// | 2 | pane A on another computer (cedar, stopped), pane B on atlas /var/log, press B's Use from your PC | the PC tab is about atlas and /var/log, not cedar |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import pc from './pc/pc.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ways = (p: PageSession) => queryAllByRole(tree(p), 'button', { name: pc['tab.pc'] });
const tab = (p: PageSession) => queryAllByRole(tree(p), 'tab', { name: pc['tab.pc'] })[0];

/** Presses the last Use from your PC button (pane B's) once `count` are drawn; returns the PC tab's frame. */
async function pressB(p: PageSession, count: number): Promise<string> {
  await p.settle();
  for (let i = 0; i < 40 && ways(p).length < count; i++) { await pause(250); await p.settle(); }
  expect(ways(p).length).toBe(count);
  act(ways(p)[count - 1]!, 'press');
  let frame = await p.settle();
  for (let i = 0; i < 40 && !(tab(p)?.states.selected === true && frame.includes('hoody mount')); i++) { await pause(250); frame = await p.settle(); }
  expect(tab(p)?.states.selected).toBe(true);
  return frame;
}

test("pane B's Use from your PC shows pane B's folder", async () => {
  s = await renderPage({ page: 'files', fx: 'tooBig', cols: 200, rows: 60, path: '/files?a=atlas.00a1&ap=%2Fsrv&b=atlas.00a1&bp=%2Fvar%2Flog&panes=two' });
  const frame = await pressB(s, 2);
  expect(frame).toContain(':/var/log');
  expect(frame).not.toContain(':/srv');
  expect(s.failures).toEqual([]);
}, 240_000);

test("pane A on another computer: the PC tab follows pane B's computer", async () => {
  s = await renderPage({ page: 'files', fx: 'tooBig', cols: 200, rows: 60, path: '/files?a=cedar.00c3&b=atlas.00a1&bp=%2Fvar%2Flog&panes=two' });
  const frame = await pressB(s, 1);
  expect(frame).toContain(':/var/log');
  expect(frame).toMatch(/hoody mount[^\n]*atlas/);
  expect(frame).not.toMatch(/hoody mount[^\n]*cedar/);
  expect(s.failures).toEqual([]);
}, 240_000);

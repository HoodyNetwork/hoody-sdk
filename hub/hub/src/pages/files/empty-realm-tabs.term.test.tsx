// Files in the terminal, in a realm that holds no computer.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | none state | the tab strip is drawn with the "no computers" state under it, so Transfers (which still lists what moves) is a key away |
// | 2 | as 1, then the Transfers tab | the Transfers panel opens |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import shell from '../../shell/strings.en.json';
import transfers from './transfers/transfers.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
const tab = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'tab', { name })[0];

test('no computers: the tabs stay, and Transfers opens from them', async () => {
  s = await renderPage({ page: 'files', fx: 'none', cols: 120, rows: 40 });
  const p = s;
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes(shell['cr.emptyRealm.title']); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(shell['cr.emptyRealm.title']);
  // The way on is a new computer in this realm, not the other realms.
  expect(frame).toContain(shell['cr.emptyRealm.body']);
  expect(queryAllByRole(tree(p), 'button', { name: shell['cr.getComputer'] })).toHaveLength(1);
  expect(tab(p, transfers['tab.transfers'])).toBeDefined();
  expect(tab(p, transfers['tab.browse'])?.states.selected).toBe(true);
  act(tab(p, transfers['tab.transfers'])!, 'press');
  for (let i = 0; i < 40 && tab(p, transfers['tab.transfers'])?.states.selected !== true; i++) { await pause(250); frame = await p.settle(); }
  frame = await p.settle();
  expect(tab(p, transfers['tab.transfers'])?.states.selected).toBe(true);
  expect(frame).not.toContain(shell['cr.emptyRealm.title']);
  // The Transfers tab draws its own body, not a blank pane.
  for (let i = 0; i < 40 && !frame.includes(transfers['empty.title']); i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain(transfers['empty.title']);
  expect(p.failures).toEqual([]);
}, 240_000);

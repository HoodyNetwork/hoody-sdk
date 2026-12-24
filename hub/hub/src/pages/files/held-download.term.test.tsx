// Files waiting on a computer for its storage, in the terminal: the terminal Hub saves no file, so Download asks for
// nothing and gives the hoody command that saves it.
//
// | # | Flow | Pins |
// |---|---|---|
// | 1 | Show files, then Download | the file is never requested; the line says the terminal can't save files and the command is shown, its Copy giving the whole ids |
import { afterEach, expect, spyOn, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import * as kitIo from '@core/kit-io';
import kitStrings from '@kit/strings.en.json';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { copiesOf } from '../../term/prim/testing';
import strings from './storage/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** The node once it is there (null after 10 s). */
async function until<T>(p: PageSession, find: () => T | undefined): Promise<T | null> {
  for (let i = 0; i < 40; i++) { await p.settle(); const x = find(); if (x) return x; await pause(250); }
  return null;
}

test('Download asks for nothing and gives the command', async () => {
  const download = spyOn(kitIo, 'download');
  s = await renderPage({ page: 'computers', fx: 'storageWaiting', cols: 120, rows: 60, path: '/computers?sel=atlas.00a1&tab=storage' });
  const p = s;
  const button = (name: string | RegExp) => queryAllByRole(tree(p), 'button', { name });
  const copied = copiesOf(p.renderer);
  const rowMenus = await until(p, () => { const all = button(kitStrings['table.rowActions']); return all.length ? all : undefined; });
  expect(rowMenus).not.toBeNull();
  // The waiting upload's own row: the menu that offers its files.
  let files: SemNode | undefined;
  for (let i = 0; i < rowMenus!.length && !files; i++) {
    act(button(kitStrings['table.rowActions'])[i]!, 'press');
    await p.settle();
    files = queryAllByRole(tree(p), 'menuitem', { name: new RegExp(`^${strings['pu.files']}`) })[0];
    if (!files) { await p.keys.press('escape'); await p.settle(); }
  }
  expect(files).toBeDefined();
  act(files!, 'press');
  const get = await until(p, () => button(strings['pu.files.download'])[0]);
  expect(get).not.toBeNull();
  act(get!, 'press');
  let frame = await p.settle();
  for (let i = 0; i < 40 && !frame.includes('--path-b64=') && !download.mock.calls.length; i++) { await pause(250); frame = await p.settle(); }
  expect(frame).toContain("The terminal Hub can't save files.");
  expect(frame).toContain('files uploads download');
  expect(frame).toContain('--path-b64=ZG9jcy9hLnR4dA');
  expect(download).not.toHaveBeenCalled();
  for (const b of button(new RegExp(kitStrings['action.copy'], 'i'))) { act(b, 'press'); await p.settle(); }
  // The whole line that is copied: both ids in full, one command, nothing after the name.
  const lines = copied.filter((x) => x.includes('files uploads download'));
  expect(lines.length).toBeGreaterThan(0);
  for (const x of lines) expect(x).toMatch(/^hoody (?:--base-url \S+ )?files uploads download 1{32} --computer c0a7150000000000000000a1 --path-b64=ZG9jcy9hLnR4dA --out-file '\.\/a\.txt'$/);
  expect(p.failures).toEqual([]);
  download.mockRestore();
}, 240_000);

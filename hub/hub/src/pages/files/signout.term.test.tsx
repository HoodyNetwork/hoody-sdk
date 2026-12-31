// The terminal keeps one process over a sign-out: closing the Hub ends the account (core/dispose.ts), and the next one opens
// in the same process. Nothing the last person did may be on its screen.
//
// | # | Before the sign-out | Pins |
// |---|---|---|
// | 1 | a link download runs on atlas | the next account's Transfers is empty: neither the file's name nor a row |
// | 2 | an error notice that stays until closed | the next account's first screen does not show it |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, within, type SemNode } from '../../term/prim/semantics';
import { linkSends } from './link/fixtures';
import lstrings from './link/link.strings.en.json';
import strings from './strings.en.json';
import tstrings from './transfers/transfers.strings.en.json';
import ustrings from './Upload.strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const FILE = 'big.iso';
const PLACE = '/files?a=atlas.00a1&ap=%2Ftmp';
const tree = (p: PageSession): SemNode[] => { const r = p.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
async function until(p: PageSession, ok: () => boolean, tries = 40): Promise<string> {
  let frame = await p.settle();
  for (let i = 0; i < tries && !ok(); i++) { await pause(250); frame = await p.settle(); }
  return frame;
}
const button = (p: PageSession, name: string): SemNode | undefined => queryAllByRole(tree(p), 'button', { name })[0];
const dialog = (p: PageSession): SemNode | undefined => queryAllByRole(tree(p), 'dialog', { name: lstrings.title })[0];

async function startDownload(p: PageSession): Promise<void> {
  // The folder is listed once Upload can be pressed: only then does More hold Download from link.
  await until(p, () => { const upload = button(p, ustrings['action.upload']); return !!upload && !upload.states.disabled; });
  act(button(p, strings['action.more'])!, 'press');
  const item = () => queryAllByRole(tree(p), 'menuitem').find((x) => x.name.startsWith(lstrings.action));
  await until(p, () => item() !== undefined);
  act(item()!, 'press');
  await until(p, () => dialog(p) !== undefined);
  act(queryAllByRole(within(dialog(p)!), 'textbox', { name: lstrings['field.link'] })[0]!, 'type', `https://downloads.example/${FILE}`);
  const go = () => { const d = dialog(p); return d ? queryAllByRole(within(d), 'button', { name: lstrings.send })[0] : undefined; };
  await until(p, () => go() !== undefined && !go()!.states.disabled);
  act(go()!, 'press');
  // The window stays open and shows the download; its Cancel is a Close now.
  const close = () => { const d = dialog(p); return d ? queryAllByRole(within(d), 'button', { name: lstrings.close }).at(-1) : undefined; };
  await until(p, () => close() !== undefined && close()!.states.disabled !== true);
  act(close()!, 'press');
  await until(p, () => dialog(p) === undefined);
  expect(dialog(p)).toBeUndefined();
  expect(linkSends.length).toBe(1);
}

test('the next account sees neither the last one\'s download nor its notices', async () => {
  s = await renderPage({ page: 'files', fx: 'linkRunning', cols: 120, rows: 40, path: PLACE });
  await startDownload(s);
  const running = lstrings['notice.running_one'].replace('{{count}}', '1');
  expect(await until(s, () => s!.frame.includes(running))).toContain(running);
  const { showToast } = await import('../../kit/states/Toast.store');
  showToast({ title: 'Kept until closed', tone: 'error' });
  expect(await until(s, () => s!.frame.includes('Kept until closed'))).toContain('Kept until closed');
  s.close();

  // The fixtures start over with the next session, so what shows could only come from this process's memory.
  s = await renderPage({ page: 'files', fx: 'linkRunning', cols: 120, rows: 40, path: `${PLACE}&tab=transfers` });
  const p = s;
  const frame = await until(p, () => p.frame.includes(tstrings['empty.title']) || p.frame.includes(FILE));
  expect(frame).not.toContain(FILE);
  expect(frame).toContain(tstrings['empty.title']);
  expect(frame).not.toContain('Kept until closed');
  expect(p.failures).toEqual([]);
}, 240_000);

// Text typed into the palette and Enter, read before anything is drawn: Enter runs the first row of the list of THAT text, once,
// never a row of the list still on screen. `oneRead` hands the terminal every key in one piece, so no draw comes between them,
// whatever the speed of the computer.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import type { PageManifest } from '@kit/page';
import { drawTest, type TestTerm } from '../prim/testing';
import { Palette, type Recents } from './Palette';

let t: TestTerm | null = null;
let went: string[] = [];
afterEach(async () => { await t?.dispose(); t = null; went = []; });

const page = (id: string, label: string, order: number): PageManifest =>
  ({ id, path: `/${id}`, title: 'title', strings: { title: label }, nav: { group: 'main', order, icon: 'home', label: 'title' } }) as unknown as PageManifest;
const PAGES: readonly PageManifest[] = [page('home', 'Home', 1), page('logs', 'Logs', 2), page('mail', 'Mail', 3), page('mailbox', 'Mailbox', 4)];

/** The palette as the shell has it: it closes when it says so. */
function Host() {
  const [open, setOpen] = useState(true);
  const [recents] = useState<Recents>({ ids: [] });
  return <Palette pages={PAGES} open={open} onClose={() => setOpen(false)} go={(to) => went.push(to)} recents={recents} />;
}
const DOWN = '\x1b[B', ENTER = '\r', CTRL_K = '\x0b', CTRL_U = '\x15';
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
/** Long enough for everything a read started to be drawn, and for a second run to show itself. */
const rest = async (): Promise<string> => {
  for (let i = 0; i < 8; i++) { await new Promise((r) => setTimeout(r, 20)); await t!.settle(); }
  return t!.settle();
};
const draw = async (): Promise<void> => {
  t = await drawTest(<Host />, { width: 90, height: 30 });
  expect(await t.settle()).toContain('Command palette');
};

test('a text and Enter in one read: the first row of that text runs, and the palette closes', async () => {
  await draw();
  oneRead('mail' + ENTER);
  expect(await rest()).not.toContain('Command palette');
  expect(went).toEqual(['/mail']);
});

test('Enter twice runs the row once', async () => {
  await draw();
  oneRead('mail' + ENTER + ENTER);
  await rest();
  expect(went).toEqual(['/mail']);
});

test('one more letter and Enter, after a text that is drawn', async () => {
  await draw();
  oneRead('mail');
  expect(await rest()).toContain('› mail');
  oneRead('b' + ENTER);
  await rest();
  expect(went).toEqual(['/mailbox']);
});

test('a row chosen in the list before the text does not count for the new list', async () => {
  await draw();
  oneRead(DOWN);
  await rest();
  oneRead('mail' + ENTER);
  await rest();
  expect(went).toEqual(['/mail']);
});

test('an arrow between the text and Enter moves in the list of that text', async () => {
  await draw();
  oneRead('mail' + DOWN + ENTER);
  await rest();
  expect(went).toEqual(['/mailbox']);
});

test('a text without a match runs nothing, and the keys after Enter still count', async () => {
  await draw();
  oneRead('zzzz' + ENTER);
  expect(await rest()).toContain('› zzzz');
  expect(went).toEqual([]);
  oneRead('z' + ENTER + CTRL_U + 'logs' + ENTER);
  await rest();
  expect(went).toEqual(['/logs']);
});

test('the palette closed before the list is drawn: the waiting Enter runs nothing', async () => {
  await draw();
  oneRead('mail' + ENTER + CTRL_K);
  expect(await rest()).not.toContain('Command palette');
  expect(went).toEqual([]);
});

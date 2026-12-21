// The palette's active row with keys and text, as on the live Hub: an index, set to the first row whenever the text
// changes. Keeping the chosen row by id while the lists are read again (KD-H8) is STRUCTURAL-TODO "keys/pointer".
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import type { PageManifest } from '@kit/page';
import { drawTest, type TestTerm } from '../prim/testing';
import { Palette, type Recents } from './Palette';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

const page = (id: string, label: string, order: number): PageManifest =>
  ({ id, path: `/${id}`, title: 'title', strings: { title: label }, nav: { group: 'main', order, icon: 'home', label: 'title' } }) as unknown as PageManifest;
const HOME = page('home', 'Home', 1);
const LOGS = page('logs', 'Logs', 2);
const MAIL = page('mail', 'Mail', 3);

function Host({ go }: { go: (to: string) => void }) {
  const [pages] = useState<readonly PageManifest[]>([HOME, LOGS, MAIL]);
  const [recents] = useState<Recents>({ ids: [] });
  return <Palette pages={pages} open onClose={() => {}} go={go} recents={recents} />;
}
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
const step = async (): Promise<string> => { await wait(40); return t!.settle(); };

// Keys read at once run on the palette as last drawn: the Down read with Enter is not drawn yet, so Enter runs the row
// drawn before the read, and a paste read after it never changes what Enter ran.
test('Down, Enter and a paste in ONE read: the row drawn before the read runs, never the paste\'s match', async () => {
  const went: string[] = [];
  t = await drawTest(<Host go={(to) => went.push(to)} />, { width: 90, height: 30 });
  await t.settle();
  oneRead('\x1b[B\r\x1b[200~Mail\x1b[201~');
  for (let i = 0; i < 50 && went.length === 0; i++) { await wait(20); await t.settle(); }
  await wait(100);
  await t.settle();
  expect(went[0]).toBe('/home');
  expect(went).not.toContain('/mail');
});

// Text drawn puts the active row back on the first row; clearing the text leaves it there.
test('Down, m, Backspace and Enter, each drawn: the first row runs (Home)', async () => {
  const went: string[] = [];
  t = await drawTest(<Host go={(to) => went.push(to)} />, { width: 90, height: 30 });
  await t.settle();
  t.mockInput.pressArrow('down');
  await step();
  await t.mockInput.typeText('m');
  await step();
  t.mockInput.pressBackspace();
  await step();
  t.mockInput.pressEnter();
  for (let i = 0; i < 30 && went.length === 0; i++) await step();
  expect(went).toEqual(['/home']);
});

test.todo('keys/pointer: a row inserted above the chosen one: Enter still runs the chosen row');
test.todo('keys/pointer: the chosen row left the list: Enter runs nothing until another is chosen');
test.todo('keys/pointer: the chosen row left the list and came back: Enter still waits for a fresh choice');
// Burst class (STRUCTURAL-TODO "burst class"): keys read at once run on the last drawn palette, as on the live Hub.
test.todo('burst class: Down and Enter in ONE read run the row Down chose');
test.todo('burst class: Down, Enter and Enter in ONE read run the chosen row once');

// Keys read with a click, as on the live Hub: a click into a field after `g` leaves the next letter to the field (it
// types there, no jump); a click on a list row after a stray letter leaves the next letter to the list; the shortcuts
// stay held after a stray letter whatever is clicked.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Text, TextInput, useKeys } from '../prim';
import { useFocusable } from '../prim/focus';
import { createShellKeymap, type ShellActions, type ShellKeymap } from './keymap';
import { KeyCapture } from './TermShell';
import { hubKey } from './hubKey';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
/** SGR mouse press and release at screen cell (x, y), 0-based. */
const click = (x: number, y: number): string => `\x1b[<0;${x + 1};${y + 1}M\x1b[<0;${x + 1};${y + 1}m`;

function Bubble({ keymap }: { keymap: ShellKeymap }) {
  useKeys((k) => keymap.bubble(hubKey(k), false));
  return null;
}
const went: string[] = [];
function keymapFor(): ShellKeymap {
  went.length = 0;
  const keymap = createShellKeymap({ settleMs: 0 });
  const a: ShellActions = {
    palette: () => {}, search: () => false, help: () => {}, sidebar: () => {}, realm: () => {}, computer: () => {},
    go: (p) => went.push(p), quit: () => went.push('quit'), interrupt: () => {}, suspend: () => {}, cancelSwitch: () => false,
    pages: () => [{ id: 'programs', path: '/programs' }] as never, locked: () => false,
  };
  keymap.setActions(a);
  return keymap;
}

let typed = '';
function FieldHost({ keymap }: { keymap: ShellKeymap }) {
  const [v, setV] = useState('');
  typed = v;
  return (
    <>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <Bubble keymap={keymap} />
        <Box dir="column" width={40}>
          <Text>Page</Text>
          <TextInput value={v} onChange={setV} sem={{ role: 'textbox', name: 'Passcode' }} />
        </Box>
      </FocusRoot>
    </>
  );
}

test('g, a click into a field and p in ONE read: no jump', async () => {
  const keymap = keymapFor();
  t = await drawTest(<FieldHost keymap={keymap} />, { width: 40, height: 4 });
  await t.settle();
  oneRead('g' + click(2, 1) + 'p');
  await wait(1200);
  await t.settle();
  expect(went).toEqual([]);
  expect(keymap.pending()).toBeNull();
});

let moved = 0;
/** A list as the kit draws one: one focus stop; a click on a row moves the cursor, never the focus. */
function Rows() {
  const [row, setRow] = useState(0);
  const f = useFocusable({ onKey: (k) => { if (k.name === 'j') { moved++; setRow((r) => r + 1); return true; } return false; } });
  useEffect(() => { f.focus(); }, []);
  return (
    <Box dir="column" width={30} boxRef={f.ref as never}>
      {[0, 1, 2, 3].map((i) => (
        <Box key={i} height={1} onPress={() => setRow(i)}><Text>{(row === i ? '▌' : ' ') + 'Row ' + i}</Text></Box>
      ))}
    </Box>
  );
}
function RowsHost({ keymap }: { keymap: ShellKeymap }) {
  return (
    <>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <Bubble keymap={keymap} />
        <Rows />
      </FocusRoot>
    </>
  );
}

test('a stray z, a click on another row and j in ONE read: the list takes j', async () => {
  moved = 0;
  const keymap = keymapFor();
  t = await drawTest(<RowsHost keymap={keymap} />, { width: 30, height: 5 });
  await t.settle();
  await wait(30);
  oneRead('z' + click(2, 2) + 'j');
  await wait(60);
  await t.settle();
  expect(moved).toBe(1);
});

test('a stray z, a right click on blank space and q in ONE read: nothing quits (the shortcuts stay held)', async () => {
  const keymap = keymapFor();
  t = await drawTest(<RowsHost keymap={keymap} />, { width: 30, height: 6 });
  await t.settle();
  await wait(30);
  oneRead('z' + `\x1b[<2;21;6M\x1b[<2;21;6m` + 'q');
  await wait(400);
  await t.settle();
  expect(went).toEqual([]);
});

test('control: q alone quits', async () => {
  const keymap = keymapFor();
  t = await drawTest(<RowsHost keymap={keymap} />, { width: 30, height: 6 });
  await t.settle();
  await wait(30);
  oneRead('q');
  for (let i = 0; i < 30 && went.length === 0; i++) await wait(20);
  expect(went).toEqual(['quit']);
});

test('control: j alone moves the list', async () => {
  moved = 0;
  const keymap = keymapFor();
  t = await drawTest(<RowsHost keymap={keymap} />, { width: 30, height: 5 });
  await t.settle();
  await wait(30);
  oneRead('j');
  await wait(60);
  await t.settle();
  expect(moved).toBe(1);
});

test.todo('keys/pointer: a stray z and j with no click: the rest of the word is held back from the list');

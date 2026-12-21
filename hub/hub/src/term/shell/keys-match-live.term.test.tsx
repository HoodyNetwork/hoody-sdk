// The shell keymap and the page scope's typing guard, read with a list or a code field focused: each case gives the
// live Hub's outcome. A stray letter holds the next letters back from the shortcuts (q never quits), never from the
// focused control's own keys; a started `g` jump takes the next key that reaches the shell, whatever went between.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Text, useKeys } from '../prim';
import { useFocusable } from '../prim/focus';
import { OtpField } from '../../kit/forms/OtpField.term';
import { createShellKeymap, type ShellActions, type ShellKeymap } from './keymap';
import { KeyCapture } from './TermShell';
import { hubKey } from './hubKey';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Bytes as ONE read of the terminal's input (no draw can come between their keys). */
const oneRead = (s: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(s)); };
const DOWN = '\x1b[B';
/** SGR right button press and release at screen cell (x, y), 0-based. */
const rightClick = (x: number, y: number): string => `\x1b[<2;${x + 1};${y + 1}M\x1b[<2;${x + 1};${y + 1}m`;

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
    pages: () => [{ id: 'logs', path: '/logs' }] as never, locked: () => false,
  };
  keymap.setActions(a);
  return keymap;
}

let opened: number[] = [];
/** A list as the kit draws one: one focus stop; `j` and Down move its cursor, Enter opens the row under it. */
function Rows() {
  const [row, setRow] = useState(0);
  // The cursor as last moved (keys read at once each see the one before, as the kit's lists keep it).
  const cur = useRef(0);
  const f = useFocusable({
    onKey: (k) => {
      if (k.name === 'j' || k.name === 'down') { cur.current++; setRow(cur.current); return true; }
      if (k.name === 'return') { opened.push(cur.current); return true; }
      return false;
    },
  });
  useEffect(() => { f.focus(); }, []);
  return (
    <Box dir="column" width={30} boxRef={f.ref as never}>
      {[0, 1, 2, 3].map((i) => <Box key={i} height={1}><Text>{(row === i ? '▌' : ' ') + 'Row ' + i}</Text></Box>)}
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
async function rows(): Promise<ShellKeymap> {
  opened = [];
  const keymap = keymapFor();
  t = await drawTest(<RowsHost keymap={keymap} />, { width: 30, height: 6 });
  await t.settle();
  await wait(30);
  return keymap;
}

test('a stray z, Down (the list takes it) and q in ONE read: nothing quits', async () => {
  await rows();
  oneRead('z' + DOWN + 'q');
  await wait(400);
  await t!.settle();
  expect(went).toEqual([]);
});

test('zj and Enter in ONE read: the list takes j, and Enter opens the row j moved to', async () => {
  await rows();
  oneRead('zj\r');
  for (let i = 0; i < 30 && opened.length === 0; i++) await wait(20);
  expect(opened).toEqual([1]);
});

test('g, a right click on blank space and q in ONE read: the jump takes q, nothing quits', async () => {
  await rows();
  oneRead('g' + rightClick(20, 5) + 'q');
  await wait(400);
  await t!.settle();
  expect(went).toEqual([]);
});

test('g, Down (the list takes it) and q in ONE read: the jump takes q, nothing quits', async () => {
  await rows();
  oneRead('g' + DOWN + 'q');
  await wait(400);
  await t!.settle();
  expect(went).toEqual([]);
});

test('control: q alone quits', async () => {
  await rows();
  oneRead('q');
  for (let i = 0; i < 30 && went.length === 0; i++) await wait(20);
  expect(went).toEqual(['quit']);
});

let code = '';
let lock: (on: boolean) => void = () => {};
function OtpHost({ keymap }: { keymap: ShellKeymap }) {
  const [v, setV] = useState('');
  const [off, setOff] = useState(false);
  code = v;
  lock = setOff;
  return (
    <>
      <KeyCapture keymap={keymap} />
      <FocusRoot guard={keymap.guard}>
        <Bubble keymap={keymap} />
        <Box dir="column" width={60}>
          <OtpField label="Code" value={v} onChange={setV} isDisabled={off} autoFocus />
        </Box>
      </FocusRoot>
    </>
  );
}

test('a code field turned off, a digit typed into it, turned on again: the code typed next is all taken', async () => {
  code = '';
  const keymap = keymapFor();
  t = await drawTest(<OtpHost keymap={keymap} />, { width: 60, height: 8 });
  await t.settle();
  await wait(30);
  lock(true);
  await t.settle();
  oneRead('1');
  await wait(20);
  lock(false);
  await t.settle();
  oneRead('123456');
  for (let i = 0; i < 30 && code.length < 6; i++) { await wait(20); await t.settle(); }
  expect(code).toBe('123456');
});

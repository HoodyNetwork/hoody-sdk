// Compose: the chat editor's key rule (Enter sends, Alt+Enter / Ctrl+J add a line), keys typed in the same tick as a
// focus move are kept (never written over by the controlled value), and a paste is offered whole first.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from './testing';
import { Box, FocusRoot, useKeys } from './index';
import { Compose, type ComposeHandle } from './Compose';

function harness(o: { onPaste?: (t: string) => boolean } = {}) {
  const log = { changes: [] as string[], submits: [] as string[] };
  let handle: ComposeHandle | null = null;
  let value = '';
  function H() {
    const [v, setV] = useState('');
    value = v;
    return (
      <Box width={40} height={6}>
        <Compose value={v} onChange={(x) => { log.changes.push(x); setV(x); }} onSubmit={() => log.submits.push(value)} onPaste={o.onPaste} handle={(h) => { handle = h; }} />
      </Box>
    );
  }
  return { log, el: <FocusRoot><H /></FocusRoot>, handle: () => handle!, value: () => value };
}

test('keys right after a focus move are kept', async () => {
  const h = harness();
  const t = await drawTest(h.el, { width: 40, height: 6 });
  await t.settle();
  h.handle().focus();
  t.mockInput.pressKey('h');
  t.mockInput.pressKey('i');
  await t.settle();
  expect(h.value()).toBe('hi');
  t.renderer.destroy();
});

test('Enter submits; Alt+Enter and Ctrl+J add a line', async () => {
  const h = harness();
  const t = await drawTest(h.el, { width: 40, height: 6 });
  await t.settle();
  h.handle().focus();
  await t.settle();
  await t.mockInput.typeText('a');
  t.mockInput.pressEnter({ meta: true });
  await t.mockInput.typeText('b');
  t.mockInput.pressKey('j', { ctrl: true });
  await t.mockInput.typeText('c');
  await t.settle();
  expect(h.value()).toBe('a\nb\nc');
  expect(h.log.submits).toEqual([]);
  t.mockInput.pressEnter();
  await t.settle();
  expect(h.log.submits).toEqual(['a\nb\nc']);
  t.renderer.destroy();
});

test('a paste is offered whole; taken means not inserted', async () => {
  const pastes: string[] = [];
  const h = harness({ onPaste: (x) => { pastes.push(x); return x.length > 5; } });
  const t = await drawTest(h.el, { width: 40, height: 6 });
  await t.settle();
  h.handle().focus();
  await t.settle();
  await t.mockInput.pasteBracketedText('short');
  await t.mockInput.pasteBracketedText('a much longer paste');
  await t.settle();
  expect(pastes).toEqual(['short', 'a much longer paste']);
  expect(h.value()).toBe('short');
  t.renderer.destroy();
});

test('Home and End pass to the host on an empty editor, and stay the editor\'s once it holds text', async () => {
  const seen: string[] = [];
  function H() {
    const [v, setV] = useState('');
    useKeys((k) => { if (k.name === 'end' || k.name === 'home') { seen.push(k.name); return true; } return false; });
    return <Box width={40} height={6}><Compose value={v} onChange={setV} onSubmit={() => {}} autoFocus sem={{ name: 'm' }} /></Box>;
  }
  const t = await drawTest(<FocusRoot><H /></FocusRoot>, { width: 40, height: 6 });
  await t.settle();
  t.mockInput.pressKey('\x1b[F' as never);
  await t.settle();
  expect(seen).toEqual(['end']);
  await t.mockInput.typeText('abc');
  await t.settle();
  t.mockInput.pressKey('\x1b[H' as never);
  await t.settle();
  expect(seen).toEqual(['end']);
  t.renderer.destroy();
});

test('the caret is a UTF-16 offset after an astral character: read, reported and placed', async () => {
  const h = harness();
  const t = await drawTest(h.el, { width: 40, height: 6 });
  await t.settle();
  h.handle().focus();
  await t.settle();
  await t.mockInput.pasteBracketedText('😀 @ab');
  await t.settle();
  expect(h.value()).toBe('😀 @ab');
  // '😀' is two units: the caret at the end is the string's length, as value.slice(0, caret) needs.
  expect(h.handle().caret()).toBe('😀 @ab'.length);
  h.handle().setCaret('😀 @'.length);
  await t.settle();
  expect(h.handle().caret()).toBe('😀 @'.length);
  h.handle().insert('x');
  await t.settle();
  expect(h.value()).toBe('😀 @xab');
  // A wide character and a second line count the same way.
  h.handle().setCaret(h.value().length);
  await t.settle();
  t.mockInput.pressKey('j', { ctrl: true });
  await t.mockInput.typeText('中a');
  await t.settle();
  expect(h.handle().caret()).toBe(h.value().length);
  h.handle().setCaret(h.value().length - 1);
  h.handle().insert('y');
  await t.settle();
  expect(h.value()).toBe('😀 @xab\n中ya');
  t.renderer.destroy();
});

test('a tab before the caret: caret, placement and the onCaret report agree with the editor', async () => {
  const carets: number[] = [];
  let handle: ComposeHandle | null = null;
  let value = '';
  function H() {
    const [v, setV] = useState('');
    value = v;
    return <Box width={40} height={6}><Compose value={v} onChange={setV} onSubmit={() => {}} onCaret={(o) => carets.push(o)} handle={(h) => { handle = h; }} /></Box>;
  }
  const t = await drawTest(<FocusRoot><H /></FocusRoot>, { width: 40, height: 6 });
  await t.settle();
  handle!.focus();
  await t.settle();
  await t.mockInput.pasteBracketedText('a\t中@b');
  await t.settle();
  expect(handle!.caret()).toBe('a\t中@b'.length);
  handle!.setCaret('a\t中@'.length);
  await t.settle();
  expect(handle!.caret()).toBe('a\t中@'.length);
  t.mockInput.pressArrow('left');
  await t.settle();
  // The report after a cursor move is the same UTF-16 offset the handle reads.
  expect(carets.at(-1)).toBe('a\t中'.length);
  expect(handle!.caret()).toBe('a\t中'.length);
  handle!.insert('x');
  await t.settle();
  expect(value).toBe('a\t中x@b');
  t.renderer.destroy();
});

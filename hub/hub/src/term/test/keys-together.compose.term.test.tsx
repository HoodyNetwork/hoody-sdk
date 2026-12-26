// Keys that come together (keys-together.term.test.tsx) in a chat's box: Enter sends there, so it is a press, not text. As in the chat
// composer, the line for a file's path is such a box too, and its Enter puts the focus into the message: the second Enter of the same
// read does not send the message before the file is read.
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { FocusRoot } from '../prim';
import { Compose, type ComposeHandle } from '../prim/Compose';
import { OverlayHost } from '../prim/Overlay';
import { drawTest, type TestTerm } from '../prim/testing';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });

const oneRead = (bytes: string): void => { (t!.renderer as unknown as { stdin: { emit(e: string, b: Buffer): void } }).stdin.emit('data', Buffer.from(bytes)); };

test('Enter twice in one read in the path line attaches and does not send; the next read sends; Ctrl+J twice is two new lines', async () => {
  const log: string[] = [];
  let text = '';
  function Chat() {
    const box = useRef<ComposeHandle | null>(null);
    const [path, setPath] = useState('shot.png');
    const [value, setValue] = useState('Look');
    text = value;
    return (
      <>
        <Compose value={path} onChange={setPath} onSubmit={() => { log.push('attach'); box.current?.focus(); }} />
        <Compose value={value} onChange={setValue} onSubmit={() => log.push('send')} handle={box} />
      </>
    );
  }
  t = await drawTest(<FocusRoot><OverlayHost><Chat /></OverlayHost></FocusRoot>, { width: 60, height: 14 });
  await t.settle();
  oneRead('\t');
  await t.settle();
  oneRead('\r\r');
  await t.settle();
  expect(log).toEqual(['attach']);
  oneRead('\n\n');
  await t.settle();
  expect(text.split('\n')).toHaveLength(3);
  oneRead('\r');
  await t.settle();
  expect(log).toEqual(['attach', 'send']);
});

/** A path line over a message, as in the chat composer: each empties itself when it goes, and the path line hands the focus on. */
function chat(log: string[]) {
  return function Chat() {
    const box = useRef<ComposeHandle | null>(null);
    const [path, setPath] = useState('report');
    const [value, setValue] = useState('Look');
    return (
      <>
        <Compose value={path} onChange={setPath} onSubmit={() => { log.push(`attach ${path}`); setPath(''); box.current?.focus(); }} />
        <Compose value={value} onChange={setValue} onSubmit={() => { log.push(`send ${value}`); setValue(''); }} handle={box} />
      </>
    );
  };
}

test('letters and Enter in one read: the path and the message go whole', async () => {
  const log: string[] = [];
  const Chat = chat(log);
  t = await drawTest(<FocusRoot><OverlayHost><Chat /></OverlayHost></FocusRoot>, { width: 60, height: 14 });
  oneRead('\t');
  await t.settle();
  oneRead('.pdf\r');
  await t.settle();
  expect(log).toEqual(['attach report.pdf']);
  oneRead(' here\r');
  const frame = await t.settle();
  expect(log).toEqual(['attach report.pdf', 'send Look here']);
  expect(frame).not.toContain('Look');
});

test('the keypad\'s Enter, where the terminal reports it as a key of its own, twice in one read: attached once, nothing sent', async () => {
  const log: string[] = [];
  const Chat = chat(log);
  const size = { width: 60, height: 14, kittyKeyboard: true };
  t = await drawTest(<FocusRoot><OverlayHost><Chat /></OverlayHost></FocusRoot>, size);
  oneRead('\t');
  await t.settle();
  oneRead('\x1b[57414u\x1b[57414u');
  await t.settle();
  expect(log).toEqual(['attach report']);
  oneRead('\x1b[57414u');
  await t.settle();
  expect(log).toEqual(['attach report', 'send Look']);
});

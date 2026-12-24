// A picker's pinned footer in a terminal popover (PopoverParts.term.tsx): the web keeps the footer in view while the list
// scrolls above it; the terminal scrolled the actions away with the list.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A list longer than the room: the footer is on screen at open and after the focus walked to the last row | 'long list' |
// | 2 | The footer follows the caller's state, takes the keys after the list, and closes the popover | 'state and keys' |
// | 3 | A short list: the footer sits right under it, below a rule | 'short list' |
// | 4 | The footer reads the React context of where it is written (a Form's), and takes no line once it is gone | 'context' |
import { expect, setDefaultTimeout, test } from 'bun:test';
import { createContext, useContext, useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Button } from '../controls/Button';
import { Popover } from './Popover';
import { PopoverBody, PopoverFooter } from './PopoverParts';

// The walk through a long list draws a frame per key.
setDefaultTimeout(60_000);

function Body({ count, close, log }: { count: number; close: () => void; log: string[] }) {
  const [sel, setSel] = useState('none');
  return (
    <>
      <PopoverBody label="Agents">
        {Array.from({ length: count }, (_, i) => <Button key={i} onPress={() => setSel(`row ${i + 1}`)}>{`Row ${i + 1}`}</Button>)}
      </PopoverBody>
      <PopoverFooter>
        <Text>{`Picked: ${sel}`}</Text>
        <Button onPress={() => { log.push(sel); close(); }}>Use</Button>
      </PopoverFooter>
    </>
  );
}
async function opened(count: number, log: string[] = []) {
  const t = await drawTest(
    <FocusRoot>
      <OverlayHost>
        <Popover trigger={<Button>Agent</Button>} label="Choose an agent" title="Choose an agent" width="form">{(close) => <Body count={count} close={close} log={log} />}</Popover>
      </OverlayHost>
    </FocusRoot>,
    { width: 80, height: 16 },
  );
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  await new Promise((r) => setTimeout(r, 10));
  return { t, frame: await t.settle() };
}
const tab = async (t: Awaited<ReturnType<typeof opened>>['t'], n: number): Promise<string> => {
  for (let i = 0; i < n; i++) { t.mockInput.pressTab(); await t.settle(); }
  return t.settle();
};

test('long list: the footer stays on screen while the list scrolls', async () => {
  const { t, frame } = await opened(30);
  expect(frame).toContain('[Row 1]');
  expect(frame).not.toContain('Row 30');
  expect(frame).toContain('Picked: none');
  expect(frame).toContain('[Use]');
  const end = await tab(t, 29);
  expect(end).toContain('Row 30');
  expect(end).not.toContain('Row 1]');
  expect(end).toContain('Picked: none');
  expect(end).toContain('[Use]');
  t.renderer.destroy();
});

test('state and keys: the footer shows the pick, comes after the list in the Tab order, and closes the popover', async () => {
  const log: string[] = [];
  const { t } = await opened(3, log);
  await tab(t, 1);
  // The arrival guard ignores Enter only on the control the Hub focused itself; Row 2 was reached by a key.
  t.mockInput.pressEnter();
  expect(await t.settle()).toContain('Picked: row 2');
  await tab(t, 2);
  t.mockInput.pressEnter();
  const f = await t.settle();
  expect(log).toEqual(['row 2']);
  expect(f).not.toContain('Picked');
  t.renderer.destroy();
});

const Around = createContext('nothing');
const Reads = () => <Text>{`Footer reads: ${useContext(Around)}`}</Text>;

test('context: the footer reads what stands around it in the popover, and goes with its caller', async () => {
  const Inner = () => {
    const [on, setOn] = useState(true);
    return (
      <Around.Provider value="the form">
        <PopoverBody label="Agents"><Button onPress={() => setOn(!on)}>Toggle</Button></PopoverBody>
        {on && <PopoverFooter><Reads /></PopoverFooter>}
      </Around.Provider>
    );
  };
  const t = await drawTest(
    <FocusRoot>
      <OverlayHost>
        <Popover trigger={<Button>Agent</Button>} label="Choose an agent" title="Choose an agent" width="form"><Inner /></Popover>
      </OverlayHost>
    </FocusRoot>,
    { width: 80, height: 16 },
  );
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  await new Promise((r) => setTimeout(r, 10));
  expect(await t.settle()).toContain('Footer reads: the form');
  // Tab and back: the arrival guard takes no Enter on the control the Hub focused itself.
  await tab(t, 1);
  t.mockInput.pressEnter();
  const gone = await t.settle();
  expect(gone).toContain('Toggle');
  expect(gone).not.toContain('Footer reads');
  t.renderer.destroy();
});

test('short list: the footer sits right under it, below a rule', async () => {
  const { t, frame } = await opened(2);
  const lines = frame.split('\n');
  const last = lines.findIndex((l) => l.includes('Row 2'));
  expect(lines[last + 1]).toMatch(/─{10,}/);
  expect(lines[last + 2]).toContain('Picked: none');
  t.renderer.destroy();
});

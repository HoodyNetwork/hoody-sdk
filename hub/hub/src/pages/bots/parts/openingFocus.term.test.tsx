// Terminal: when the message box of a Bot just opened takes the keyboard by itself (openingFocus.term.ts), and when not.
//  1. Nothing else has the keyboard: it does.
//  2. The page does not have the keys (the person is in the Agent pane, or a dialog is open): it stays out.
//  3. The person clicked a control of the Bot before the box took it: they keep it.
//  4. An approval arrives before the box took it: it stays out.
//  5. The Enter that opened the Bot, pressed twice or held, does not send the kept message in the box. A later one does.
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { Box, FocusRoot, Pressable, Text, useFocusable, useFocusControl, type FocusControl } from '../../../term/prim';
import { withArrival } from '../../../term/prim/arrival';
import { drawTest, type TestTerm } from '../../../term/prim/testing';
import { useOpeningFocus } from './openingFocus.term';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });

let ctl: FocusControl | null = null;
let approvalComes: () => void = () => {}, begin: () => void = () => {};
function Bot({ log, card = false }: { log: string[]; card?: boolean }) {
  ctl = useFocusControl();
  const [gate, setGate] = useState(false);
  approvalComes = () => setGate(true);
  // The opening begins when the test says so: the first draw alone can take longer than the box waits.
  const [begun, setBegun] = useState(false);
  begin = () => setBegun(true);
  const over = useRef('');
  const f = useFocusable({ editor: true, onKey: (k) => { if (k.name === 'return') log.push('sent'); return k.name === 'return'; } });
  const box = useRef<HTMLTextAreaElement | null>(null);
  box.current = { focus: () => { log.push('box'); f.focus({ quiet: true }); } } as unknown as HTMLTextAreaElement;
  useOpeningFocus(box, 'c1~r1~chief', begun ? over : undefined, gate, card ? () => log.push('card') : undefined);
  return (
    <Box dir="column">
      <Pressable onPress={() => log.push('stop')}>{() => <Text>[Stop]</Text>}</Pressable>
      <Box boxRef={f.ref}><Text>kept words</Text></Box>
    </Box>
  );
}
const draw = async (log: string[], active = true, card = false): Promise<void> => {
  t = await drawTest(<FocusRoot active={active}><Bot log={log} card={card} /></FocusRoot>, { width: 30, height: 6 });
};
const opened = async (): Promise<void> => { begin(); await new Promise((r) => setTimeout(r, 200)); await t!.settle(); };
const enter = async (): Promise<void> => { t!.mockInput.pressEnter(); await t!.settle(); };

test('nothing else has the keyboard: the box takes it', async () => {
  const log: string[] = [];
  await draw(log);
  await opened();
  expect(log).toEqual(['box']);
  expect(ctl!.inField()).toBe(true);
});

test('a request waits: its card is asked to take the keyboard, once, and the box stays out', async () => {
  const log: string[] = [];
  await draw(log, true, true);
  await opened();
  expect(log).toEqual(['card']);
});

test('a request waits, but the page does not have the keys: the card is not asked', async () => {
  const log: string[] = [];
  await draw(log, false, true);
  await opened();
  expect(log).toEqual([]);
});

test('the page does not have the keys: the box stays out', async () => {
  const log: string[] = [];
  await draw(log, false);
  await opened();
  expect(log).toEqual([]);
});

test('a control clicked before the box took the keyboard keeps it', async () => {
  const log: string[] = [];
  await draw(log);
  await t!.mockMouse.click(2, 0);
  await opened();
  expect(log).toEqual(['stop']);
  expect(ctl!.clicked()).toBe(true);
  // Moved on by code, it is no longer where the click put it.
  ctl!.blur();
  expect(ctl!.clicked()).toBe(false);
});

test('an approval that arrives before the box took the keyboard: the box stays out', async () => {
  // The box's own timer is held here, so that the approval comes between the opening and the moment the box would take it,
  // however slow the machine is.
  const real = globalThis.setTimeout;
  const box: { due?: () => void } = {};
  undo = () => { globalThis.setTimeout = real; };
  const log: string[] = [];
  await draw(log);
  globalThis.setTimeout = ((f: () => void, ms?: number) => { if (ms !== 80) return real(f, ms); box.due = f; return 0; }) as unknown as typeof setTimeout;
  begin();
  await t!.settle();
  expect(box.due).toBeDefined();
  approvalComes();
  await t!.settle();
  box.due!();
  await t!.settle();
  expect(log).toEqual([]);
});

test('the Enter that opened the Bot, again or held, sends nothing; a later one does', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  await draw(log);
  await opened();
  now += 100;
  await enter();
  // Held down, a key pauses for about half a second before it repeats.
  now += 550;
  await enter();
  for (let i = 0; i < 20; i++) { now += 30; await enter(); }
  expect(log).toEqual(['box']);
  now += 500;
  await enter();
  expect(log).toEqual(['box', 'sent']);
});

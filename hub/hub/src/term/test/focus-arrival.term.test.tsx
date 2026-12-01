// The arrival guard (prim/arrival.ts): Enter and Space on a control the Hub itself focused are ignored for a moment, so
// the press that removed a control never also presses the one that took its place.
//  1. A successor ignores Enter inside the window and takes it after.
//  2. A key held down (pressed again and again without a pause) stays ignored past the window, until it is let go.
//  3. Another key, or a focus move, ends the guard: the next Enter is the person's.
//  4. A focus the person put there (Tab) is never guarded.
import { afterEach, expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Pressable, Text } from '../prim';
import { ARRIVAL, withArrival } from '../prim/arrival';

let t: TestTerm | null = null;
let undo: (() => void) | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; undo?.(); undo = null; });

function Rows({ log }: { log: string[] }) {
  const [list, setList] = useState(['a', 'b', 'c', 'd', 'e', 'f']);
  return (
    <FocusRoot>
      <Box dir="column">
        {list.map((n) => (
          <Pressable key={n} onPress={() => { log.push(`remove ${n}`); setList((l) => l.filter((x) => x !== n)); }}>
            {({ focused }) => <Text inverse={focused}>[Remove {n}]</Text>}
          </Pressable>
        ))}
      </Box>
    </FocusRoot>
  );
}
async function enter(): Promise<void> { t!.mockInput.pressEnter(); await t!.settle(); await t!.settle(); }

test('a successor ignores Enter inside the window and takes it after', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  t = await drawTest(<Rows log={log} />, { width: 30, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  await enter();
  expect(log).toEqual(['remove a']);
  // 200 ms later (past a held key's repeat gap, inside the window): still the Hub's placement, ignored.
  now += 200;
  await enter();
  expect(log).toEqual(['remove a']);
  now += 400;
  await enter();
  expect(log).toEqual(['remove a', 'remove b']);
});

test('a held key stays ignored past the window, until it is let go', async () => {
  let now = 1000;
  undo = withArrival(300, () => now);
  const log: string[] = [];
  t = await drawTest(<Rows log={log} />, { width: 30, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  await enter();
  // The terminal repeats the held Enter every 30 ms, well past the window.
  for (let i = 0; i < 20; i++) { now += 30; await enter(); }
  expect(log).toEqual(['remove a']);
  // Let go, then a fresh press.
  now += ARRIVAL.repeatMs + 1;
  await enter();
  expect(log).toEqual(['remove a', 'remove b']);
});

test('another key or a focus move ends the guard', async () => {
  undo = withArrival(300, () => 1000);
  const log: string[] = [];
  t = await drawTest(<Rows log={log} />, { width: 30, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  await enter();
  t.mockInput.pressKey('z'); await t.settle();
  await enter();
  expect(log).toEqual(['remove a', 'remove b']);
  // b's successor is c; the person Tabs on to d and presses at once.
  t.mockInput.pressTab(); await t.settle();
  await enter();
  expect(log).toEqual(['remove a', 'remove b', 'remove d']);
});

test('a focus the person moved is never guarded', async () => {
  undo = withArrival(300, () => 1000);
  const log: string[] = [];
  t = await drawTest(<Rows log={log} />, { width: 30, height: 8 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  t.mockInput.pressTab(); await t.settle();
  await enter();
  expect(log).toEqual(['remove b']);
});

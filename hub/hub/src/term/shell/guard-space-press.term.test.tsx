// The typing guard holds a stray word back from the shortcuts only (prim/focus.ts dispatch, as on the live Hub): Space
// after a stray letter still presses the focused row, and a control focused since gets its keys. Holding the rest of
// the word back from the row's own letters too is STRUCTURAL-TODO "keys/pointer".
import { afterEach, expect, test } from 'bun:test';
import { useRef } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Text } from '../prim';
import { Pressable, type Focusable } from '../prim/kit';
import { createShellKeymap } from './keymap';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

let presses = 0;
let pauses = 0;
let typed = '';
let fieldHandle: { current: Focusable | null } = { current: null };
function Host({ guard }: { guard: ReturnType<typeof createShellKeymap>['guard'] }) {
  const field = useRef<Focusable | null>(null);
  fieldHandle = field;
  return (
    <FocusRoot guard={guard}>
      <Box dir="column">
        <Pressable onPress={() => { presses++; }} onKey={(k) => { if (k.name === 'p') { pauses++; return true; } return false; }}>
          <Text>Row</Text>
        </Pressable>
        {/* Takes letters as text, but is not marked an editor (a drawn field such as an OTP or a masked area). */}
        <Pressable handle={field} onKey={(k) => { if (k.sequence && k.sequence.length === 1 && k.sequence >= 'a' && k.sequence <= 'z') { typed += k.sequence; return true; } return false; }}>
          <Text>Field</Text>
        </Pressable>
      </Box>
    </FocusRoot>
  );
}

async function draw() {
  presses = 0; pauses = 0; typed = '';
  const km = createShellKeymap({ settleMs: 0 });
  t = await drawTest(<Host guard={km.guard} />, { width: 30, height: 4 });
  await t.settle();
  t.mockInput.pressTab();
  await wait(20);
  await t.settle();
}

test('Space after a stray letter still presses the focused row', async () => {
  await draw();
  t!.mockInput.pressKey('z');
  t!.mockInput.pressKey(' ');
  await wait(20);
  await t!.settle();
  expect(presses).toBe(1);
});

test('a control focused after the stray letter gets its keys', async () => {
  await draw();
  t!.mockInput.pressKey('z');
  fieldHandle.current?.focus();
  await t!.settle();
  t!.mockInput.pressKey('o');
  t!.mockInput.pressKey('k');
  await wait(20);
  await t!.settle();
  expect(typed).toBe('ok');
});

test.todo('keys/pointer: the rest of a word typed at the row never runs its letters');

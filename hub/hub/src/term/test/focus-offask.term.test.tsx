// A focus() that asks for a control while it is disabled (an approval card's Deny during its arming moment) is kept
// and given when the control turns on, unless the person moved the focus meanwhile.
//  1. Asked while off, then enabled: it has the focus.
//  2. Asked while off, the person Tabs elsewhere, then it is enabled: the person's focus stays.
//  3. Asked while off, the person clicks elsewhere: the same.
import { afterEach, expect, test } from 'bun:test';
import { useState, type RefObject } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Pressable, Text, type Focusable } from '../prim';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function P({ n, seen, disabled, handle }: { n: string; seen: string[]; disabled?: boolean; handle?: RefObject<Focusable | null> }) {
  return <Pressable onPress={() => {}} disabled={disabled} handle={handle} onKey={(k) => { if (k.name === 'x') seen.push(n); return k.name === 'x'; }}>{({ focused }) => <Text inverse={focused}>[{n}]</Text>}</Pressable>;
}
function Card({ seen, api }: { seen: string[]; api: { arm: () => void; deny: RefObject<Focusable | null> } }) {
  const [armed, setArmed] = useState(false);
  api.arm = () => setArmed(true);
  return (
    <FocusRoot>
      <Box dir="column">
        <P n="other" seen={seen} />
        <P n="deny" seen={seen} disabled={!armed} handle={api.deny} />
        <P n="allow" seen={seen} disabled={!armed} />
      </Box>
    </FocusRoot>
  );
}
const mk = () => ({ arm: () => {}, deny: { current: null as Focusable | null } });
async function focusedName(seen: string[]): Promise<string | undefined> {
  seen.length = 0;
  t!.mockInput.pressKey('x'); await t!.settle();
  return seen[0];
}

test('asked for while off: given when it turns on', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Card seen={seen} api={api} />, { width: 30, height: 5 });
  await t.settle();
  api.deny.current!.focus();
  await t.settle();
  api.arm();
  await t.settle();
  await t.settle();
  // Read last: a key is the person acting, and would cancel the kept ask.
  expect(await focusedName(seen)).toBe('deny');
});

test('the person moved the focus meanwhile: the kept ask is dropped', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Card seen={seen} api={api} />, { width: 30, height: 5 });
  await t.settle();
  api.deny.current!.focus();
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  api.arm();
  await t.settle();
  await t.settle();
  expect(await focusedName(seen)).toBe('other');
});

test('the person clicked elsewhere meanwhile: the kept ask is dropped', async () => {
  const seen: string[] = [];
  const api = mk();
  t = await drawTest(<Card seen={seen} api={api} />, { width: 30, height: 5 });
  await t.settle();
  api.deny.current!.focus();
  await t.settle();
  await t.mockMouse.click(2, 0);
  await t.settle();
  api.arm();
  await t.settle();
  await t.settle();
  expect(await focusedName(seen)).toBe('other');
});

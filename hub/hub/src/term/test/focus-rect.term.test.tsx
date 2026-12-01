// A focusable with a cursor inside it (a list taller than the view) reports the cursor's rows (`rect`), and a following
// Scroll keeps those rows in view, not the box's top.
//  1. The cursor walks below the window: the scroll follows it row by row.
//  2. Back up: the scroll follows it up again.
//  3. Without `rect` the same list keeps showing its top (the fault the rule fixes), so the test is not vacuous.
//  4. A list that took the focus on its own at opening: the first cursor key is the person's, and the scroll follows it
//     (no Tab first).
import { afterEach, expect, test } from 'bun:test';
import { useRef, useState } from 'react';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, FocusRoot, Scroll, Text, useFocusable } from '../prim';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

function List({ rows, withRect }: { rows: number; withRect: boolean }) {
  const [at, setAt] = useState(0);
  const live = useRef(at);
  live.current = at;
  const f = useFocusable({
    auto: true,
    ...(withRect ? { rect: () => ({ y: live.current, height: 1 }) } : {}),
    onKey: (k) => {
      if (k.name !== 'j' && k.name !== 'k') return false;
      setAt((n) => Math.max(0, Math.min(rows - 1, n + (k.name === 'j' ? 1 : -1))));
      f.reveal?.();
      return true;
    },
  });
  return (
    <Box dir="column" shrink={0} boxRef={f.ref}>
      {Array.from({ length: rows }, (_, i) => <Text key={i}>{`${i === at ? '>' : ' '} row ${i + 1} .`}</Text>)}
    </Box>
  );
}
function Page({ withRect }: { withRect: boolean }) {
  return <FocusRoot><Scroll followFocus height={5}><Text>head</Text><List rows={20} withRect={withRect} /></Scroll></FocusRoot>;
}
async function press(key: string, times: number): Promise<string> {
  let f = '';
  for (let i = 0; i < times; i++) { t!.mockInput.pressKey(key); f = await t!.settle(); f = await t!.settle(); }
  return f;
}

test('the scroll follows the cursor rows down and up', async () => {
  t = await drawTest(<Page withRect />, { width: 30, height: 5 });
  await t.settle();
  // The first key is the person's: from then on the focus is followed.
  t.mockInput.pressTab(); await t.settle();
  let f = await press('j', 12);
  expect(f).toContain('> row 13 .');
  f = await press('k', 10);
  expect(f).toContain('> row 3 .');
});

test('without rect the list shows its top and the cursor walks off (the control case)', async () => {
  t = await drawTest(<Page withRect={false} />, { width: 30, height: 5 });
  await t.settle();
  t.mockInput.pressTab(); await t.settle();
  const f = await press('j', 12);
  expect(f).not.toContain('> row 13 .');
});

test('a list focused on its own at opening: the scroll follows its cursor from the first key, no Tab first', async () => {
  t = await drawTest(<Page withRect />, { width: 30, height: 5 });
  await t.settle();
  const f = await press('j', 12);
  expect(f).toContain('> row 13 .');
});

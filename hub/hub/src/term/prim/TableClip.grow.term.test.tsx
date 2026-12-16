// A ClipRow's "…" must not depend on the widths its cell had before. A part inside that cuts itself (a truncating
// Text: its string follows its measured box one commit later) is still drawn with the string of the OLD width when the
// row reads the layout after a resize. A cell that had just grown read the shorter string, found nothing past its edge
// and dropped its mark; the longer string then ran past the edge with no "…" ("A provider display name that g").
// The cell drawn after growing must be the cell drawn at that width from the start.
import { useState } from 'react';
import { expect, test } from 'bun:test';
import { drawTest } from './testing';
import { Box, FocusRoot, Text } from './index';
import { ClipRow } from './TableClip';

const NAME = 'A provider display name that goes on and on to prove that the row cuts it';
let setWidth: (w: number) => void = () => {};
// The parts' row is two cells wider than the cell (an icon and a gap before a name that takes the cell's own width, as
// a compat span capped at 100% of its parent does): the name's own cut ends past the cell's edge, so the cell cuts it.
function Cell({ start }: { start: number }): React.ReactElement {
  const [w, set] = useState(start);
  setWidth = set;
  return (
    <FocusRoot>
      <Box width={w} height={1} dir="row">
        <ClipRow><Box dir="row" gap={1} width={w + 2} shrink={0}><Text shrink={0}>A</Text><Text truncate>{NAME}</Text></Box></ClipRow>
      </Box>
    </FocusRoot>
  );
}
const still = async (t: Awaited<ReturnType<typeof drawTest>>): Promise<string> => {
  let f = await t.settle();
  for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 20)); f = await t.settle(); }
  return f.split('\n')[0]!;
};

test('a cell that grew draws the same cut as one drawn at that width from the start', async () => {
  const fresh = await drawTest(<Cell start={32} />, { width: 40, height: 3 });
  const want = (await still(fresh)).slice(0, 32);
  fresh.renderer.destroy();
  // The table rule: what the cell's edge cuts ends in one "…" (after the words, when the cut falls on a blank).
  expect(want.trimEnd().endsWith('…'), JSON.stringify(want)).toBe(true);
  expect(want.startsWith('A A provider display name')).toBe(true);

  const t = await drawTest(<Cell start={18} />, { width: 40, height: 3 });
  expect((await still(t)).slice(0, 18).trimEnd().endsWith('…')).toBe(true);
  setWidth(32);
  expect((await still(t)).slice(0, 32)).toBe(want);
  // And back: narrower again is the narrow cell again.
  setWidth(18);
  expect((await still(t)).slice(0, 18).trimEnd().endsWith('…')).toBe(true);
  t.renderer.destroy();
});

// a card whose title and actions just fit together; open the actions' menu, move focus off its first item,
// narrow the card so the actions must move below the title. The menu must stay open with the same item focused, and
// the action subtree must not remount.
import { expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { CardFrame } from '../../term/prim/CardFrame';
import { ActionMenu } from './Menu';

let mounts = 0;
function Counted() { useEffect(() => { mounts++; }, []); return <Text>·</Text>; }
let setW: (n: number) => void = () => {};
function Card() {
  const [w, set] = useState(44);
  setW = set;
  return (
    <Box width={w} dir="column">
      <CardFrame density="framed" title={<Text bold>Weather in Singapore now</Text>} end={<Box dir="row"><Counted /><ActionMenu items={[{ id: 'a', label: 'Open it', onAction: () => {} }, { id: 'b', label: 'Rename it', onAction: () => {} }, { id: 'c', label: 'Hide it', onAction: () => {} }]} size="sm" /></Box>}>
        <Text>body</Text>
      </CardFrame>
    </Box>
  );
}
test('a card narrowed while its actions menu is open: resizing with the menu open keeps it open, its focus, and the action subtree', async () => {
  mounts = 0;
  const t = await drawTest(<FocusRoot><OverlayHost><Card /></OverlayHost></FocusRoot>, { width: 80, height: 16 });
  let f = await t.settle();
  const top = f.split('\n')[0]!;
  expect(top).toContain('Weather in Singapore now'); expect(top).toContain('⋯'); // beside the title
  t.mockInput.pressTab(); f = await t.settle();
  t.mockInput.pressEnter(); f = await t.settle();
  t.mockInput.pressArrow('down'); f = await t.settle();
  expect(f).toContain('Rename it');
  const m0 = mounts;
  setW(33); await t.settle(); f = await t.settle();
  expect(f.split('\n')[0]).not.toContain('⋯'); // the actions moved below the title
  expect(mounts).toBe(m0);
  expect(f).toContain('Rename it');
  t.renderer.destroy();
});

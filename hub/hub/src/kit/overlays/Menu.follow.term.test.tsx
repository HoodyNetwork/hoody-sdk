// An open menu keeps its place beside its trigger when only the card around the trigger narrows (the terminal size is
// unchanged, so nothing else asks the menu to be placed again): the card's actions go below its title and the menu
// goes with them.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { CardFrame } from '../../term/prim/CardFrame';
import { ActionMenu } from './Menu';

let setW: (n: number) => void = () => {};
function MenuCard() {
  const [w, set] = useState(44); setW = set;
  return (
    <Box width={w} dir="column">
      <CardFrame density="framed" title={<Text bold>Weather in Singapore now</Text>}
        end={<ActionMenu size="sm" items={[{ id: 'a', label: 'Open it', onAction: () => {} }, { id: 'b', label: 'Rename it', onAction: () => {} }, { id: 'c', label: 'Hide it', onAction: () => {} }]} />}>
        <Text>body</Text>
      </CardFrame>
    </Box>
  );
}
const where = (f: string, s: string): [number, number] => {
  const L = f.split('\n'); const y = L.findIndex((l) => l.includes(s));
  return [y, y < 0 ? -1 : [...L[y]!].findIndex((_, i) => [...L[y]!].slice(i).join('').startsWith(s))];
};

test('an open menu follows its trigger when only the card narrows', async () => {
  const t = await drawTest(<FocusRoot><OverlayHost><MenuCard /></OverlayHost></FocusRoot>, { width: 80, height: 16 });
  try {
    await t.settle(); t.mockInput.pressTab(); await t.settle(); t.mockInput.pressEnter(); await t.settle();
    let f = await t.settle();
    const trig0 = where(f, '[⋯]'), menu0 = where(f, 'Open it');
    expect(trig0[0]).toBeGreaterThanOrEqual(0); expect(menu0[0]).toBeGreaterThanOrEqual(0);
    setW(33); await t.settle(); f = await t.settle();
    const trig1 = where(f, '[⋯]'), menu1 = where(f, 'Open it');
    expect(trig1[0]).toBeGreaterThan(trig0[0]); // the actions went below the title
    expect(menu1[0]).toBeGreaterThanOrEqual(0);
    expect([menu1[0] - trig1[0], menu1[1] - trig1[1]]).toEqual([menu0[0] - trig0[0], menu0[1] - trig0[1]]);
  } finally { t.renderer.destroy(); }
});

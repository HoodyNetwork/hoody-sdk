import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, Text } from '../../term/prim';
import { ComputerMark } from './ComputerMark';

test('ComputerMark: one coloured cell before the name, a screen in its frame, inside or outside running text; a full cell when plain; nothing for no colour', async () => {
  const t = await drawTest(<Box dir="column"><Box dir="row"><ComputerMark color="#e07a5f" /><Text> atlas</Text></Box><Text><ComputerMark color="#81b29a" /> borealis</Text><Box dir="row"><ComputerMark color="nope" /><Text>none</Text></Box><Box dir="row"><ComputerMark color="#81b29a" plain /><Text> project</Text></Box></Box>, { width: 30, height: 5 });
  const f = await t.settle();
  const lines = f.split('\n');
  expect(lines[0]).toMatch(/^▣ atlas/);
  expect(lines[1]).toMatch(/^▣ borealis/);
  expect(lines[2]).toMatch(/^none/);
  expect(lines[3]).toMatch(/^█ project/);
  t.renderer.destroy();
});

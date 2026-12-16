// In the terminal a stat's icon is decoration and draws nothing (the kit's icon rule): the label reads as on a strip
// without icons, never with a stray word or glyph before it.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { Box, FocusRoot } from '../../term/prim';
import { StatStrip } from './Display';

test('StatStrip: a stat icon draws nothing in the terminal', async () => {
  const items = [{ label: 'Computers', value: 'No limit', detail: 'As many as it holds', icon: 'computer' as const }, { label: 'Hardware', value: 'Only yours', icon: 'lock' as const }];
  const t = await drawTest(<FocusRoot><Box dir="column" width={78}><StatStrip items={items} /></Box></FocusRoot>, { width: 80, height: 8 });
  const lines = (await t.settle()).split('\n');
  const head = lines.find((l) => l.includes('Computers'))!;
  expect(head.trimStart().startsWith('Computers')).toBe(true);
  expect(head).toContain('Hardware');
  expect(head).not.toMatch(/computer|lock/);
  t.renderer.destroy();
});

// A refusal with more than one way on: its words whole, and a button for each way, in the terminal (the web: SessionView.test.tsx).
// drawn: that a long refusal is not cut and both ways still stand under it at 80 columns is seen only in the drawn rows
import { expect, test } from 'bun:test';
import { Box } from '@term/prim';
import { queryByRole, semanticsOf } from '../../term/prim/semantics';
import { drawTest } from '../../term/prim/testing';
import { SessionView } from './SessionView';
import { scriptedSource } from './scriptedSource.fixture';
import type { ConvBlock } from './source';

const WHY = 'Your usage is used up. The provider shows you when it comes back. Until then, pick another model.';
const BLOCKS: ConvBlock[] = [
  { k: 'user', key: 'u', text: 'Run it once now', at: 0 },
  { k: 'line', key: 'o', text: WHY, tone: 'bad', end: { state: 'failed', code: 'x' }, ways: [{ label: 'See usage', href: 'https://example.com/usage' }, { label: 'Pick a model', href: '/ai/models', model: true }] },
];

test.each([80, 120])('at %i columns the words stand whole with both ways under them', async (width) => {
  const src = scriptedSource([]);
  const snap = { ...src.snapshot(), blocks: BLOCKS };
  const t = await drawTest(<Box dir="column" width={width} height={24}><SessionView source={Object.assign(src, { snapshot: () => snap })} size="l" typing onSwitchModel={() => undefined} /></Box>, { width, height: 24 });
  const f = await t.settle();
  expect(f.replace(/[\s█▄▀]+/g, ' ')).toContain(WHY);
  const tree = semanticsOf(t.renderer as never);
  expect(queryByRole(tree, 'link', { name: 'See usage' })).toBeTruthy();
  // The host's own switch, not the address.
  expect(queryByRole(tree, 'button', { name: 'Pick a model' })).toBeTruthy();
  t.renderer.destroy();
});

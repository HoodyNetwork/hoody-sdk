// BareButton in the terminal: there is no file of its own for it there, so the browser's is drawn as it stands. It must be seen, say its
// name and be pressed (the cross that closes a tab beside a chat is one).
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { getByRole, semanticsOf } from '../../term/prim/semantics';
import { Box } from '@term/prim';
import { Icon } from '../icons';
import { routed } from '../layouts/termHarness';
import { BareButton } from './BareButton';

test('is drawn, has its name and is pressed', async () => {
  let n = 0;
  const t = await drawTest(routed(() => (
    <Box dir="column" width={40} height={6}>
      <BareButton onClick={() => { n++; }}>Clear</BareButton>
      <BareButton aria-label="Close build"><Icon name="x" size="sm" /></BareButton>
    </Box>
  )).element, { width: 40, height: 6 });
  const f = await t.settle();
  const y = f.split('\n').findIndex((l) => l.includes('Clear'));
  expect(y).toBeGreaterThanOrEqual(0);
  await t.mockMouse.click(f.split('\n')[y]!.indexOf('Clear') + 1, y);
  expect(n).toBe(1);
  expect(getByRole(semanticsOf({ root: t.renderer.root, stdin: t.renderer.stdin }), 'button', { name: 'Close build' })).toBeDefined();
  t.renderer.destroy();
}, 60_000);

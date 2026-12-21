// Container-size context: usePaneSize reads the nearest measured pane, else the terminal.
import { expect, test } from 'bun:test';
import { useState } from 'react';
import { drawTest } from '../prim/testing';
import { Box, PaneSize, Text, usePaneSize, type PaneDims } from '../prim';

function Show({ tag }: { tag: string }) {
  const p = usePaneSize();
  return <Text>{`${tag}:${p.source}:${p.cols}x${p.rows}`}</Text>;
}

test('a pane answers its own measured size; outside, the terminal; a resize re-measures', async () => {
  const t = await drawTest(
    <Box dir="column">
      <Show tag="out" />
      <Box dir="row" height={6}><Box width={10} /><PaneSize><Show tag="in" /></PaneSize></Box>
    </Box>, { width: 50, height: 10 });
  await t.settle(); await t.settle();
  let f = t.captureCharFrame();
  expect(f).toContain('out:terminal:50x10');
  expect(f).toContain('in:pane:40x6');
  t.resize(70, 12); await t.settle(); await t.settle(); await t.settle();
  f = t.captureCharFrame();
  expect(f).toContain('out:terminal:70x12');
  expect(f).toContain('in:pane:60x6');
  t.renderer.destroy();
});

// Outside every pane the answer is one object while the terminal keeps its size (size.ts usePaneSize): a PaneSize that
// has not measured yet hands it on as its context value, so a new object on every draw redrew all its readers.
test('outside a pane: one answer object across redraws at one size; a new one after a resize', async () => {
  const seen: PaneDims[] = [];
  let bump: () => void = () => {};
  function Probe() {
    const [n, setN] = useState(0);
    bump = () => setN((x) => x + 1);
    seen.push(usePaneSize());
    return <Text>{`draw ${n}`}</Text>;
  }
  const t = await drawTest(<Probe />, { width: 50, height: 10 });
  await t.settle();
  for (let i = 0; i < 4; i++) { bump(); await t.settle(); }
  expect(t.captureCharFrame()).toContain('draw 4');
  expect(new Set(seen).size).toBe(1);
  const before = seen.length;
  t.resize(60, 12); await t.settle(); await t.settle();
  const after = seen.slice(before);
  expect(after.at(-1)).toMatchObject({ cols: 60, rows: 12, source: 'terminal' });
  expect(after.at(-1)).not.toBe(seen[0]);
  t.renderer.destroy();
});

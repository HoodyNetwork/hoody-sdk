// SegmentedControl folding to its picker when the row holding it runs past its box: it settles (no render on every
// paint when the boxes beside it overflow the row on their own), and it unfolds when its items shrink back.
import { afterEach, expect, test } from 'bun:test';
import { Profiler, useState } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { SegmentedControl, type SegmentItem } from './SegmentedControl';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const three: SegmentItem[] = [{ id: 'a', label: 'Everything' }, { id: 'b', label: 'Errors' }, { id: 'c', label: 'Warnings' }];
for (const [name, sib, room] of [['a box beside it fills the row on its own (30 + 30 in 40)', 30, 40], ['a box beside it runs part of the way past (36 + 30 in 60)', 36, 60], ['the row has room (10 + 30 in 80)', 10, 80]] as const) {
  test(`settles: ${name}`, async () => {
    let commits = 0;
    t = await drawTest(
      <FocusRoot>
        <Box dir="row" width={room}>
          <Box dir="row" shrink={0}>
            <Box width={sib} shrink={0}><Text>{'x'.repeat(sib)}</Text></Box>
            <Box dir="row" width={30} shrink={0}>
              <Profiler id="seg" onRender={() => { commits++; }}>
                <SegmentedControl label="Source" items={three} value="a" onChange={() => {}} />
              </Profiler>
            </Box>
          </Box>
        </Box>
      </FocusRoot>, { width: 80, height: 4 });
    await t.settle();
    const before = commits;
    const end = performance.now() + 1000;
    while (performance.now() < end) { await t.renderOnce(); await new Promise((r) => setTimeout(r, 5)); }
    // Idle paints draw nothing new: at most a couple of commits, never one per paint.
    expect(commits - before).toBeLessThan(3);
  });
}

test('items that no longer fit fold it; when they shrink back it draws as those items opened directly', async () => {
  const six: SegmentItem[] = ['All', 'Proxy', 'Agent', 'Kit', 'System', 'Mail'].map((l) => ({ id: l.toLowerCase(), label: l }));
  const seven: SegmentItem[] = [...six, { id: 'pd', label: 'Proxy decisions' }];
  let setItems: (x: SegmentItem[]) => void = () => undefined;
  function Row() {
    const [items, set] = useState(six);
    setItems = set;
    return (
      <FocusRoot>
        {/* A row in a row: the group does not shrink, so a long set of items runs it past the outer box. */}
        <Box dir="row" width={70}>
          <Box dir="row" shrink={0} gap={2}>
            <SegmentedControl label="Source" items={items} value="all" onChange={() => {}} />
            <Box shrink={0}><Text>[More ▾]</Text></Box>
          </Box>
        </Box>
      </FocusRoot>
    );
  }
  t = await drawTest(<Row />, { width: 80, height: 4 });
  const direct = (await t.settle()).split('\n')[0];
  expect(direct).toContain('(•) All');
  setItems(seven);
  await t.settle();
  expect((await t.settle()).split('\n')[0]).not.toContain('(•) All');
  setItems(six);
  await t.settle();
  expect((await t.settle()).split('\n')[0]).toBe(direct);
});

test('a row that really is too narrow stays folded: the picker is drawn on every later paint, with no render per paint', async () => {
  let commits = 0;
  t = await drawTest(
    <FocusRoot>
      {/* The group does not shrink: three segments (40 cells) and a 20-cell box in 44 cells run past for good. */}
      <Box dir="row" width={44}>
        <Box dir="row" shrink={0} gap={2}>
          <Profiler id="seg" onRender={() => { commits++; }}>
            <SegmentedControl label="Source" items={three} value="a" onChange={() => {}} />
          </Profiler>
          <Box width={20} shrink={0}><Text>{'x'.repeat(20)}</Text></Box>
        </Box>
      </Box>
    </FocusRoot>, { width: 80, height: 4 });
  const first = await t.settle();
  // Folded: the chosen item in the picker's face, no radio marks, the box beside it whole.
  expect(first).toContain('Everything');
  expect(first).not.toContain('(•)');
  expect(first).not.toContain('( )');
  expect(first).toContain('x'.repeat(20));
  const before = commits;
  const frames = new Set<string>();
  const end = performance.now() + 1000;
  while (performance.now() < end) { await t.renderOnce(); frames.add(t.captureCharFrame()); await new Promise((r) => setTimeout(r, 5)); }
  expect([...frames]).toEqual([first]);
  expect(commits - before).toBeLessThan(3);
});

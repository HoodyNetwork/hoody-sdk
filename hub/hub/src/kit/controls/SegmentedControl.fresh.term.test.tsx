// A segmented control folded to its picker because its row ran past its box folds as the row is NOW: widened, or with
// a sibling gone, it draws as the same row mounted that way (never a fold kept from before), and it stays still.
import { expect, test } from 'bun:test';
import { Profiler, useState } from 'react';
import { changedAndFresh, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { SegmentedControl, type SegmentItem } from './SegmentedControl';

let commits = 0;
const idle = async (t: TestTerm): Promise<number> => { const c0 = commits; const end = performance.now() + 600; while (performance.now() < end) { await t.renderOnce(); await new Promise((r) => setTimeout(r, 5)); } return commits - c0; };

const three: SegmentItem[] = [{ id: 'a', label: 'Everything' }, { id: 'b', label: 'Errors' }, { id: 'c', label: 'Warnings' }];
let setW: (n: number) => void = () => {};
function Fixed({ first }: { first: number }) {
  const [w, set] = useState(first); setW = set;
  return (
    <FocusRoot><Box dir="row" width={w}><Box dir="row" shrink={0}>
      <Box width={30} shrink={0}><Text>{'x'.repeat(30)}</Text></Box>
      <Box dir="row" width={30} shrink={0}><Profiler id="s" onRender={() => { commits++; }}><SegmentedControl label="Source" items={three} value="a" onChange={() => {}} /></Profiler></Box>
    </Box></Box></FocusRoot>
  );
}
test('a row widened from 40 to 48 draws as the row opened at 48, and stays still', async () => {
  let still = 0;
  const r = await changedAndFresh({
    size: { width: 80, height: 3 }, pick: (f) => f.split('\n')[0]!,
    changed: <Fixed first={40} />, change: () => setW(48), fresh: <Fixed first={48} />,
  });
  expect(r.changed).toBe(r.fresh);
  const { drawTest } = await import('../../term/prim/testing');
  const t = await drawTest(<Fixed first={40} />, { width: 80, height: 3 });
  setW(48); await t.settle(); still = await idle(t); t.renderer.destroy();
  expect(still).toBeLessThan(3);
}, 30_000);

const six: SegmentItem[] = ['All', 'Proxy', 'Agent', 'Kit', 'System', 'Mail'].map((l) => ({ id: l.toLowerCase(), label: l }));
let setAction: (b: boolean) => void = () => {};
function Row({ first }: { first: boolean }) {
  const [on, set] = useState(first); setAction = set;
  return (
    <FocusRoot><Box dir="row" width={70}><Box dir="row" shrink={0} gap={2}>
      <SegmentedControl label="Source" items={six} value="all" onChange={() => {}} />
      {on ? <Box width={20} shrink={0}><Text>[A long trailing act]</Text></Box> : null}
    </Box></Box></FocusRoot>
  );
}
test('a trailing action removed at the same width: the row draws as one opened without it (the radios back)', async () => {
  const r = await changedAndFresh({
    size: { width: 80, height: 3 }, pick: (f) => f.split('\n')[0]!,
    changed: <Row first />, change: () => setAction(false), fresh: <Row first={false} />,
  });
  expect(r.fresh).toContain('(•) All');
  expect(r.changed).toBe(r.fresh);
}, 30_000);

// A fill meter is not a popup: its bar is never an absolutely placed box. Placed out of flow, the bar had no place of
// its own until the next layout pass (0x0 at 0,0), and a screen check in that gap (a slow frame on a busy machine)
// named it a popup cut by its row, so a page with a fact meter (VMs' memory for VMs) failed its check now and then.
// Here the gap is held open on purpose: the screen is read after the meter mounts and before any frame is drawn, and
// again after each change of width, so no timing decides the result. The bar still fills its box once laid out.
import { useState } from 'react';
import { expect, test } from 'bun:test';
import { testRender } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { Facts } from '../data/Display';
import { Meter } from './Widgets';

interface EngineNode { _positionType?: string; getChildren?: () => EngineNode[] }
/** Every absolutely placed box under the root. */
function absoluteBoxes(root: EngineNode): number {
  let n = root._positionType === 'absolute' ? 1 : 0;
  for (const c of root.getChildren?.() ?? []) n += absoluteBoxes(c);
  return n;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a fill meter places no absolutely placed box, before its first frame or after it', async () => {
  const t = await testRender(<Box dir="row" width={20}><Box dir="row" width={12} shrink={0}><Meter size="fill" value={50} label="Disk" /></Box><Text>|</Text></Box>, { width: 20, height: 1 });
  const root = (t.renderer as unknown as { root: EngineNode }).root;
  expect(absoluteBoxes(root)).toBe(0);
  for (let i = 0; i < 4; i++) await t.renderOnce();
  expect(absoluteBoxes(root)).toBe(0);
  // Laid out: the bar fills its twelve cells, half of them lit, and the row's mark stays after it.
  expect(t.captureCharFrame().split('\n')[0]!.trimEnd()).toBe('██████░░░░░░|');
  t.renderer.destroy();
});

test('a fact meter whose row changes width never shows as a cut popup, with no frame drawn in between', async () => {
  const errs: string[] = [];
  const real = console.error;
  console.error = (...a: unknown[]) => { errs.push(a.map(String).join(' ')); };
  let setWidth: (n: number) => void = () => {};
  function Row() {
    const [w, set] = useState(70);
    setWidth = set;
    return (
      <FocusRoot><OverlayHost><Box dir="column" width={w}>
        <Facts label="Room" columns={2} items={[{ label: 'Memory', value: '2 GB of 8 GB', meter: { value: 25, label: 'Memory' } }, { label: 'Disk', value: '40 GB of 100 GB', meter: { value: 40, label: 'Disk' } }]} />
      </Box></OverlayHost></FocusRoot>
    );
  }
  try {
    const t = await testRender(<Row />, { width: 90, height: 8 });
    const root = (t.renderer as unknown as { root: EngineNode }).root;
    for (const w of [70, 40, 90, 30, 60]) {
      setWidth(w);
      // The screen check runs 50 ms after a change; no frame is drawn before it.
      await sleep(80);
      expect(absoluteBoxes(root)).toBe(0);
      await t.renderOnce();
      await t.renderOnce();
      await sleep(80);
      expect(absoluteBoxes(root)).toBe(0);
    }
    expect(errs.filter((e) => e.startsWith('TERM_POPUP_CLIPPED'))).toEqual([]);
    expect(t.captureCharFrame()).toContain('█');
    t.renderer.destroy();
  } finally { console.error = real; }
});

// A fill meter under its label (a column: a server's Usage, a capacity line) takes one row of its own: its box's basis of
// 0 was a height there, so the bar took no row and was drawn over the line under it.
test('a fill meter in a column takes one row and keeps the lines around it', async () => {
  const t = await testRender(<Box dir="column" width={20}><Text>CPU 12%</Text><Meter size="fill" value={50} label="CPU" /><Text>Memory 41%</Text></Box>, { width: 20, height: 5 });
  for (let i = 0; i < 4; i++) await t.renderOnce();
  expect(t.captureCharFrame().split('\n').slice(0, 3).map((l) => l.trimEnd())).toEqual(['CPU 12%', '██████████░░░░░░░░░░', 'Memory 41%']);
  t.renderer.destroy();
});

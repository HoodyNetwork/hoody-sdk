// A drawer whose size is too wide for its pane takes the whole pane, and a narrower width would still leave a page strip
// of PAGE_STRIP_MIN columns: its width handle stays a Tab stop (blank until focused, no second line beside the
// sidebar's rule), and → narrows it until the strip shows. A pane too narrow for any strip has no handle at all.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { PaneEdges } from '../../term/prim/paneRect';
import { Button } from '../controls/Button';
import { Drawer } from './Drawer';

const draw = (width: number, key: string) => drawTest(
  <FocusRoot><OverlayHost><PaneEdges left={24} top={1} bottom={1}>
    <Text>[Page]</Text>
    <Drawer isOpen onOpenChange={() => {}} title="New schedule" size="md" resizeKey={key} primary={<Button variant="primary" onPress={() => {}}>Create</Button>}>
      <Text>Body line</Text>
    </Drawer>
  </PaneEdges></OverlayHost></FocusRoot>, { width, height: 30 });

test('whole pane at 120 columns: Tab reaches the width handle, → narrows the drawer until a 40-column strip shows', async () => {
  const t = await draw(120, 'whole-resize-a');
  try {
    let f = await t.settle();
    const head = () => f.split('\n').find((l) => l.includes('New schedule'))!;
    expect(head().indexOf('New schedule')).toBe(25); // the whole pane: the title one cell in, no edge drawn
    expect(f).not.toContain('│');
    let found = false;
    for (let i = 0; i < 8 && !found; i++) { t.mockInput.pressTab(); f = await t.settle(); found = f.includes('◂'); }
    expect(found).toBe(true);
    expect(head().indexOf('New schedule')).toBe(25); // the focused handle takes no cell of its own
    t.mockInput.pressArrow('left'); f = await t.settle();
    expect(head().indexOf('New schedule')).toBe(25); // already as wide as it goes
    t.mockInput.pressArrow('right'); f = await t.settle();
    const edge = head().search(/[◂▸│]/);
    expect(edge).toBeGreaterThanOrEqual(24 + 40);
    expect(f).toContain('[Page]');
  } finally { t.renderer.destroy(); }
});

test('a pane too narrow for any strip (88 columns: 64 of pane) has no handle', async () => {
  const t = await draw(88, 'whole-resize-b');
  try {
    let f = await t.settle();
    for (let i = 0; i < 8; i++) { t.mockInput.pressTab(); f = await t.settle(); expect(f).not.toContain('◂'); }
    expect(f.split('\n').find((l) => l.includes('New schedule'))!.indexOf('New schedule')).toBe(25);
  } finally { t.renderer.destroy(); }
});

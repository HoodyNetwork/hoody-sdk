// SegmentedControl.term, variant="folder" and "underline": the web draws tab rows. In the terminal every variant is the
// one radio form ("(\u2022) Label" / "( ) Label"): a switch under a page's own tabs must not read as a second tab strip, and
// never as \u2039 \u203a, which a Tabs strip uses only to count the tabs out of view.
import { expect, test } from 'bun:test';
import { drawTest } from '../../term/prim/testing';
import { FocusRoot } from '../../term/prim';
import { SegmentedControl } from './SegmentedControl';

const items = [
  { id: 'computers', label: 'Computers' },
  { id: 'servers', label: 'Servers', count: 2 },
  { id: 'projects', label: 'Projects' },
];

for (const variant of ['folder', 'underline'] as const) {
  test(`${variant}: the chosen view carries (\u2022), the others ( ); no tab rule and no \u2039 \u203a`, async () => {
    const t = await drawTest(
      <FocusRoot><SegmentedControl label="Views" variant={variant} items={items} value="servers" onChange={() => {}} /></FocusRoot>,
      { width: 60, height: 3 },
    );
    const f = t.captureCharFrame();
    expect(f.split('\n')[0]!.trimEnd()).toBe('( ) Computers  (\u2022) Servers 2  ( ) Projects');
    expect(f).not.toMatch(/[\u2039\u203a\u2501\u2500]/);
    t.renderer.destroy();
  });
}

// The kit's look in one place: the rule under a tab strip, the status marks, the gutter, an open card's width and a
// state block's rows.
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from './testing';
import { Box, Text } from '.';
import { CardFrame } from './CardFrame';
import { gutterText } from './Gutter';
import { GLYPH, tabRuleText, tabUnder } from './look';
import { StateBlock } from './StateBlock';
import { StatusCell, statusMark } from './StatusCell';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

test('the rule under a strip is heavy under the open tab only, and plain when the open tab is not drawn', () => {
  // Three tabs of 7, 9 and 6 cells (each with the one cell that parts it from the next), all drawn (0..3), the second
  // open, no lead: the bar is as wide as the tab's face, not the gap after it.
  const u = tabUnder([7, 9, 6], 1, 0, 3, 0);
  expect(u).toEqual({ before: 7, open: 8 });
  expect(tabRuleText(u)).toBe(GLYPH.rule.repeat(7) + GLYPH.tabBar.repeat(8));
  // The open tab scrolled out of the drawn window: no heavy run.
  expect(tabUnder([7, 9, 6], 0, 1, 3, 0)).toBeNull();
  expect(tabRuleText(null)).toBe('');
});

test('a status says up, down, moving and failed by its mark, without colour', () => {
  expect(statusMark('ok', true)).toBe('●');
  expect(statusMark('neutral', true, false, true)).toBe('○');
  expect(statusMark('info', true, true)).toBe('◷');
  expect(statusMark('danger', true)).toBe('✗');
  expect(statusMark('warn')).toBe('!');
});

test('a status narrower than its words wraps (no word is cut); in a column it stays one line', async () => {
  t = await drawTest(<Box dir="column" width={14}><Box dir="row" width={14}><StatusCell tone="neutral" word="Backup codes left: 8" /></Box></Box>, { width: 30, height: 4 });
  const f = (await t.settle()).split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
  expect(f.length).toBe(2);
  expect(f.join(' ')).toBe('· Backup codes left: 8');
});

test('the gutter: a bar for the current and the cursor row, a blank cell otherwise', () => {
  expect(gutterText('none')).toBe(' ');
  expect(gutterText('current')).toBe(GLYPH.current);
  expect(gutterText('cursor')).toBe(GLYPH.current);
});

test('an open card on the page uses its whole width (no cell kept for a scrollbar: its words wrap as the rest of the page does); its rule runs the whole width', async () => {
  t = await drawTest(<Box dir="column" width={20}><CardFrame density="open" title={<Text bold>Bots</Text>}><Box dir="row" justify="end"><Text>Idle</Text></Box></CardFrame></Box>, { width: 20, height: 4 });
  const f = (await t.settle()).split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
  expect(f[0]).toBe('── Bots ────────────');
  expect(f[1]).toBe('                Idle');
});

test('a state block in a box sized by its content wraps its title inside the box, after the mark', async () => {
  // A dialog body that is a row: the block's width comes from its content. Its title wraps at the box less the mark
  // and its gap, so no word is cut at the box edge ("for" was lost at 26 columns).
  const title = "The price of an extension for this server can't be shown here. Ask Support to extend it.";
  t = await drawTest(<Box dir="column" width={28}><Box dir="row"><Box dir="column"><StateBlock tone="empty" title={title} actions={<Text>[Open Support]</Text>} /></Box></Box></Box>, { width: 28, height: 6 });
  const f = (await t.settle()).split('\n').map((l) => l.trimEnd()).filter((l) => l !== '');
  expect(f).toEqual([
    '· The price of an extension',
    '  for this server can\'t be',
    '  shown here. Ask Support to',
    '  extend it.',
    '  [Open Support]',
  ]);
});

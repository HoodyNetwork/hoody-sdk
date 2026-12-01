// The terminal Hub's one visual language, in one place: the kit's prims and siblings draw with these glyphs and sizes
// and never write a mark of their own (docs/prims.md, "The visual language").
//
// Every glyph has ONE meaning, and state is drawn by a glyph so it reads in mono:
//   ▌  current: the chosen member of a vertical set (sidebar row, section menu, side tabs, steps), or the cursor row
//      of a focused list (then in the focus colour, on the `selected` plate)
//   ━  under the open tab of a strip, on the strip's rule row (─): the heavy run says which tab is open
//   ▸ ▾  a fold, closed and open (Disclosure, FAQ, table group, Details): never a cursor, never a current mark
//   ›  "goes there" after a link label (View all ›); ‹ › with a number count hidden tabs; never a cursor
//   ▾  after a label: opens a choice list (Select, filter, switcher, view menu)
//   [ ]  around a label: a button (does something here); the primary is its fill instead, in the colour tiers
//   ⋯  the row menu, in its own column
//   (•) ( )  one of a few, chosen and not (SegmentedControl, RadioGroup, a pick-one table)
//   [x] [ ]  picked, in a many-pick list
//   · ✓ ! ✗ i ◷  the tones (TONE_MARK) and pending
// Plates (grounds) say where the keys are: `focus` under a focused control's words, `selected` under the cursor row of
// a focused list and under the open row of a list beside its detail, `acc` under the primary action and the current
// sidebar row only, `hover` under the pointer (truecolor only).

/** The glyph of each meaning. */
export const GLYPH = {
  current: '▌',
  tabBar: '━',
  rule: '─',
  foldClosed: '▸',
  foldOpen: '▾',
  go: '›',
  back: '‹',
  picker: '▾',
  rowMenu: '⋯',
  radioOn: '(•)',
  radioOff: '( )',
  checkOn: '[x]',
  checkOff: '[ ]',
} as const;

/** The longest line of reading text (descriptions, notices, state bodies, help), in cells. */
export const MEASURE = 72;

/** The narrowest strip of page a side sheet leaves beside it; a narrower strip is covered (the sheet takes the pane). */
export const PAGE_STRIP_MIN = 40;

/** Cells a tab takes besides its words: a pad cell on each side (the open tab's bar runs under all three parts), and
 *  one cell that parts it from the next tab. */
export const TAB_FRAME_CELLS = 3;

/** Cells the strip keeps before its first tab: none, so the open first tab's bar starts on the content edge, under the page title's first cell. */
export const TAB_LEAD_CELLS = 0;

/** Where the open tab's bar sits on the strip's rule row: `before` rule cells, then `open` heavy cells (the tab's label
 *  and its two pad cells). Null when the open tab is not drawn (folded out of the window), and the rule runs whole. */
export function tabUnder(widths: readonly number[], open: number, from: number, to: number, lead: number): { before: number; open: number } | null {
  if (open < from || open >= to) return null;
  let before = lead;
  for (let i = from; i < open; i++) before += widths[i] ?? 0;
  return { before, open: Math.max(0, (widths[open] ?? 0) - 1) };
}

/** The rule row's text up to and including the bar: "────━━━━━━━". The rest of the row is a grown rule. */
export function tabRuleText(o: { before: number; open: number } | null): string {
  if (!o || o.open < 1) return '';
  return GLYPH.rule.repeat(o.before) + GLYPH.tabBar.repeat(o.open);
}

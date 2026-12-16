// The rule row under a tab strip: the strip's line, heavy under the open tab:
//
//    Profile   Password   Two-step sign-in
//   ━━━━━━━━━─────────────────────────────
//
// The weight carries the choice, so it reads in mono, and the bar takes no cell of the row above: picking a tab moves
// nothing. The bar is in the focus colour while the keys are on the strip. `under` comes from look.ts tabUnder (cells
// are known from the labels, nothing is measured); null draws the whole rule (the open tab is folded out of view).
import { createElement, type ReactElement } from 'react';
import { Box } from './Box';
import { Text } from './Text';
import { GLYPH } from './look';

export interface TabRuleProps {
  under: { before: number; open: number } | null;
  /** The keys are on the strip. */
  focused?: boolean;
}

/** Draws the strip rule with a heavier segment under the selected tab. */
export function TabRule({ under, focused }: TabRuleProps): ReactElement {
  const kids: ReactElement[] = [];
  if (under && under.open >= 1) {
    if (under.before > 0) kids.push(createElement(Text, { key: 'b', colour: 'line', shrink: 0 }, GLYPH.rule.repeat(under.before)));
    kids.push(createElement(Text, { key: 'o', colour: focused ? 'focus' : 'ink', bold: true, shrink: 0 }, GLYPH.tabBar.repeat(under.open)));
  }
  kids.push(createElement(Box, { key: 'r', grow: 1, shrink: 1, height: 1, border: ['bottom'], borderColour: 'line' }));
  return createElement(Box, { dir: 'row', height: 1, shrink: 0, sem: { hidden: true } }, ...kids);
}

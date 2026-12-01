// The Drawer's footer arithmetic, with no DOM: whether the reason line still has room beside the buttons.

/** Under this width a reason line beside the buttons is no longer read as a line (a word, or a letter, a row): the
 *  footer then lays out as a narrow drawer's, the reason on its own row above the buttons. */
export const REASON_MIN_PX = 160;

export interface FootRoom {
  /** The footer's inner width (its padding box), px. 0 when there is no layout yet. */
  width: number;
  /** The footer's inline padding, both sides together. */
  pad: number;
  /** The gap between the footer's items. */
  gap: number;
  /** The drawn width of each item after the reason slot (secondary actions, Cancel, the primary). */
  items: readonly number[];
  /** Whether the reason slot holds something (a reason or an outcome line). */
  hasLine: boolean;
}

/** The width the footer needs to keep its line beside the buttons: the padding, every button whole, a gap before each
 *  and the line's least room. 0 when there is no line: a footer of buttons only never moves. */
export function footNeed(r: FootRoom): number {
  if (!r.hasLine) return 0;
  return r.pad + r.items.reduce((sum, w) => sum + w + r.gap, 0) + REASON_MIN_PX;
}

/** The footer stacks (line above, buttons under it) when the line would get less than its least room. A footer with
 *  no layout (width 0) never stacks. */
export function footStacks(r: FootRoom): boolean {
  return r.width > 0 && r.hasLine && footNeed(r) > r.width + 0.5;
}

// How a terminal WidgetRow lays out in the cells it has (pure). A row is a mark slot, a label, an optional meta (a date
// or status phrase), an optional pill and an optional action. When they do not all fit on one line, the row takes a
// second, indented line for the phrase instead of cutting it: "Runs until Dec 5, 2026, then stops" lost its last
// words to a "…", and those words were the point.

/** The mark slot: the mark and the gap after it. */
export const ROW_MARK_CELLS = 2;

export interface RowFitInput {
  /** The row's width in cells; 0 while it is not measured yet. */
  width: number;
  label: number;
  /** 0 = no meta. */
  meta: number;
  /** 0 = no pill (or not measured yet). */
  pill: number;
  /** 0 = no action (or not measured yet). */
  action: number;
}

export interface RowFit {
  lines: 1 | 2;
  /** Two lines only: the pill stays on the first line (beside the label); else it leads the second. */
  pillFirst: boolean;
}

const part = (cells: number): number => (cells > 0 ? 1 + cells : 0);

/**
 * One line when everything fits whole, or when nothing can move down (a label alone, or with its action only).
 * Two lines otherwise: the label and the action stay on the first; the meta goes to the second. The pill stays on the
 * first line when it fits there beside the whole label and there is a meta to fill the second; with no meta the
 * pill is what moves down.
 */
export function widgetRowFit(i: RowFitInput): RowFit {
  const one = ROW_MARK_CELLS + i.label + part(i.meta) + part(i.pill) + part(i.action);
  if (i.width <= 0 || one <= i.width || (i.meta <= 0 && i.pill <= 0)) return { lines: 1, pillFirst: true };
  const head = ROW_MARK_CELLS + i.label + part(i.action);
  return { lines: 2, pillFirst: i.pill > 0 && i.meta > 0 && head + part(i.pill) <= i.width };
}

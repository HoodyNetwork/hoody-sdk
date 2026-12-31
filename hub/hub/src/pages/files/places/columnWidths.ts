// How many of the folders on the way to the open one stand beside it as columns, and how wide: as their names need, whole columns
// only, the nearest first. The open folder keeps what its rows need.

/** What the open folder's list keeps, px. */
const OPEN = 420;
const WAY = { min: 160, max: 248 } as const;
/** From this width on one column fits beside the list, px. */
export const COLUMNS_ROOM = OPEN + WAY.min;
/** The most folders above the open one that are read for a column. */
export const WAY_MAX = 4;
/** A name's width is judged by its length: 8 px a letter on average, and the sign, the arrow or the dots, and the edges beside it. */
export const needOf = (names: readonly string[]): number => 100 + 8 * names.reduce((most, x) => Math.max(most, x.length), 0);

/** `needs`: from the top down. The widths of those that fit, the last one always being the open folder's own parent. */
export function columnWidths(room: number, needs: readonly number[]): readonly number[] {
  const out: number[] = [];
  let left = room - OPEN;
  for (const need of [...needs].reverse()) {
    const width = Math.min(left, Math.max(WAY.min, Math.min(WAY.max, need)));
    if (width < WAY.min) break;
    out.unshift(width);
    left -= width;
  }
  return out;
}

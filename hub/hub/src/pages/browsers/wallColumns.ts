// The columns of the wall of browsers. "Tiles on a page" says how large a tile is, by the columns of a full page (2, 3 or 4); with fewer
// tiles than that they may be a little larger or smaller, so that the last row has no hole (kit/look cardFit.ts).
import { columnsFor } from '@kit/look';

export type WallSize = '4' | '9' | '16';

/** `gap`: between two tiles, in px, as drawn. */
export function wallColumns(room: number, count: number, size: WallSize, gap = 16): number {
  const full = room < 560 ? (size === '16' ? 2 : 1) : room < 860 ? 2 : { 4: 2, 9: 3, 16: 4 }[size];
  if (count >= Number(size)) return full;
  const width = (columns: number) => (room + gap) / columns - gap;
  const least = { 4: Math.max(440, width(full + 1)), 9: 440, 16: 240 }[size];
  // At 16 they only get smaller.
  const most = size === '16' || full < 3 ? width(full) : Math.min(Math.max(1000, width(full)), width(2));
  // A pixel of room on both sides: the widths above are no whole numbers.
  return columnsFor(room, count, { least: Math.floor(Math.min(least, width(full))), most: Math.ceil(most), gap });
}

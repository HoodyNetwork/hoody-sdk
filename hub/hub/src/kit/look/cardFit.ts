// The one rule for cards side by side: how many stand in a row follows from the room, the smallest and the largest card and the
// number of cards, never from fixed widths of the window. First as few holes as can be, then the fewest rows. All cards are of one size.

export interface CardSizes {
  /** The narrowest a card may get, in px: its words beside its buttons. */
  least: number;
  /** The widest, in px: wider than this it would be mostly empty. */
  most: number;
  /** Between two cards, in px, as drawn (useRoom reads it: it is a step of the theme). */
  gap?: number | undefined;
}

/** What some number of columns would leave: free places, and rows. */
export interface Left { holes: number; rows: number }

/** The columns between the largest and the smallest card that leave the fewest holes, then the fewest rows. */
export function bestColumns(room: number, { least, most, gap = 12 }: CardSizes, left: (columns: number) => Left): number {
  const to = Math.max(1, Math.floor((room + gap) / (least + gap))), from = Math.min(to, Math.max(1, Math.ceil((room + gap) / (most + gap))));
  let best = from, was = left(from);
  for (let n = from + 1; n <= to; n++) {
    const now = left(n);
    if (now.holes < was.holes || (now.holes === was.holes && now.rows < was.rows)) { best = n; was = now; }
  }
  return best;
}

/** The columns for `count` cards of one list. */
export const columnsFor = (room: number, count: number, sizes: CardSizes): number =>
  bestColumns(room, sizes, (n) => ({ holes: Math.ceil(count / n) * n - count, rows: Math.ceil(count / n) }));

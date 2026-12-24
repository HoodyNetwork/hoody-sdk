// Which band of the woven picture behind the page (kit/assets/lining) lies under a point. The picture is a 384 px tile,
// drawn from the middle of the content area outwards; its bands run along x + y: a narrow one with the word Hoody, 128
// wide, then a wide one with the marks, 256 wide.

const TILE = 384;
const HALF_WORD = 64;

export interface Band {
  /** One number per band, growing with x + y: even for a word band, odd for a mark band. */
  id: number;
  kind: 'word' | 'marks';
  /** Its two edges, in x + y from the area's top left corner. */
  from: number;
  to: number;
}

/** The band under a point of the content area: `x` and `y` from the top left corner of what scrolls, `width` the area's
 *  own (without its scroll bar). */
export function bandAt(x: number, y: number, width: number): Band {
  const start = (width - TILE) / 2;
  const along = x + y - start;
  const tile = Math.floor((along + HALF_WORD) / TILE);
  const middle = start + tile * TILE;
  const word = along + HALF_WORD - tile * TILE < 2 * HALF_WORD;
  return word
    ? { id: tile * 2, kind: 'word', from: middle - HALF_WORD, to: middle + HALF_WORD }
    : { id: tile * 2 + 1, kind: 'marks', from: middle + HALF_WORD, to: middle + TILE - HALF_WORD };
}

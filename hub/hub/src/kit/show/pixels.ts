// pixels.ts: the picture of a screen as plain pixels, and what a person may do to it before it goes: keep only a part, black out a
// part. Pure: no canvas, no DOM. A black box is written into the pixels themselves (applyEdits answers a new picture that no
// longer holds what was under it); nothing is laid over a picture. The picture that is added is made from this answer alone.

/** RGBA, 8 bits each, row by row (the layout of a canvas ImageData). */
export interface Pixels { readonly width: number; readonly height: number; readonly data: Uint8ClampedArray }
/** A box in a picture's own pixels. */
export interface Box { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Edit = { readonly do: 'cut' | 'black'; readonly box: Box };

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** The box on whole pixels, grown outwards (half a covered pixel is a covered pixel) and kept inside the picture. Null: nothing of
 *  it is in the picture. */
export function wholeBox(b: Box, width: number, height: number): Box | null {
  const x0 = clamp(Math.floor(Math.min(b.x, b.x + b.w)), 0, width), x1 = clamp(Math.ceil(Math.max(b.x, b.x + b.w)), 0, width);
  const y0 = clamp(Math.floor(Math.min(b.y, b.y + b.h)), 0, height), y1 = clamp(Math.ceil(Math.max(b.y, b.y + b.h)), 0, height);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** The part of the picture inside the box, as a picture of its own, however small: the rest is never kept in silence. What is
 *  only a slip of the hand is the editor's to say (PictureEditor.tsx). */
export function cutOut(p: Pixels, box: Box): Pixels {
  const b = wholeBox(box, p.width, p.height);
  if (!b) return p;
  const data = new Uint8ClampedArray(b.w * b.h * 4);
  for (let y = 0; y < b.h; y++) {
    const from = ((b.y + y) * p.width + b.x) * 4;
    data.set(p.data.subarray(from, from + b.w * 4), y * b.w * 4);
  }
  return { width: b.w, height: b.h, data };
}

/** The picture with the box painted black: every pixel the box touches is solid black, in a copy. */
export function blackOut(p: Pixels, box: Box): Pixels {
  const b = wholeBox(box, p.width, p.height);
  if (!b) return p;
  const data = p.data.slice();
  for (let y = b.y; y < b.y + b.h; y++) {
    const from = (y * p.width + b.x) * 4;
    data.fill(0, from, from + b.w * 4);
    for (let i = from + 3; i < from + b.w * 4; i += 4) data[i] = 255;
  }
  return { width: p.width, height: p.height, data };
}

/** The edits in the order they were made; each box is in the picture as it was when it was drawn. */
export function applyEdits(p: Pixels, edits: readonly Edit[]): Pixels {
  return edits.reduce((at, e) => (e.do === 'cut' ? cutOut(at, e.box) : blackOut(at, e.box)), p);
}

// How large a drawn object stands before a page's title (PageArt.tsx, and scripts/page-art.ts, which makes the files). Every object covers
// the same area, so a flat plane looks as large as a tall shield; one side is never longer than ART_LONGEST times the size.
// The size itself is PageHeader.module.css's (--art): 50 px on a page, 30 px on a phone, so nothing is over 72 and 44 px.

/** The size on a page, in px: --art of PageHeader.module.css where it is largest. */
export const ART_LARGE = 50;
/** The longest side, in sizes. */
export const ART_LONGEST = 1.44;

/** The box of an object, in sizes, from its shape (width through height). */
export function artBox(shape: number): { w: number; h: number } {
  const w = Math.sqrt(shape);
  const fit = Math.min(1, ART_LONGEST / Math.max(w, 1 / w));
  return { w: w * fit, h: fit / w };
}

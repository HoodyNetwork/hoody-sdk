// fit.ts: a picture made small enough for a message without making its text unreadable. The drawing is the caller's (`Paint`), so
// the rule is the same in a test and in the browser.
//
// The order is what keeps text readable: the size in pixels is the last thing that is given up.
//   1. PNG at its full size: every letter as it was. A page of text is small as PNG.
//   2. JPEG at its full size, 92 then 82 of 100: for a screen that shows photos or a film, where PNG is many MB.
//   3. Only then smaller in pixels, in small steps, never under half: letters of 13 pixels can still be read at 60 of 100, and only
//      just at 50.
// PNG and JPEG only: a Bot takes no WebP picture (pages/bots/files.read.ts).
import type { Pixels } from './pixels';

/** The most one picture may weigh. A message takes 7.5 MiB with its pictures written as text (a third more) and at most four
 *  pictures (ask/attach.ts BODY_BYTES, IMG_MAX): four of this size and a long text fit together, and no host has to make one smaller. */
export const PICTURE_BYTES = 1_380_000;

/** Every try, in order: the share of its size and the JPEG quality (none: PNG). */
const TRIES: readonly { readonly share: number; readonly quality?: number }[] = [
  { share: 1 }, { share: 1, quality: 0.92 }, { share: 1, quality: 0.82 },
  { share: 0.85, quality: 0.82 }, { share: 0.72, quality: 0.82 }, { share: 0.6, quality: 0.82 }, { share: 0.5, quality: 0.82 },
];

export interface Paint {
  /** The picture as a file's bytes; `quality`: as JPEG, else as PNG. */
  encode(p: Pixels, quality?: number): Promise<Blob>;
  /** The picture drawn at another size. */
  scale(p: Pixels, width: number, height: number): Pixels;
}

/** The picture as a file of at most `max` bytes, or null when even the smallest is too large. */
export async function fit(p: Pixels, paint: Paint, max: number = PICTURE_BYTES): Promise<Blob | null> {
  for (const { share, quality } of TRIES) {
    // Always from the picture itself, never from a smaller copy of it: each drawing blurs a little.
    const now = share === 1 ? p : paint.scale(p, Math.max(1, Math.round(p.width * share)), Math.max(1, Math.round(p.height * share)));
    const blob = await paint.encode(now, quality);
    if (blob.size <= max) return blob;
  }
  return null;
}

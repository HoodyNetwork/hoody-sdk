// ShellPicture: the drawing of a state that the shell itself draws in a page's place (no computer, no such page, no connection).
// It is in the start, the drawings are not: they come in a file of their own (ShellArt), because most visits never show
// such a state.
import { lazy, Suspense, type ComponentType } from 'react';
import type { ShellPictureKind, ShellPictureProps } from './ShellArt';

export type { ShellPictureKind, ShellPictureProps } from './ShellArt';

/** Each drawing's size on the page, kept free while its file loads, so the words do not move when it comes. */
const SIZES: Record<ShellPictureKind, readonly [width: number, height: number]> = {
  none: [74, 76],
  off: [110, 116],
  starting: [90, 94],
  lost: [48, 64],
  offline: [140, 52],
  repair: [126, 60],
  feed: [142, 78],
};

/** A file that does not come leaves the place empty: the words say the same. */
const ShellArt = lazy<ComponentType<ShellPictureProps>>(() => import('./ShellArt').then((m) => ({ default: m.ShellArt }), () => ({ default: () => null })));

/** Draw the picture of a state of the shell. */
export function ShellPicture({ kind }: ShellPictureProps) {
  const [width, height] = SIZES[kind];
  return (
    <Suspense fallback={<svg width={width} height={height} display="block" aria-hidden="true" />}>
      <ShellArt kind={kind} />
    </Suspense>
  );
}

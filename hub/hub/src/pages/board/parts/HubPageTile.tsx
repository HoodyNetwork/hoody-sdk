// A Hub page's body in a tile: the page itself (kit PageTiles, drawn by the app), or a card that says why it is not there.
//
// Contract, in plain words:
//   - The page moves inside its tile; where it stands is told to the Board (onMoved), which keeps it with the tile.
//   - `held` answers whether the page holds words that would be lost, for the Board's question before the tile goes.
//   - A Board never stands here (hubPage.pure.ts refuses its address, and a Board drawn in a box says so itself).
import { usePageTiles, tilePageAt } from '@kit';
import { forwardRef, useImperativeHandle, useRef, type ReactNode } from 'react';
import type { FrameHandle } from './Frame';
import b from './board.module.css';
import s from './HubPageTile.module.css';
import { useTurn } from './turns';

/** What the Board asks a page's tile: whether it holds words that would be lost, and its step back (null: none). */
export interface PageHold {
  current: (() => boolean) | null;
  back: { current: (() => (() => void) | null) | null };
}

export interface HubPageTileProps {
  path: string;
  name: string;
  onMoved: (path: string) => void;
  held?: PageHold | undefined;
  /** A link in it opened another page in the Hub. */
  onLeft?: ((path: string) => void) | undefined;
  /** The active tile's page starts before the others (turns.ts). */
  active: boolean;
  /** The tile is out of sight: its page rests. */
  hidden: boolean;
  /** In place of a page this Hub does not have. */
  fallback: ReactNode;
}

export const HubPageTile = forwardRef<FrameHandle, HubPageTileProps>(function HubPageTile({ path, name, onMoved, onLeft, held, active, hidden, fallback }, ref) {
  const root = useRef<HTMLDivElement>(null);
  const tiles = usePageTiles();
  useImperativeHandle(ref, () => ({
    // Focus already inside stays where the person put it.
    focus: () => {
      const r = root.current;
      if (r && !r.contains(document.activeElement)) r.focus({ preventScroll: true });
    },
    element: () => root.current,
  }), []);
  const turn = useTurn(active, hidden);
  const begun = useRef(false);
  if (turn) begun.current = true;
  if (!tiles || !tilePageAt(tiles.pages, path)) return <>{fallback}</>;
  const { View } = tiles;
  return (
    <div ref={root} className={s.root} role="region" aria-label={name} tabIndex={-1}>
      {begun.current
        ? <View path={path} onMoved={onMoved} hidden={hidden || !turn} {...(held ? { held, back: held.back } : {})} {...(onLeft ? { onLeft } : {})} />
        : <div className={b.skeleton} aria-hidden="true"><i /><i /><i /></div>}
    </div>
  );
});

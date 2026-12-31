// A dashboard that is Home: one host for all of its tiles stands beside Home's screen and hands each tile block what it draws
// (links.ts homeTilesHands). The screen itself is Home's own, the same with tiles and without. Loaded only when a theme places
// tiles on Home, so the usual Home carries none of it.
import { homeCards, placedTiles, useDashboard, useDashboards } from '@core';
import { HomeTileBoard, HomeTilePlace, useSearchParam, useThemeLayout, type OwnEntry, type TileDoc } from '@kit';
import { useLayoutEffect, useMemo, useSyncExternalStore, type ReactNode } from 'react';
import { TileQuestions, useTileHost } from './host';
import s from './HomeTiles.module.css';
import type { HomeTilesHands } from './links';

/** What a place among Home's cards needs: how a tile is drawn, the one line with the first tile it is about, and what the
 *  theme places on Home, so that tiles which share a row know each other. */
export interface OnHome {
  draw: (id: string) => ReactNode;
  line: { at: string | undefined; node: ReactNode };
  items: ReturnType<typeof homeCards>;
  tiles: readonly TileDoc[];
  columns: number | undefined;
}
const NO_TILES: readonly TileDoc[] = [];
const NO_OWN: readonly OwnEntry[] = [];
const NOTHING = {};

/** The host. It draws the questions before a choice, a stop or a restart, and nothing else. */
export function HomeTiles({ hands }: { hands: HomeTilesHands }) {
  const { tiles: all = NO_TILES, own = NO_OWN, pages, preview, connections } = useThemeLayout();
  const { list, failed, connect, again } = useDashboards();
  const cards = useMemo(() => homeCards(pages?.home), [pages]);
  // Only the tiles that stand on Home, in their order there: the first that waits for a choice asks for it.
  const { tiles, columns } = useMemo(() => {
    const placed = placedTiles(pages?.home, all);
    return { columns: placed.columns, tiles: placed.tiles.length > 0 ? placed.tiles.map((x) => x.tile) : all };
  }, [pages, all]);
  // A preview is not kept yet: it draws what the Hub knows and what its maker put behind the design's own data, and nothing
  // on it can be pressed or connected.
  const row = preview ? undefined : list?.find((d) => d.place === 'home' && d.active);
  const kept = useDashboard(row?.id);
  // Not read yet is not "nothing chosen": the tiles wait for it, and say so when it does not come.
  const behind = preview || kept ? 'read' : list === null ? (failed ? 'failed' : 'loading') : row && !row.trouble ? 'loading' : 'failed';
  const windowRoute = useSearchParam('win');
  const host = useTileHost({
    windowRoute,
    tiles, own, behind, again,
    connections: (preview ? connections : kept?.connections) ?? NOTHING,
    everConnected: kept?.everConnected,
    connect: preview ? undefined : (entry, to) => (kept ? connect(kept.id, entry, to) : Promise.resolve(false)),
  });
  // What the tiles show and do changes with every draw of the host, so each draw is handed on, before anything is painted.
  useLayoutEffect(() => {
    hands.put({
      draw: (id) => {
        const tile = host.folded.has(id) ? undefined : tiles.find((x) => x.id === id);
        return tile ? host.draw(tile) : null;
      },
      line: { at: host.lineAt, node: host.line },
      // A tile that is not drawn shares no row.
      items: host.folded.size > 0 ? cards.filter((c) => ![...host.folded].some((id) => c.block === `home.${id}`)) : cards,
      tiles: all,
      columns,
    });
  });
  useLayoutEffect(() => () => hands.put(null), [hands]);
  return <TileQuestions questions={host.questions} />;
}

/** One tile among Home's cards; the one line stands before the first of the tiles it is about, or in its place. */
export function HomeTile({ id, hands }: { id: string; hands: HomeTilesHands }) {
  const host = useSyncExternalStore(hands.subscribe, hands.read, hands.read);
  return host && (
    <HomeTileBoard items={host.items} tiles={host.tiles} columns={host.columns}>
      <div className={s.here}><HomeTilePlace id={id} draw={host.draw} line={host.line} /></div>
    </HomeTileBoard>
  );
}

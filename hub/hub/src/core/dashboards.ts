// dashboards.ts: the person's kept dashboards as the pages draw them. Where they are stored is the store's matter
// (core/hubThemes.ts); it hands them here once read and resolved (provideDashboards), so a page never sees a stored
// document, and a preview or a test hands in its own the same way.
import { useEffect, useSyncExternalStore } from 'react';
import { CARD_FOOTPRINTS, type CardFootprint } from '../kit/layouts/footprint';
import type { OwnEntry, Tile } from '../kit/theme/v3/tiles';
import type { Json } from '../kit/theme/v3/walk';
import type { OwnConnection, OwnConnections } from './ownData';
import { isPlainRecord } from './shape';

/** `beside`: a page of its own in the menu. `screen`: the same page without the Hub's menu. `home`: it is Home. */
export type DashboardPlace = 'beside' | 'screen' | 'home';
export interface PlacedTile { readonly tile: Tile; readonly size: CardFootprint }
export interface Dashboard {
  readonly id: string;
  readonly name: string;
  /** The document's `reason`, a line under the name on its own page. */
  readonly reason?: string;
  readonly place: DashboardPlace;
  /** The one that is Home now (`home` only; several can be kept). */
  readonly active?: boolean;
  readonly tiles: readonly PlacedTile[];
  readonly columns?: 1 | 2 | 3 | 4;
  /** The document's `look`: drawn on its own page only. Absent or "account": the person's Style. */
  readonly look?: Json;
  /** Its Home's own density (placedTiles), else the document's `layout.density`; "compact" closes up the tables' rows. */
  readonly density?: string;
  readonly own: readonly OwnEntry[];
  readonly connections: OwnConnections;
  /** The entries something was connected to at any time, also when it was removed again: none of them shows its example
   *  any more (dashboardSources.ts exampleOf). */
  readonly everConnected?: readonly string[];
}
/** Why a kept dashboard cannot be drawn: its document is gone, cannot be read, or was made by a newer Hub. `unloaded`: the
 *  read did not get through; again() reads it once more. */
export type DashboardTrouble = 'missing' | 'unreadable' | 'newer' | 'unloaded';
/** One dashboard of the list, as the list alone knows it: its document is read only when it is opened. */
export interface DashboardRow extends Pick<Dashboard, 'id' | 'name' | 'place' | 'active'> { readonly trouble?: DashboardTrouble }
export interface DashboardRead {
  /** null: not read yet. */
  readonly list: readonly DashboardRow[] | null;
  /** The list could not be read; `list` holds the last known one or none. */
  readonly failed: boolean;
  /** The documents read so far, by id. */
  readonly open: Readonly<Record<string, Dashboard>>;
}
export interface DashboardStore {
  /** The same object until something changes. */
  read: () => DashboardRead;
  /** Called while something draws from the store, and only then: the first listener is the time to read the list. */
  subscribe: (l: () => void) => () => void;
  /** Reads one dashboard's document. Asked again for the same id it does no harm. */
  open: (id: string) => void;
  /** Keeps what the person chose behind one entry; false when it could not be stored. */
  connect: (dashboard: string, own: string, to: OwnConnection) => Promise<boolean>;
  again: () => void;
}

const NONE: DashboardRead = { list: null, failed: false, open: {} };
let store: DashboardStore | null = null;
let off: (() => void) | null = null;
const listeners = new Set<() => void>();
const tell = (): void => { for (const l of [...listeners]) l(); };
/** Listens to the store while a component listens here. */
function follow(): void {
  if (store && listeners.size > 0) off ??= store.subscribe(tell);
  else { off?.(); off = null; }
}
/** The one store behind the dashboards. Returns the way to take it back. */
export function provideDashboards(next: DashboardStore): () => void {
  const put = (to: DashboardStore | null): void => { off?.(); off = null; store = to; follow(); tell(); };
  put(next);
  return () => { if (store === next) put(null); };
}
const subscribe = (l: () => void): (() => void) => {
  listeners.add(l);
  follow();
  return () => { listeners.delete(l); follow(); };
};

export interface Dashboards extends Omit<DashboardRead, 'open'> {
  readonly connect: DashboardStore['connect'];
  readonly again: () => void;
}
const connect: DashboardStore['connect'] = (d, own, to) => (store ? store.connect(d, own, to) : Promise.resolve(false));
const again = (): void => store?.again();
const useRead = (): DashboardRead => useSyncExternalStore(subscribe, () => store?.read() ?? NONE, () => NONE);
/** The list. No dashboard's document is read for it. */
export function useDashboards(): Dashboards {
  const { list, failed } = useRead();
  return { list, failed, connect, again };
}
/** One dashboard, its document read because this draws it; undefined while it is not here (not read yet, or its row says why). */
export function useDashboard(id: string | undefined): Dashboard | undefined {
  const { list, open } = useRead();
  const here = id === undefined ? undefined : open[id];
  const wanted = id !== undefined && !here && !!list?.some((d) => d.id === id && !d.trouble);
  useEffect(() => { if (wanted) store?.open(id); }, [wanted, id]);
  return here;
}

const footprint = (v: unknown): CardFootprint => CARD_FOOTPRINTS.find((x) => x === v) ?? 's';
const at = (v: unknown, key: string): unknown => (isPlainRecord(v) ? v[key] : undefined);
const mainOf = (home: unknown): unknown => at(at(at(home, 'views'), 'main'), 'dashboard');
/** What a resolved document places among Home's cards, in its order: the Hub's own cards and the theme's tiles. */
export function homeCards(home: unknown): { block: string; size: string }[] {
  const cards = at(at(mainOf(home), 'slots'), 'cards');
  return (Array.isArray(cards) ? cards : []).map((c: unknown) => ({ block: String(at(c, 'block')), size: String(at(c, 'size')) }));
}
/** The tiles a resolved document places among Home's cards, in its order. The Hub's own cards are left out: a dashboard
 *  beside Home draws tiles only. A tile that is placed nowhere is not drawn. */
export function placedTiles(home: unknown, tiles: readonly Tile[]): Pick<Dashboard, 'tiles' | 'columns' | 'density'> {
  const dash = mainOf(home);
  const columns = ([1, 2, 3, 4] as const).find((n) => n === at(dash, 'columns'));
  const placed = homeCards(home).flatMap(({ block, size }): PlacedTile[] => {
    const tile = tiles.find((x) => block === `home.${x.id}`);
    return tile ? [{ tile, size: footprint(size) }] : [];
  });
  // Its own density; without one ("default") the document's layout.density holds.
  const density = at(dash, 'density');
  return { tiles: placed, ...(columns ? { columns } : {}), ...(typeof density === 'string' && density !== 'default' ? { density } : {}) };
}

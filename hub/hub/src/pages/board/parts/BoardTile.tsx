// A tile on the Board, drawn again only when something it shows has changed.
//
// Contract, in plain words:
//   - The Board draws itself for many things that change no tile: another tile is pressed, moved or loads, a menu opens, the
//     list of computers is read again. This wrapper compares what the tile shows and leaves it alone when that is the same.
//   - What a tile can do is never compared: every function goes through `acts`, which the Board refreshes each time it draws,
//     so a press always runs the newest one, also on a tile drawn long ago.
//   - The tile's menu is built when it opens. While it is open the tile is drawn with the Board (`fresh`), so its rows are
//     never old.
import { memo, useMemo, type CSSProperties, type ReactNode, type RefObject } from 'react';
import type { Tile as TileKind } from '../model/boards';
import type { Box } from '../model/geom';
import type { PageHold } from './HubPageTile';
import { Tile, type TileProps } from './Tile';
import type { TileInfo } from './tileInfo';

type Act<K extends keyof TileProps> = NonNullable<TileProps[K]>;

/** What the Board does for a tile, by its slot. Read at the press, never at the draw. */
export interface TileActs {
  menu(info: TileInfo): TileProps['menu'];
  card(info: TileInfo): ReactNode;
  leave(slot: string): void;
  frame(slot: string): (f: Parameters<Extract<TileProps['frameRef'], (...a: never[]) => unknown>>[0]) => void;
  menuOpen(slot: string, open: boolean): void;
  activate(slot: string): void;
  headDown(slot: string, e: Parameters<Act<'onHeadPointerDown'>>[0]): void;
  bodyDown(slot: string, e: Parameters<Act<'onBodyPointerDown'>>[0]): void;
  max(slot: string): void;
  reload(slot: string): void;
  frameState(slot: string, s: Parameters<TileProps['onFrameState']>[0]): void;
  register(slot: string, ...a: Parameters<TileProps['onRegister']>): void;
  back(): void;
  retry(): void;
  openComputers(info: TileInfo): void;
  openBilling(): void;
  options(slot: string): void;
  session(slot: string): void;
  launched(tile: TileKind | null, ...a: Parameters<Act<'onLaunchPlaced'>>): void;
  modelOpen(slot: string, open: boolean): void;
  opened(tile: TileKind | null, ...a: Parameters<Act<'onOpenedConv'>>): boolean;
  retiredStart(info: TileInfo): void;
  close(slot: string): void;
  pageMoved(tile: TileKind | null, path: string): void;
  /** A link in a Hub page tile opened another page in the Hub. */
  pageLeft(slot: string, path: string): void;
  /** Where a Hub page tile answers whether it holds unsaved words, and gives its step back. */
  pageHeld(slot: string): PageHold;
}

export interface BoardTileProps extends Pick<TileProps, 'info' | 'domId' | 'active' | 'maximised' | 'hidden' | 'narrow' | 'inside' | 'reloadKey' | 'frameState' | 'keys' | 'menuOpen' | 'heldFrom' | 'power'> {
  placeKnown: boolean;
  realmKnown: boolean;
  /** The tile's place; null: it has none yet, or no longer. */
  box: Box | null;
  pressed: 'hold' | 'press' | null;
  changed: number;
  acts: RefObject<TileActs>;
  /** Which of the tile's buttons have something to do here. */
  can: { readonly max: boolean; readonly computers: boolean; readonly billing: boolean; readonly session: boolean; readonly retired: boolean };
  /** A new conversation's choice of a model: open or not; null for every other tile. */
  modelOpen: boolean | null;
  /** A new object at every draw while the menu is open, else null. */
  fresh: object | null;
}

function Drawn({ info, box, pressed, acts, can, modelOpen, fresh: _fresh, ...rest }: BoardTileProps) {
  const { slot } = info;
  const own = useMemo(() => {
    const now = () => acts.current as TileActs;
    return {
      frameRef: (f: Parameters<ReturnType<TileActs['frame']>>[0]) => now().frame(slot)(f),
      onLeave: () => now().leave(slot),
      onMenuOpen: (o: boolean) => now().menuOpen(slot, o),
      onActivate: () => now().activate(slot),
      onHeadPointerDown: (e: Parameters<TileActs['headDown']>[1]) => now().headDown(slot, e),
      onBodyPointerDown: (e: Parameters<TileActs['bodyDown']>[1]) => now().bodyDown(slot, e),
      onReload: () => now().reload(slot),
      onFrameState: (s: Parameters<TileActs['frameState']>[1]) => now().frameState(slot, s),
      onRegister: (...a: Parameters<TileProps['onRegister']>) => now().register(slot, ...a),
      onBack: () => now().back(),
      onRetry: () => now().retry(),
      onOptions: () => now().options(slot),
      onRemove: () => now().close(slot),
    };
  }, [acts, slot]);
  const now = () => acts.current as TileActs;
  const style:CSSProperties = box ? { left: box.left, top: box.top, width: box.width, height: box.height } : { visibility: 'hidden' };
  return (
    <Tile
      {...rest}
      {...own}
      info={info}
      style={style}
      {...(pressed ? { pressed } : {})}
      menu={now().menu(info)}
      onMax={can.max ? () => now().max(slot) : undefined}
      onOpenComputers={can.computers ? () => now().openComputers(info) : null}
      onOpenBilling={can.billing ? () => now().openBilling() : null}
      onSession={can.session ? () => now().session(slot) : undefined}
      onLaunchPlaced={(place) => now().launched(info.tile, place)}
      modelWindow={modelOpen === null ? undefined : [modelOpen, (open) => now().modelOpen(slot, open)]}
      onOpenedConv={(ref, name) => now().opened(info.tile, ref, name)}
      onRetiredStart={can.retired ? () => now().retiredStart(info) : null}
      cardActions={now().card(info)}
      {...(info.hub !== undefined ? { onPageMoved: (path: string) => now().pageMoved(info.tile, path), onPageLeft: (path: string) => now().pageLeft(slot, path), pageHeld: now().pageHeld(slot) } : {})}
    />
  );
}

const flat = (a: object | null, b: object | null): boolean => {
  if (a === b) return true;
  if (!a || !b) return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.is(x[k], y[k]));
};

/** The same to look at: every value as it was, the place and the buttons by their contents. */
export const sameTileDrawn = (a: BoardTileProps, b: BoardTileProps): boolean => {
  const { box: boxA, can: canA, ...restA } = a, { box: boxB, can: canB, ...restB } = b;
  return flat(boxA, boxB) && flat(canA, canB) && flat(restA, restB);
};

export const BoardTile = memo((p: BoardTileProps) => <Drawn {...p} />, sameTileDrawn);

/** The tiles' facts, each the object it was before when nothing in it changed: making another tile active builds the whole
 *  list anew. `before` is the last list by slot, and is brought up to date. */
export function steadyInfos(before: Map<string, TileInfo>, next: readonly TileInfo[]): TileInfo[] {
  const out = next.map((i) => {
    const old = before.get(i.slot);
    return old && sameInfo(old, i) ? old : i;
  });
  before.clear();
  for (const i of out) before.set(i.slot, i);
  return out;
}

function sameInfo(a: TileInfo, b: TileInfo): boolean {
  const x = a as unknown as Record<string, unknown>, y = b as unknown as Record<string, unknown>;
  const keys = Object.keys(x);
  if (keys.length !== Object.keys(y).length) return false;
  return keys.every((k) => Object.is(x[k], y[k]) || (!!x[k] && !!y[k] && typeof x[k] === 'object' && typeof y[k] === 'object' && JSON.stringify(x[k]) === JSON.stringify(y[k])));
}

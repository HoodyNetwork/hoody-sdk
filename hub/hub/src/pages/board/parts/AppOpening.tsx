// A tile whose app is still opening: pressed on the Apps page, or in the line of an empty Board. It stands on the Board from the press
// on, named as the app; the launcher in it (pages/apps, AppLauncher `only`) opens the app once and says how far it is. As soon as
// the app has a place, the tile becomes that program. It is no part of the saved Board: a reload finds the slot empty and starts nothing.
import { Skeleton, lazyPanel } from '@kit';
import { loadLauncher, type Placement } from '../../apps/links';
import type { BoardComputer } from '../computers';
import type { Tile } from '../model/boards';
import { boardTarget } from '../termSessions';
import { tileOfPlace } from './AppsLine';

const AppLauncher = lazyPanel(() => loadLauncher(), 'AppLauncher', { fallback: <Skeleton rows={3} /> });

/** One app on its way, in a slot of one Board. */
export interface OpeningApp {
  readonly n: number;
  readonly board: string;
  readonly slot: string;
  readonly computer: BoardComputer;
  /** What was asked for: its key on the shelf, or `run:<key>` for one opened app. */
  readonly app: string;
  /** `run:<key>` once it is listed as a launch: drawn anew (another Board was shown meanwhile), the tile follows that one. */
  readonly listed?: string;
  readonly name: string;
  readonly since: number;
  readonly opens: boolean;
}

export function AppOpening({ of, onTile, onListed, onName, onAll, onEnd }: {
  of: OpeningApp;
  onTile: (tile: Tile) => void;
  onListed: (key: string) => void;
  onName: (name: string) => void;
  onAll: () => void;
  onEnd: () => void;
}) {
  return (
    <AppLauncher
      target={boardTarget(of.computer)}
      onPlaced={(p: Placement, _key: string, name?: string) => onTile(tileOfPlace(of.computer, p, name || of.name))}
      only={{ app: of.listed ?? of.app, name: of.name, computer: of.computer.name, since: of.since, opens: of.opens || of.listed !== undefined, onListed: (key) => onListed(`run:${key}`), onName, onAll, onEnd }}
    />
  );
}

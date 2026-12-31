// ShellArt: the drawings behind ShellPicture. ShellPicture loads this module on its own when such a state shows, so the start
// holds no drawing.
import { artCable } from './art/cable';
import { artComputerOff } from './art/computerOff';
import { artComputerStarting } from './art/computerStarting';
import { artFeed } from './art/feed';
import { artLostPage } from './art/lostPage';
import { artRepair } from './art/repair';
import { EmptyPicture } from '../states/EmptyPicture';
import { Drawing } from './Drawing';
import type { Art } from './shapes';

/** The page's computer: `none` here, `off`, or `starting`. `lost`: no such page. `offline`: no answer from the computer.
 *  `repair`: Hoody is under maintenance. `feed`: the computer is too old for the Feed (RestartFrame `picture`). */
export type ShellPictureKind = 'none' | 'off' | 'starting' | 'lost' | 'offline' | 'repair' | 'feed';

const PICTURES: Record<Exclude<ShellPictureKind, 'none'>, Art> = {
  lost: artLostPage,
  off: artComputerOff,
  starting: artComputerStarting,
  offline: artCable,
  repair: artRepair,
  feed: artFeed,
};

export interface ShellPictureProps {
  kind: ShellPictureKind;
}

/** Draw the picture of a state of the shell. */
export function ShellArt({ kind }: ShellPictureProps) {
  if (kind === 'none') return <EmptyPicture icon="computer" size="md" />;
  return <Drawing art={PICTURES[kind]} grain={kind === 'lost' ? 3 : 2} />;
}

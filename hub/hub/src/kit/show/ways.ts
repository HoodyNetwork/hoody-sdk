// ways.ts: the ways a person can show the AI something from this device, in the order of the add menu. One row is one way: its
// name, its words and what the browser must be able to do for it. The menu reads this list and nothing else.
//
// To add one ("choose a folder", "my clipboard"):
//   1. a row here, with its words in Show.strings.en.json and the eleven translations beside it;
//   2. its first step in Show.tsx `begin` (a file chooser) or in showing.ts (a step of its own). It ends in the composer's own add
//      path (chips the person sees and can take off): that is the only way out, and it sends nothing.
import type { IconName } from '../icons';
import type { Ability } from './screen';

export type WayId = 'picture' | 'photo' | 'choose';
export interface Way {
  readonly id: WayId;
  readonly icon: IconName;
  readonly label: `way.${WayId}`;
  readonly desc?: 'way.picture.desc';
  /** What the browser must be able to do. `picture` stands also where it cannot: it then tells how to paste a screenshot. */
  readonly needs: readonly Ability[];
}

export const WAYS: readonly Way[] = [
  { id: 'picture', icon: 'display', label: 'way.picture', desc: 'way.picture.desc', needs: ['screen', 'paste'] },
  { id: 'photo', icon: 'camera', label: 'way.photo', needs: ['camera'] },
  { id: 'choose', icon: 'file-image', label: 'way.choose', needs: ['camera'] },
];

/** The ways this browser offers. */
export const waysFor = (ability: Ability): readonly Way[] => WAYS.filter((w) => w.needs.includes(ability));

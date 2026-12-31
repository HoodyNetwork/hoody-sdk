// MachineArt in the terminal: nothing. The picture only repeats the plan's name beside it.
import type * as Web from './MachineArt';
export type { ArtKind } from './MachineArt';

/** The web module's rule, the same here. */
export const planArt: typeof Web.planArt = (title) => (/plus/i.test(title) ? 'plus' : 'pro');

/** Terminal MachineArt — draws nothing: the words beside the picture say the same. */
export const MachineArt: typeof Web.MachineArt = () => <></>;

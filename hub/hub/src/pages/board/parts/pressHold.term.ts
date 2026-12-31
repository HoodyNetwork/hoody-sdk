// The terminal Hub has no pointer: a key opens one thing, and nothing drawn after it gets a second press. So nothing is held back.
import type * as Web from './pressHold';

export const holdPresses: typeof Web.holdPresses = () => undefined;

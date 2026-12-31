// The terminal's Support names nothing it knows: its other pages say it where it stands.
import type { Known as Web } from './Known';

export type { KnownThing } from './Known';
export const KNOWN_MAX = 3;
export const hasLooked = (): boolean => true;
export const Known = (_: Parameters<typeof Web>[0]): null => null;

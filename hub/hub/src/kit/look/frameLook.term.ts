// Terminal sibling of frameLook.ts: a terminal has no drawn tokens to read and frames no program, so there is no look to hand on.
import type { FrameLook } from './frameLook';

export type { FrameLook } from './frameLook';
export const frameLook = (_token: (name: string) => string, _scheme: 'light' | 'dark'): FrameLook | null => null;
export const frameLookWord = (_look: FrameLook): string => '';
export const readFrameLook = (): FrameLook | null => null;
export const useFrameLook = (): FrameLook | null => null;
export const withFrameLook = (address: string, _look: FrameLook | null, _scheme: 'light' | 'dark'): string => address;

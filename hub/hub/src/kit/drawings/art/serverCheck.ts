// A short check, then the server: the Hoody box with the shield before it.
import type { Art } from '../shapes';
import { artServer } from './server';
import { artShield } from './shield';

export const artServerCheck: Art = {
  size: [92, 45],
  parts: [
    { at: [0, 0], of: artServer.parts },
    { at: [66, 16], of: artShield.parts },
  ],
};

// A server is on its way to you: the Hoody box, and the Bot that waits beside it.
import { BOT, type Art } from '../shapes';
import { artServer } from './server';

export const artServerWait: Art = {
  size: [126, 45],
  parts: [
    { at: [0, 0], of: artServer.parts },
    { at: [80, 6], of: BOT },
  ],
};

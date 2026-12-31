// What one sees of each picture of Home (files.ts), measured on its file (kit/cutout Seen).
import type { Seen } from '@kit/cutout/Cutout';

export const SEEN = {
  ask: [473, 225, -3.6, -.2],
  board: [293, 229, .1, 0],
  computer: [289, 229, -8.6, -1],
  newbot: [274, 225, -9.2, .2],
  schedule: [295, 226, 5, .1],
  script: [247, 225, .6, .1],
  server: [294, 198, 0, .1],
} as const satisfies Readonly<Record<string, Seen>>;

// The ready colors of the look Objects beside its default, the look's first ones, Teal, in front. Each is a position of the
// sliders (kit/theme/tune.ts), so each one reads as every position does; its name is a word of tune.strings.en.json.
import { TEAL, type Tune } from '../theme/tune';

/** The sliders in their order; by day each has Teal's brightness. */
const at = (ground: number, tint: number, main: number, strength: number, contrast: number, night: number): Tune => ({ ground, tint, main, strength, contrast, night, day: TEAL.day });

export const READY_TUNES = [
  { id: 'teal', tune: TEAL },
  { id: 'cobalt', tune: at(254, 89, 258, 92, 87, 10) },
  { id: 'linen', tune: at(71, 83, 204, 100, 54, 90) },
  { id: 'graphite', tune: at(0, 0, 0, 0, 95, 0) },
  { id: 'sage', tune: at(146, 65, 154, 96, 32, 69) },
  { id: 'plum', tune: at(322, 74, 327, 60, 69, 71) },
  { id: 'sea-glass', tune: at(194, 95, 206, 94, 73, 36) },
  { id: 'iris', tune: at(283, 74, 285, 92, 43, 29) },
  { id: 'steel', tune: at(246, 55, 243, 60, 28, 100) },
  { id: 'pine', tune: at(163, 96, 70, 95, 98, 14) },
  { id: 'parchment', tune: at(69, 93, 281, 92, 93, 69) },
  { id: 'wine', tune: at(350, 18, 338, 96, 89, 11) },
  { id: 'olive', tune: at(111, 97, 119, 98, 84, 53) },
  { id: 'chalk', tune: at(90, 7, 264, 100, 7, 44) },
  { id: 'slate', tune: at(237, 30, 304, 87, 94, 23) },
  { id: 'denim', tune: at(267, 84, 42, 100, 61, 51) },
] as const satisfies readonly { id: string; tune: Tune }[];

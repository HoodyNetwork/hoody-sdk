// The Hub's drawings as data: whole pixels on a small grid, in the Bot's own materials. One drawing is one module of this
// folder (a page's chunk holds only the ones it shows); Drawing.tsx turns the data into one inline SVG. The ready-made Bots are
// drawn this way; the others name an illustration (Art.illus).
import type { IllusName } from '../illus/frames';

/**
 * What a pixel is made of. Drawing.module.css gives each its token.
 * - `screen`, `case`, `top`: the Bot's screen, its case and the light on its edges. A machine is made of these.
 * - `pale`: the Bot's gloves. What a person brings: a sheet, a letter, a message.
 * - `lit`: the accent, for the one thing that matters. On `screen` wherever it says something: it is 1.1:1 on a white card.
 * - `line`: a way, a ground, a place that is still free.
 * - `light`, `front`, `side`, `seam`: the Hoody computer's and box's silver, from the light on top to the lines between two
 *   parts; also sheets, windows and letters. Silver in both themes.
 * - `orange`, `teal`, `blue`: three of the Hub's own fixed colours, as in the Bots' small marks. One colour for each of
 *   several Bots or people that stand together, and for a cone, a lifebelt and a line that differs.
 * - `green`, `yellow`, `coral`: three more of them, for the clothes and tools of a ready-made Bot. Each wears its mark's colour.
 * - `paper`: a written sheet of a ready-made Bot. Always inside a frame: it is white, and so is a card.
 */
export type Tone = 'screen' | 'case' | 'top' | 'pale' | 'light' | 'front' | 'side' | 'seam' | 'line' | 'green' | 'yellow' | 'coral' | 'paper' | HelperTone;
/** The light of a small Bot: one colour each. */
export type HelperTone = 'orange' | 'teal' | 'blue' | 'lit';

/** `blink`: goes out for a moment now and then. `wave`: moves up and down a pixel, three times. `turn1`-`turn3`: three
 *  pixels take turns. Still under reduced motion and in Performance mode; the still picture is the whole picture. */
export type Move = 'blink' | 'shut' | 'wave' | 'turn1' | 'turn2' | 'turn3';

/** The one thing a drawing does, one time, and only where the page asks for it (Drawing's `play`). `lift`: up three
 *  pixels and back. `look`: to one side, to the other, and back. `rise`: up from behind the Bot. `tick1`-`tick4`: gone for
 *  one beat, for two, three or four, so that they come one after the other. Each ends as the still picture, moves in whole
 *  pixels, and stands still where a Move does. */
export type Once = 'lift' | 'look' | 'rise' | 'tick1' | 'tick2' | 'tick3' | 'tick4';

/** Boxes on the grid, four whole numbers each (x y width height), or a path that begins with M. */
export type Shape = string;

export interface Part {
  /** `own`: the colour its place gives it (Placed.own). */
  tone: Tone | 'own';
  d: Shape;
  move?: Move;
  /** Parts with the same one move as one thing. A drawing that has these has no `move`. */
  once?: Once;
}

/** A shape that several drawings share, put at a place. Data only: a kit module calls nothing while it loads. */
export interface Placed {
  at: readonly [x: number, y: number];
  of: readonly (Part | Placed)[];
  /** What `own` is in it: the light of this helper. */
  own?: HelperTone;
  /** In a drawing with `mirror`: this thing changes its place on a right-to-left page, not its own look. A clock and a
   *  prompt read the same in every language. */
  keep?: true;
}

/** The Hoody computer at a place: `computer` is the corner of its case, `screen` what is on its screen (24 x 18, from the
 *  screen's own corner). */
export interface Machine {
  computer: readonly [x: number, y: number];
  screen: readonly Part[];
  /** Its lamp is not lit. */
  off?: true;
  /** With its keyboard: for a picture that shows nothing else. */
  keys?: true;
  /** As Placed.keep. */
  keep?: true;
}

export interface Art {
  /** Grid size: width and height in drawing pixels. One is 2 px on the page, so every drawing has the same grain. Only a
   *  ready-made Bot (48 x 48, all twelve) also stands at 1 or 3 px (Drawing's `grain`). */
  size: readonly [width: number, height: number];
  parts: readonly (Part | Placed | Machine)[];
  /** It reads in one direction (from here to there), so a right-to-left page shows it the other way round. Never with
   *  the Bot in it: the letter on its screen has no mirror image. */
  mirror?: true;
  /** The Hub's illustration of this name (kit/illus) stands here, and the grid is empty. */
  illus?: IllusName;
  /** In the dark theme its case and the light on the edges are a step lighter, so that legs, arms and hats stand out from a
   *  dark card. The ready-made Bots have it. */
  bright?: true;
}

const LEGS: Part = { tone: 'case', d: 'M14 32H17V35H18V38H11V36H12V35H14ZM25 32H28V35H29V38H22V36H23V35H25Z' };
const SOLES: Part = { tone: 'lit', d: '11 38 7 1 22 38 7 1' };
const GLOVE: Part = { tone: 'pale', d: 'M4 26H7V27H8V30H7V31H4V30H3V27H4Z' };
const LID: Part = { tone: 'top', d: 'M14 6H36V7H35V8H34V9H33V10H11V9H12V8H13V7H14Z' };
const FACE: Part = { tone: 'screen', d: 'M11 11H30V12H31V30H30V31H11V30H10V12H11Z' };

/** The Hoody Bot without its right arm, for a drawing in which that hand holds something. */
export const BOT_ONE_ARM: readonly Part[] = [
  LEGS,
  SOLES,
  { tone: 'case', d: 'M10 10H33V9H34V8H35V7H36V28H35V29H34V30H33V31H31V32H10V31H9V23H8V26H5V21H6V20H9V11H10Z' },
  GLOVE,
  LID,
  FACE,
  { tone: 'lit', d: 'M13 13H16V19H25V22H28V26H25V29H16V26H25V22H16V26H13Z', move: 'blink' },
  { tone: 'lit', d: 'M14 21H27V23H14Z', move: 'shut' },
];

/** The Hoody Bot, 46 x 39. It stands on row 39 with both arms down, and stands still. */
export const BOT: readonly (Part | Placed)[] = [
  { at: [0, 0], of: BOT_ONE_ARM },
  { tone: 'case', d: 'M36 20H39V21H40V26H37V23H36Z' },
  { tone: 'pale', d: 'M38 26H41V27H42V30H41V31H38V30H37V27H38Z' },
];

/** The same Bot at work: no letter on its screen and no arms, because both are the drawing's (two eyes, and what it holds).
 *  A ready-made Bot stands at 0 9 of its 48 x 48, on the last row, and has the nine rows above for its hat. */
export const WORKER: readonly Part[] = [
  LEGS,
  SOLES,
  { tone: 'case', d: 'M10 10H33V9H34V8H35V7H36V28H35V29H34V30H33V31H31V32H10V31H9V11H10Z' },
  LID,
  FACE,
];

/** The arm that hangs at its side, for a worker that needs one hand only. */
export const ARM: readonly Part[] = [{ tone: 'case', d: 'M6 20H9V23H8V26H5V21H6Z' }, GLOVE];

/** A small Bot, 19 x 20, with a light of its own (`own` at its place): a helper. Its arms and what it holds are the drawing's. */
export const SMALL_BOT: readonly Part[] = [
  { tone: 'top', d: '3 0 16 1 2 1 16 1 1 2 16 1' },
  { tone: 'case', d: '0 3 16 14 16 2 1 14 17 1 1 14 18 0 1 14 4 17 2 1 10 17 2 1 3 18 4 1 9 18 4 1' },
  { tone: 'screen', d: '2 4 12 12 1 5 14 10' },
  { tone: 'own', d: '4 6 2 6 6 8 4 2 10 10 2 2 6 12 4 2 3 19 4 1 9 19 4 1' },
];

// The Hoody computer, as on the website: a white case with a yellow H on its screen side. Everything that says what it looks
// like stands here, and nowhere else: a drawing says where it stands and what is on its screen.

/** The case with its dark screen, 37 x 38. The lamp is not lit. */
const COMPUTER: readonly Part[] = [
  { tone: 'light', d: '8 0 28 8 6 1 2 7 5 2 1 6 4 3 1 5 3 4 1 4 2 5 1 3 1 6 1 2' },
  { tone: 'front', d: '0 8 30 29 29 37 1 1' },
  { tone: 'side', d: '35 1 2 29 34 2 2 30 33 3 2 30 32 4 2 30 31 5 2 30 30 6 2 30 30 36 1 1' },
  { tone: 'seam', d: '13 2 1 1 15 2 1 1 17 2 1 1 19 2 1 1 21 2 1 1 23 2 1 1 25 2 1 1 12 3 1 1 14 3 1 1 16 3 1 1 18 3 1 1 20 3 1 1 22 3 1 1 24 3 1 1 35 7 1 8 3 9 24 20 33 9 1 8 2 10 26 18 31 11 1 8 14 35 3 1 22 35 5 1 1 37 28 1' },
  { tone: 'screen', d: '4 10 22 18 3 11 24 16 3 30 7 7 14 32 13 1' },
  { tone: 'lit', d: '4 31 1 3 8 31 1 3 5 34 3 1 4 35 1 1 8 35 1 1' },
];
/** Its keyboard and the cable, 45 x 47 with the computer. */
const KEYBOARD: readonly Part[] = [
  { tone: 'light', d: '5 15 28 5 33 15 4 2 4 16 31 2 3 17 31 2 2 18 1 2 1 19 1 1' },
  { tone: 'front', d: '9 16 2 1 12 16 2 1 15 16 2 1 18 16 2 1 21 16 2 1 24 16 2 1 27 16 2 1 30 16 2 1 8 17 2 1 11 17 2 1 14 17 2 1 17 17 2 1 20 17 2 1 23 17 2 1 26 17 2 1 29 17 2 1 7 18 1 3 8 18 1 1 10 18 1 3 11 18 1 1 13 18 1 3 14 18 1 1 16 18 1 3 17 18 1 1 19 18 1 3 20 18 1 1 22 18 1 3 23 18 1 1 25 18 1 3 26 18 1 1 28 18 1 3 29 18 1 1 6 19 1 2 9 19 1 2 12 19 1 2 15 19 1 2 18 19 1 2 21 19 1 2 24 19 1 2 27 19 1 2 0 20 32 1' },
  { tone: 'side', d: '33 16 2 1 5 17 2 1 32 17 2 1 4 18 2 1 3 19 2 1' },
  { tone: 'seam', d: '0 21 32 1' },
  { tone: 'case', d: '42 0 2 1 44 1 1 14 38 15 6 1 36 16 2 1' },
  { tone: 'lit', d: '6 16 2 1 31 18 2 1 30 19 2 1' },
];
const SCREEN_AT = [3, 10] as const;
const LAMP: Part = { tone: 'lit', d: '14 35 3 1' };

/** A computer as parts, 37 x 38, or 45 x 47 with its keyboard. Drawing.tsx asks for it when it draws, never a module while it loads. */
export function machine({ computer: [x, y], screen, off, keys, keep }: Machine): Placed {
  const of: readonly (Part | Placed)[] = [...COMPUTER, ...(off ? [] : [LAMP]), { at: SCREEN_AT, of: screen }];
  const at = [x, y] as const;
  return keys ? { at: [x - 5, y], of: [{ at: [0, 25], of: KEYBOARD }, { at: [5, 0], of }] } : { at, of, ...(keep ? { keep } : {}) };
}

/** On its screen: a prompt. It runs something, and its cursor blinks now and then. */
export const SCREEN_PROMPT: readonly Part[] = [
  { tone: 'lit', d: '3 4 2 2 5 6 2 2 3 8 2 2' },
  { tone: 'lit', d: '9 10 7 2', move: 'blink' },
];
/** On its screen: a website. */
export const SCREEN_WEB: readonly Part[] = [
  { tone: 'light', d: '2 4 20 12' },
  { tone: 'seam', d: '2 2 20 2 14 10 6 1 14 12 4 1' },
  { tone: 'screen', d: '14 6 6 2' },
  { tone: 'lit', d: '4 6 8 8' },
];

/** On its screen: the H. It is there, and has nothing special to say. */
export const SCREEN_H: readonly Part[] = [{ tone: 'lit', d: '7 4 2 6 16 4 2 6 9 10 7 2 7 12 2 3 16 12 2 3' }];

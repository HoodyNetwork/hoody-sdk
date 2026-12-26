// What the tiles of a theme document are, for the designer's prompt: written after the layout guide. The contract block
// says what a tile may hold; this says what each kind shows and what each source means. The sources and their meanings
// are the catalogue's own (v3/tiles.ts), so a new one reaches the model with no change here; the kinds' words below are
// held to TILE_KINDS by their type.
import { ACTION_MEANINGS, NO_FULL_LENGTH, OWN_READ, OWN_SHAPES, SOURCE_MEANINGS, TILE_KINDS, type OwnShape, type TileKind } from '../v3/tiles';

const KIND_MEANINGS: Readonly<Record<TileKind, string>> = {
  number: 'one value, large; "before" says the change against an earlier value, "line" draws its past',
  meter: `a value against its full length; warn and danger are percent of it; ${NO_FULL_LENGTH.join(', ')} have none, so write "most"`,
  chart: 'one to three lists of numbers as lines or bars, "labels" along the axis',
  table: 'rows of the person\'s own data',
  list: 'rows with a name, a small line, a state and a link',
  computers: 'websites or computers the person names, a row each with the same 1 to 3 values',
  state: 'one word with its colour: fine, look or down',
  note: 'a text you write',
  links: 'buttons to a place in the Hub ("open") or on the web ("web": host and path, no "https://" and no "?")',
  frame: 'a page the person connects, shown in the tile',
  actions: 'buttons that do something when pressed; the Hub writes their words',
};
const SHAPE_MEANINGS: Readonly<Record<OwnShape, string>> = {
  values: 'the JSON answer of a script, read again and again',
  computer: 'one of their computers',
  page: 'a web page on one of them',
  program: 'a program on one of them',
  bot: 'one of their Bots',
  script: 'a script that does something, only run on a press (never the one a value is read from)',
};
const listed = (words: Readonly<Record<string, string>>): string => Object.entries(words).map(([id, means]) => `${id} = ${means}`).join('; ');

export function tilesGuide(): string[] {
  const s = SOURCE_MEANINGS;
  return [
    'Tiles (for a dashboard; without one, write "tiles": [] and "own": []):',
    '- Every tile has one entry in "tiles" and one placement in cards, the block home.<its id> with its size. Their order is the order on the page.',
    `- Kinds: ${TILE_KINDS.map((k) => `${k} = ${KIND_MEANINGS[k]}`).join('; ')}.`,
    `- {"hub": …} reads what the Hub knows. Number or meter: ${listed(s.hubNumber)}. List: ${listed(s.hubList)}. State: ${listed(s.hubState)}.`,
    `- {"computer": "own-1", "reads": …} reads one computer. Number or meter: ${listed(s.computerNumber)}. List: ${listed(s.computerList)}. State: ${listed(s.computerState)}.`,
    '- {"from": "own-1", "field": …} reads the person\'s own data. A field is a path in the answer: "orders", "today.orders", or "days.*.orders" for a list with the orders of each day. "money" needs the currency as "unit": "EUR".',
    `- Buttons, "do" on an own entry of the shape before the dot: ${listed(ACTION_MEANINGS)}.`,
    `- Each "own" entry is one thing the person connects afterwards: "says" is its name in 1 to 5 words, as inside a sentence ("shop orders"), and at least one tile uses it. Shapes: ${OWN_SHAPES.map((k) => `${k} = ${SHAPE_MEANINGS[k]}`).join('; ')}. "every" is a time only for ${OWN_READ.join(' and ')}, else "default". Never write a computer's name, a script's address or a key anywhere.`,
    `- "example" of ${OWN_READ.join(' and ')}: always small made-up values, with every field or word the tiles read (a list: 2 to 4 rows; cpu, memory, disk: percent). The Hub marks them as an example until the person connects. Other shapes: "none". Invent values nowhere else.`,
  ];
}

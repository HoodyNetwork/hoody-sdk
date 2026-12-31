// The tiles of a theme document (catalogue version 3): what a dashboard shows besides the Hub's own cards, and the
// person's own data those tiles read. Words, types and small pure helpers only: the contract (contract.ts tilesNode,
// ownNode) is built from these lists, the reader's checks are in tilesRead.ts, the Hub draws from the types.
//
// The document says WHAT a tile needs, never WHERE it comes from. An own data entry (`own-1`) is a sentence ("Sign-ups for
// the app today") and a shape. Which computer, script or page answers it is the person's choice, kept beside the theme
// and never part of it, so a theme that is handed on names no computer, no address and no key.
//
// A tile does not know where it stands. A page places it by its catalogue block (`home.tile-1` for `tile-1`,
// catalogue.ts BlockSpec.tile); its size is the placement's.
//
// Pure: no imports, nothing runs at load but the two id lists. Of this file a Hub without the designer keeps the tiles'
// ids alone (read.ts WRITTEN, shell/bootCost.test.ts).

export const TILE_MAX = 24;
export const OWN_MAX = 8;
const ids = (word: string, n: number): string[] => Array.from({ length: n }, (_, i) => `${word}-${i + 1}`);
/** The fixed words a tile and an own data entry are named by. */
export const TILE_IDS: readonly string[] = /* @__PURE__ */ ids('tile', TILE_MAX);
export const OWN_IDS: readonly string[] = /* @__PURE__ */ ids('own', OWN_MAX);

/** The kinds of tile. A tile names its kind by the one key it has besides `id` and `title`. */
export const TILE_KINDS = ['number', 'meter', 'chart', 'table', 'list', 'computers', 'state', 'note', 'links', 'frame', 'actions'] as const;
export type TileKind = (typeof TILE_KINDS)[number];

/** What an own data entry is: the JSON answer of a script (`values`), one of the person's computers (`computer`), a web
 *  page, a program on one of them (`page`, `program`), one of their Bots (`bot`), or a script that DOES something
 *  (`script`). `values` is read again and again by itself, `script` is called only on a press: one entry is never both. */
export const OWN_SHAPES = ['values', 'computer', 'page', 'program', 'bot', 'script'] as const;
export type OwnShape = (typeof OWN_SHAPES)[number];

/** Every button a dashboard may have, and the shape of the own entry it is for: the Hub's own closed list. The document
 *  names the id only. The words on the button and the question before a stop or restart are the Hub's, so a theme that
 *  was handed on cannot say one thing and do another. Never here: deleting, paying, sharing, access rights. */
export const ACTIONS = {
  'computer.open': 'computer',
  'computer.terminal': 'computer',
  'computer.desktop': 'computer',
  'computer.files': 'computer',
  'computer.start': 'computer',
  'computer.stop': 'computer',
  'computer.restart': 'computer',
  'page.open': 'page',
  'program.start': 'program',
  'program.stop': 'program',
  'program.restart': 'program',
  'bot.write': 'bot',
  'script.run': 'script',
} as const satisfies Readonly<Record<string, OwnShape>>;
export type ActionId = keyof typeof ACTIONS;
export const ACTION_IDS = Object.keys(ACTIONS) as readonly ActionId[];

/** Seconds between two reads of an own data entry of the shape `values` or `computer` while the page is seen; "default"
 *  is OWN_EVERY_DEFAULT. The other shapes are not read (OWN_READ): the reader holds them to "default", so no document
 *  asks for a script on a clock. */
export const OWN_READ: readonly OwnShape[] = ['values', 'computer'];
export const OWN_EVERY = [30, 60, 300, 900, 3600] as const;
export const OWN_EVERY_DEFAULT = 60;

/** What the Hub knows by itself, by the kind of tile that can show it. */
export const HUB_NUMBERS = ['computers.all', 'computers.running', 'bots.all', 'bots.waiting', 'mail.unread', 'notifications.unread', 'account.balance'] as const;
export const HUB_LISTS = ['computers', 'bots', 'notifications'] as const;
export const HUB_STATES = ['computers', 'bots'] as const;
/** Those without a full length of their own: a meter on one writes its `most`. */
export const NO_FULL_LENGTH: readonly (typeof HUB_NUMBERS)[number][] = ['mail.unread', 'notifications.unread', 'account.balance'];
/** What it knows of one computer (an own data entry of the shape `computer`: the person picks which). */
export const COMPUTER_NUMBERS = ['cpu', 'memory', 'disk', 'programs.running', 'programs.failed'] as const;
export const COMPUTER_LISTS = ['programs'] as const;
export const COMPUTER_STATES = ['state'] as const;
/** What a `computers` tile can say of each of its computers, a column for each word. */
export const COMPUTER_READS = [...COMPUTER_STATES, ...COMPUTER_NUMBERS] as const;
export type ComputerRead = (typeof COMPUTER_READS)[number];
export type HubNumber = (typeof HUB_NUMBERS)[number];
export type HubList = (typeof HUB_LISTS)[number];
export type HubState = (typeof HUB_STATES)[number];
export type ComputerNumber = (typeof COMPUTER_NUMBERS)[number];
export type ComputerList = (typeof COMPUTER_LISTS)[number];
export type ComputerState = (typeof COMPUTER_STATES)[number];
/** One line of meaning per source, model-facing English (the catalogue a designer reads; never shown to a person). */
export const SOURCE_MEANINGS: Readonly<{ hubNumber: Readonly<Record<HubNumber, string>>; hubList: Readonly<Record<HubList, string>>; hubState: Readonly<Record<HubState, string>>; computerNumber: Readonly<Record<ComputerNumber, string>>; computerList: Readonly<Record<ComputerList, string>>; computerState: Readonly<Record<ComputerState, string>> }> = {
  hubNumber: {
    'computers.all': 'how many computers the person has',
    'computers.running': 'how many of them run now',
    'bots.all': 'how many Bots the person has',
    'bots.waiting': 'how many Bots wait for an answer or a yes from the person',
    'mail.unread': 'unread email',
    'notifications.unread': 'unread notifications',
    'account.balance': 'the money left in the account',
  },
  hubList: {
    computers: 'every computer with its state',
    bots: 'every Bot with its state, those waiting for the person first',
    notifications: 'the latest notifications',
  },
  hubState: {
    computers: 'fine while no computer has a fault',
    bots: 'look while a Bot waits for the person',
  },
  computerNumber: {
    cpu: 'processor in use, in percent',
    memory: 'memory in use',
    disk: 'disk in use',
    'programs.running': 'programs running on it',
    'programs.failed': 'programs that stopped with a fault',
  },
  computerList: { programs: 'its programs with their state' },
  computerState: { state: 'fine while it runs, down while it does not' },
};
/** The same for the buttons. */
export const ACTION_MEANINGS: Readonly<Record<ActionId, string>> = {
  'computer.open': 'opens the computer in the Hub',
  'computer.terminal': 'opens its terminal',
  'computer.desktop': 'opens its desktop',
  'computer.files': 'opens its files',
  'computer.start': 'starts it',
  'computer.stop': 'stops it, after the Hub\'s question',
  'computer.restart': 'restarts it, after the Hub\'s question',
  'page.open': 'opens the web page',
  'program.start': 'starts the program',
  'program.stop': 'stops it, after the Hub\'s question',
  'program.restart': 'restarts it, after the Hub\'s question',
  'bot.write': 'opens the chat with the Bot',
  'script.run': 'runs the script once',
};

/** How a value is written. "default": as its source says (a Hub value has its own form; own data is a plain number). */
export const FORMATS = ['number', 'percent', 'bytes', 'money', 'seconds'] as const;
export type Format = (typeof FORMATS)[number];
/** The forms of a table column: a value's, or a text, a time (ISO text or milliseconds), a state word (stateWord). */
export const COLUMN_FORMATS = ['text', ...FORMATS, 'time', 'state'] as const;
export type ColumnFormat = (typeof COLUMN_FORMATS)[number];
export const CHART_FORMS = ['line', 'bars'] as const;
/** Which way of a change is good (its colour). */
export const BETTER = ['up', 'down', 'none'] as const;

export const TILE_LIMITS = { title: 40, unit: 12, field: 60, says: 80, name: 40, note: 400, web: 200, series: 3, columns: 6, links: 8, buttons: 8, rows: 50, items: 20, computers: 8, reads: 3, most: 1_000_000_000_000 } as const;
/** An example answer (example.ts): bytes as compact JSON, lists and objects inside each other, characters of a text and of
 *  a key, rows of a computer's programs, and the most of its two counts. */
export const EXAMPLE_LIMITS = { bytes: 2048, levels: 4, text: 80, key: 40, rows: 20, programs: 999 } as const;

// ---------------------------------------------------------------- the document's shapes, as the reader returns them

/** A value in the JSON answer of an own data entry of the shape `values` (fieldOf reads it). */
export interface OwnField {
  from: string;
  field: string;
}
export type Reads<H extends string, C extends string> = { hub: H } | { computer: string; reads: C } | OwnField;
/** `unit`: a word after the value ("sign-ups", "km"); for "money" the currency's three letters ("EUR"). "" for none. */
interface Written {
  as: 'default' | Format;
  unit: string;
}
export interface NumberTile extends Written {
  reads: Reads<HubNumber, ComputerNumber>;
  /** The value before (yesterday's), to say the change against it. */
  before: 'none' | OwnField;
  better: (typeof BETTER)[number];
  /** A list of numbers, drawn as a small line. */
  line: 'none' | OwnField;
}
export interface MeterTile extends Written {
  reads: Reads<HubNumber, ComputerNumber>;
  /** The full length: "default" is the source's own (100 for a percentage, a computer's memory, all computers). */
  most: 'default' | number | OwnField;
  /** Percent of `most` from which it warns, and from which it is danger. `danger` below `warn`: a low value is the bad
   *  one (stock, battery), and each counts from there down. */
  warn: 'none' | number;
  danger: 'none' | number;
}
export interface ChartTile extends Written {
  form: (typeof CHART_FORMS)[number];
  /** One to three lists of numbers. `name` is said in the legend ("" with a single one). */
  series: { name: string; reads: OwnField }[];
  /** A list of texts or times as long as the series, written along the axis. */
  labels: 'none' | OwnField;
}
export interface TableTile {
  /** A list of objects; each column names a field of one. */
  rows: OwnField;
  columns: { head: string; field: string; as: ColumnFormat; unit: string }[];
  show: number;
}
export interface ListTile {
  rows: { hub: HubList } | { computer: string; reads: ComputerList } | { from: string; field: string; name: string; small: string; state: string; link: string };
  show: number;
}
/** Certain computers one below the other, each with the same values. All of the person's computers are a list's. */
export interface ComputersTile {
  /** `name`: what the person calls it ("App"). `computer`: an own data entry of the shape `computer`; two rows may name
   *  the same one. */
  rows: { name: string; computer: string }[];
  /** The columns in their order, no word twice. The Hub writes their heads and units. */
  reads: ComputerRead[];
}
export interface StateTile {
  /** An own value is read by stateWord. */
  reads: Reads<HubState, ComputerState>;
  /** A sentence under the word. */
  says: 'none' | OwnField;
}
export interface NoteTile {
  text: string;
}
export interface LinksTile {
  /** `open`: a place in the Hub (a destination of the catalogue). `web`: an address without its "https://" (webLink). */
  links: { name: string; to: { open: string } | { web: string } }[];
}
export interface FrameTile {
  /** An own data entry of the shape `page`. */
  shows: string;
}
export interface ActionsTile {
  /** `do`: what the button does. `on`: the own data entry it does it to, of the shape ACTIONS says. No text: the Hub
   *  writes the button, from the action and the entry's own name once the person has connected it. */
  buttons: { do: ActionId; on: string }[];
}
interface TileBase {
  id: string;
  title: string;
}
export type Tile =
  | (TileBase & { number: NumberTile })
  | (TileBase & { meter: MeterTile })
  | (TileBase & { chart: ChartTile })
  | (TileBase & { table: TableTile })
  | (TileBase & { list: ListTile })
  | (TileBase & { computers: ComputersTile })
  | (TileBase & { state: StateTile })
  | (TileBase & { note: NoteTile })
  | (TileBase & { links: LinksTile })
  | (TileBase & { frame: FrameTile })
  | (TileBase & { actions: ActionsTile });
export type ExampleValue = string | number | boolean | readonly ExampleValue[] | { readonly [key: string]: ExampleValue };
/** A small answer to show until the entry is connected for the first time (example.ts). For `values`: as the script gives
 *  it (fieldOf reads it). For `computer`: COMPUTER_STATES, COMPUTER_NUMBERS and COMPUTER_LISTS words as keys. */
export type Example = 'none' | { readonly [key: string]: ExampleValue };
/** One thing the dashboard needs from the person's side. `says` is shown while it is not connected. */
export interface OwnEntry {
  id: string;
  says: string;
  shape: OwnShape;
  every: 'default' | (typeof OWN_EVERY)[number];
  /** The reader always gives it; left out it is "none". */
  example?: Example;
}

/** The kind of a tile (its one key besides `id` and `title`). */
export const kindOf = (tile: object): TileKind | undefined => TILE_KINDS.find((k) => Object.hasOwn(tile, k));

// ---------------------------------------------------------------- own data: field names, values, state words

const STEP = /^[\p{L}\p{N}_-]+$/u;
/** A field name: steps joined by dots, each a key of letters, digits, "_" or "-". One step may be "*": every item of the
 *  list there ("days.*.signups" gives the sign-ups for each day). At most five steps. */
export function isField(name: string): boolean {
  const steps = name.split('.');
  return steps.length <= 5 && steps.filter((s) => s === '*').length <= 1 && steps.at(0) !== '' && steps.every((s) => s === '*' || STEP.test(s));
}
/** The value `name` names in a script's answer, or undefined when it is not there. Own keys only; a number step also
 *  takes an item of a list. A "*" step gives a list; an item without the rest of the path is undefined in it. */
export function fieldOf(answer: unknown, name: string): unknown {
  const read = (v: unknown, steps: readonly string[]): unknown => {
    if (steps.length === 0) return v;
    const [step, ...rest] = steps as [string, ...string[]];
    if (step === '*') return Array.isArray(v) ? v.map((x) => read(x, rest)) : undefined;
    if (typeof v !== 'object' || v === null || !Object.hasOwn(v, step)) return undefined;
    return read((v as Record<string, unknown>)[step], rest);
  };
  return isField(name) ? read(answer, name.split('.')) : undefined;
}

/** Whether `unit` names a currency, as "money" needs it: three capital letters ("EUR"). */
export const isCurrency = (unit: string): boolean => /^[A-Z]{3}$/.test(unit);

export const STATES = ['fine', 'look', 'down'] as const;
export type StateWord = (typeof STATES)[number];
/** The words a script may answer for a state. Any other word is shown as it is, without a colour. */
const STATE_WORDS: Readonly<Record<StateWord, readonly string[]>> = {
  fine: ['fine', 'ok', 'okay', 'good', 'up', 'online', 'running', 'healthy', 'active', 'done', 'success'],
  look: ['look', 'warn', 'warning', 'degraded', 'slow', 'waiting', 'pending', 'paused'],
  down: ['down', 'bad', 'error', 'failed', 'fail', 'offline', 'stopped', 'critical', 'unhealthy'],
};
/** What an own value says of a state: true is fine, false is down, a word by the lists above; null for anything else. */
export function stateWord(v: unknown): StateWord | null {
  if (typeof v === 'boolean') return v ? 'fine' : 'down';
  if (typeof v !== 'string') return null;
  const w = v.trim().toLowerCase();
  return STATES.find((k) => STATE_WORDS[k].includes(w)) ?? null;
}

// ---------------------------------------------------------------- web links

const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.[a-z][a-z0-9-]{0,61}[a-z0-9]$/;
/** The two families of computer addresses (core/hosts.ts familyDomains: `computers.<domain>`, `containers.<domain>`). */
const COMPUTER_HOST = /\.(?:computers|containers)\./;
const PATH = /^(?:\/[A-Za-z0-9._~!$&'()*+,;=:@%/-]*)?$/;
/** The https link of a `web` address, or null when it is not one a theme may hold: a public host name and a path, with no
 *  scheme, sign-in, port, query or fragment (any of which could carry a key), and never a person's computer. */
export function webLink(address: string): string | null {
  const cut = address.indexOf('/');
  const host = cut < 0 ? address : address.slice(0, cut);
  const path = cut < 0 ? '' : address.slice(cut);
  return HOST.test(host) && !COMPUTER_HOST.test(`.${host}`) && PATH.test(path) ? `https://${host}${path}` : null;
}

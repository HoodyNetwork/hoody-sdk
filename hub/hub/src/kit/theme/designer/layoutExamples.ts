// Worked layout examples for the designer's prompt: whole, compact documents built
// from the Full Hub's own arrangement (documents.ts buildFull) and changed the way a person would ask, so every block id,
// slot and size in them comes from the catalogue. Each keeps the account's look and menu and leaves every other page
// "default": the pattern of a layout-only wish. layoutExamples.test.ts reads every one through the real reader (the
// proposal gate) and checks that each does what its wish says.
import { buildFull } from '../v3/documents';
import { copyJson, type Json } from '../v3/walk';

type O = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

export interface LayoutExample {
  /** One line: the wish it answers (model-facing, in the prompt only; never shown to the person). */
  wish: string;
  doc: Json;
}

/** A document that keeps the account's look and menu, the default shell and sizes, and every page "default" but
 *  `page`, which takes `arranged`. */
function layoutOnly(name: string, reason: string, page: string, arranged: Json): Json {
  const full = buildFull() as O;
  const pages: O = Object.fromEntries(Object.keys(full.layout.pages).map((p) => [p, p === page ? arranged : 'default']));
  return { v: full.v, cv: full.cv, name, reason, look: 'account', nav: 'account', layout: { shell: 'default', tokens: 'default', density: 'default', pages }, tiles: [], own: [] };
}

/** Moves the placement of `block` from one slot list of `screen` to the start of another. Throws when it is not there
 *  (a catalogue change that breaks an example fails its build, never a silent no-op). */
function move(screen: O, block: string, from: string, to: string): void {
  const src = screen.slots[from] as O[];
  const i = src.findIndex((e) => e.block === block);
  if (i < 0) throw new Error(`layoutExamples: ${block} is not in ${from}`);
  const entry = src.splice(i, 1)[0] as O;
  (screen.slots[to] as O[]).unshift(entry);
}

/** The three examples: Home (dashboard variant, columns, order, a size), Programs (list-detail variant and detail
 *  place, two required lines moved to other slots of the nested detail), Computers (one screen's density). */
export function layoutExamples(): LayoutExample[] {
  const full = buildFull() as O;

  const home = copyJson(full.layout.pages.home as Json) as O;
  const dash = home.views.main.dashboard as O;
  dash.variant = 'grid';
  dash.columns = 2;
  dash.slots.cards = (dash.slots.cards as O[]).slice().reverse();
  (dash.slots.cards as O[])[0]!.size = 'full';
  home.views.main.setup = 'default';

  const programs = copyJson(full.layout.pages.programs as Json) as O;
  const running = programs.views.running.main as O;
  running.variant = 'fill';
  running.detail = 'replace';
  const detail = running.nested.detail as O;
  move(detail, 'programs.program-wait', 'main', 'notice');
  move(detail, 'programs.program-problem', 'main', 'banner');
  for (const view of Object.keys(programs.views)) if (view !== 'running') for (const s of Object.keys(programs.views[view])) programs.views[view][s] = 'default';

  const computers = copyJson(full.layout.pages.computers as Json) as O;
  computers.views.computers.table.density = 'compact';
  for (const view of Object.keys(computers.views)) {
    for (const s of Object.keys(computers.views[view])) if (!(view === 'computers' && s === 'table')) computers.views[view][s] = 'default';
  }

  return [
    { wish: 'Home cards two to a row, in reverse order, the first one across the whole row', doc: layoutOnly('Two by two', 'Home cards in two columns, last first', 'home', home) },
    { wish: 'An open program takes the list’s place, with its wait and problem lines above it', doc: layoutOnly('Program focus', 'Open programs fill the page', 'programs', programs) },
    { wish: 'A tighter computers table', doc: layoutOnly('Compact computers', 'More computers on one screen', 'computers', computers) },
  ];
}

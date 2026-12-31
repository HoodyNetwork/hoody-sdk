import { newTerminalNumber } from '../addNew';
import type { BoardComputer } from '../computers';
import { CATALOG, startView } from '../embed/catalog';
import {
  activeBoard, applyPreset, boardSlots, createBoard, filledCount, isBotTile, isProgramTile, isRefusal,
  onActive, pushRecent, renameBoard, setTile, type Board, type Rand, type RealmBoards, type Refusal, type Tile,
} from '../model/boards';
import { equalise, presetTree, type Preset } from '../model/tree';
import { hubOrigin, links, tileConv, tileNewConv } from '../links';
import type { TermSession } from '../termSessions';

/** The first three start an empty Board; the others are one press away there. */
export const layouts = ['site', 'chat', 'farm', 'watch', 'shells'] as const;
export type Layout = typeof layouts[number];
export type Part = 'browser' | 'code' | 'terminal' | 'bot' | 'agent';
export interface Arrangement {
  layout: Layout;
  name: string;
  computer: BoardComputer;
  bots: readonly { id: string; realm: string }[];
  chat: Tile | null;
  live: readonly TermSession[] | null;
}

export function partsFor(layout: Layout, count: number): Part[] {
  switch (layout) {
    case 'site': return ['browser', 'code', 'terminal'];
    case 'chat': return ['browser', 'agent'];
    case 'farm': return ['browser', 'browser', 'browser', 'browser'];
    case 'watch': return Array<Part>(count || 2).fill('bot');
    case 'shells': return ['terminal', 'terminal', 'terminal'];
  }
}

function shape(layout: Layout, count: number): Preset {
  if (layout === 'shells') return 'three-cols';
  return count === 4 ? 'grid' : count === 3 ? 'one-two' : count === 2 ? 'two-side' : 'one';
}

/** A portable link names only a built-in arrangement. Never put a computer, URL, draft or session in it. */
export function layoutLink(layout: Layout): string {
  const origin = hubOrigin();
  return origin ? origin + '/auth/home#' + links.board + '?win=board-layout.' + layout : '';
}

export function readyFor(board: Board): Layout | undefined {
  const slots = boardSlots(board);
  if (slots.length > 4) return undefined;
  const kinds = slots.map((slot) => {
    const tile = board.tiles[slot];
    if (isProgramTile(tile)) return tile.program;
    if (isBotTile(tile)) return 'bot';
    return tile && (tileConv(tile) || tileNewConv(tile)) ? 'agent' : null;
  });
  return layouts.find((layout) => {
    const parts = partsFor(layout, slots.length);
    if (parts.length !== slots.length || parts.some((part, i) => part !== kinds[i])) return false;
    const expected = presetTree(shape(layout, parts.length), slots);
    return JSON.stringify(equalise(expected)) === JSON.stringify(equalise(board.layout));
  });
}

export const blank = (b: Board) => boardSlots(b).length === 1 && !filledCount(b);

/** Build one edit so a capacity refusal never leaves a partially populated layout.
 * Each new terminal takes account of those placed earlier in this same edit. */
export function arrange(st: RealmBoards, rand: Rand, held: ReadonlySet<string>, shown: Board, a: Arrangement): RealmBoards | Refusal {
  const { layout, computer, bots, chat, live, name } = a;
  const at = { project: computer.project_id, computer: computer.id };
  const parts = partsFor(layout, bots.length);
  const preset = shape(layout, parts.length);
  const here = activeBoard(st);
  if (here.id !== shown.id || (blank(shown) && (!blank(here) || here.active !== shown.active || here.name !== shown.name))) {
    return { refused: 'NOT_FOUND' };
  }
  const base = blank(shown) ? (here.name ? st : renameBoard(st, here.id, name)) : createBoard(st, rand, name);
  if (isRefusal(base)) return base;
  const split = onActive(base, (b) => applyPreset(b, preset, rand), held);
  if (isRefusal(split)) return split;
  const slots = boardSlots(activeBoard(split));
  let state = split;
  for (const [index, part] of parts.entries()) {
    const slot = slots[index];
    if (!slot) return { refused: 'NOT_FOUND' };
    let tile: Tile;
    if (part === 'bot') {
      const bot = bots[index];
      if (!bot) return { refused: 'NOT_FOUND' };
      tile = { ...at, realm: bot.realm, bot: bot.id };
    } else if (part === 'agent') {
      if (!chat) return { refused: 'NOT_FOUND' };
      tile = chat;
    } else {
      const view = startView(CATALOG, part);
      if (view === undefined) return { refused: 'NOT_FOUND' };
      // Browsers side by side are browser-1, browser-2 ...: the ones a computer already runs show again.
      const session = part === 'terminal' ? newTerminalNumber(state, computer.id, live) : part === 'browser' ? parts.slice(0, index + 1).filter((x) => x === 'browser').length : 1;
      if (session === null) return { refused: 'SESSIONS_FULL' };
      // Keys in the stored order (persist.ts): the Board's own save must read back the same, or it looks like another tab's.
      tile = { ...at, program: part, session, view };
    }
    const placed = onActive(state, (b, taken) => setTile(b, slot, tile, rand, { taken }), held);
    if (isRefusal(placed)) return placed;
    state = isProgramTile(tile) ? pushRecent(placed, tile) : placed;
  }
  return state;
}

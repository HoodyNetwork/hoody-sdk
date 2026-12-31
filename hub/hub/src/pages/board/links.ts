// Public hrefs of the Board page: the only file other pages may import from this folder. Other pages pair
// usePageLink('board') with followPagePath(link, programViewPath(...), portViewPath(...) or boardAddPath(...), go)
// A computer is named by its handle (name.last4), never by its full id, except in an Add link
// (boardAddPath): the Board replaces that history entry at its first render with the link, before its saved Boards
// open or its computer list answers, so no entry the Board showed keeps the id. No URL of the program itself, no token.

import { hostEnv, hubSiteOrigin, type Target } from '@core';
import { lazy } from 'react';
import { computersDomain } from './computers';
import { CATALOG, type TileProgram } from './embed/catalog';
import { tileUrl } from './embed/options';
import { parseConvTileUrl, parseNewConvTileUrl } from './links.pure';
import { isUrlTile, type ConvRef, type NewConvRef, type Tile } from './model/boards';
import { useHubScheme } from './parts/scheme';
import { boardDefaults } from './parts/tileInfo.pure';
export { links, pressedApp, pressedAppName, takePressedApp, pressCounts, boardConnectSshLink, parseConnectSsh, convTileUrl, parseConvTileUrl, convTile, newConvTileUrl, parseNewConvTileUrl, newConvTile, programViewPath, ROUTE_MAX, routeOk, portViewPath, parseView, withViewPage, parseProgramView, tileHostFits, isNewTerminal, openTile, openFits, fileTile, boardAddPath, parseBoardAdd, linkBoardAddPath } from './links.pure';
export type { ConnectSshRef, ProgramViewRef, PortViewRef, ViewRef, BoardOpen, BoardKey, BoardAddAt, BoardAddRef, NewTerminalRef } from './links.pure';

/** The origin whose /auth/ pages are this Hub (core hubSiteOrigin: this page's when served, the chosen Hoody's in the
 *  one-file Hub, '' while none is chosen or outside a browser): the only origin whose conversation links a Board reads
 *  as conversations. '' links nothing. */
export const hubOrigin = (): string => hubSiteOrigin();

/** The conversation a tile shows: a web tile whose address is exactly a conversation's canonical link on this Hub's
 *  `origin` (parseConvTileUrl), else null (any other tile, another origin, no origin). Read from the address every
 *  time, so a tile the picker made from a pasted link and one convTile made are the same tile. */
export function tileConv(t: Tile | null | undefined, origin: string = hubOrigin()): ConvRef | null {
  return isUrlTile(t) ? parseConvTileUrl(t.url, origin) : null;
}

/** The computer and realm a new conversation tile starts its chat on: a web tile whose address is exactly a new
 *  conversation's link on this Hub's `origin` (parseNewConvTileUrl), else null. */
export function tileNewConv(t: Tile | null | undefined, origin: string = hubOrigin()): NewConvRef | null {
  return isUrlTile(t) ? parseNewConvTileUrl(t.url, origin) : null;
}

/**
 * A program session shown inline on another page (the AI page's Claude Code setup terminal), addressed exactly as a
 * Board tile of it: `url` is the frame address (the Board's defaults for what the page did not set: the Hoody palette of
 * the Hub's current light or dark look, a terminal's own toolbar hidden; parent keys and this page's origin), `shareUrl`
 * the Open in a new tab address (no Board option or default, as a tile's Copy link). null without a target or session,
 * or when the Board would refuse the address. Re-renders when the Hub's look changes. `plain`: a terminal starts at its
 * prompt, without the welcome text its address shows otherwise (a narrow place).
 */
export function useInlineProgramUrls(program: TileProgram, session: number | null, target: Target | null, plain = false): { url: string; shareUrl: string } | null {
  const scheme = useHubScheme();
  if (session === null || !target) return null;
  const at = { id: target.container.id, project_id: target.project.id, server_name: target.container.server_name ?? '' };
  // The page's own origin through the host seam (web: location.origin); a terminal has no frame parent: none.
  const origin = hostEnv().browserPage === true ? (hostEnv().pageAddress?.origin ?? '') : '';
  const live = tileUrl(CATALOG, { program, session }, at, { computersDomain: computersDomain(), origin, defaults: boardDefaults(program, scheme) });
  const share = tileUrl(CATALOG, { program, session }, at, { computersDomain: computersDomain(), share: true });
  if (!('url' in live) || !('url' in share)) return null;
  // No option of a tile (the catalog leaves it out), so it is added to the finished address, as tileUrl does for a browser.
  const url = plain && program === 'terminal' ? new URL(live.url) : null;
  url?.searchParams.set('welcome', 'false');
  return { url: url?.href ?? live.url, shareUrl: share.url };
}

/** At a press that leads to the Board: the presses that follow at once (a double click) reach nothing drawn meanwhile. */
export { holdPresses } from './parts/pressHold';
/** Put on Board beside another page's open-in-a-new-tab: pages reach the Board through this file only. */
export { BoardAddButton, useBoardAddEntry } from './BoardAddButton';

/** The Board's program frame (its sandbox and allow lists), for a page that shows one program session inline: the AI
 *  page's Claude Code setup terminal, a run-band terminal no Board tile can hold. */
export { Frame } from './parts/Frame';
/** Several terminals of one computer in a place of another page: a free number for a new one, and those that run. Loaded at the first press. */
export const terminalsAt = () => import('./ownTerminals');
/** The realm's Boards themselves, for a page that shows them in a place of its own (Home). Loaded on demand. */
export const BoardHere = lazy(() => import('./parts/BoardView').then((m) => ({ default: m.BoardView })));
/** An arrow row that opens a started program's own terminal right on the page, for every page that waits for one. */
export { OutputHere, type OutputHereProps } from './output/OutputHere';
/** The terminal of a plan's sign-in as that frame (kit PlanSignIn `screen`), for every page that draws one. */
export { PlanScreen } from './parts/PlanScreen';

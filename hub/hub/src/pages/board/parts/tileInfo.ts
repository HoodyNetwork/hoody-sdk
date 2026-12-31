// What one slot shows, computed once per render for the whole Board (the tiles, chips, picker and keys share it).
//
// Contract, in plain words:
//   - infoFor(slot, tile, ctx, realmCtx) → the tile's names (program-N, computer, the "program · computer" label, the frame
//     title "program on computer"), its state and, only for a live tile whose address can be built, the frame URL
//     (Board options: parent keys + this page's origin, plus boardDefaults for what the tile left unset) and the
//     share URL (Copy link / Open in new tab: no Board options or defaults, never a token).
//   - terminalTools / terminalMenu: a live terminal's Screenshot and Raw output on its own kit, opened in a new tab.
//   - shellTarget: a live terminal tile on a known computer offers Change shell (ShellDialog); else null.
//     An SSH tile (tile.ssh) offers none: it is that ssh connection, not a shell.
//   - browserTarget: a browser tile on a known computer, on a number the Board reaches (BOARD_BROWSER_IDS), offers
//     DevTools (DevToolsDialog); else null. Running or not: the dialog reads it.
//   - An SSH tile has no share URL: opened on its own it would attach without the ssh check (parts/SshGate).
//   - state 'unknown': the computers read failed before any answer, or failed since (the computer is missing from
//     the rows an earlier read left), or the rows are a first page of a longer list (InfoCtx.complete false) that lacks
//     the computer: the card offers Try again, no frame. 'gone' only from a whole list that answered and has not failed since.
//   - A tile of a computer outside the selected realm's list is 'gone'; its frame is never built. With InfoCtx.expired
//     (the read that includes computers whose server's rental ended) 'gone' is said only when that read is whole and
//     lacks the computer too. Found there: the tile's computer is that row and the state 'attention' (status 'expired':
//     the subscription card). That read not answered yet: 'loading'; failed, or not the whole list: 'unknown'.
//   - Names: the tile's own name when the person gave one, else program-N, "port N" for an HTTP port, the
//     script's route for an exec script, the host for a web address, the Bot's id for a Bot tile (tileName).
//   - A Bot tile has the computer's state like any computer tile but no frame URL and no share URL: Tile.tsx
//     draws the Bots page's tile view in its place while the computer runs.
//   - Which computer: `color` is the tile's computer colour (core computerColor, null without one); in All
//     realms `realm` is the computer's realm shown as text (realmOfTile: the first of its realm_ids in the realm list),
//     else null. A web address tile has neither. realmCtx is a required argument: every caller says which realm shows.
//   - A web tile's frame and share URL are the address as typed; a port tile's are the computer's port address
//     (core buildPortUrl, plus the script's route), built only while the computer runs and the domain is known.
//   - A conversation tile: a web tile whose address is exactly a conversation's canonical link on
//     this Hub (links.ts tileConv, on links.ts hubOrigin(): the Hub site, never ctx.origin, the page's own origin, which
//     in the one-file Hub is another origin or "null"). `conv` is its reference; its computer is the row whose handle (core
//     computerHandle) the reference names, with that computer's state, colour and realm; there is NEVER a frame url (Tile.tsx
//     draws the conversation natively, not the Hub in a frame of itself); the share url is the canonical link (↗ opens it
//     in AI). A handle no row names is 'gone' only from a whole list that answered, else 'unknown'.
//   - A new conversation tile: a web tile whose address is exactly a new conversation link on this Hub (links.ts
//     tileNewConv). `newConv` is its reference; its computer is found by handle like a conversation tile's; no frame url
//     and no share url (Tile.tsx draws the composer; nothing is started until the person sends).
//   - A retired tile (the Agent app a Board kept from before): the computer's state like any computer tile, never a
//     frame url or share url (Tile.tsx draws the card that offers a conversation instead).
//   - A tile whose number is above its program's last one: refused, with `maxNumber`, so the card says why and offers
//     another session. Older launches used 15001-19999; the computers' address service opens nothing above 9999.
import { PARENT_KEY_PROGRAMS, realmOfTile, boardDefaults, tileName, terminalTools } from './tileInfo.pure';
export { PARENT_KEY_PROGRAMS, cutMiddle, groupLabel, realmOfTile, boardDefaults, tileName, terminalTools, shellShown, shellTarget, browserTarget } from './tileInfo.pure';
export type { TileState, TileInfo, TileRealm, RealmCtx, InfoCtx } from './tileInfo.pure';
import type { TileState, TileInfo, RealmCtx, InfoCtx } from './tileInfo.pure';
import type { BoardComputer } from '../computers';
import { buildPortUrl, computerColor, computerHandle, computerState, pairOnly, portAddress } from '@core';
import { openOutside, type MenuEntry } from '@kit';
import { tileUrl } from '../embed/options';
import { hubPageOf } from '../hubPage.pure';
import { hubOrigin, tileConv, tileNewConv } from '../links';
import type { Saved } from '../options';
import { sessionMax } from '../sessionNumber';
import { isBotTile, isPortTile, isProgramTile, isRetiredTile, isUrlTile, tileComputer, type Board, type ConvRef, type NewConvRef, type Tile } from '../model/boards';
import { slotState } from '../model/tiles';
import { slots } from '../model/tree';
import type { T } from './text';

/** The tile-menu entries for terminalTools: each opens its address in a new tab. */
export function terminalMenu(i: TileInfo, t: T): MenuEntry[] {
  const tools = terminalTools(i);
  if (!tools) return [];
  const open = (u: string) => () => { openOutside(u); };
  return [
    { id: 'shot', label: t('tile.screenshot'), onAction: open(tools.screenshot) },
    { id: 'raw', label: t('tile.rawPage'), onAction: open(tools.rawPage) },
    { id: 'raw-dl', label: t('tile.rawDownload'), onAction: open(tools.rawDownload) },
  ];
}

/** Switch a browser between the full display and the Status controls in the same tile. */
export function browserViewMenu(i: TileInfo, t: T, set: (next: Saved) => void): MenuEntry[] {
  if (!isProgramTile(i.tile) || i.tile.program !== 'browser' || !i.url || i.tile.params?.iframe_url !== undefined) return [];
  const full = i.tile.view === 'display';
  const params = i.tile.params ?? {};
  return [{
    id: 'browser-view',
    label: t(full ? 'tile.browserControls' : 'tile.browserFull'),
    onAction: () => set({ view: full ? 'status' : 'display', params }),
  }];
}

/** Whether an address is one of this computer's files program. */
function ofFiles(url: string, x: BoardComputer): boolean {
  const root = portAddress({ id: x.project_id }, { id: x.id, server_name: x.server_name }, 1, 'files').replace(/\/+$/, '');
  return root !== '' && url.startsWith(`${root}/`);
}

export function infoFor(slot: string, tile: Tile | null, c: InfoCtx, realm: RealmCtx): TileInfo {
  const base = { slot, tile, unchecked: c.failed, parentKeys: isProgramTile(tile) && PARENT_KEY_PROGRAMS.has(tile.program), color: null, realm: null };
  if (!tile) return { ...base, computer: null, state: 'empty', name: '', computerName: '', label: c.t('empty.chip'), title: c.t('empty.chip'), url: null, shareUrl: null, refused: false };
  const name = tileName(tile, c.t);
  const conv = tileConv(tile);
  if (conv) return convInfo(base, tile, conv, name, c, realm);
  const fresh = tileNewConv(tile);
  if (fresh) return { ...convInfo(base, tile, fresh, name, c, realm), shareUrl: null, newConv: fresh };
  const hub = isUrlTile(tile) ? hubPageOf(tile.url, hubOrigin()) : null;
  // Native, like a chat: the Board's own Ctrl+Alt+B leaves it.
  if (hub !== null && isUrlTile(tile)) return { ...base, parentKeys: true, computer: null, state: 'live', name, computerName: '', label: name, title: name, url: null, shareUrl: tile.url, refused: false, hub };
  // A file at its own address on a listed computer that is not running: that computer's card, never a frame of what answers for it.
  const off = isUrlTile(tile) ? c.computers?.find((x) => computerState(x.status) !== 'running' && ofFiles(tile.url, x)) : undefined;
  if (off && isUrlTile(tile)) return { ...base, computer: off, color: computerColor(off), realm: realmOfTile(off, realm, c.t), state: computerState(off.status) as TileState, name, computerName: off.name, label: c.t('tile.label', { name, computer: off.name }), title: c.t('tile.frameTitle', { name, computer: off.name }), url: null, shareUrl: tile.url, refused: false };
  if (isUrlTile(tile)) return { ...base, computer: null, state: 'live', name, computerName: '', label: name, title: name, url: tile.url, shareUrl: tile.url, refused: false };
  const on = tileComputer(tile) as { project: string; computer: string };
  let computer = c.computers?.find((x) => x.id === on.computer) ?? null;
  let state: TileState = slotState(tile, c.computers);
  // Absence is a proof only from a read that answered, whole and not failed since: a computer missing from rows a later read
  // failed over, or from a first page that is not the whole list, is unknown. A computer the rows list keeps its row's state.
  if (c.failed && state === 'loading') state = 'unknown';
  if (state === 'gone' && !computer && (c.failed || c.complete === false)) state = c.rest === 'reading' && !c.failed ? 'loading' : 'unknown';
  // Missing from the whole list: the API leaves a computer whose server's rental ended out of it, so "deleted or moved"
  // is said only when the read that includes those lacks it too. Its row there is the tile's computer (never framed).
  if (state === 'gone' && !computer && c.expired) {
    const ended = c.expired.rows?.find((x) => x.id === on.computer && x.project_id === on.project) ?? null;
    if (ended) { computer = ended; state = 'attention'; }
    else if (c.expired.failed) state = 'unknown';
    else if (c.expired.rows === null) state = 'loading';
    else if (!c.expired.complete) state = 'unknown';
  }
  const computerName = computer?.name || c.t('tile.unknownComputer');
  let url: string | null = null, shareUrl: string | null = null, refused = false, maxNumber: number | undefined;
  if (isBotTile(tile) || isRetiredTile(tile)) {
    // Drawn by Tile.tsx (the Bots page's tile view, or the retired Agent app's card), never a frame: no address, nothing to share.
  } else if (isPortTile(tile)) {
    if (state === 'live' && computer && c.domain) {
      const origin = buildPortUrl({ id: tile.project }, { id: computer.id, server_name: computer.server_name }, tile.protocol, tile.port);
      if (origin) url = shareUrl = origin + (pairOnly(tile.page) ?? tile.path ?? '');
    }
  } else if (state === 'live' && computer && c.cat && c.domain) {
    const target = { id: computer.id, project_id: tile.project, server_name: computer.server_name };
    const live = tileUrl(c.cat, tile, target, { computersDomain: c.domain, origin: c.origin, defaults: boardDefaults(tile.program, c.scheme) });
    const share = tileUrl(c.cat, tile, target, { computersDomain: c.domain, share: true });
    if ('url' in live && 'url' in share) { url = live.url; shareUrl = tile.ssh ? null : share.url; } else refused = true;
    if ('refused' in live && live.refused === 'INDEX_OUT_OF_RANGE') maxNumber = sessionMax(c.cat, tile.program);
  }
  return {
    ...base,
    computer,
    color: computer ? computerColor(computer) : null,
    realm: realmOfTile(computer, realm, c.t),
    state,
    name,
    computerName,
    label: c.t('tile.label', { name, computer: computerName }),
    title: c.t('tile.frameTitle', { name, computer: computerName }),
    url,
    shareUrl,
    refused,
    ...(maxNumber !== undefined ? { maxNumber } : {}),
  };
}

/** Whether page 1 of a longer list leaves a tile's computer open: it is on no row, or an older conversation link (no end of the id)
 *  names one row and a second one may stand on a later page. The Board then reads the further pages, once for all its tiles. */
export function wantsRest(tile: Tile | null | undefined, rows: readonly BoardComputer[]): boolean {
  if (!tile) return false;
  const conv = tileConv(tile) ?? tileNewConv(tile);
  if (conv) {
    const named = rows.filter((x) => computerHandle(x) === conv.computer);
    return conv.idEnd ? !rows.some((x) => x.id.endsWith(conv.idEnd!)) : named.length < 2;
  }
  const on = tileComputer(tile);
  return !!on && !rows.some((x) => x.id === on.computer);
}

/** A conversation tile's info (also a new conversation tile's): its computer by handle and the end of its id (a tile from before by
 *  handle only: one row of a list read to its end, else none and `why`), no frame url. */
function convInfo(base: Pick<TileInfo, 'slot' | 'tile' | 'unchecked' | 'parentKeys'>, tile: Tile, conv: ConvRef | NewConvRef, name: string, c: InfoCtx, realm: RealmCtx): TileInfo {
  // A link with the end of the computer's id means that computer only, never another one with its handle.
  const idEnd = 'idEnd' in conv ? conv.idEnd ?? '' : '';
  const named = (c.computers ?? []).filter((x) => computerHandle(x) === conv.computer && x.id.endsWith(idEnd));
  // The handle alone: one row of a list not read to its end may have a twin on a page not read. While the further pages are being
  // read the tile waits, and when one could not be read it offers Try again; only then is the person asked to pick.
  const alone = !!idEnd || c.complete !== false || c.rest === 'read';
  const waits = c.rest === 'reading' || c.rest === 'failed';
  const why = !idEnd && (named.length > 1 || (named.length === 1 && !alone && !waits)) ? 'unsure'
    : idEnd && !named.length && (c.computers ?? []).some((x) => x.id.endsWith(idEnd)) ? 'renamed' : undefined;
  const computer = !why && alone && named.length === 1 ? named[0]! : null;
  const run = computer ? computerState(computer.status) : null;
  let state: TileState = run ? (run === 'running' ? 'live' : run) : c.computers ? 'gone' : 'loading';
  if (state === 'gone' && !why && c.rest === 'reading') state = 'loading';
  if (c.failed && state === 'loading') state = 'unknown';
  if (state === 'gone' && !why && (c.failed || c.complete === false)) state = 'unknown';
  const computerName = computer?.name || conv.computer;
  return {
    ...base,
    // Native, not a frame: the Board's own Ctrl+Alt+B (a page key that runs while typing) leaves it, so the hint names it.
    parentKeys: true,
    computer,
    color: computer ? computerColor(computer) : null,
    realm: realmOfTile(computer, realm, c.t),
    state,
    name,
    computerName,
    label: c.t('tile.label', { name, computer: computerName }),
    title: c.t('tile.frameTitle', { name, computer: computerName }),
    url: null,
    shareUrl: isUrlTile(tile) ? tile.url : null,
    refused: false,
    ...(why ? { why } : {}),
    ...('sid' in conv ? { conv } : {}),
  };
}

/** Every slot of a Board, in reading order. The same session twice: the first keeps its plain label,
 *  each later one (reading order) gets " (2)", " (3)" on its label (header, chip, Swap with, live region) and title. */
export function boardInfo(b: Board, c: InfoCtx, realm: RealmCtx): TileInfo[] {
  const out = slots(b.layout).map((s) => infoFor(s, b.tiles[s] ?? null, c, realm));
  const seen = new Map<string, number>();
  const total = new Map<string, number>();
  const key = (i: TileInfo) => (isProgramTile(i.tile) ? i.tile.computer + '/' + i.tile.program + '/' + i.tile.session : '');
  for (const i of out) if (key(i)) total.set(key(i), (total.get(key(i)) ?? 0) + 1);
  return out.map((i) => {
    if (!key(i) || (total.get(key(i)) ?? 0) < 2) return i;
    const n = (seen.get(key(i)) ?? 0) + 1;
    seen.set(key(i), n);
    if (n === 1) return i;
    const suffix = c.t('tile.dup', { n });
    return { ...i, suffix, label: i.label + suffix, title: i.title + suffix };
  });
}

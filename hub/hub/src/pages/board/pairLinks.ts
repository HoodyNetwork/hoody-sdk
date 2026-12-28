// The pair's addresses and what a press in a chat opens there (model/pair.ts, pairStore.ts). Pure: no React, no request.
//
//   - A pair's route names its chat as the chat's own link does: `/board/chat/<handle>/<realm>/<session>[/<end of the computer's id>]`,
//     never the computer's whole id. The windows are not in it: they live in memory only, so a reload leads to the chat's own page.
//   - pairTargetOf reads a chat's marked link: a web port with its whole page, a program at its start page, a folder or a file in the
//     Files program (which of the two its address does not say: the window looks first). null, and the link opens a new tab as ever:
//     another computer, an address with a key or a token in it (core pageOfLink), a program address with options or a place of its own
//     a tile can't hold.
//   - pairFileOf reads a path the chat names. Not looked at yet, it opens at once and asks the computer after (parts/PathWindow.tsx).
import type { Target } from '@core';
import { pageOfLink } from '@core';
import { computersDomain } from './computers';
import { CATALOG, isTileProgram, startView } from './embed/catalog';
import { tileUrl } from './embed/options';
import { boardAddPath, openTile, pageParts, tileHostFits } from './links.pure';
import type { BotTile, PortTile, Tile, TileRef } from './model/boards';
import { askTarget, target, type PairTarget } from './model/pair';

/** The chat of a pair: its computer (by its ids), its realm and session, its title where it is known. A Bot's chat: `bot` is the Bot's
 *  key on its page (`<computer>~<realm>~<id>`), `sid` its own (botSid), `title` its name. */
export interface PairChat {
  readonly id: string;
  readonly project: string;
  readonly name: string;
  readonly server?: string | undefined;
  readonly realm: string;
  readonly sid: string;
  readonly title?: string | null | undefined;
  readonly bot?: string | undefined;
}

/** A Bot's chat has no session of its own on the AI page: this stands for it, and no session is ever called that. */
export const botSid = (bot: string): string => `bot:${bot}`;
/** The Bot of a Bot's chat as a tile of a saved Board, or null when its key does not read as one. */
export function botTileOf(chat: PairChat): BotTile | null {
  const [computer, realm, ...id] = (chat.bot ?? '').split('~');
  const bot = id.join('~');
  if (!computer || !realm || !bot) return null;
  return { project: chat.project, computer: chat.id, realm, bot,...(chat.title ? { name: chat.title } : {}) };
}

/** What a chat's marked link says (the kit's LinkTarget): the address and where it leads. */
export interface PairLink {
  readonly href: string;
  readonly project: string;
  readonly computer: string;
  readonly family: 'program' | 'port';
  readonly name: string;
  readonly n: string;
}
/** A folder or a file of the chat's computer, by its path there; `folder` null: nobody looked yet what it is. */
export interface PairFile { readonly path: string; readonly folder: boolean | null }

export interface PairRef { readonly computer: string; readonly realm: string; readonly sid: string; readonly idEnd: string }

const HANDLE = /^[^\s/?#]{1,80}$/;
const REALM = /^(?:global|[0-9a-f]{24})$/;
const SID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const ID_END = /^[0-9a-f]{12}$/;

/** The route of a chat's pair, or '' when a part of the reference is none (link nothing then). */
export function pairPath(r: PairRef): string {
  if (!HANDLE.test(r.computer) || !REALM.test(r.realm) || !SID.test(r.sid) || (r.idEnd !== '' && !ID_END.test(r.idEnd))) return '';
  return `/board/chat/${encodeURIComponent(r.computer)}/${r.realm}/${encodeURIComponent(r.sid)}${r.idEnd ? `/${r.idEnd}` : ''}`;
}

/** The sub-path below /board read back as a pair's chat, or null. */
export function parsePairPath(parts: readonly string[]): PairRef | null {
  if (parts[0] !== 'chat' || (parts.length !== 4 && parts.length !== 5)) return null;
  const r: PairRef = { computer: parts[1] ?? '', realm: parts[2] ?? '', sid: parts[3] ?? '', idEnd: parts[4] ?? '' };
  return pairPath(r) ? r : null;
}

const at = (chat: PairChat): Target => ({ project: { id: chat.project }, container: { id: chat.id, server_name: chat.server ?? '' } });
const row = (chat: PairChat) => ({ id: chat.id, project_id: chat.project, server_name: chat.server ?? '' });

/** The address of a program tile on its own (no Board option, no token): what a new tab opens. null when none can be built. */
function shareOf(chat: PairChat, tile: TileRef): string | null {
  const u = tileUrl(CATALOG, tile, row(chat), { computersDomain: computersDomain(), share: true });
  return 'url' in u ? u.url : null;
}

function portTarget(chat: PairChat, link: PairLink, port: number): PairTarget | null {
  const page = link.name === 'http' ? pageOfLink(link.href, port) : null;
  if (page === null) return null;
  const tile: PortTile = { project: chat.project, computer: chat.id, protocol: 'http', port, ...pageParts(page) };
  return target(tile, link.href);
}

/** The Files program at a path of the chat's computer. */
function filesTile(chat: PairChat, path: string, folder: boolean): TileRef | null {
  const o = openTile('files', { view: folder ? 'folder' : 'editor', path });
  return o ? { project: chat.project, computer: chat.id, program: 'files', session: 1, view: o.view, params: o.params } : null;
}

/** The path a Files address names, or null when a segment does not read back as one. */
function pathIn(u: URL): string | null {
  try {
    const parts = u.pathname.split('/').map((p) => decodeURIComponent(p));
    return parts.some((p) => p.includes('/')) ? null : parts.join('/');
  } catch { return null; }
}

function programTarget(chat: PairChat, link: PairLink, session: number): PairTarget | null {
  const program = link.name;
  if (!isTileProgram(program) || !boardAddPath(at(chat), { kind: program, session })) return null;
  if ((program === 'terminal' || program === 'display') && !tileHostFits(program, session, row(chat))) return null;
  let u: URL;
  try { u = new URL(link.href); } catch { return null; }
  if (u.username || u.password || u.search || u.hash) return null;
  if (u.pathname === '/') {
    const view = startView(CATALOG, program);
    return target({ project: chat.project, computer: chat.id, program, session, ...(view !== undefined ? { view } : {}) }, link.href);
  }
  const path = program === 'files' ? pathIn(u) : null;
  if (path === null) return null;
  // Its address reads the same for a file and for a folder, unless it ends in "/": the window looks first, as for a path in the text.
  const t = pairFileOf(chat, { path: path.replace(/\/+$/, ''), folder: path.endsWith('/') ? true : null });
  return t && { ...t, href: link.href };
}

/** The window a press on a chat's link opens beside it, or null (a new tab, as ever). */
export function pairTargetOf(chat: PairChat, link: PairLink): PairTarget | null {
  if (link.computer !== chat.id || link.project !== chat.project) return null;
  const n = Number(link.n);
  if (!Number.isInteger(n) || n < 1 || n > 65535) return null;
  return link.family === 'port' ? portTarget(chat, link, n) : programTarget(chat, link, n);
}

/** The window for a folder or a file a chat names by its path, or null when no address can be built for it. Where nobody looked yet, it
 *  asks (model/pair.ts askTarget): the Files program stands for it until the answer. */
export function pairFileOf(chat: PairChat, f: PairFile): PairTarget | null {
  if (f.folder === null) {
    const view = startView(CATALOG, 'files');
    const root: TileRef = { project: chat.project, computer: chat.id, program: 'files', session: 1, ...(view !== undefined ? { view } : {}) };
    const href = shareOf(chat, root);
    return href === null ? null : askTarget(root, href, f.path);
  }
  const tile = filesTile(chat, f.path, f.folder);
  const href = tile ? shareOf(chat, tile) : null;
  return tile && href !== null ? target(tile, href) : null;
}

/** Whether two tiles show the same address: what a kept window is looked up by on a saved Board. */
export const sameAddress = (a: Tile, b: PairTarget): boolean => target(a, '').key === b.key;

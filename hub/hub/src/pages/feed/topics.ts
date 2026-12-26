// What a new Feed could be about: names of things that are really there. A folder somebody chatted in, an address of this computer,
// a Bot. Only what belongs to the realm shown is handed in (useTopics.ts); what is hidden or could be private is left out here.
// Pure: no React, no request, and the clock is handed in.
import { aliasAtPort, type AliasRow, type ChatSession } from '@core';
import type { FeedBot } from './bots';

export type Topic =
  | { kind: 'folder'; name: string; path: string; at: number | null }
  | { kind: 'address'; name: string }
  | { kind: 'bot'; name: string; id: string };

/** The first question has room for this many answers. */
export const TOPICS_MOST = 3;
/** So a computer with many folders still shows its address and its Bots. */
const FOLDERS_FIRST = 2;

/** Folders of tools, and names that say something private lies there: the agent leaves the same ones out when it reads a folder. */
const TOOLS = new Set(['node_modules', 'vendor', 'dist', 'target', 'build', 'tmp']);
const PRIVATE = /key|secret|token|passw|credential/iu;
const isLeftOut = (name: string): boolean => name.startsWith('.') || TOOLS.has(name.toLowerCase()) || PRIVATE.test(name);

/** The folder a chat worked in, when it can be a Feed's: a whole path below a home folder or deeper than one level elsewhere, and
 *  nothing on the way to it hidden. */
export function folderOf(cwd: string): { name: string; path: string } | null {
  const path = cwd.replace(/\/+$/u, '');
  if (!path.startsWith('/')) return null;
  const parts = path.split('/').slice(1);
  const name = parts.at(-1) ?? '';
  const isHome = (parts[0] === 'home' && parts.length <= 2) || parts[0] === 'root' && parts.length === 1;
  if (parts.length < 2 || isHome || parts.some(isLeftOut)) return null;
  return { name, path };
}

/** The folders of these chats, the one used last first. The folder of a Bot's own chats is the Bot's, not a project. */
function foldersOf(chats: readonly ChatSession[]): Topic[] {
  const found = new Map<string, { name: string; path: string; at: number | null }>();
  for (const chat of chats) {
    const folder = chat.origin ? null : folderOf(chat.cwd);
    if (!folder) continue;
    const at = chat.lastAt ?? chat.startedAt;
    const was = found.get(folder.path);
    if (!was || (at ?? 0) > (was.at ?? 0)) found.set(folder.path, { ...folder, at });
  }
  return [...found.values()].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).map((f) => ({ kind: 'folder', ...f }));
}

/** The web addresses of the computer, as people type them. A program's own link (a terminal, a screen) is no topic. */
function addressesOf(rows: readonly AliasRow[]): Topic[] {
  return rows.filter(aliasAtPort).flatMap((a): Topic[] => {
    try {
      const { hostname } = new URL(a.url);
      return PRIVATE.test(hostname) ? [] : [{ kind: 'address', name: hostname }];
    } catch { return []; }
  });
}

export interface Found { chats: readonly ChatSession[]; addresses: readonly AliasRow[]; bots: readonly FeedBot[] }

/** At most three: up to two folders, then an address, then a Bot, and more of each while there is room. */
export function topicsOf({ chats, addresses, bots }: Found): Topic[] {
  const folders = foldersOf(chats), hosts = addressesOf(addresses);
  const named = bots.map((b): Topic => ({ kind: 'bot', name: b.name, id: b.id }));
  const first = [...folders.slice(0, FOLDERS_FIRST), ...hosts.slice(0, 1), ...named.slice(0, 1)];
  return [...first, ...folders.slice(FOLDERS_FIRST), ...hosts.slice(1), ...named.slice(1)].slice(0, TOPICS_MOST);
}

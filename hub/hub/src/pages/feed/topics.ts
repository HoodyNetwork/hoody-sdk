// Suggestions for the Bot asking the first question. The caller supplies the clock, the realm's chats and Feeds, and the language.
import type { ChatSession } from '@core';
import type { Feed } from './types';

const examples = {
  'website-builder': ['tool', 'docs', 'launch'],
  'project-remix': ['ship', 'issues'],
  'site-guard': ['down'],
  'page-watch': ['changelog'],
  'backup-keeper': ['backup', 'restore'],
  'server-caretaker': ['disk', 'updates'],
  'morning-brief': ['releases'],
  'daily-desk': ['today'],
  'invoice-desk': ['invoices'],
  'meeting-notes': ['tasks'],
  'school-digest': ['dates'],
  'second-brain': ['links'],
} as const;
type Example = (typeof examples)[keyof typeof examples][number];

export type Topic =
  | { kind: 'folder'; name: string; path: string; at: number | null }
  | { kind: 'chat'; name: string; at: number }
  | { kind: 'example'; name: string; id: Example };

export const TOPICS_MOST = 3;
const MONTH = 30 * 86_400_000;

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

export interface Found {
  chats: readonly ChatSession[];
  feeds: readonly Pick<Feed, 'name' | 'goal' | 'folder'>[];
  bot: string;
  now: number;
  t: (key: Example) => string;
}

const whole = (text: string): string => text.trim().toLowerCase();
const pathOf = (path: string): string => whole(path).replace(/\/+$/u, '');

export function topicsOf({ chats, feeds, bot, now, t }: Found): Topic[] {
  const names = new Set(feeds.flatMap((f) => [whole(f.name), whole(f.goal.split('\n')[0] ?? '')]));
  const paths = new Set(feeds.map((f) => pathOf(f.folder)));
  const recent = chats.flatMap((chat) => {
    const at = chat.lastAt ?? chat.startedAt;
    // The computer's clock can be ahead of this device: what was used a moment ago is not left out for that.
    return at !== null && at >= now - MONTH ? [{ chat, at }] : [];
  }).sort((a, b) => b.at - a.at);
  const result: Topic[] = [];
  const add = (topic: Topic): void => {
    const name = whole(topic.name);
    if (!name || names.has(name) || result.length >= TOPICS_MOST) return;
    names.add(name);
    result.push(topic);
  };
  for (const { chat, at } of recent) {
    if (bot && chat.origin?.botId === bot && chat.name) add({ kind: 'chat', name: chat.name, at });
  }
  const slug = bot.replace(/-(?:[2-9]|[1-9]\d+)$/u, '');
  const ready = Object.entries(examples).find(([key]) => key === slug);
  for (const id of ready?.[1] ?? []) add({ kind: 'example', id, name: t(id) });
  for (const { chat, at } of recent) {
    const folder = !chat.origin && folderOf(chat.cwd);
    if (folder && !paths.has(pathOf(folder.path))) add({ kind: 'folder', ...folder, at });
  }
  return result;
}

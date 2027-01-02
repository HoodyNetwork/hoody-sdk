// How the menu orders the chats: what waits, what works, what the person pinned, then the rest by folder. Each chat stands once.
import { formatAge } from '@kit';
import type { ChatRow } from '../parts/chats.logic';

export interface MenuChat {
  /** The chat on its computer, as the menu remembers a pin: `<computer>|<realm>/<sid>`. */
  id: string;
  row: ChatRow;
  computer: string;
  computerName: string;
  href: string;
  /** It waits in another realm than the chosen one: that realm's name, said in its row. */
  elsewhere?: string;
}
export interface Folder {
  key: string;
  path: string;
  name: string;
  computer: string;
  computerName: string;
  recent: MenuChat[];
  older: MenuChat[];
}
export interface Sorted {
  needs: MenuChat[];
  working: MenuChat[];
  pinned: MenuChat[];
  folders: Folder[];
}

/** So many chats of a folder stand open; the rest, and everything older than a week, folds. */
export const FOLDER_MAX = 6;
/** A folder with old chats only still shows its newest ones. */
const OLD_SHOWN = 2;

const at = (c: MenuChat) => c.row.at ?? 0;
const newest = (a: MenuChat, b: MenuChat) => at(b) - at(a);

const HOME = /^\/(?:home\/[^/]+|root)\/?$/;
const parts = (path: string) => path.split('/').filter(Boolean);

/** The folder's own name; two folders of the same name carry the one above as well. */
export function nameOf(path: string, twice: boolean, home: string): string {
  if (!path || HOME.test(path)) return home;
  const p = parts(path);
  return (twice ? p.slice(-2).join('/') : p.at(-1)) ?? path;
}

export function sortChats(chats: readonly MenuChat[], isPinned: (id: string) => boolean, home: string): Sorted {
  const out: Sorted = { needs: [], working: [], pinned: [], folders: [] };
  const folders = new Map<string, MenuChat[]>();
  for (const c of [...chats].sort(newest)) {
    if (c.row.group === 'needs') out.needs.push(c);
    else if (c.row.mark === 'running') out.working.push(c);
    else if (isPinned(c.id)) out.pinned.push(c);
    else {
      // A chat without a folder works in the home folder.
      const key = c.computer + '|' + (HOME.test(c.row.cwd) ? '' : c.row.cwd);
      const list = folders.get(key);
      if (list) list.push(c); else folders.set(key, [c]);
    }
  }
  const last = new Map<string, number>();
  for (const [first] of folders.values()) {
    const n = first && parts(first.row.cwd).at(-1);
    if (n) last.set(n, (last.get(n) ?? 0) + 1);
  }
  for (const [key, list] of folders) {
    const first = list[0] as MenuChat;
    const path = HOME.test(first.row.cwd) ? '' : first.row.cwd;
    const week = list.filter((c) => c.row.group !== 'older').slice(0, FOLDER_MAX);
    const recent = week.length ? week : list.slice(0, OLD_SHOWN);
    out.folders.push({
      key, path, name: nameOf(path, (last.get(parts(path).at(-1) ?? '') ?? 0) > 1, home),
      computer: first.computer, computerName: first.computerName, recent, older: list.slice(recent.length),
    });
  }
  return out;
}

/** The first words of what it has written and nobody has seen; '' while it works or where nothing is new. */
export const newsOf = (b: Pick<MenuBot, 'news' | 'running'>): string => (b.running ? '' : b.news ?? '');
/** What stands for a Bot that rests: those words, else what it is for. */
export const aboutOf = (b: Pick<MenuBot, 'news' | 'running' | 'role'>): string => newsOf(b) || b.role;

/** A Bot, as the shell's own read has it. */
export interface MenuBot {
  /** `<computer>~<realm>~<id>`, as its address names it. */
  key: string;
  name: string;
  href: string;
  computer: string;
  computerName: string;
  /** The job its person gave it, in their words; '' when none is written. */
  role: string;
  /** What it asks, when it says so. */
  ask: string;
  /** Why it needs someone; '' when it does not. */
  why?: '' | 'answer' | 'tasks' | 'limit' | 'people';
  /** How many agents work for it, as it says itself. */
  tasks?: number;
  /** All its open agents, resting ones too, and how many of them need someone, as it says itself: its page Tasks counts the same.
   *  Undefined where it does not say. */
  open?: number | undefined;
  needs?: number | undefined;
  /** Null: it has not talked yet. */
  at: number | null;
  waiting: boolean;
  running: boolean;
  /** The first line of a message of it that nobody has seen yet; undefined: nothing new. */
  news?: string | undefined;
  /** It waits in another realm than the chosen one: that realm's name, said beside its own. */
  elsewhere?: string;
}
export type Show = 'all' | 'bots' | 'agents';

/** The computer to say beside a Bot's name, where a Bot of the same name lives on another one (every computer brings a "Chief");
 *  '' where the name alone tells which one is meant. */
export function placeOf(bot: MenuBot, bots: readonly MenuBot[]): string {
  if (bot.elsewhere) return bot.elsewhere;
  const same = (name: string) => name.trim().toLowerCase();
  return bots.some((b) => b.computer !== bot.computer && same(b.name) === same(bot.name)) ? bot.computerName : '';
}

/** One the person can talk to: a Bot with the agents it started (`kids`), or an agent's chat. */
export interface Talk {
  id: string;
  at: number | null;
  bot?: MenuBot;
  chat?: MenuChat;
  kids: MenuChat[];
}
export interface Mixed {
  needs: Talk[];
  working: Talk[];
  pinned: Talk[];
  recent: Talk[];
  older: Talk[];
}

/** Whose mark an agent's face carries. A program or model the row does not name, or one without a mark here, is `other`: never a wrong mark. */
export function providerOf(row: Pick<ChatRow, 'claude' | 'agy' | 'model'>): 'claude' | 'openai' | 'google' | 'hoody' | 'other' {
  if (row.claude) return 'claude';
  if (row.agy) return 'google';
  const id = row.model?.split('/')[0];
  if (id === 'hoody-ai') return 'hoody';
  if (id === 'openai' || id === 'openai-codex') return 'openai';
  if (id === 'anthropic') return 'claude';
  return id === 'google' ? 'google' : 'other';
}

const WEEK =7 * 86_400_000;
/** So many of the rest stand open; a short list is never folded to less than the second number. */
export const RECENT_MAX = 20;
export const RECENT_MIN = 8;

const waits = (c: MenuChat) => c.row.group === 'needs';
const works = (c: MenuChat) => c.row.mark === 'running';

/** Whether nothing works or waits in the middle of its work, whatever kind the list shows now. */
export const allRest = (chats: readonly MenuChat[], bots: readonly MenuBot[]): boolean =>
  !chats.some((c) => waits(c) || works(c)) && !bots.some((b) => b.waiting || b.needs || b.running || b.tasks);

/** Whether one waits for the person, works or rests: by what a Bot says of itself and its agents, and by the agents read so far. */
export function talkState({ bot, chat, kids }: Pick<Talk, 'bot' | 'chat' | 'kids'>): 'needs' | 'working' | 'rest' {
  const own = chat ? [chat] : kids;
  if (bot?.waiting || bot?.needs || own.some(waits)) return 'needs';
  return bot?.running || bot?.tasks || own.some(works) ? 'working' : 'rest';
}

/** So many agents of a Bot stand under it, however many it has; the rest are on its page Tasks. */
export const KIDS_MAX = 3;

/** The agents that stand under a Bot: those that need the person, then those at work, each newest first. Only where none does are
 *  there resting ones. The open one always stands there, in the last place when it is none of them. `before`: the ones on screen,
 *  which keep their places while the pointer is on the list. */
export function fewOf(kids: readonly MenuChat[], open: string | undefined, before?: readonly MenuChat[]): MenuChat[] {
  const opened = kids.find((c) => c.id === open);
  if (before && (!opened || before.some((c) => c.id === open))) return before.map((x) => kids.find((c) => c.id === x.id) ?? x);
  const sorted = [...kids].sort(newest);
  const active = [...sorted.filter(waits), ...sorted.filter((c) => !waits(c) && works(c))];
  const few = (active.length ? active : sorted).slice(0, KIDS_MAX);
  if (opened && !few.includes(opened)) few.splice(Math.min(few.length, KIDS_MAX - 1), 1, opened);
  return few;
}

/** One list of Bots and agents: what waits, what works, what is pinned, then by the last word. Each stands once. `botOf`: the key of
 *  the Bot that started a chat; the chat then stands under it, and what it waits for counts for its Bot. `onTop`: one that stands above
 *  the list already (Team.tsx) and has nothing to add here. */
export function mix(chats: readonly MenuChat[], bots: readonly MenuBot[], o: { pinned: (id: string) => boolean; show: Show; botOf: (c: MenuChat) => string; now: number; onTop?: (x: Talk) => boolean }): Mixed {
  const kids = new Map<string, MenuChat[]>(o.show === 'agents' ? [] : bots.map((b) => [b.key, []]));
  const all: Talk[] = [];
  for (const chat of [...chats].sort(newest)) {
    const under = kids.get(o.botOf(chat));
    if (under) under.push(chat);
    else if (o.show !== 'bots') all.push({ id: chat.id, at: chat.row.at, chat, kids: [] });
  }
  if (o.show !== 'agents') for (const bot of bots) {
    const own = kids.get(bot.key) ?? [];
    const times = [bot.at, ...own.map((c) => c.row.at)].filter((x) => x !== null);
    all.push({ id: 'bot/' + bot.key, at: times.length ? Math.max(...times) : null, bot, kids: own });
  }
  all.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const out: Mixed = { needs: [], working: [], pinned: [], recent: [], older: [] };
  const rest: Talk[] = [];
  for (const x of all) {
    if (o.onTop?.(x)) continue;
    const state = talkState(x);
    if (state === 'needs') out.needs.push(x);
    else if (state === 'working') out.working.push(x);
    else if (o.pinned(x.id)) out.pinned.push(x);
    else rest.push(x);
  }
  // A Bot that has not talked yet is a new one: it does not hide among the old.
  const week = rest.filter((x) => (x.bot && x.at === null) || o.now - (x.at ?? 0) < WEEK).slice(0, RECENT_MAX);
  const recent = new Set(week.length < RECENT_MIN ? [...week, ...rest.filter((x) => !week.includes(x)).slice(0, RECENT_MIN - week.length)] : week);
  out.recent = rest.filter((x) => recent.has(x));
  out.older = rest.filter((x) => !recent.has(x));
  return out;
}

const GROUPS = ['needs', 'working', 'pinned', 'recent', 'older'] as const;

/** The order that is on screen, with what is new about each one: while the hand is on the list no row moves away under it. One that is
 *  gone keeps its row and one that is new waits, both until the hand leaves; only older ones than all that stand there (the next page)
 *  join at the end. An empty list, and one where the open entry is new, counts at once. */
export function stay(shown: Mixed, next: Mixed, isOpen: (x: Talk) => boolean = () => false): Mixed {
  const fresh = new Map(GROUPS.flatMap((g) => next[g].map((x) => [x.id, x] as const)));
  const before = GROUPS.flatMap((g) => shown[g]);
  const ids = new Set(before.map((x) => x.id));
  const came = (list: readonly Talk[]) => list.filter((x) => !ids.has(x.id));
  if (!before.length || came([...fresh.values()]).some(isOpen)) return next;
  const as = (list: readonly Talk[]) => list.map((x) => fresh.get(x.id) ?? x);
  // Nothing stands in Recent yet, and nothing stands below it that could move: what comes shows at once.
  const first = !shown.recent.length && !shown.older.length;
  if (first) return { needs: as(shown.needs), working: as(shown.working), pinned: as(shown.pinned), recent: came(next.recent), older: came(next.older) };
  // Without one that has a time nothing is older: then all of them wait.
  const times = [...shown.recent, ...shown.older].flatMap((x) => x.at ?? []);
  const last = times.length ? Math.min(...times) : -Infinity;
  const late = came([...next.recent, ...next.older]).filter((x) => x.at !== null && x.at <= last);
  return { needs: as(shown.needs), working: as(shown.working), pinned: as(shown.pinned), recent: as(shown.recent), older: [...as(shown.older), ...late] };
}

/** The folders as they stand on screen, with what is new about each chat (see stay). `next`: the folders as they would be now; chats
 *  older than all that stand there (the next page) join at the end of their folder, and folders with only such chats at the end. */
export function stayFolders(shown: readonly Folder[], chats: readonly MenuChat[], next: readonly Folder[] = []): Folder[] {
  const fresh = new Map(chats.map((c) => [c.id, c]));
  const as = (list: readonly MenuChat[]) => list.map((c) => fresh.get(c.id) ?? c);
  const there = shown.flatMap((f) => [...f.recent, ...f.older]);
  const ids = new Set(there.map((c) => c.id));
  const last = Math.min(...there.flatMap((c) => c.row.at ?? []));
  const late = (f: Folder | undefined) => [...(f?.recent ?? []), ...(f?.older ?? [])].filter((c) => !ids.has(c.id) && c.row.at !== null && c.row.at <= last);
  const keys = new Set(shown.map((f) => f.key));
  return [
    ...shown.map((f) => ({ ...f, recent: as(f.recent), older: [...as(f.older), ...late(next.find((n) => n.key === f.key))] })),
    ...next.filter((f) => !keys.has(f.key) && late(f).length > 0 && late(f).length === f.recent.length + f.older.length),
  ];
}

/** Every word of the search, in the title, the folder, the Bot or the computer. */
export function matches(query: string, ...texts: readonly (string | undefined)[]): boolean {
  const text = texts.filter(Boolean).join('\n').toLowerCase();
  return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
}

/** A row's age, short, by the Hub's one count of time (kit formatAge). A clock a little ahead of this one reads as now. */
export const ageOf = (then: number | null, now: number): string | null =>
  then === null || !Number.isFinite(then) ? null : formatAge(Math.min(then, now), now);

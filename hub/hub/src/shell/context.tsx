// What the shell shows about the signed-in context: realms, computers, the account. AppShell mounts
// <LiveShellData> (live.tsx), which fills this from core; without a provider the shell shows an empty,
// non-switchable context (never fixture data).
// Ids here are opaque handles: the shell never shows a whole one (a realm missing from the list shows core's short id,
// shownRealmName in realmName.ts). This file stays react-only: @kit/hooks exports useShellData from it, and the hooks
// closure takes no core (kit/entries.closure.test.ts).
import { createContext, type ReactNode, useCallback, useContext } from 'react';
import type { AddressedTarget, ComputerShownState, ComputerStanding, ServerFacts, ServerPlace, UnseenReports } from '@core';
import type { ComputerLight } from '../kit/data/ComputerRow.pure';
import type { NeedNotice } from '../pages/notifications/needs';
import type { Due } from './needNotices.logic';

export type RealmColor = 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue' | 'purple' | 'pink';

export interface ShellRealm {
  id: string;
  name: string;
  color?: RealmColor;
  /** Computers in this realm, from the realm list's usage; null or absent while unknown, which
   *  shows nothing (an unknown count never reads as 0). */
  computers?: number | null;
}

export interface ShellComputer {
  id: string;
  /** The project it belongs to: with its id it says whether an address is this computer's (kit AddressCard). Never shown. */
  project?: string;
  /** That project's name, and the name its SSH is reached by: what a person may type or paste to find it (core whatText). */
  projectName?: string;
  ssh?: string;
  /** Where its programs are asked (core targetOfRow); absent while its row names no server: then nothing can be asked of it.
   *  Never put one together from `id` and `project`: a call without the server is refused unsent. */
  target?: AddressedTarget;
  name: string;
  /** Location line, e.g. "Singapore · sg-2". */
  location?: string;
  /** The server it runs on, as people call it, and its city (core computerServers); absent while the list does not tell. */
  server?: ServerPlace;
  /** What its row says of that server beside the name: kind, size, end of what is paid (core serverFacts), for the server's card. */
  serverFacts?: ServerFacts;
  /** Regional indicator flag emoji, e.g. "🇸🇬". */
  flag?: string;
  /** Where its server stands, in words: "Ashburn, US East" (kit placeLine). */
  place?: string;
  running?: boolean;
  /** Its state as every computer row shows it (core computerShownState); absent where only `running` is known. */
  state?: ComputerShownState;
  /** How it stands, in core's words (computerStanding): what a page says of one that is not running. */
  lifecycle?: ComputerStanding;
  /** It is being made and has not run yet: 'long' once that takes more than a minute (core useLongMaking). */
  making?: 'now' | 'long';
  /** The computer's own colour as `#RRGGBB` (core computerColor), or none when it has no valid one. */
  color?: string;
}

/** The state to show for a listed computer: its own, else what `running` says, else none (nothing is claimed). */
export const shownStateOf = (c: ShellComputer | undefined): ComputerShownState | undefined =>
  c?.state ?? (typeof c?.running === 'boolean' ? (c.running ? 'running' : 'stopped') : undefined);

/** `(state, id) => what its dot and word say`: the state, or 'silent' for one that runs and gave no answer when it was last asked.
 *  Only for what is drawn. What can be done with a computer follows its state: a silent one can still be opened and restarted. */
export function useComputerLight(): <S extends ComputerLight | undefined>(state: S, id: string | undefined) => S | 'silent' {
  const silent = useContext(SilentCtx);
  return useCallback((state, id) => (state === 'running' && id !== undefined && silent.includes(id) ? 'silent' : state), [silent]);
}

/** Whether any running computer gives no answer. */
export const useAnySilent = (): boolean => useContext(SilentCtx).length > 0;

/** A Bot as every list of the Hub shows it (menuWork.ts makes the rows, live.tsx reads them once for the menu, the phone and the pages). */
export interface ShellBot {
  key: string;
  name: string;
  realm: string;
  computer: string;
  /** Its computer's name from the same answer: `computers` holds only what the picker shows, a Bot's computer may not be there. */
  computerName?: string;
  role: string;
  /** It needs the person: itself, one of its tasks, a limit that is reached, or somebody who wants to talk to it. */
  waiting: boolean;
  /** Its turn runs, a message waits to be taken up, or agents work for it. */
  running: boolean;
  /** What it asks, when it says so. */
  ask: string;
  why: '' | 'answer' | 'tasks' | 'limit' | 'people';
  tasks: number;
  /** All its open agents, resting ones too, and how many of them need someone; undefined where it does not say. */
  open?: number | undefined;
  needs?: number | undefined;
  at: number | null;
}

export interface ShellData {
  realms: readonly ShellRealm[];
  /** Current realm id, or 'all'. */
  realmId: string;
  setRealm?: (id: string) => void;
  /** Tries to read the realm list again (its computer counts too): the realm menu and the phone sheet call it as they
   *  open, so counts follow a computer rented or deleted since. Fire and forget: a failed read keeps the counts shown,
   *  and an open while a read for the same context runs adds no request. */
  refreshRealms?: () => void;
  /** A realm switch core is running (it checks the realm before it switches): the realm it goes to, or 'all'. */
  switchingTo?: string;
  computers: readonly ShellComputer[];
  /** The realm's computer list is not known yet: `'loading'` before it answers (or while Try again reads it),
   *  `'unknown'` when the read failed or an empty page of a longer list answered. Absent once rows came or a whole
   *  list answered zero: only then is an empty `computers` "none" (an unknown list never reads as none). */
  computersRead?: 'loading' | 'unknown';
  /** `computers` may not be all of them: the list has more pages than were read. `setComputer` with an id that is not in it looks
   *  for it there, and shows none until it is found. */
  computersMore?: boolean;
  /** Reads the computer list again (the person's Try again; nothing retries on its own). Its promise settles when that
   *  read ends, so a caller knows its own attempt is over even when no loading render came between. */
  retryComputers?: () => Promise<unknown> | void;
  /** The computers that are starting and that the shell follows until they run (startingWatch.ts). A page waiting for one
   *  of these opens by itself, and only then says so. */
  startsWatched?: ReadonlySet<string>;
  computerId?: string;
  setComputer?: (id: string) => void;
  /** Show no computer ("All computers"): pages that list across computers show them all, the others ask for a pick. */
  clearComputer?: () => void;
  account?: { name: string; detail?: string };
  /** The only sign-out path (core wraps clearAuthTokens). */
  signOut?: () => void;
  /** Unread notification count for the bell. */
  unread?: number;
  /** The server stopped counting (summary is_capped): the count shows as "N+". */
  unreadCapped?: boolean;
  /** Bots waiting for the user: the sidebar badge and the phone bar's Bots dot. */
  botsWaiting?: number;
  /** Running hosts of the badge's reads, before the realm picker filters the list. */
  botHosts?: readonly { id: string; project: string; addressed: boolean; name?: string }[];
  /** Names from the same answer, including computers outside the picker's filtered view. One in another realm than the chosen one
   *  counts too (waitingChats.ts): it is in no other list here, so it brings that realm's name, what it asks and why it waits. */
  botsNeedingYou?: readonly (ReturnType<typeof import('@core/shell').useBotsNeedingYou>[number] & { computerName: string; elsewhere?: { realm: string; ask: string; why: Exclude<ShellBot['why'], ''> } })[];
  /** botsWaiting is only a lower bound (a computer past the first page, or one whose Bots read failed, may hold more):
   *  the badge shows "N+" and says "at least N". */
  botsWaitingAtLeast?: boolean;
  /** Bots whose last scheduled run nobody has looked at yet (core useUnseenReports): Home's line and the bell's entries. They count
   *  on the bell, but not in `unread`, which is the notices' own number. */
  reports?: UnseenReports;
  /** Chats that wait for the person on every running computer, without those of a Bot that is counted in `botsWaiting`: the two
   *  numbers together are how many need the person (waitingChats.ts). One in another realm than the chosen one counts too;
   *  `elsewhere` is that realm's name, said wherever the chat has a row. */
  waitingChats?: readonly { computer: string; id: string; realm: string; sid: string; title: string; elsewhere?: string }[];
  /** Not every running computer has answered yet: what waits or works may be shown, but no number of it, since it may still grow. */
  counting?: boolean;
  /** A computer failed, is silent or was not asked for its chats: the numbers are a lower bound and show as "N+". */
  chatsAtLeast?: boolean;
  /** The unread notices that need the person, and a payment that is due (needNotices.tsx): rows under "Needs you", each matter once. */
  needNotices?: readonly NeedNotice[];
  due?: Due;
  /** The plans or the wallet could not be read: no `due` then means "not known", and `due` is the last one known. */
  dueUnknown?: boolean;
  /** What needs the person and is no unread notice, beside Bots and chats: failed computers, a payment (needNotices.logic.ts). */
  needsBeside?: number;
  /** The notices or Billing have not answered yet: the bell has no number, since it may still grow. */
  bellCounting?: boolean;
  /** The notices that need the person did not answer in time: none being listed says nothing. */
  noticesUnread?: boolean;
  /** The running computers whose chat lists may be looked at, with what those reads are asked by (menuWork.ts useAllMenuChats). */
  chatHosts?: readonly { id: string; project: string; name: string; node: string; /** The realms it is in; null: not told. */ realms?: readonly string[] | null }[];
  /** The Bots of every running computer that has answered: the one reading of who waits and who works. */
  menuBots?: readonly ShellBot[];
  /** The open chats that ask the person something now, each as `<computer>|<realm>/<sid>` (ask useOpenGates): they know it before any
   *  list of chats has been read again, so every list counts them as waiting. */
  openGates?: ReadonlySet<string>;
}

const EMPTY: ShellData = { realms: [], realmId: 'all', computers: [] };

const Ctx = createContext<ShellData | null>(null);

const NONE: readonly string[] = [];
/** Beside the shell data and not in it: with many silent computers it changes again and again, and only what draws a computer's dot
 *  may be drawn for that, not all that reads the shell. */
const SilentCtx = createContext<readonly string[]>(NONE);

/** Of which running computers it is not known what waits there, by id. */
export interface ChatsUnheard {
  /** They did not answer, or ask for a password. */
  readonly unread: readonly string[];
  /** More run than are read, so these were not asked. */
  readonly unasked: readonly string[];
  /** One that came later is asked for the first time: its answer is waited for as long as the others' was. */
  readonly asking: boolean;
}
const ALL_HEARD: ChatsUnheard = { unread: NONE, unasked: NONE, asking: false };
/** Beside the shell data for the same reason: only a sentence that says there is nothing is drawn for it (heard.ts). */
const UnheardCtx = createContext<ChatsUnheard>(ALL_HEARD);
export const useChatsUnheard = (): ChatsUnheard => useContext(UnheardCtx);

/** Supplies the current shell data to navigation and page controls. `silent`: the running computers that gave no answer when they were
 *  asked for their Bots, by id (menuWork.ts useSilentComputers). Every dot of a computer takes it from here, through useComputerLight; a provider
 *  inside another one that does not name them keeps the outer ones. `unheard` goes the same way. */
export function ShellDataProvider({ value, silent, unheard, children }: { value: ShellData; silent?: readonly string[]; unheard?: ChatsUnheard; children: ReactNode }) {
  const outer = useContext(SilentCtx), outerUnheard = useContext(UnheardCtx);
  return <Ctx.Provider value={value}><SilentCtx.Provider value={silent ?? outer}><UnheardCtx.Provider value={unheard ?? outerUnheard}>{children}</UnheardCtx.Provider></SilentCtx.Provider></Ctx.Provider>;
}

/** Reads the shell data visible to this component. */
export function useShellData(): ShellData {
  return useContext(Ctx) ?? EMPTY;
}

/** A shell around this render (its top bar's computer list). A page drawn without one (alone in a test) has no list to
 *  speak for, so it never says "no computers". */
export function useInShell(): boolean {
  return useContext(Ctx) !== null;
}

/** Where a running realm switch goes: its row (none for All realms) and its name. `name` is null for a realm the
 *  shell has no row for (the switching words never show an id, not even a short one). Null without a switch. */
export function switchTarget(d: ShellData, allName: string): { realm?: ShellRealm; name: string | null } | null {
  if (d.switchingTo === undefined) return null;
  if (d.switchingTo === 'all') return { name: allName };
  const realm = d.realms.find((r) => r.id === d.switchingTo);
  return { realm, name: realm?.name ?? null };
}

/** A badge count, one format everywhere (bell, sidebar, Inbox tab): over 99 or capped shows "99+" / "N+". */
export function countText(n: number, capped = false): string {
  return capped || n > 99 ? `${Math.min(n, 99)}+` : String(n);
}

/** What the bell and the Notifications entry count, and what stands in the bell's window: what needs the person (Bots, chats, failed
 *  computers, a payment, notices; each matter once), the other unread notices, and the Bots with a report nobody has looked at.
 *  undefined while none is known, or while a part of it is still being counted. */
export function bellCount(d: ShellData): number | undefined {
  if (d.counting || d.bellCounting) return undefined;
  // As core's unseenBots counts: a Bot stands in one of the two lists.
  const fresh = (d.reports?.rows.length ?? 0) + (d.reports?.wrote?.length ?? 0);
  const extra = fresh + (d.waitingChats?.length ?? 0) + (d.botsWaiting ?? 0) + (d.needsBeside ?? 0);
  return d.unread === undefined && extra === 0 ? undefined : (d.unread ?? 0) + extra;
}

/** The bell's number is a lower bound: the server stopped counting, or a computer did not say what waits there. */
export const bellAtLeast = (d: ShellData): boolean => !!d.unreadCapped || !!d.chatsAtLeast || !!d.botsWaitingAtLeast;

/** Up to two initials for the account avatar ("Ada Lovelace" → "AL"); "?" without a name. */
export function initials(name: string | undefined): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  const out = parts.slice(0, 2).map((p) => Array.from(p)[0] ?? '').join('').toUpperCase();
  return out || '?';
}

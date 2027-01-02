// What is new in a chat the person is not looking at: a Bot's message nobody has seen (the agent says it, core/botReports.ts) and an
// agent's chat that went on while the person was elsewhere. One reading for every place that shows the dot: the menu, the sign of AI &
// Bots, the bell's window and the title of a tab in the background.
import { type RefObject, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { api, chatSeenRoute, unseenBots, useCore, type UnseenReport } from '@core';
import { useVisible } from '@core/shell';
import { useAskDock } from '@kit/ask';
import { usePathname, useSearch } from '@kit/nav';
import { cleanAgentText, scrubSecrets } from '@kit';
import { chatEnd, useEndLook } from '@kit/endShown';
import { useDockChat } from '../ask/dockState';
import { useShellData, type ShellData } from './context';
import { useAllMenuChats, useChatGone } from './menuWork';

const listeners = new Set<() => void>();
const listen = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const tell = () => { for (const l of [...listeners]) l(); };

/** The agents' chats that are new, by the id the menu knows them by: `<computer>|<realm>/<sid>`. Where the agent keeps it (`chat_unseen`:
 *  its rows name their last turn) it is the agent's word, the same on every device. With an older agent it is only what this tab has
 *  watched itself: a chat it saw at work that came to rest while the person was elsewhere. Never a guess from times. */
let chats: ReadonlySet<string> = new Set();
/** The ones of them that are told: on a computer that runs, in the realm that is shown. Only these have a row that opens them; the others
 *  are kept, and told again when their computer or their realm is back. */
let told = chats;
const chatsNow = () => told;
/** The row each of them had last: one that has fallen past the first page of its computer's list is still opened and read. */
const lastRow = new Map<string, MenuChat>();
/** `hosts`: the computers whose chats are read; not known: none is left out. */
interface Place { readonly hosts: ReadonlySet<string> | undefined; readonly realm: string }
function toldOf(all: ReadonlySet<string>, { hosts, realm }: Place): ReadonlySet<string> {
  const now = [...all].filter((id) => {
    const [computer = '', rest = ''] = id.split('|');
    return (!hosts || hosts.has(computer)) && (realm === 'all' || rest.startsWith(`${realm}/`));
  });
  return now.length === told.size && now.every((id) => told.has(id)) ? told : new Set(now);
}
export const useNewChats = (): ReadonlySet<string> => useSyncExternalStore(listen, chatsNow, chatsNow);

const NO_BOTS: readonly UnseenReport[] = [];
let bots = NO_BOTS;
const botsNow = () => bots;
/** The Bots with a message nobody has seen, without the one in front: what it says is on the screen. */
export const useNewBots = (): readonly UnseenReport[] => useSyncExternalStore(listen, botsNow, botsNow);

const countNow = () => bots.length + told.size;
/** How many Bots and chats are new. Kept outside the shell's data, as all of this is: the tab's title is set above it. */
export const useNewsCount = (): number => useSyncExternalStore(listen, countNow, countNow);

export interface WatchedChat {
  readonly id: string;
  readonly computer: { readonly id: string };
  readonly active: boolean;
  /** Its list is too old to say who works. */
  readonly old: boolean;
  /** Its last turn that ended, and whether that is unseen, where the agent keeps it. */
  readonly turn?: string | undefined;
  readonly unseen: boolean;
}
/** What this tab knows: the chats it saw at work since the person last looked, and the turns that were on its screen. */
export interface Watched { readonly worked: Set<string>; readonly looked: Map<string, string> }

/** The next set of new chats. `here`: on the screen now. */
export function nextNew(was: ReadonlySet<string>, seen: Watched, rows: readonly WatchedChat[], here: (id: string) => boolean): ReadonlySet<string> {
  const keeps = new Set(rows.flatMap((c) => (c.turn ? [c.computer.id] : [])));
  const now = new Set(was);
  for (const c of rows) {
    if (keeps.has(c.computer.id)) {
      seen.worked.delete(c.id);
      if (c.unseen && !here(c.id) && (!c.turn || seen.looked.get(c.id) !== c.turn)) now.add(c.id);
      else now.delete(c.id);
    } else if (c.active) seen.worked.add(c.id);
    // Ended in front of the person: kept until its end was really on the screen (useLook), else it is new as they leave.
    else if (!c.old && !here(c.id) && seen.worked.delete(c.id)) now.add(c.id);
    if (here(c.id)) now.delete(c.id);
  }
  return now.size === was.size && [...now].every((id) => was.has(id)) ? was : now;
}

/** The Bot whose messages are on the screen now, by its key. */
function useBotInFront(): string | null {
  const path = usePathname(), search = useSearch(), visible = useVisible();
  return visible && path === '/bots' && search.sel && (!search.tab || search.tab === 'activity') ? search.sel : null;
}

/** The first words of such a message as one plain line; its title where it has none. */
export function newsLine({ report }: UnseenReport): string {
  const plain = (s: string) => cleanAgentText(scrubSecrets(s)).text.replace(/\s+/g, ' ').trim().slice(0, 200);
  return plain(report.firstLine) || plain(report.title);
}

type MenuChat = ReturnType<typeof useAllMenuChats>[number];
type Host = NonNullable<ShellData['chatHosts']>[number];

/** One place where a chat is read (its page, the window at the side): once its end has stood there a moment it is no longer new, and
 *  where the agent keeps that, it is told, so the dot goes on every device. */
function useLook(chat: MenuChat | undefined, host: Host | undefined, seen: RefObject<Watched>, put: (next: ReadonlySet<string>) => void): void {
  const turn = chat?.turn, computer = chat && new URLSearchParams(chat.tail.split('?')[1]).get('computer');
  useEndLook(chat && computer ? chatEnd({ computer, realm: chat.realm, sid: chat.sid }) : null, `${chat?.id} ${Number(chat?.active)}${Number(chat?.unseen)}${Number(!!host)}`, () => {
    if (!chat) return;
    // Gone on working when the person leaves, the next list says so and it is watched again.
    seen.current.worked.delete(chat.id);
    if (chats.has(chat.id)) put(new Set([...chats].filter((x) => x !== chat.id)));
    if (!turn || !chat.unseen || !host || seen.current.looked.get(chat.id) === turn) return;
    seen.current.looked.set(chat.id, turn);
    void api(chatSeenRoute, { params: { id: chat.sid }, realm: chat.realm, target: { project: { id: host.project }, container: { id: host.id, server_name: host.node } }, body: { turn_id: turn } })
      // Not told: new again at the next list, until somebody looks once more.
      .catch(() => { seen.current.looked.delete(chat.id); });
  }, turn);
}

/** Watches the chats and keeps what is new. Draws nothing; once in each shell (AppShell, TermShell). */
export function NewsWatch(): null {
  const core = useCore();
  const { reports, chatHosts, realmId } = useShellData();
  const rows = useAllMenuChats();
  const front = useBotInFront();
  const path = usePathname(), { computer, realm, idend } = useSearch();
  const visible = useVisible();
  const dock = useAskDock(), beside = useDockChat();
  const seen = useRef<Watched>({ worked: new Set(), looked: new Map() });
  const owner = core.account ?? '';
  const place = useRef<Place>({ hosts: undefined, realm: 'all' });
  const put = (next: ReadonlySet<string>) => {
    chats = next;
    const now = toldOf(next, place.current);
    if (now !== told) { told = now; tell(); }
  };
  const running = chatHosts?.map((h) => h.id).join(' ');
  useLayoutEffect(() => {
    place.current = { hosts: running === undefined ? undefined : new Set(running.split(' ')), realm: realmId };
    put(chats);
  }, [running, realmId]);
  // Another account: nothing of the last one stays. The chats of another realm do: their ids name it.
  useLayoutEffect(() => {
    seen.current = { worked: new Set(), looked: new Map() };
    put(new Set());
    return () => { chats = told = new Set(); lastRow.clear(); bots = NO_BOTS; tell(); };
  }, [owner]);
  useLayoutEffect(() => {
    const now = unseenBots(reports).filter((r) => r.key !== front);
    if (now.length || bots.length) { bots = now.length ? now : NO_BOTS; tell(); }
  }, [reports, front, owner]);
  const listed = new Set(rows.map((c) => c.id));
  const known = [...rows, ...[...lastRow.values()].filter((c) => chats.has(c.id) && !listed.has(c.id))];
  const sid = visible ? /^\/ai\/c\/([^/]+)$/.exec(path)?.[1] : undefined;
  // Two computers that this address could mean: none is taken, as the page itself takes none.
  const pages = sid ? known.filter((c) => {
    const q = new URLSearchParams(c.tail.split('?')[1]);
    return c.tail.startsWith(`/c/${sid}?`) && q.get('realm') === realm && q.get('computer') === computer && (!idend || c.computer.id.endsWith(idend));
  }) : [];
  const page = pages.length === 1 ? pages[0] : undefined;
  // The chat in the window at the side is read there as on its own page.
  const side = visible && dock.isOpen && beside ? known.find((c) => c.id === beside) : undefined;
  const open = page?.id, near = side?.id;
  const sig = rows.map((c) => `${c.id} ${Number(c.active)}${Number(c.old)}${Number(c.unseen)} ${c.turn ?? ''}`).join('\n');
  useEffect(() => {
    const here = (id: string) => id === open || id === near;
    // One that is new and was opened a moment ago stays new until it has been looked at (below).
    put(nextNew(chats, seen.current, rows.filter((c) => !(here(c.id) && chats.has(c.id))), here));
    for (const c of rows) if (chats.has(c.id)) lastRow.set(c.id, c);
    for (const id of lastRow.keys()) if (!chats.has(id)) lastRow.delete(id);
  }, [sig, open, near]); // eslint-disable-line react-hooks/exhaustive-deps -- `sig` is all that is read of the rows
  // Deleted elsewhere: nothing is left to open, so nothing is new.
  const isGone = useChatGone();
  const gone = [...chats].filter((id) => {
    const [computer = '', rest = ''] = id.split('|'), cut = rest.indexOf('/');
    return isGone(computer, rest.slice(0, cut), rest.slice(cut + 1), 0);
  }).join('\n');
  useEffect(() => {
    if (!gone) return;
    const ids = new Set(gone.split('\n'));
    for (const id of ids) seen.current.worked.delete(id);
    put(new Set([...chats].filter((id) => !ids.has(id))));
  }, [gone]);
  const hostOf = (c: MenuChat | undefined) => c && chatHosts?.find((h) => h.id === c.computer.id);
  useLook(page, hostOf(page), seen, put);
  useLook(side, hostOf(side), seen, put);
  return null;
}

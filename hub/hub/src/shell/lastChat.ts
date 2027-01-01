// The latest chat (the sign AI & Bots opens the overview, areaLinks.ts). The one open now; else the one last open in this tab, as long as it can be shown (its realm is
// the one shown, its computer runs, nobody deleted it); else the one something happened in last, a Bot's or an agent's alike. New
// only where there is no chat at all. Bare /ai, the jump key and the search all take it from here.
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { computersByHandle } from '@core';
import { useMissingChats } from '@kit/agent/missingChat';
import type { PageManifest } from '@kit/page';
import { useBarePath, useGo, useLiveRoute, useLocationHash, usePathname, useSearch } from '@kit/nav';
import { shownStateOf, useShellData } from './context';
import { accountMark } from './entryOwner';
import { botHref, useAllMenuChats, useBotGone, useChatGone, useMenuBots } from './menuWork';
import { useLastPlaces } from './way/way';

type Pages = readonly PageManifest[];
const has = (pages: Pages, id: string) => pages.some((p) => p.id === id);
const AI = '/ai';
const BOTS = '/bots';
const NEW = AI + '/new';
/** What an agent's chat is found by; windows and details of it are not reopened. */
const NAMES = ['computer', 'realm', 'idend'] as const;

/** The session id in an agent's chat's path. */
const sidOf = (path: string) => decodeURIComponent(path.slice(AI.length + 3));

/** The chat an address shows, as the shortest address that opens it; null for any other page of the area. */
export function chatAt(address: string): string | null {
  const [path = '', query = ''] = (address.split('#')[0] ?? '').split('?');
  const q = new URLSearchParams(query);
  if (/^\/ai\/c\/[^/]+$/.test(path)) {
    const kept = NAMES.flatMap((k) => { const v = q.get(k); return v ? [[k, v]] : []; });
    return kept.length ? path + '?' + new URLSearchParams(kept).toString() : path;
  }
  const sel = q.get('sel');
  return path === BOTS && sel && q.get('drawer') !== 'new' ? BOTS + '?sel=' + encodeURIComponent(sel) : null;
}

// The chats opened in this tab, the latest first. The way back's own list folds a Bot and the list one went on to into one place.
const KEPT = 12;
let opened: { mark: string | null; to: string; at: number }[] = [];
/** Chats their own page sent the person away from: deleted, or not to be shown. Opened again, one counts again. */
const left = new Set<string>();
export function openedChat(to: string): void {
  const mark = accountMark();
  left.delete(to);
  opened = [{ mark, to, at: Date.now() }, ...opened.filter((x) => x.mark === mark && x.to !== to)].slice(0, KEPT);
}
export function forgetChats(): void {
  opened = [];
  left.clear();
}

interface LastChat {
  /** Where AI & Bots leads; undefined while nothing is known yet. */
  href: string | undefined;
  /** The chat something happened in last, of those known so far. */
  soFar: string | undefined;
}

function useLastChat(pages: Pages): LastChat {
  const data = useShellData();
  const visits = useLastPlaces();
  const bots = useMenuBots();
  const chats = useAllMenuChats();
  const botGone = useBotGone();
  const chatGone = useChatGone();
  const missing = useMissingChats();
  const ai = has(pages, 'ai'), page = has(pages, 'bots');
  const shown = (realm: string) => data.realmId === 'all' || realm === data.realmId;
  const runs = (id: string) => {
    const state = shownStateOf(data.computers.find((c) => c.id === id));
    return state === undefined || state === 'running';
  };
  const opens = (to: string, at: number): boolean => {
    if (left.has(to)) return false;
    const [path = '', query = ''] = to.split('?');
    const q = new URLSearchParams(query);
    if (path === BOTS) {
      const key = q.get('sel') ?? '', [computer = '', realm = ''] = key.split('~');
      return page && shown(realm) && runs(computer) && !botGone(key);
    }
    const realm = q.get('realm') ?? '', end = q.get('idend') ?? '';
    if (!ai || !shown(realm) || missing.has(sidOf(path))) return false;
    // The computers are not known yet: nothing speaks against it.
    if (!data.computers.length) return true;
    const on = computersByHandle(data.computers, q.get('computer') ?? '').filter((c) => c.id.endsWith(end));
    return on.length > 0 && on.every((c) => runs(c.id) && !chatGone(c.id, realm, sidOf(path), at));
  };
  const mark = accountMark();
  const been = [...opened.filter((x) => x.mark === mark), ...visits.flatMap((x) => { const to = chatAt(x); return to ? [{ to, at: 0 }] : []; })];
  const last = been.find((x) => opens(x.to, x.at))?.to;
  const soFar = [
    ...(ai ? chats.map((c) => ({ at: c.at, href: AI + c.tail })) : []),
    // A computer's list names its Bots of every realm.
    ...(page ? bots.filter((b) => shown(b.realm)).map((b) => ({ at: b.at ?? 0, href: botHref(BOTS, b.key, b.realm, data.realmId) })) : []),
  ].filter((x) => !left.has(chatAt(x.href) ?? '')).reduce<{ at: number; href: string } | undefined>((x, y) => (!x || y.at > x.at ? y : x), undefined)?.href;
  const reading = !!data.counting || data.computersRead === 'loading';
  return { href: last ?? (reading ? undefined : soFar ?? (ai ? NEW : BOTS)), soFar };
}

/** The address of the page shown, when that is a chat. */
function useOpenChat(): { chat: string | null; address: string } {
  const path = usePathname();
  const asked = new URLSearchParams(Object.entries(useSearch()).flatMap(([k, v]) => (v === undefined || v === null ? [] : [[k, String(v)]]))).toString();
  const address = asked ? path + '?' + asked : path;
  return { chat: chatAt(address), address };
}

/** The address of the latest chat. From an open chat it leads nowhere else: what is typed there stays. */
function useWorkHref(pages: Pages): string {
  const { href } = useLastChat(pages);
  const { chat, address } = useOpenChat();
  const missing = useMissingChats();
  // A page that says its chat is not there is no chat to stay in.
  if (!chat || (chat.startsWith(AI) && missing.has(sidOf(chat.split('?')[0]!)))) return href ?? (has(pages, 'ai') ? AI : BOTS);
  // A Bot's other places (Tasks, Files, Settings) lead to its chat.
  return chat.startsWith(BOTS) && /[?&](tab|settings|do|wsel)=/.test(address) ? chat : address;
}

/** The writing field of the open chat, for a press on the sign of the area one is in. */
export function focusChatBox(): void {
  document.querySelector<HTMLElement>('#hub-main [data-composer-lane] textarea, #hub-main [data-composer-lane] [role="textbox"]')?.focus();
}

/** So long the chats of all computers are waited for; after it the latest of those that answered is taken. */
const WAIT_MS = 2500;

/** Bare /ai is no page of its own in the browser: it leads on to the chat. Also remembers the chats opened. */
function useLandOnChat(pages: Pages, on: boolean): void {
  const { chat, address } = useOpenChat();
  const hash = useLocationHash();
  const go = useGo();
  const live = useLiveRoute();
  const bare = on && address === AI && !hash;
  const before = useRef<string | null>(null);
  // Set while drawing, before the chat is looked for: a page that sends the person here has nothing more to show of its chat.
  if (bare && before.current) { left.add(before.current); before.current = null; }
  const { href, soFar } = useLastChat(pages);
  useLayoutEffect(() => {
    before.current = chat;
    if (chat) openedChat(chat);
  }, [chat]);
  const [late, setLate] = useState(false);
  useEffect(() => {
    setLate(false);
    if (!bare) return undefined;
    const id = setTimeout(() => setLate(true), WAIT_MS);
    return () => clearTimeout(id);
  }, [bare]);
  const to = bare ? href ?? (late ? soFar : undefined) : undefined;
  useEffect(() => {
    if (to && live() === AI) go(to, { replace: true });
  }, [to, go, live]);
}

// The latest chat follows the chats of every computer, the Bots, the places visited and the address with all it asks. So that not the
// whole frame and the menu are drawn at each of these, one part that draws nothing reads them (LatestChat) and tells the result here.
let work: string | undefined;
const heard = new Set<() => void>();
const listen = (f: () => void) => { heard.add(f); return () => void heard.delete(f); };
const workNow = () => work;
function tellWork(to: string | undefined): void {
  if (to === work) return;
  work = to;
  for (const f of [...heard]) f();
}

/** Stands once in the frame: keeps the address of the latest chat, and leads bare /ai on to it. */
export function LatestChat({ pages, on, lands }: { pages: Pages; on: boolean; /** Not while a link's realm is waited for. */ lands: boolean }): null {
  useLandOnChat(pages, lands);
  const to = useWorkHref(pages);
  useLayoutEffect(() => {
    tellWork(on ? to : undefined);
    return () => tellWork(undefined);
  }, [to, on]);
  return null;
}

/** The address of the latest chat, as LatestChat found it; undefined where none stands. */
export const useLatestWork = (): string | undefined => useSyncExternalStore(listen, workNow, workNow);

/** Where bare /ai leads now, asked when somebody goes there; every other address stays as it is. */
export const toLatestChat = (to: string): string => (to === AI ? work ?? to : to);

/** True while the chat bare /ai leads to is being found, so that no empty page shows first. */
export const useBareChat = (on: boolean): boolean => useBarePath(AI) && on;

/** Whether a link leads to the very address that is open: a press on it then opens nothing and adds no step to go back over. */
export function useIsHere(to: string): boolean {
  return useOpenChat().address === to;
}

// The way back: one trail of places per browser tab, kept over a reload, and the hooks around it. The browser's own Back is
// never replaced: every step here goes to an entry the browser already has, so both lead to the same places.
import { useCallback, useEffect, useLayoutEffect, useMemo, useSyncExternalStore } from 'react';
import { useRouter } from '@tanstack/react-router';
import { computerHandle, computerSel, useCore } from '@core';
import { onBeforeAuthPurge } from '@core/session';
import { keptScroll, useGo, useLocationEntry, usePathname, useSearch } from '@kit/nav';
import { closeToast, showToast } from '@kit/states/Toast';
import { makeT, useStrings } from '@kit/strings';
import { useWindowTitleState, type WindowTitleState } from '@kit/windowTitle';
import { useShellData } from '../context';
import { accountMark } from '../entryOwner';
import { useMenuBots, useMenuChats, botHref } from '../menuWork';
import { pageSign } from '../nav';
import { openedProgram } from '../openedFrom';
import { segment, usePageLink, useServedPages } from '../pageLinks';
import { placeOf, sameThing } from '../bar/find/find.pure';
import { around, hereAt, lastLeft, leftAt, listsAll, move, openIn, parseTrail, saysAll, type Place, type Sign, type Trail } from './way.pure';
import { listenSaid, saidNow, saidRev, type Here } from './here';
import { followBackPress, followScroll, forgetLeft, leftScroll, noteLeft, readAgain, restoreScroll, startAtTop, wasBackPress } from './scroll';
import strings from './strings.en.json';

const KEPT = 'hub_way_v1';
/** The mark on a browser entry made because the person changed the realm or computer on the page. */
export const SWITCHED = 'hubSwitched';
/** How long a step back tries to bring the realm and computer back before it leaves them. */
const OWED_MS = 15_000;

interface Owed { realm: string; computer: string | null; until: number; asked?: boolean; sought?: boolean;realmWas: boolean; computerWas: boolean }

let trail: Trail | null = null;
/** The address shown, with its realm, and its computer unless it lists those of every one: what noteLeft keeps the scroll of when it is left. */
let spotNow: string | null = null;
type SpotParts = [realm: string, computer: string | null, address: string, asked: [string, string][]];
const spotOf = (realm: string, computer: string | null, address: string, path: string, asked: Record<string, string>): string =>
  JSON.stringify([realm, listsAll(path, asked) ? null : computer, address, Object.entries(asked).sort(([a], [b]) => (a < b ? -1 : 1))] satisfies SpotParts);
/** The same without the page of a long table (kit useDataView: ?page=, or with the table's own beginning, ?docpage=). */
const withoutPage = (spot: string): string => {
  const [realm, computer, address, asked] = JSON.parse(spot) as SpotParts;
  return JSON.stringify([realm, computer, address, asked.filter(([k]) => !k.endsWith('page'))]);
};
let read = false;
let owed: Owed | null = null;
/** The notice of the last step back, to take it away again. */
let saidKey: string | undefined;
/** What the page left had said of itself: it says nothing of the place one has just come to. */
let titleLeft: WindowTitleState | null = null;
let went: -1 | 0 | 1 = 0;
/** A link may choose its computer or realm in the moment before it leads away (the menu's parts of a computer): the place left keeps what it had. */
const SWAP_MS = 1000;
/** A tab pressed is drawn within this. */
const DRAWN_MS = 400;
let swapped: { key: string; at: number; realm: string; computer: string | null; spot: string | null } | null = null;
let coming: { href: string; here: Here } | null = null;
let seed: { key: string; here: Here } | null = null;
const told = new Set<() => void>();
const listen = (f: () => void) => { told.add(f); return () => void told.delete(f); };
const tell = () => { for (const f of [...told]) f(); };

function keep(next: Trail | null): void {
  if (next === null) { forgetLeft(); spotNow = null; }
  if (next === trail) return;
  trail = next;
  tell();
}
function store(): void {
  const mark = accountMark();
  try {
    if (trail && mark) window.sessionStorage.setItem(KEPT, JSON.stringify({ mark, trail }));
    else window.sessionStorage.removeItem(KEPT);
  } catch { /* storage refused or full: the trail lives in this page only */ }
}
function stored(i: number, key: string): Trail | null {
  try {
    return parseTrail(window.sessionStorage.getItem(KEPT), accountMark(), i, key);
  } catch {
    return null;
  }
}

/** Goes to a place and says at once what it is called. A plain link to it is a jump too; this one never shows another name first. */
export function useJump(): (href: string, here?: Here) => void {
  const go = useGo();
  return useCallback((href, here) => {
    coming = here ? { href, here } : null;
    go(href);
  }, [go]);
}

/** Runs `change` (another realm or computer) as a jump of its own, so the way back leads to the one before. */
export function useSwitchHere(): (change: () => void) => void {
  // Drawn alone, without the Hub around it, there is no way back to keep: then it only changes.
  const router = useRouter({ warn: false }) as ReturnType<typeof useRouter> | undefined;
  return useCallback((change) => {
    if (!router) return change();
    const { href } = router.history.location;
    void router.navigate({ href, state: { [SWITCHED]: Date.now() + Math.random() }, resetScroll: false } as never);
    change();
  }, [router]);
}

/** The part of a path below its page. */
const below = (path: string): string => path.split('/').slice(2).filter(Boolean).join('/');

/** What the shell itself knows of the place shown; `sure` when it is the thing's own name and not only its page's. */
function useShown(): { name: string; sign: Sign; sure: boolean; whole?: boolean } {
  const t = useStrings(strings);
  const pages = useServedPages();
  const path = usePathname();
  const search = useSearch();
  const data = useShellData();
  const bots = usePageLink('bots'), ai = usePageLink('ai');
  const menuBots = useMenuBots(), menuChats = useMenuChats();
  const open = openIn(search, below(path));
  const page = pages?.find((p) => segment(p.path) === (segment(path) || 'overview'));
  const own = page ? makeT(page.strings)(page.nav?.label ?? page.title) : segment(path) || 'overview';
  const sign: Sign = { kind: 'sign', sign: pageSign[page?.id ?? ''] ?? 'hub' };
  const at = `${path}?${new URLSearchParams(search).toString()}`;
  // A computer's program fills the page: opened from the Board it leads back to the Board, from its computer to that.
  const program = openedProgram(path);
  if (program) {
    const c = data.computers.find((x) => computerHandle(x) === program.handle);
    const computer = c?.name ?? program.handle.split('.')[0]!;
    const name = program.program === 'terminal' ? t('program.terminal', { computer }) : program.program === 'display' ? t('program.display', { computer }) : t('program.other', { computer });
    return { name, sign: c ? { kind: 'computer', name: c.name, color: c.color } : sign, sure: true, whole: true };
  }
  if (page?.id === 'files' && open.file) return { name: open.file, sign, sure: true };
  if (page?.id === 'computers' && open.thing) {
    const c = data.computers.find((x) => computerSel(x) === open.thing || computerHandle(x) === open.thing || x.id === open.thing);
    if (c) return { name: c.name, sign: { kind: 'computer', name: c.name, color: c.color }, sure: true };
  }
  const bot = bots && menuBots.find((b) => sameThing(botHref(bots.href, b.key, b.realm, data.realmId), at));
  if (bot) return { name: bot.name, sign: { kind: 'bot', name: bot.name }, sure: true };
  const chat = ai && menuChats.find((c) => sameThing(ai.href + c.tail, at));
  if (chat) return { name: chat.title, sign: { kind: 'agent' }, sure: true };
  return { name: own, sign, sure: false };
}

/** Keeps the trail. Runs once, in the top bar, which every page has. */
export function useKeepTrail(): void {
  const t = useStrings(strings);
  const router = useRouter();
  const key = useLocationEntry();
  const address = usePathname();
  const path = segment(address) || 'overview';
  const pageId = useServedPages()?.find((p) => segment(p.path) === path)?.id;
  const search = useSearch();
  const data = useShellData();
  const account = useCore().account;
  const shown = useShown();
  const title = useWindowTitleState();
  const rev = useSyncExternalStore(listenSaid, saidRev, saidRev);
  const { computerId, computersRead, computersMore, realmId, computers, realms, setRealm, setComputer, clearComputer } = data;
  const computer = computerId ?? (computersRead === undefined ? '' : null);
  const asked = JSON.stringify(search);
  const under = below(address) !== '';
  const name = shown.name, sign = JSON.stringify(shown.sign), open = JSON.stringify(openIn(search, below(address))), sure = shown.sure, fills = shown.whole;
  useLayoutEffect(() => {
    if (!account) {
      keep(null);
      store();
      return;
    }
    const said = saidNow();
    const state = router.history.location.state as { __TSR_index?: number; __TSR_key?: string; key?: string; [SWITCHED]?: number };
    // The history is ahead of what is drawn: this runs again for the new entry in a moment.
    if ((state.__TSR_key ?? state.key ?? '') !== key) return;
    const i = state.__TSR_index ?? 0;
    if (!read) {
      read = true;
      // A sign-out takes the names along, before the next page loads.
      try { onBeforeAuthPurge(() => { keep(null); store(); }); } catch { /* no auth layer: the account's mark still refuses them */ }
      trail = stored(i, key);
    }
    const before = trail;
    const at = before ? hereAt(before) : -1;
    const moved = before !== null && !(before.cur === i && before.keys[i] === key);
    const step = moved && before.keys[i] === key && before.cur !== i;
    if (moved && !step && before.cur !== i) owed = null;
    if (moved && !step) seed = coming && coming.href === router.history.location.href ? { key, here: coming.here } : null;
    const mine: Here = { ...(seed?.key === key ? seed.here : {}), ...(said?.key === key ? said.here : {}) };
    if (moved) titleLeft = title;
    const own = title !== titleLeft && !title.neutral ? title.detail : null;
    const things = JSON.parse(open) as Record<string, string>;
    const ownSign: Sign | undefined = own && things.thing ? (path === 'bots' ? { kind: 'bot', name: own } : path === 'ai' ? { kind: 'agent' } : undefined) : undefined;
    // A name told once stays the place's name while its page is only being drawn again.
    const same = !moved && !sure && !own && before && before.list[at] && JSON.stringify(before.list[at].open) === open && before.list[at].path === path ? before.list[at] : null;
    const cur = before?.list[at];
    if (!moved && cur && !owed && computer !== null && (cur.realm !== realmId || (cur.computer !== null && cur.computer !== computer))) swapped = { key, at: Date.now(), realm: cur.realm, computer: cur.computer, spot: spotNow };
    const just = swapped;
    const left = moved && !step && before && just && just.key === before.keys[before.cur] && Date.now() - just.at < SWAP_MS ? just : null;
    if (moved) swapped = null;
    const since = left && before ? { ...before, list: before.list.map((p, n) => (n === at ? { ...p, realm: left.realm, computer: left.computer } : p)) } : before;
    const next = move(since, {
      i, key, path, to: placeOf(address, JSON.parse(asked) as Record<string, string>), open: JSON.parse(open) as Record<string, string>, realm: realmId, computer, at: Date.now(), lists: listsAll(path, JSON.parse(asked) as Record<string, string>),
      name: mine.name ?? (fills ? name : own ?? same?.name ?? name), sign: mine.sign ?? ownSign ?? same?.sign ?? (JSON.parse(sign) as Sign), ...(mine.whole || fills || under ? { whole: true } : {}),
    }, { owed: owed !== null, split: state[SWITCHED] !== undefined });
    const to = hereAt(next);
    if (moved) went = step ? (i < before.cur ? -1 : 1) : 0;
    const place = next.list[to]!;
    if (step && to !== at) {
      owed = { realm: place.realm, computer: place.computer, until: Date.now() + OWED_MS, realmWas: place.realm !== realmId, computerWas: place.computer !== null && place.computer !== computer && !saysAll(place) };
      restoreScroll(place.scroll, pageId);
    }
    // An arrow back inside a page makes a new entry, and still leads to a place one was at: its list stands where it was left.
    // From one thing to the one beside it (the arrows of a reader) is no way back.
    const spot = spotOf(realmId, computer, address, path, JSON.parse(asked) as Record<string, string>);
    // The arrows under a long table turn its pages: another page of it starts at its top.
    const turned = spotNow !== null && spotNow !== spot && withoutPage(spotNow) === withoutPage(spot);
    // A link that chose its computer just before it led away: what was scrolled is the list of the computer before.
    const leaves = left ? left.spot : spotNow;
    if (moved && cur && leaves !== null && leaves !== spot) noteLeft(leaves, cur.scroll);
    spotNow = spot;
    const aside = things.thing !== undefined && cur?.open.thing !== undefined && cur.path === path;
    const arrow = moved && !step && wasBackPress() && !aside && !turned;
    const again = arrow && place.from === i ? leftAt(before, place) : undefined;
    const list = arrow ? leftScroll(spot) ?? again?.scroll : undefined;
    if (list) restoreScroll(list, pageId);
    // A thing opened from its list on the same page, another thing, or the list again: it starts at its top, not where the one before
    // was scrolled to. Tabs, filters and windows of the same thing stay where they are, and so do a thing that opens in its own row
    // (its entry is replaced, no new one) and every move made with keepScroll.
    else if (moved && !step && before.cur !== i && !keptScroll(key) && cur?.path === path && cur.open.thing !== things.thing) {
      startAtTop((then, justBefore) => {
        const offs = [
          router.subscribe('onResolved', justBefore),
          router.subscribe('onRendered', ({ toLocation }) => then((toLocation.state.__TSR_key ?? toLocation.state.key ?? '') === key)),
        ];
        return () => offs.forEach((off) => off());
      });
    }
    const gone = said?.key === key && said.here.gone === true;
    const change = { ...(gone && !place.gone ? { gone } : {}), ...(list ? { scroll: list } : {}) };
    keep(Object.keys(change).length ? { ...next, list: next.list.map((p, n) => (n === to ? { ...p, ...change } : p)) } : next);
    store();
    // Back led to something that is no more: on to the place before it.
    if (gone && went !== 0) {
      const { back, ahead } = around(trail);
      const on = went < 0 ? back[0] : ahead[0];
      if (on) router.history.go(on.stood - i);
    }
  }, [account, router, key, address, path, pageId, asked, open, realmId, computer, name, sign, sure, fills, under, rev, title]);
  // Brings back the realm, then the computer, of the place a step led to, and says so once.
  useEffect(() => {
    const o = owed;
    if (!o) return;
    if (Date.now() > o.until) { owed = null; return; }
    if (o.realm !== realmId) {
      if (!setRealm) owed = null;
      else if (!o.asked) { o.asked = true; setRealm(o.realm); }
      return;
    }
    if (o.computer !== null && o.computer !== (computerId ?? '')) {
      if (o.computer === '') clearComputer?.();
      else if (computers.some((c) => c.id === o.computer)) setComputer?.(o.computer);
      // On a later page of a long list, perhaps: asked for once, and none is shown until it is found. A pick made meanwhile stands.
      else if (o.sought) { if (computerId) { owed = null; o.computerWas = false; } }
      else if (computersMore && setComputer) { o.sought = true; setComputer(o.computer); }
      else if (computersRead === undefined) { owed = null; o.computerWas = false; }
      if (owed) return;
    }
    owed = null;
    const realm = realmId === 'all' ? t('realm.all') : realms.find((r) => r.id === realmId)?.name;
    const machine = computers.find((c) => c.id === computerId)?.name;
    const title = o.realmWas && o.computerWas && realm && machine ? t('said.both', { computer: machine, realm })
      : o.computerWas && machine ? t('said.computer', { computer: machine }) : o.realmWas && realm ? t('said.realm', { realm }) : '';
    // Nothing to say of this step: what the step before said is no longer true.
    if (title) saidKey = showToast({ id: 'way-back', title });
    else if (saidKey) { closeToast(saidKey); saidKey = undefined; }
  }, [key, realmId, computerId, computers, computersRead, computersMore, realms, setRealm, setComputer, clearComputer, t]);
  useEffect(followBackPress, []);
  useEffect(() => followScroll((at, top) => {
    if (!trail) return;
    const n = hereAt(trail);
    const p = trail.list[n];
    // Written into the kept trail without telling anyone: nothing shown depends on it.
    if (p) trail = { ...trail, list: trail.list.map((x, m) => (m === n ? { ...p, scroll: { ...p.scroll, [at]: top } } : x)) };
  }), []);
  // Another tab of the same place: once it is drawn, the scroll places noted before are read again.
  useEffect(() => {
    const id = setTimeout(() => {
      if (!trail) return;
      const n = hereAt(trail);
      trail = { ...trail, list: trail.list.map((x, m) => (m === n ? { ...x, scroll: readAgain(x.scroll) } : x)) };
    }, DRAWN_MS);
    return () => clearTimeout(id);
  }, [key, address, asked]);
  useEffect(() => {
    window.addEventListener('pagehide', store);
    return () => window.removeEventListener('pagehide', store);
  }, []);
}

/** Goes to the place left last; again, and one is back. It reads the trail at the press, so whoever holds it is not drawn again with
 *  every step. False when there is no other place. */
export function useGoLastLeft(): () => boolean {
  const router = useRouter();
  return useCallback(() => {
    const to = lastLeft(trail);
    if (!to || !trail) return false;
    router.history.go(to.stood - trail.cur);
    return true;
  }, [router]);
}

export interface WayBackNow { here?: Place; back: readonly Place[]; ahead: readonly Place[]; go: (p: Place) => void }

let addresses: { of: Trail | null; list: readonly string[] } = { of: null, list: [] };
/** The same list for as long as it names the same addresses: a page opening tells its name, its sign and its scroll one after the other. */
function lastPlaces(): readonly string[] {
  if (addresses.of === trail) return addresses.list;
  const list = [...new Set([...(trail?.list ?? [])].sort((a, b) => b.at - a.at).filter((p) => p.to && !p.gone).map((p) => p.to))];
  const same = list.length === addresses.list.length && list.every((x, i) => x === addresses.list[i]);
  addresses = { of: trail, list: same ? addresses.list : list };
  return addresses.list;
}

/** The addresses one was at in this tab, the latest first, for the search window. */
export function useLastPlaces(): readonly string[] {
  return useSyncExternalStore(listen, lastPlaces, lastPlaces);
}

/** What a place is called from where one stands: the same page on another computer or in another realm goes by that. */
export function usePlaceName(): (p: Place, here: Place | undefined) => string {
  const t = useStrings(strings);
  const { computers, realms } = useShellData();
  return (p, here) => {
    if (!here || p.path !== here.path || p.name !== here.name) return p.name;
    if (p.realm !== here.realm) return (p.realm === 'all' ? t('realm.every') : realms.find((r) => r.id === p.realm)?.name) ?? p.name;
    if (p.computer !== here.computer) return (p.computer === '' || saysAll(p) ?t('computer.every') : computers.find((c) => c.id === p.computer)?.name) ?? p.name;
    return p.name;
  };
}

/** Whether the person picked the computer at the place shown; undefined where no way back is kept. */
export function useNamedHere(): boolean | undefined {
  const now = useSyncExternalStore(listen, () => trail, () => trail);
  const here = now?.list[hereAt(now)];
  return here && here.named === true;
}

/** The places one can go back and forward to, nearest first, and the step to one of them. */
export function useWayBack(): WayBackNow {
  const router = useRouter();
  const now = useSyncExternalStore(listen, () => trail, () => trail);
  const go = useCallback((p: Place) => {
    if (trail) router.history.go(p.stood - trail.cur);
  }, [router]);
  return useMemo(() => ({ ...around(now), go }), [now, go]);
}

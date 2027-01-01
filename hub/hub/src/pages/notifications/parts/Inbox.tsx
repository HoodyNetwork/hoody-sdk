// The Inbox: a feed of every notice, unread and read, and the kit's side inspector for the selected one (ListDetailPage
// mode side). Each row is the kit's message row (messageColumns): a dot and a bold title while unread, its sentence
// under it, and the one place it leads to (events.ts). What waits for the person comes first, then the rest by age, and
// several alike fold into one line (feed.ts). A priority summary and two shortcuts above the feed say what is unread,
// the latest news from Hoody and where notices reach the person. Search, "Mark all read" with its number, and the
// filters (read or unread, kind, "Needs you") are the table's own toolbar. The selection and filters live in the URL,
// so Back and deep links work. Opening an unread notice marks it read where it stands: its row never moves while the
// page is open. A mark-read whose outcome is unknown says so wherever the page shows it, from core's lock (a read-back
// settles it; it is never resent blindly).
import {
  Row,
  RowNote,
  Button,
  ComputerHover,
  ComputerLink,
  DataTable,
  DetailBody,
  DetailHeader,
  EmptyState,
  Faq,
  FaqLink,
  Icon,
  IconButton,
  LinkButton,
  ListDetailPage,
  NoAccessState,
  OutcomeSlot,
  Stack,
  StatusPill,
  Tag,
  TextButton,
  When,
  NotifyHint,
  messageColumns,
  messageRowMark,
  openOutside,
  useContainerNarrow,
  useShellData,
  useDataView,
  useDetailPane,
  useGo,
  useIsPhone,
  usePageLink,
  useSearchParam,
  useSelection,
  usePendingToast,
  useStrings,
  type IconName,
  type PageLink,
  type RowActionEntry,
  type TableGroup,
  Drawing,
  artBell,
} from '@kit';
import { useHeard } from '@kit/heard';
import { PageLead } from '@kit/look';
import { HeardLine } from '@kit/states/HeardLine';
import { allHeard, type Heard } from '@kit/states/heardWords';
import { alive, capture, computerSel, hostEnv, hubSiteOrigin, identityEpoch, officialPageSite, useCore, type Ctx } from '@core';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Box,
  type Change,
  type Notice,
  useAccountId,
  useMarkAllRead,
  useMarkRead,
  useNotices,
  usePendingReadAll,
  usePendingReads,
  useReadAllHolds,
  useReadHolds,
} from '../data';
import { pageFaq } from '../faq';
import { AskReadAll } from './AskReadAll';
import { BotReports, WaitingChats } from './BotReports';
import { SIGN } from '../sign';
import { NeedsFirst } from './NeedsFirst';
import { useNeedsBeside } from './useNeedsBeside';
import { useOpenTop } from './useOpenTop';
import { useAsks } from './useWaitingNames';
import { PlaceLinks } from './PlaceLinks';
import { ForgetHold, ForgetReadAll } from './ForgetReadAll';
import { ACTION_PAGE, KINDS, eventOf, tokenNameOf, type ActionId, type KindId } from '../events';
import { useComputerNotices } from '../computerNotices';
import { FOLD_MIN, PERIODS, buildFeed, foldKey, foldTitle, periodOf } from '../feed';
import { failedNamed, noticeLead, noticePlainText, plainMessage, readAllShown } from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import { links as accountLinks } from '../../account/links';
import { links as billingLinks } from '../../billing/links';
import { links as computerLinks } from '../../computers/links';
import { links as homeLinks } from '../../home/links';
import { links as keyLinks } from '../../keys/links';
import { links as supportLinks } from '../../support/links';
import { usePageViews, useTabUnread } from './PageTabs';
import { feedColumn, feedFrame, hintRow, isolated, kindMark, listCard, metaWord, noticeBody, openCard, quietWhen } from './noticeBits';
import { shortWhen } from './when';

/** A notice's mark: what it is about, never how loud it is (the level is a word beside the title, and only where it
 *  matters). */
const KIND_ICON: Readonly<Record<KindId, IconName>> = {
  computers: 'computer',
  servers: 'server',
  billing: 'wallet',
  security: 'key',
  support: 'message',
  projects: 'board',
  account: 'account',
  news: 'hoody',
  other: 'bell',
};
/** Under this page width the cards above the feed are left out: on a phone the feed starts at once. */
const CARDS_MIN_PX = 600;
/** Under this list width a row has no word button (its menu has the way) and says its time under the title. The kit puts
 *  the button on a line of its own under 560 px of rows; the card takes 32 of them. */
const LIST_MIN_PX = 592;
/** The rows of NeedsFirst that are in sight before its last line is pressed. */
const NEEDS_OPEN = 3;
/** The most notices one press of Mark all read marks one by one, without a question. The API allows an account's
 *  changes a small number a minute (20 unless a server raises it), and more would keep the person waiting. */
const ONE_BY_ONE_MAX = 20;
/** A notice's level as the pill's tone. */
const levelTone = (n: Pick<Notice, 'severity'>): 'danger' | 'accent' => (n.severity === 'ERROR' ? 'danger' : 'accent');
/** Whether a notice shows its level: only one the platform marked a warning or an error, and only where its kind says
 *  the level matters (events.ts). */
const showsLevel = (n: Notice): boolean => eventOf(n).level !== 'quiet' && (n.severity === 'ERROR' || n.severity === 'WARNING');

/** One place a notice leads to: its words, its address, and whether it leaves the Hub. */
interface Lead {
  id: ActionId;
  label: string;
  href: string;
  outside: boolean;
  /** The label holds the notice's own words or an address: shown as written, in every theme. */
  own: boolean;
  /** The label was made by the Hub (the notice gave its link no words): it may be named otherwise. */
  made?: boolean;
}

/** A page link as a kit Link href: Hub paths go through the router. Any other link is resolved against the origin
 *  whose /auth/ pages are this Hub (core hubSiteOrigin); '' while none is chosen: link nothing. (A PageLink is a Hub
 *  link only now, so the other branch is not taken today.) */
export function linkHref(l: PageLink): string {
  if (l.kind === 'hub') return l.href;
  const origin = hubSiteOrigin();
  return origin ? new URL((l as { href: string }).href, origin).href : '';
}

/** The host of a checked web address, as the person would say it ("github.com"). */
const hostOf = (href: string): string => {
  try {
    return new URL(href).hostname.replace(/^www\./, '');
  } catch {
    return href;
  }
};

/** A checked web address as the person would say it, its host and path ("t.me/hoody/5"). */
const addressOf = (href: string): string => {
  try {
    const u = new URL(href);
    return u.hostname.replace(/^www\./, '') + (u.pathname === '/' ? '' : u.pathname.replace(/\/$/, ''));
  } catch {
    return href;
  }
};

/** Each notice's last acknowledgement, shown where it was pressed. Pending ones are core's (its lock per
 * notice outlives this page: a tab or realm switch, a press still in flight when the page was left); this page
 * keeps only the answers it saw, done or failed, one per row (insertion order = newest last). */
type AckKind = 'done' | 'pending' | 'failed';
type Seen = Readonly<Record<string, 'done' | 'failed'>>;
const PENDING = { kind: 'pending' } as const;
const NO_FOLDS: ReadonlySet<string> = new Set();
/** The notices opened since the Hub was loaded, of the account shown; in memory only, and it outlives this page. */
const openedHere = { account: '', rows: new Map<string, Notice>() };
/** The fold's button in a notice's detail. Where the detail covers the list (one pane), showing each one also closes
 *  the detail: the rows it asked for are the list behind it. */
function FoldSwitch({ each, onPress }: { each: boolean; onPress: () => void }) {
  const t = useStrings(strings);
  const pane = useDetailPane();
  return (
    <TextButton
      onPress={() => {
        onPress();
        if (each && pane?.onePane) pane.close();
      }}
    >
      {each ? t('fold.showAll') : t('fold.showOne')}
    </TextButton>
  );
}

/** The open notice's time: not where its row stands beside the box and says it. */
function BoxWhen({ at, inRow }: { at: string; inRow: boolean }) {
  const pane = useDetailPane();
  if (inRow && !pane?.onePane) return null;
  return <When at={at} {...(hostEnv().browserPage === true ? { text: shortWhen(at) } : {})} />;
}

/** The groups when the oldest come first: what waits, then the ages from the far end. */
const OLDEST_FIRST: readonly (typeof PERIODS)[number][] = ['needs', 'earlier', 'week', 'today'];

export function Inbox() {
  const t = useStrings(strings);
  const { items: questions, byId } = pageFaq(t);
  const go = useGo();
  // The read filter (?box): every notice, only the unread ones, or only the read ones ('archive', the word old links use).
  const [boxParam] = useSearchParam('box');
  const box: Box | undefined = boxParam === 'archive' || boxParam === 'unread' ? boxParam : undefined;
  const [selected, select] = useSelection();

  // The server keeps the unread and the read notices apart, so the feed is both reads as one list.
  const unread = useNotices('unread');
  const archive = useNotices('archive');
  // A notice read in this view keeps its row (as read) until the filter changes, so the inspector and j/k
  // never lose their place; the server's list (and every count) already says it is read.
  const [kept, setKept] = useState<Notice[]>([]);
  // The notices whose mark-read is on its way, as they were at the press. One that a list read meanwhile no longer
  // holds keeps its row until this page has recorded what became of the press: a row never leaves and comes back.
  const askedRows = useRef(new Map<string, Notice>());
  // The notices of the last press for the whole Inbox, until it is known what became of it.
  const askedAll = useRef<readonly Notice[]>([]);
  // The notices this visit showed under "Needs you": each stays there once it is read, until the page is left.
  const stood = useRef(new Set<string>());
  // The notices this list showed unread: read here, each stays in its fold until another read filter is chosen.
  const wasUnread = useRef(new Set<string>());
  // The folds the person opened (feed.ts): each shows its notices one per row again.
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(NO_FOLDS);
  // Another read filter forgets the kept rows and the opened folds.
  const shownBox = useRef(box);
  useEffect(() => {
    if (shownBox.current === box) return;
    shownBox.current = box;
    setKept([]);
    askedRows.current.clear();
    askedAll.current = [];
    wasUnread.current.clear();
    setOpenFolds(NO_FOLDS);
  }, [box]);
  // A search looks at every notice: while one is typed nothing folds, so the row shown is the notice that matched.
  const [searching, setSearching] = useState(false);
  const unreadLive = unread.data?.rows;
  const readLive = archive.data?.rows;
  // What programs on the running computers reported, in the same list (the terminal shows the account's own alone).
  const fromComputers = useComputerNotices(hostEnv().browserPage === true);
  const [dismissFailed, setDismissFailed] = useState(false);
  const all = useMemo(() => {
    if (!unreadLive && !readLive) return undefined;
    // Each notice once. The two reads answer at different moments: one that either says is read, is read.
    const byId = new Map<string, Notice>();
    for (const n of readLive ?? []) byId.set(n.id, n);
    for (const n of kept) if (!byId.has(n.id)) byId.set(n.id, n);
    for (const n of unreadLive ?? []) {
      if (!byId.has(n.id)) {
        byId.set(n.id, n);
        wasUnread.current.add(n.id);
      }
      if (eventOf(n).level === 'needs') stood.current.add(n.id);
    }
    // On its way, gone from the unread list, and not yet recorded: the list says it is read.
    for (const n of askedRows.current.values()) if (!byId.has(n.id)) byId.set(n.id, { ...n, read: true });
    return [...byId.values(), ...fromComputers.rows];
  }, [unreadLive, readLive, kept, fromComputers.rows]);
  // The groups are dated from the moment the lists were read: a row does not change group while the person reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new answer is a new moment
  const now = useMemo(() => Date.now(), [unread.data, archive.data]);
  // On the web a read one leaves that card for its day in the list, so its rows are as many as its number says; and one that a
  // row of its own tells already (a failed computer, a payment) stands in the list from the start.
  const { rows: besideNotices, own } = useNeedsBeside();
  // Chats and Bots that wait stand on this page too: until all of it has answered nobody can say that nothing needs the person.
  const waitsHeard = useHeard();
  const heard: Heard = {
    ...waitsHeard,
    reading: waitsHeard.reading || fromComputers.heard.reading,
    unread: [...new Set([...waitsHeard.unread, ...fromComputers.heard.unread])],
    unsure: waitsHeard.unsure || fromComputers.heard.unsure,
  };
  const ownIds = own?.join(' ');
  /** Whether a notice that needs the person stands under "Needs you": while unread, in a terminal for the rest of the visit too. */
  const waiting = useCallback((n: Notice) => (hostEnv().browserPage === true
    ? !n.read && (ownIds === undefined || ownIds.split(' ').includes(n.id))
    : !n.read || (box !== 'archive' && stood.current.has(n.id))), [box, ownIds]);
  /** Which fold a notice belongs to: with the unread ones while it is unread, and for as long as this list stands. */
  const foldsUnread = useCallback((n: Notice) => !n.read || wasUnread.current.has(n.id), []);
  // The feed: several alike fold into their newest one, never the open notice (it keeps its own row).
  const feed = useMemo(() => (all ? buildFeed(all, now, waiting, foldsUnread, searching ? 'all' : openFolds, selected ? new Set([selected]) : undefined) : undefined), [all, now, waiting, foldsUnread, openFolds, selected, searching]);
  const rows = feed?.rows;
  // Where a notice leads: only pages this load serves get a link; no link for a hidden page.
  const served: Readonly<Record<string, PageLink | null>> = {
    computers: usePageLink('computers'),
    home: usePageLink('home'),
    billing: usePageLink('billing'),
    notifications: usePageLink('notifications'),
    keys: usePageLink('keys'),
    account: usePageLink('account'),
    support: usePageLink('support'),
    guide: usePageLink('guide'),
    referrals: usePageLink('referrals'),
    bots: usePageLink('bots'),
    ai: usePageLink('ai'),
  };
  // The room of the list itself: beside an open notice it is a part of the page.
  const column = useRef<HTMLDivElement>(null);
  const columnNarrow = useContainerNarrow(LIST_MIN_PX, column);
  const pageNarrow = useContainerNarrow(CARDS_MIN_PX);
  const narrow = columnNarrow || pageNarrow;
  const opened = useRef<HTMLDivElement>(null);
  const phone = useIsPhone();
  const web = hostEnv().browserPage === true;
  // Unfiltered, what needs the person stands in its own area above the list, and only there.
  const [kindParam] = useSearchParam('type');
  const [lookParam, setLook] = useSearchParam('look');
  // Opening a notice changes nothing here: the page stays, the notice stands beside it.
  const lifted = web && !box && !kindParam && !lookParam && !searching;
  const needRows = useMemo(() => (lifted ? (rows ?? []).filter((n) => periodOf(n, now, waiting(n)) === 'needs') : []), [lifted, rows, now, waiting]);
  const listRows = useMemo(() => (needRows.length ? rows?.filter((n) => !needRows.includes(n)) : rows), [rows, needRows]);
  const onlyNeeds = needRows.length > 0 && listRows?.length === 0;
  const asksWaiting = useAsks().length + besideNotices.length;
  const shellComputers = useShellData().computers;
  const shownRealm = useCore().realm;
  const markRead = useMarkRead();
  const markAll = useMarkAllRead();
  const account = useAccountId().data?.id ?? '';
  const pendingIds = usePendingReads();
  const readHolds = useReadHolds();
  const allHolds = useReadAllHolds();
  const [seen, setSeen] = useState<Seen>({});
  const setAck = (id: string, kind: 'done' | 'failed' | null) =>
    setSeen((a) => {
      const { [id]: _drop, ...rest } = a;
      return kind ? { ...rest, [id]: kind } : rest;
    });
  const ackOf = (id: string): AckKind | undefined => (pendingIds.includes(id) ? 'pending' : seen[id]);
  // The bulk run in progress: its number, so only that run's end clears it (an account change drops it at once).
  const [bulkRun, setBulkRun] = useState<number | null>(null);
  // Mark all read's question is open.
  const [askAll, setAskAll] = useState(false);
  // The question's own address (?win=read-all): it opens once there is something to mark, and closing takes it out.
  const [win, setWin] = useSearchParam('win');
  const bulkRunning = bulkRun !== null;
  const runs = useRef(0);
  const [allState, setAll] = useState<'done' | 'pending' | 'failed' | null>(null);
  // A Mark all read that stopped part of the way: the notices it was for, and whether the API's limit stopped it.
  const [stopped, setStopped] = useState<{ ids: readonly string[]; limited: boolean } | null>(null);
  const asked = useRef(new Set<string>());
  // Each account shown gets its own generation (A, B and A again are three): an action started under one never shows
  // its answer, or goes on, under another, nor under the same account shown again. Core counts the changes as they
  // happen (identityEpoch), so two switches before React draws either still count; the view's own count adds a
  // remount's.
  const shownGen = useRef(0);
  const start = (): { ctx: Ctx; gen: number; epoch: number } => ({ ctx: capture(), gen: shownGen.current, epoch: identityEpoch() });
  const still = (at: { ctx: Ctx; gen: number; epoch: number }): boolean => alive(at.ctx) && at.gen === shownGen.current && at.epoch === identityEpoch();

  const listed = selected
    ? [...(rows ?? []), ...(unread.data?.rows ?? []), ...(archive.data?.rows ?? [])].find((n) => n.id === selected)
    : undefined;
  // Opening it marked it read, and a read one older than the newest the list brings is in no list any more: its address
  // (Back) still opens it, from what was shown.
  const current = listed ?? (selected && openedHere.account === account ? openedHere.rows.get(selected) : undefined);
  useEffect(() => {
    if (!listed) return;
    if (openedHere.account !== account) {
      openedHere.account = account;
      openedHere.rows.clear();
    }
    openedHere.rows.set(listed.id, { ...listed, read: true });
  }, [listed, account]);
  const unreadTotal = unread.data?.total;
  // The Inbox tab's count: the list's own total, and the shell's count (the one beside Notifications in the sidebar)
  // while the list has none (loading, or it did not load), so the two never disagree.
  const tabUnread = useTabUnread(unreadTotal);

  const kindLabel = (n: Notice) => t(`kind.${eventOf(n).kind}`);
  /** The place action `id` of notice `n` opens, or null when this load serves no such page (or the notice has no link). */
  const leadOf = (n: Notice, id: ActionId | undefined): Lead | null => {
    if (!id) return null;
    if (id === 'link' || id === 'link2') {
      const own = id === 'link' ? n.link : n.secondaryLink;
      if (!own) return null;
      // A link that leaves the Hub and has no words of its own is named by where it goes: one of Hoody's official
      // pages by its site ("Hoody on X"), any other by its host.
      if (own.to.kind === 'web') {
        const site = officialPageSite(own.to.href);
        const named = site ? t('action.officialPage', { site }) : t('action.linkTo', { host: hostOf(own.to.href) });
        return { id, label: own.label ?? named, href: own.to.href, outside: true, own: true, made: own.label === null };
      }
      // A Hub path the notice names: only a page this load serves.
      return usableHubPath(own.to.path) ? { id, label: own.label ?? t(id === 'link' ? 'action.link' : 'action.link2'), href: own.to.path, outside: false, own: own.label !== null } : null;
    }
    const page = ACTION_PAGE[id];
    const pageLink = page ? served[page] : null;
    if (!pageLink || !linkHref(pageLink)) return null;
    const token = id === 'revoke' ? tokenNameOf(n.message) : null;
    const href: Record<Exclude<ActionId, 'link' | 'link2'>, string> = {
      computers: computerLinks.list,
      projects: computerLinks.projects,
      servers: computerLinks.servers,
      viewStatus: homeLinks.setup,
      reservations: billingLinks.servers({ tab: 'reservations' }),
      subscriptions: billingLinks.subscriptions,
      wallet: billingLinks.view('wallet'),
      funds: billingLinks.funds(links.inbox),
      notices: links.notices,
      keys: keyLinks.list,
      // The Keys list searched for the name the notice gives: the key is the row left, and revoking it is that
      // page's own action (it asks before it revokes). This page opens no question of its own.
      revoke: token ? keyLinks.find(token) : keyLinks.list,
      account: accountLinks.account,
      sessions: accountLinks.sessions,
      support: supportLinks.list,
    };
    // The notice names the computer that failed: straight to it, where it is started again. Only when one computer alone fits.
    const failed = n.from ?? (id === 'computers' ? failedNamed(n, shellComputers) : undefined);
    if (failed) return { id, label: t('action.openNamed', { name: failed.name }), href: computerLinks.item(computerSel(failed)), outside: false, own: false };
    // It may stand in a realm that is not shown: then the list of those that need a look, over all realms.
    const elsewhere = id === 'computers' && n.title === 'Computer failed';
    return { id, label: t(`action.${id}`), href: elsewhere ? `${computerLinks.problems}${shownRealm === 'all' ? '' : '&open_realm=all'}` : href[id], outside: false, own: false };
  };
  // A Hub path a notice names (core checked it: one of the pages a link may open): usable when this load serves the
  // page its first part names, as the announcement bar decides.
  const usableHubPath = (path: string): boolean => {
    const first = path.replace(/^\/+/, '').split(/[/?#]/)[0] ?? '';
    const page = Object.hasOwn(served, first) ? served[first] : null;
    return !!page && !!linkHref(page);
  };
  const follow = (lead: Lead) => (lead.outside ? void openOutside(lead.href) : go(lead.href));

  const titleOf = (id: string) => {
    const n = [...(unread.data?.rows ?? []), ...(archive.data?.rows ?? [])].find((x) => x.id === id);
    return n?.title || t('untitled');
  };
  // One request per press; a pending one locks that notice's button until a fresh list proves it (core refuses a
  // resend).
  // Records one answer for notice `id`; the kind it shows, or null when nothing changed (BUSY: the earlier press
  // of the same change is still in flight, and its own answer will be recorded).
  const record = (id: string, r: Change): AckKind | null => {
    // Stale: the press belongs to an account no longer shown (core sent nothing, or its answer is that account's). It
    // is never recorded here, under the account shown now.
    if (r.outcome === 'stale') return null;
    if (r.outcome === 'done') {
      setAck(id, 'done');
      const n = unread.data?.rows.find((x) => x.id === id);
      if (n) setKept((k) => [...k.filter((x) => x.id !== id), { ...n, read: true }]);
      return 'done';
    }
    if (r.code === 'BUSY') return null;
    // Pending: core holds the lock and shows it (usePendingReads); an older answer of this row gives way.
    if (r.outcome === 'pending' || r.code === 'READ_BACK_FIRST') {
      setAck(id, null);
      return 'pending';
    }
    setAck(id, 'failed');
    return 'failed';
  };
  // `opened`: the mark that opening an unread notice sends on its own. Core may refuse it before anything is sent (a page
  // shown inside another page, a session without the right): the person asked for nothing, so it draws nothing and the
  // Mark read button stays. A press of that button still says what became of it.
  /** One mark-read request for notice `id`; while it is on its way the notice keeps its row (askedRows). */
  const send = async (id: string): Promise<Change> => {
    const n = unread.data?.rows.find((x) => x.id === id);
    if (n) askedRows.current.set(id, n);
    try {
      return await markRead.run(id);
    } finally {
      // The caller records the answer in this same turn (a done one moves the row into `kept`).
      askedRows.current.delete(id);
    }
  };
  const ack = async (id: string, opened = false) => {
    asked.current.add(id); // every press counts as the ask: opening the row afterwards must not send a second one
    const at = start();
    const r = await send(id);
    // An answer that comes after a switch of account is the old account's: nothing of it shows under the new one.
    if (!still(at)) return;
    if (opened && r.outcome === 'not_sent' && r.code !== 'READ_BACK_FIRST') return;
    record(id, r);
  };
  // A fresh read frees (in core) each mark that was pending when it began and that the list proves
  // (markReadProves); one that went pending meanwhile, or that the list cannot prove, stays. True only when every
  // pending mark was proved.
  const checkAck = () => markRead.readBack();
  /** What became of the notices of a press for the whole Inbox: read ones keep their rows (`kept`). */
  const settleAll = (done: boolean) => {
    const list = askedAll.current;
    askedAll.current = [];
    for (const n of list) askedRows.current.delete(n.id);
    if (!done || list.length === 0) return;
    const ids = new Set(list.map((n) => n.id));
    setKept((k) => [...k.filter((x) => !ids.has(x.id)), ...list.map((n) => ({ ...n, read: true }))]);
  };
  const checkAll = async () => {
    const at = start();
    const proved = await markAll.readBack();
    if (proved && still(at)) {
      settleAll(true);
      setAll(null);
    }
    return proved;
  };
  // The hold is core's, shared with the Home widget: a Mark all read pressed there shows here too.
  const allHeld = usePendingReadAll();
  const allShown = allHeld ? 'pending' : allState === 'pending' ? null : allState;
  // "All notifications marked read." is about the notices of that press: it goes when another unread one comes in.
  const doneFor = useRef<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (allState === 'done' && unreadLive?.some((n) => !doneFor.current.has(n.id))) setAll(null);
  }, [allState, unreadLive]);
  // Leaving the page while one may have gone through moves it to the sticky Check again toast (the row slots
  // themselves move between the list and the inspector, which is no leaving).
  usePendingToast(pendingIds.length > 0 ? PENDING : null, checkAck);
  // What this page saw belongs to the account it was shown for.
  useEffect(() => {
    setSeen({});
    setKept([]);
    askedRows.current.clear();
    askedAll.current = [];
    stood.current.clear();
    wasUnread.current.clear();
    setAll(null);
    asked.current.clear();
  }, [account]);
  // The account core shows (known at once, unlike the profile read above): each change is a new generation, and a bulk
  // run of the one before no longer holds the button.
  const coreAccount = useCore().account;
  useEffect(() => {
    shownGen.current++;
    setBulkRun(null);
    setStopped(null);
    // The question was about that account's Inbox: its yes never marks this one's.
    setAskAll(false);
  }, [coreAccount]);
  const currentAck = current ? ackOf(current.id) : undefined;
  // Rows not open in the inspector: every one that may have gone through (pending outranks failed), and the
  // newest failure.
  const rowPending = pendingIds.filter((id) => id !== current?.id);
  const rowFailed = Object.entries(seen)
    .filter(([id, k]) => k === 'failed' && id !== current?.id && !pendingIds.includes(id))
    .pop()?.[0];

  // Opening an unread notice marks it read, once.
  useEffect(() => {
    if (!current || current.read || asked.current.has(current.id)) return;
    asked.current.add(current.id);
    void ack(current.id, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one ask per notice id
  }, [current?.id, current?.read]);

  const readAll = async () => {
    const at = start();
    setStopped(null);
    setAll(null); // the last answer's line goes: this press gets its own
    // Its notices leave the unread list and reach the read one in two answers: meanwhile they keep their rows, as the
    // ones marked one by one do. While the press may have gone through they stay named here, for its Check again.
    const list = unread.data?.rows ?? [];
    for (const n of list) askedRows.current.set(n.id, n);
    askedAll.current = list;
    doneFor.current = new Set(list.map((n) => n.id));
    const shown = readAllShown(await markAll.run());
    // The answer of a press under another account (or this one shown again) is not this view's.
    if (!still(at)) return;
    if (shown !== 'pending') settleAll(shown === 'done');
    if (shown) setAll(shown);
  };

  /** Every notice a row stands for: itself, or its whole fold (newest first). */
  const membersOf = (n: Notice): readonly Notice[] => feed?.folds.get(n.id)?.members ?? [n];
  // The notice open now, as a bulk run reads it when an answer comes.
  const openNow = useRef(selected);
  openNow.current = selected;
  /** Marks each of `list` read, one request each, in order. It stops at the first one that may have gone through or
   *  failed and opens it, so its answer is read where it stands; a notice opened or closed since the press stays as it
   *  is, and the line above the list says it. One run at a time (the bulk bar and a fold share it).
   *  Resolves to that answer when it stopped, to 'open' when a mark sent before this run has no answer yet, else to
   *  null. */
  const markMany = async (list: readonly Notice[]): Promise<Change | 'open' | null> => {
    let open = 0;
    const run = ++runs.current;
    setBulkRun(run);
    // The rows are this account's: a switch of account ends the run, and an answer that comes
    // after it is never recorded or selected under the new account (nor under it shown again).
    const at = start();
    const was = openNow.current;
    try {
      for (const n of list) {
        if (!still(at)) break;
        // Already read (kept in the list), done here, or locked until read back: nothing to send.
        if (n.read || ackOf(n.id) === 'pending' || ackOf(n.id) === 'done') continue;
        asked.current.add(n.id);
        const r = await send(n.id);
        if (!still(at)) break;
        const kind = record(n.id, r);
        if (kind === 'pending' || kind === 'failed') {
          if (openNow.current === was) select(n.id);
          return r;
        }
        // Its own mark (from opening it) is still on its way: what becomes of it is not known here.
        if (kind === null) open += 1;
      }
      return open > 0 ? 'open' : null;
    } finally {
      setBulkRun((b) => (b === run ? null : b));
    }
  };

  /** Whether a row reads as unread: any notice it stands for is. */
  const isUnread = (n: Notice): boolean => membersOf(n).some((m) => !m.read);
  /** The open notice's row while its box stands beside it: title and time. The box has its words, level and button. */
  const isBare = (n: Notice): boolean => web && !phone && n.id === selected;
  // What a row says about its notice beside the title: its level where that matters, a security change, news from
  // Hoody, how many it stands for.
  const rowMarks = (n: Notice): ReactNode[] => {
    const ev = eventOf(n);
    const count = membersOf(n).length;
    const time = web && narrow && n.at && quietWhen(<When at={n.at} text={shortWhen(n.at)} />);
    if (isBare(n)) return [n.from?.urgent && <StatusPill key="urgent" tone="accent">{t('pc.urgent')}</StatusPill>, time].filter(Boolean);
    return [
      n.from && <ComputerHover key="computer" within id={n.from.id} name={n.from.name}><Tag><ComputerLink plain name={n.from.name} id={n.from.id} /></Tag></ComputerHover>,
      n.from?.urgent && <StatusPill key="urgent" tone="accent">{t('pc.urgent')}</StatusPill>,
      showsLevel(n) && <StatusPill wrap key="level" tone={n.read ? 'neutral' : levelTone(n)}>{t(`sev.${n.severity}`)}</StatusPill>,
      ev.security && <Tag key="security">{t('tag.security')}</Tag>,
      ev.kind === 'news' && <Tag key="news" tone="accent">{t('kind.news')}</Tag>,
      count > 1 && <Tag key="count">{t('fold.count', { n: count })}</Tag>,
      time,
    ].filter(Boolean);
  };

  const columns = useMemo(
    () =>
      messageColumns<Notice>({
        ids: { mark: 'kind', title: 'title', line: 'message', when: 'when' },
        labels: { mark: t('col.type'), title: t('col.title'), line: t('col.message'), when: t('col.when') },
        unread: isUnread,
        unreadLabel: t('unreadDot'),
        open: (n) => n.id === selected,
        mark: (n) => {
          const kind = eventOf(n).kind;
          return kindMark(SIGN[kind], t(`kind.${kind}`));
        },
        title: (n) => n.title || t('untitled'),
        marks: rowMarks,
        // A message of several paragraphs (news) keeps its first one here; the inspector has the rest.
        line: (n) => (isBare(n) ? '' : noticeLead(plainMessage(n))),
        lineText: (n) => plainMessage(n),
        when: (n) => (web && narrow ? null : n.at ? <When at={n.at} {...(web ? { text: shortWhen(n.at) } : {})} /> : ''),
        whenValue: (n) => n.at ?? '',
        whenAtMenu: true,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the cells read t, the open notice and the feed's folds
    [t, feed, web, narrow, phone, selected],
  );

  const noneAtAll = unread.data?.total === 0 && archive.data?.total === 0;
  // The feed's order (?sort): newest first unless the person asks for the oldest first. What waits stays on top
  // either way; the ages then run the way the rows do.
  const [sortParam] = useSearchParam('sort');
  const oldestFirst = sortParam === 'when';
  const multiGroup = useMemo(() => {
    if (!listRows || listRows.length === 0) return false;
    const keys = new Set(listRows.map((r) => periodOf(r, now, waiting(r))));
    return keys.size > 1;
  }, [listRows, now, waiting]);
  const group = useMemo(
    () => ({
      key: (n: Notice) => periodOf(n, now, waiting(n)),
      order: oldestFirst ? OLDEST_FIRST : PERIODS,
      // "Needs you" is the card above the list; under a filter the same notices stand here, by another name.
      label: (k: string) => (web && k === 'needs' ? t('list.act') : t(`period.${k as (typeof PERIODS)[number]}`)),
    }),
    [t, now, waiting, oldestFirst, web],
  );
  // The search and the filters are stable, as the data view asks: new ones each render ran its whole match, facets and
  // groups again.
  // A fold answers for every notice in it: a search finds it by any of their sentences.
  const search = useCallback(
    (n: Notice) => [n.title, t(`kind.${eventOf(n).kind}`), ...(n.from ? [n.from.name, n.from.app] : []), ...(feed?.folds.get(n.id)?.members ?? [n]).map((m) => noticePlainText(m.message))],
    [t, feed],
  );
  const keptIds = useMemo(() => new Set(kept.map((n) => n.id)), [kept]);
  const filters = useMemo(
    () => [
      {
        id: 'box',
        label: t('h.filter.readState'),
        // Of a fold, any notice in it counts. One opened under "Unread" keeps its row there until the filter changes.
        value: (n: Notice) => {
          // What a computer reported has no read state: it is neither.
          if (n.from) return [];
          const members = feed?.folds.get(n.id)?.members ?? [n];
          const unreadHere = members.some((m) => !m.read || keptIds.has(m.id) || askedRows.current.has(m.id));
          return [...(unreadHere ? ['unread'] : []), ...(members.some((m) => m.read) ? ['archive'] : [])];
        },
        options: [
          { value: 'unread', label: t('unread') },
          { value: 'archive', label: t('readOnes') },
        ],
      },
      {
        id: 'type',
        label: t('h.filter.type'),
        value: (n: Notice) => eventOf(n).kind,
        options: KINDS.map((k) => ({
          value: k,
          label: t(`kind.${k}`),
        })),
      },
      {
        id: 'look',
        label: t('h.filter.look'),
        // Every unread one that needs the person, also one that a row of its own tells above the list, and one opened here keeps its
        // place for the rest of the visit; among the read notices alone, the ones that did need the person.
        value: (n: Notice) => (eventOf(n).level === 'needs' && (box === 'archive' || !n.read || stood.current.has(n.id)) ? '1' : '0'),
        options: [{ value: '1', label: t('h.filter.lookOnly') }],
      },
    ],
    [t, feed, keptIds, box],
  );
  const loading = unread.isPending || archive.isPending;
  const listError = unread.error ?? archive.error;
  const view = useDataView<Notice>({
    rows: listRows,
    columns,
    getRowId: (n) => n.id,
    search,
    filters,
    sort: '-when',
    ...(multiGroup ? { group } : {}),
    pageSize: 25,
    // One list from two reads: shown once both have answered. When one fails, the other's notices stay in sight under
    // the table's own "may be out of date" line.
    isLoading: loading,
    error: listError,
  });
  const typed = view.q.trim() !== '';
  useEffect(() => setSearching(typed), [typed]);

  // A row action that may or did not go through, for a row that is not open in the inspector.
  const rowNotice =
    rowPending.length > 0 || rowFailed || dismissFailed ? (
      <>
        {dismissFailed && <OutcomeSlot outcome="failed" detail={t('pc.failed')} toastOnLeave={false} wrap /* noDetails: core answers with an outcome, never an error object */>{null}</OutcomeSlot>}
        {rowPending.length > 0 && (
          <OutcomeSlot
            outcome="pending"
            detail={
              rowPending.length === 1
                ? t('pendingNamed', { title: titleOf(rowPending[0] as string) })
                : t('pendingMany', { count: rowPending.length })
            }
            toastOnLeave={false}
            wrap
            onCheck={checkAck}
          >
            {null}
          </OutcomeSlot>
        )}
        {rowPending.length === 1 && <ForgetHold key={rowPending[0]} what="forgetOne" overlayId="notifications-forget-row" holds={readHolds.has(rowPending[0] as string) ? [readHolds.get(rowPending[0] as string) as string] : []} onForget={([hold]) => markRead.forget({ id: rowPending[0] as string, hold: hold as string })} />}
        {rowFailed && (
          <OutcomeSlot
            outcome="failed"
            detail={t('failedNamed', { title: titleOf(rowFailed) })}
            toastOnLeave={false}
            wrap
            onRetry={() => void ack(rowFailed)}
          >
            {null}
          </OutcomeSlot>
        )}
      </>
    ) : null;

  const currentEvent = current ? eventOf(current) : undefined;
  const primary = current ? leadOf(current, currentEvent?.primary) : null;
  const secondLead = current ? leadOf(current, currentEvent?.secondary) : null;
  // Two buttons never share words the Hub made: a second link the Hub named like the first (two pages of one site, the
  // second with no words of its own) is named by its address instead. Words the notice gave are shown as written.
  const secondary = secondLead && primary && secondLead.made && secondLead.label === primary.label ? { ...secondLead, label: t('action.linkTo', { host: addressOf(secondLead.href) }) } : secondLead;
  // The fold the open notice stands for (it is the fold's row): the others are one press away, each on its own row.
  const currentFold = current ? feed?.folds.get(current.id) : undefined;
  // The fold the person opened from the open notice: its notices, newest first, so it can be folded again.
  const openedFold = useMemo(() => {
    if (!current || currentFold || !all || searching || !eventOf(current).folds) return undefined;
    const keyOf = (n: Notice) => foldKey(periodOf(n, now, waiting(n)), foldTitle(n), foldsUnread(n));
    const key = keyOf(current);
    if (!openFolds.has(key)) return undefined;
    const members = all.filter((n) => eventOf(n).folds && keyOf(n) === key).sort((a, b) => Date.parse(b.at ?? '') - Date.parse(a.at ?? ''));
    return members.length >= FOLD_MIN ? { key, members } : undefined;
  }, [current, currentFold, all, searching, openFolds, now, waiting, foldsUnread]);
  const foldAgain = () => {
    if (!openedFold) return;
    // The fold's row is its newest notice: that one stays open, so the row the detail belongs to is still there.
    const lead = openedFold.members[0];
    if (lead && lead.id !== selected) select(lead.id, { replace: true });
    setOpenFolds((o) => new Set([...o].filter((k) => k !== openedFold.key)));
  };
  const currentRead = !!current && (current.read || currentAck === 'done');
  // Where the notice leads is a link: a Hub page through the router, any other address in a new tab.
  const leadButton = (lead: Lead, accent: boolean) => (
    <LinkButton key={lead.id} href={lead.href} variant={accent ? 'primary' : 'secondary'} literal={lead.own}>
      {lead.label}
    </LinkButton>
  );
  const detail = current ? openCard(
    <>
      <DetailHeader
        leading={web ? kindMark(SIGN[currentEvent?.kind ?? 'other'], '') : <Icon name={KIND_ICON[currentEvent?.kind ?? 'other']} tone="muted" />}
        title={<bdi>{current.title || t('untitled')}</bdi>}
        titleWraps
        // The level, where the notice has one; what it is about is the first word of the line below.
        status={showsLevel(current) ? <StatusPill tone={levelTone(current)}>{t(`sev.${current.severity}`)}</StatusPill> : undefined}
        meta={
          <>
            <span>{current.from ? <><ComputerLink name={current.from.name} id={current.from.id} />{current.from.app ? <> · {isolated(current.from.app)}</> : null}</> : kindLabel(current)}</span>
            {current.at && <BoxWhen at={current.at} inRow={web && [...needRows, ...view.rows].some((n) => n.id === current.id)} />}
            {currentRead && !current.from && metaWord(t('state.read'))}
          </>
        }
      />
      <DetailBody>
        <Stack gap={4}>
          {(currentAck === 'pending' || currentAck === 'failed' || currentFold || openedFold) && (
            <Row gap={2} wrap>
              {currentAck === 'pending' && (
                <>
                  <StatusPill tone="warn" tip={t('pendingNamed', { title: titleOf(current.id) })}>
                    {t('ack.pendingMeta')}
                  </StatusPill>
                  <TextButton onPress={() => void checkAck()}>{t('an.held.check')}</TextButton>
                  <ForgetHold key={current.id} what="forgetOne" overlayId="notifications-forget-detail" holds={readHolds.has(current.id) ? [readHolds.get(current.id) as string] : []} onForget={([hold]) => markRead.forget({ id: current.id, hold: hold as string })} />
                </>
              )}
              {currentAck === 'failed' && (
                <>
                  <StatusPill tone="danger" tip={t('failedNamed', { title: titleOf(current.id) })}>
                    {t('ack.failedMeta')}
                  </StatusPill>
                  <TextButton onPress={() => void ack(current.id)}>{t('ack.tryAgain')}</TextButton>
                </>
              )}
              {(currentFold || openedFold) && (
                <>
                  <RowNote>{currentFold ? t('fold.metaMore', { n: currentFold.members.length }) : t('fold.metaEach', { n: openedFold?.members.length ?? 0 })}</RowNote>
                  {currentFold ? (
                    <FoldSwitch each onPress={() => setOpenFolds((o) => new Set([...o, currentFold.key]))} />
                  ) : (
                    <FoldSwitch each={false} onPress={foldAgain} />
                  )}
                </>
              )}
            </Row>
          )}
          {/* The notice's picture above its words, when it has one. Else news from Hoody opens under the Hub's own drawn
              banner (no picture file); every other notice is its words. */}
          {noticeBody(plainMessage(current),currentEvent?.kind === 'news', current.image)}
          {/* What to do about it, right under the words (no footer far below a short notice): quiet secondary link before
              the primary accent action, then Mark read. Once a mark-read is pending or failed, the header meta line holds it. */}
          {(primary || secondary || (!current.read && !currentAck)) && (
            <Row gap={2} wrap>
              {secondary && leadButton(secondary, false)}
              {primary && leadButton(primary, !current.from)}
              {current.from && <Button chip={false} busy={fromComputers.busy} onPress={() => void dismiss(currentFold?.members ?? [current])}>{currentFold ? t('pc.dismissMany', { n: currentFold.members.length }) : t('pc.dismiss')}</Button>}
              {!current.read && !currentAck && (
                <Button busy={markRead.running} onPress={() => void ack(current.id)}>
                  {t('read')}
                </Button>
              )}
            </Row>
          )}
        </Stack>
      </DetailBody>
    </>, opened,
  ) : null;
  useOpenTop(column, opened, current?.id);
  /** Dismisses what a computer reported: its row goes, and its open detail with it. */
  const dismiss = async (list: readonly Notice[]) => {
    setDismissFailed(false);
    const at = start();
    const done = await fromComputers.dismiss(list);
    if (!still(at)) return;
    if (!done) return setDismissFailed(true);
    for (const n of list) openedHere.rows.delete(n.id);
    if (list.some((n) => n.id === openNow.current)) select(undefined,{ replace: true });
  };
  const rowEntries = (n: Notice): RowActionEntry[] => {
    const lead = leadOf(n, eventOf(n).primary);
    const members = membersOf(n);
    const unreadMembers = members.filter((m) => !m.read);
    const held = unreadMembers.some((m) => ackOf(m.id) === 'pending');
    return [
      // Where the notice leads: the row's one word. On a phone the row keeps its words (the ⋯ has the way, and the opened
      // notice its button).
      ...(lead ? [{ id: 'go', label: lead.label, inline: !(web && narrow) && !n.from && !isBare(n), ...(lead.outside ? { icon: 'external' as const } : {}), onAction: () => follow(lead) }] : []),
      ...(unreadMembers.length > 0
        ? [
            {
              id: 'read',
              label: members.length > 1 ? t('fold.read', { n: unreadMembers.length }) : t('read'),
              icon: 'check' as const,
              hover: true,
              key: 'm',
              isDisabled: held || (members.length > 1 && bulkRunning),
              ...(held ? { disabledReason: t('readHeld') } : {}),
              onAction: () => void (members.length > 1 ? markMany(unreadMembers) : ack(n.id)),
            },
          ]
        : []),
      ...(n.from ? [{ id: 'dismiss', label: members.length > 1 ? t('pc.dismissMany', { n: members.length }) : t('pc.dismiss'), icon: 'x' as const, isDisabled: fromComputers.busy, onAction: () => void dismiss(members) }] : []),
    ];
  };

  // A shared-access (token) session: core refuses the account's notices unsent, so Try again could never work; say
  // where they are instead, as Keys and Vault do. The page keeps its frame (title, subtitle); the notice is the list.
  const refused = listError?.code;
  // The tabs stay (one toolbar for both states): Learn reads nothing of the account, and Notices says the same as this.
  const noAccess = refused === 'TOKEN_SESSION_REFUSED' || refused === 'TOKEN_LACKS';

  // Every notice the account has, both reads together; undefined while either is not known.
  const total = unread.data && archive.data ? unread.data.total + archive.data.total + fromComputers.rows.length : undefined;
  // The unread among the rows the search and filters match: a read row kept under "Unread" (opened or marked here)
  // is a match but no longer unread, and one the filters leave out is no match at all. A fold counts each of its notices.
  const unreadMatched = [...needRows, ...view.matchedRows].reduce((k, n) => k + membersOf(n).reduce((u, m) => u + (m.read ? 0 : 1), 0), 0);
  const matchedAll = view.matchedRows.reduce((k, n) => k + membersOf(n).length, 0);
  // More notices than the reads brought (each its newest ones): the count then says of how many. Under a filter or a search
  // too: the older ones were never looked at, so "0 notices" alone would say more than the page knows.
  const [lookedAt, ofAll] = box === 'archive' ? [archive.data?.rows.length, archive.data?.total] : [all?.length, total];
  const cappedAll = ofAll !== undefined && lookedAt !== undefined && ofAll > lookedAt;
  const cappedUnread = unread.data !== undefined && unread.data.total > unread.data.rows.length;
  // Mark all read marks every unread notice the account has, the ones out of sight too (a search, a filter, or the
  // newest-only cap). While some are out of sight the button says so in words, "Mark the whole Inbox read", and asks
  // first (pressAll).
  // One marked here stays in the last list read until the next one answers: it is neither unread nor out of sight.
  // The button, the count line and the card all say `unreadNow`.
  const unreadRows = unread.data?.rows.filter((n) => ackOf(n.id) !== 'done');
  const unreadNow = unread.data && unreadRows ? unread.data.total - (unread.data.rows.length - unreadRows.length) : undefined;
  const hidesUnread = unreadNow !== undefined && unreadMatched < unreadNow;

  const views = usePageViews('inbox', noAccess ? undefined : tabUnread);

  // Mark all read stands in the list's toolbar with its number; what became of a press is said in the page header.
  // After a done one the button is there again as soon as a read finds something unread.
  const showReadAll = !noAccess && (unreadTotal ?? 0) > 0 && (allShown === null || allShown === 'done') && !allHeld;
  // With few unread and each of them a row of its own on this page of the list, a press marks exactly those, one by one:
  // a notice that comes in meanwhile stays unread, so there is nothing to ask. Otherwise the press asks first, Try again
  // too. None can be marked unread again, so one the person never had in sight (a filter, another page, a collapsed
  // group, inside a fold that shows its newest sentence only, or come in since: the API's one call marks whatever is
  // unread when it arrives) never goes without that question. `drawn`: the rows the table shows now.
  const pressAll = (drawn: readonly Notice[]) => {
    const here = new Set(drawn.map((n) => n.id));
    if (needRows.length + asksWaiting <= NEEDS_OPEN) for (const n of needRows) here.add(n.id);
    const list = (unread.data?.rows ?? []).filter((n) => ackOf(n.id) !== 'done');
    if (cappedUnread || (unreadTotal ?? 0) > ONE_BY_ONE_MAX || !list.every((n) => here.has(n.id))) return setAskAll(true);
    const at = start();
    setAll(null);
    setStopped(null);
    const ids = list.map((n) => n.id);
    // One that may have gone through is not sent again, so the press cannot say that all are read.
    const everyOne = !list.some((n) => ackOf(n.id) === 'pending');
    void markMany(list).then((r) => {
      if (!still(at)) return;
      if (r === 'open') return; // the row whose mark was sent before says what became of it
      if (r) setStopped({ ids, limited: r.limited === true });
      else if (everyOne) {
        doneFor.current = new Set(ids);
        setAll('done');
      }
    });
  };
  // Nothing a press could send: every notice still to mark has a mark that may have gone through (its own line has Check
  // again). One already marked stays in the last list read until the next one answers, and does not count.
  const toMark = (unread.data?.rows ?? []).filter((n) => ackOf(n.id) !== 'done');
  const allUnsure = !cappedUnread && toMark.length > 0 && toMark.every((n) => ackOf(n.id) === 'pending');
  // What a press that stopped part of the way left, counted now: the line goes once the rest is read, whoever reads it.
  // The button stays in the toolbar with the number still unread.
  const stoppedLine = (): string | null => {
    if (!stopped || bulkRunning || (allShown !== null && allShown !== 'done') || !unread.data) return null;
    const open = new Set(unread.data.rows.map((n) => n.id));
    const unsure = stopped.ids.filter((id) => ackOf(id) === 'pending').length;
    const left = stopped.ids.filter((id) => open.has(id) && ackOf(id) !== 'pending' && ackOf(id) !== 'done').length;
    if (left === 0 && unsure === 0) return null;
    return [
      t('readAllStopped', { done: stopped.ids.length - left - unsure, left }),
      unsure > 0 && t('readAllStopped.unsure', { n: unsure }),
      stopped.limited && t('readAllStopped.wait'),
    ]
      .filter(Boolean)
      .join(' ');
  };
  const stoppedText = noAccess ? null : stoppedLine();
  // With nothing left to mark (or a press held) the question goes, and it never comes back by itself.
  const canAskAll = !noAccess && unreadTotal !== 0 && !allHeld;
  useEffect(() => {
    if (!canAskAll) setAskAll(false);
  }, [canAskAll]);
  // Omit group headers when the whole list sits in one group.
  const visibleGroups = useMemo(() => {
    if (!view.groups || !view.groupOf || view.rows.length === 0) return [];
    const visible = new Set(view.rows.map((r) => view.groupOf!(r)));
    return view.groups.filter((g) => visible.has(g.id));
  }, [view.groups, view.groupOf, view.rows]);
  const useGroups = visibleGroups.length > 1;
  const tableGroups = useMemo<readonly TableGroup[] | undefined>(
    () => (useGroups ? view.groups?.map((g) => ({ id: g.id, label: g.label, count: g.count })) : undefined),
    [useGroups, view.groups],
  );

  // What became of a press for the whole Inbox, in the page's head.
  const said =
    !noAccess && (allHeld || allShown !== null) ? (
        <>
          {/* wrap: once the header gives its actions a line of their own, a long outcome sentence wraps there
              instead of running past the edge. The button itself is in the list's toolbar (markAll). */}
          <OutcomeSlot
            wrap
            outcome={allShown}
            detail={allShown === 'pending' ? t('ack.allPendingDetail') : allShown === 'failed' ? t('ack.allFailed') : undefined}
            doneText={t('allRead')}
            onCheck={checkAll}
            onRetry={() => setAskAll(true)}
          >
            {null}
          </OutcomeSlot>
          {allHeld && <ForgetReadAll holds={allHolds} onForget={markAll.forget} overlayId="notifications-forget-all" />}
        </>
      ) : stoppedText ? (
        <OutcomeSlot wrap outcome="failed" detail={stoppedText} /* noDetails: core answers each mark with an outcome, never an error object */>
          {null}
        </OutcomeSlot>
      ) : undefined;
  const unreadNeeds = needRows.length + asksWaiting;
  // Where the person stands today: at the head of the list. The page's own sentence never changes.
  const today = lifted && rows ? (unreadNeeds > 0 ? (cappedUnread ? t('needs.whyMore', { n: unreadNeeds }) : t('needs.whyFirst')) : <HeardLine heard={heard}>{t((unreadNow ?? 0) > 0 ? 'needs.whyNone' : 'needs.whyAll')}</HeardLine>) : undefined;
  const lead = web ? (
    <>
      <PageLead title={t('title')} sign="bell" why={t('lead')} tabs={<PlaceLinks current="inbox" />} more={<>
        {!phone && said}
        {/* Also where every notice needs the person: the list, whose bar has this button, is away then. From here nothing says which rows are in sight, so more than those that need the person is always asked first. */}
        {(phone || onlyNeeds) && showReadAll && <Button busy={markAll.running || bulkRunning} isDisabled={allUnsure} {...(allUnsure ? { disabledReason: t('readHeld') } : {})}
          onPress={() => pressAll([])}>{t('readAll')}</Button>}
        {/* The list's own bar is away with it: Refresh, and the way to the list with its search, filters, order and picking of several. */}
        {onlyNeeds && <Button icon="search" onPress={() => setLook('1')}>{t('needs.find')}</Button>}
        {onlyNeeds && <IconButton icon="reload" label={t('an.refresh')} onPress={() => { void unread.refetch(); void archive.refetch(); fromComputers.again(); }} />}
      </>} />
      {/* On a phone the head folds its buttons away; what became of a press stays in sight. */}
      {phone && said}
      <Faq faq={{ items: questions }} />
    </>
  ) : null;

  return feedFrame(
    <ListDetailPage
      mode="side"
      inspectorWidth={web ? 400 : 440}
      storageKey="notifications"
      {...(web ? {} : { views })}
      header={web ? undefined : {
        title: t('title'),
        subtitle: t('lead'),
        // The Inbox / Notices / Get notified tabs open directly under the header: their line closes it.
        tabsFollow: true,
        actions:
          said,
      }}
      toolbar={noAccess ? undefined : rowNotice}
      list={
        noAccess ? (
          feedColumn(<>{lead}<NoAccessState title={t('token.title')} body={t('token.body')} signOut /></>)
        ) : (
        feedColumn(<>
          {lead}
          {web ? <NeedsFirst beside={!!current} {...(phone || !current ? {} : { open: current.id })} rows={needRows} leadOf={(n) => leadOf(n, eventOf(n).primary)} read={(id) => void ack(id)} held={(id) => ackOf(id) !== undefined && ackOf(id) !== 'failed'} /> : <WaitingChats />}
          <BotReports />
          {!onlyNeeds && listCard(t(needRows.length > 0 ? 'list.others' : 'list.all'), <DataTable
            label={
              // No total yet (loading, or a read failed): name the list without a count, never "0 in all".
              total === undefined ? t('title') : t('allList', { n: total })
            }
            view={view}
            columns={columns}
            groupBy={tableGroups ? view.groupOf : undefined}
            groups={tableGroups ?? []}
            // A feed at every width: the title, the whole sentence under it, and where it leads.
            presentation="list"
            markAll={showReadAll && !(web && phone) ? { count: unreadNow ?? 0,label: hidesUnread || (web && needRows.length > 0) ? t('readAllInbox') : undefined, busy: markAll.running || bulkRunning, isDisabled: allUnsure, disabledReason: allUnsure ? t('readHeld') : undefined, onPress: pressAll } : undefined}
            // The feed's one order switch (list rows have no column headers to sort by): in the toolbar, or in the
            // view menu when the toolbar is tight.
            toolbarActions={[
              {
                id: 'order',
                label: t(oldestFirst ? 'order.newest' : 'order.oldest'),
                icon: oldestFirst ? 'arrow-down' : 'arrow-up',
                iconOnly: true,
                onPress: () => view.setSort({ id: 'when', desc: oldestFirst }),
              },
            ]}
            countLabel={() =>
              box === 'unread'
                ? cappedUnread
                  ? t('count.unreadCapped', { n: unreadMatched, total: unreadNow ?? 0 })
                  : hidesUnread
                    ? t('count.unreadOf', { n: unreadMatched, total: unreadNow ?? 0 })
                    : t('count.unread', { count: unreadMatched })
                : cappedAll
                  ? t('count.shownNewest', { n: matchedAll, total: ofAll ?? 0 })
                  // Under "Needs you" with its own number, each day says how many it has: one more total would only stand beside the
                  // button's number, which counts something else. Without days (all of one time) the total is the only number.
                  : needRows.length > 0 && useGroups ? '' : t('count.archive', { count: matchedAll })
            }
            onRetry={() => {
              if (unread.error) void unread.refetch();
              if (archive.error) void archive.refetch();
            }}
            onRefresh={() => {
              void unread.refetch();
              void archive.refetch();
              fromComputers.again();
            }}
            rowMark={(n) => messageRowMark(isUnread(n))}
            // Picking rows only serves Mark read: nothing to pick for while everything is read.
            selectable={box !== 'archive' && (unreadTotal ?? 0) > 0}
            bulkActions={(picked) => (
              <Button size="sm" busy={bulkRunning} isDisabled={bulkRunning} onPress={() => void markMany(picked.flatMap((n) => membersOf(n)))}>
                {t('read')}
              </Button>
            )}
            actions={rowEntries}
            menuRoom
            {...(web ? { search: t('list.search') } : {})}
            storageKey="notifications"
            fill={!web}
            // Under "Unread" with nothing unread: good news, not a search that found nothing.
            noMatch={box === 'unread' && unreadTotal === 0 ? t('noneUnread') : undefined}
            empty={
              <EmptyState
                icon="bell"
                picture={<Drawing art={artBell} />}
                // While a computer has not said what its programs reported, the line above the list says so, and the same place has the page's name.
                title={t(allHeard(fromComputers.heard) ? 'noneAtAll' : 'title')}
                body={t('noneAtAllHint')}
                secondary={<FaqLink item={byId.kinds}>{t('noneAtAllMore')}</FaqLink>}
                action={<Button onPress={() => go(links.learn)}>{t('h.tab.learn')}</Button>}
              />
            }
          />, today)}
          {/* The browser-alert tip shows only when the "Where you get notified" card is not already in view and the list loaded. */}
          {!loading && !listError && hintRow(<NotifyHint kind="inbox" />)}
          <AskReadAll isOpen={askAll || (win === 'read-all' && showReadAll)} onClose={() => { setAskAll(false); if (win === 'read-all') setWin(undefined, { replace: true }); }} onYes={() => void readAll()} overlayId="notifications-read-all" />
        </>, column)
        )
      }
      detail={noAccess ? null : detail}
    />,
  );
}

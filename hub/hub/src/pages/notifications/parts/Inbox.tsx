// The Inbox: every notice, unread and read, and beside it in the same frame the one being read (ListDetailPage mode side; a narrow
// page has one of the two at a time). Each row is the kit's message row (messageColumns) with what the bell's row says (rowDetail.ts):
// a dot and a bold title while unread, which one it is about, where, and the time at the end; every row has the same height.
// The list's first group is "Needs you", with its one number: notices, Bots, chats, computers and payments (NeedsFirst.tsx). Then the
// Bots' reports, then the notices by age; several alike fold into one line (feed.ts). While no notice is open the reading pane shows
// the newest one that needs the person, else the newest: it is not opened by that, so it stays unread. Search, "Mark all read" with its
// number, and the filters (read or unread, kind, "Needs you") are the table's own toolbar. The selection and filters live in the URL,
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
  LinkButton,
  ListDetailPage,
  NoAccessState,
  OutcomeSlot,
  Skeleton,
  Stack,
  StatusPill,
  Tag,
  TextButton,
  When,
  NotifyHint,
  messageColumns,
  messageRowMark,
  formatAge,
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
import type { LampState } from '@kit/chat/Lamp';
import { useHeard } from '@kit/heard';
import { PageLead } from '@kit/look';
import { HeardLine } from '@kit/states/HeardLine';
import { inNewsOrder } from '@kit/newsOrder';
import { allHeard, type Heard } from '@kit/states/heardWords';
import { alive, capture, computerSel, hostEnv, hubSiteOrigin, identityEpoch, officialPageSite, unseenBots, useCore, type Ctx } from '@core';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Box,
  type Change,
  type Notice,
  type Severity,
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
import { BotReportRows } from './BotReportRows';
import { BotReports, WaitingChats } from './BotReports';
import { rowDetail } from '../rowDetail';
import { SIGN } from '../sign';
import { NeedsFirst } from './NeedsFirst';
import { TopGroup } from './TopRows';
import { useNeedsBeside } from './useNeedsBeside';
import { useOpenTop } from './useOpenTop';
import { useAsks } from './useWaitingNames';
import { PlaceLinks } from './PlaceLinks';
import { ForgetHold, ForgetReadAll } from './ForgetReadAll';
import { ACTION_PAGE, KINDS, eventOf, tokenNameOf, type ActionId, type KindId } from '../events';
import { useComputerNotices } from '../computerNotices';
import { FOLD_MIN, PERIODS, buildFeed, foldKey, foldTitle, periodOf, type PeriodId } from '../feed';
import { failedNamed, noticeLead, noticePlainText, plainMessage, readAllShown } from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import { links as accountLinks } from '../../account/links';
import { links as billingLinks } from '../../billing/links';
import { useReportWords } from '../../bots/links';
import { links as computerLinks } from '../../computers/links';
import { links as homeLinks } from '../../home/links';
import { links as keyLinks } from '../../keys/links';
import { links as supportLinks } from '../../support/links';
import { usePageViews, useTabUnread } from './PageTabs';
import { feedColumn, feedFrame, hintRow, isolated, kindMark, listCard, metaWord, needsCount, noticeBody, openCard, readingPane, rowLabels, rowLine, rowSign, rowsBox } from './noticeBits';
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
/** From this page width on the list and the reading pane stand beside each other: the page's edges (48), a list whose rows have room for a
 *  title and its button on one line (580), the line, and the pane at its least (320). Under it the list stands alone, and there it has that
 *  room again. The page's width is without the menu, so a menu that is unfolded counts by itself. */
const BOTH_MIN_PX = 950;
/** The pane's width as the kit keeps it. Desk.module.css draws it by the page's width, and adds what the person moved the line by. */
const PANE_PX = 440;
/** Under this list width a row says its time short, as the bell does on a phone ("26m"). Desk.module.css leaves the labels out there. */
const LIST_MIN_PX = 480;
/** From this list width on a row under "Needs you" has its title, its button, its time and its three dots side by side. */
const BUTTON_MIN_PX = 680;
/** The most notices one press of Mark all read marks one by one, without a question. The API allows an account's
 *  changes a small number a minute (20 unless a server raises it), and more would keep the person waiting. */
const ONE_BY_ONE_MAX = 20;
/** A notice's level as the pill's tone. */
const levelTone = (n: Pick<Notice, 'severity'>): 'danger' | 'accent' => (n.severity === 'ERROR' ? 'danger' : 'accent');
/** Whether a notice shows its level: only one the platform marked a warning or an error, and only where its kind says
 *  the level matters (events.ts). */
const showsLevel = (n: Notice): boolean => eventOf(n).level !== 'quiet' && (n.severity === 'ERROR' || n.severity === 'WARNING');
/** The lamp on a row's sign, as in the bell. */
const LAMP: Partial<Record<Severity, LampState>> = { WARNING: 'needs', ERROR: 'failed' };
/** When a notice was written, in ms; one without a time is the oldest. */
const timeOf = (n: Notice): number => Date.parse(n.at ?? '') || 0;
const newestOf = (list: readonly Notice[]): Notice | undefined => list.reduce<Notice | undefined>((a, n) => (a && timeOf(a) >= timeOf(n) ? a : n), undefined);

/** Every row of the list, those of its first groups (TopRows.tsx) and the table's, and what each is: the same notice in another group is
 *  another row. */
const LINES = 'li[data-top-row], tr[data-row-id]';
const lineOf = (el: Element): string => `${el.tagName} ${el.getAttribute('data-top-row') ?? el.getAttribute('data-row-id') ?? ''}`;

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
  // The notices that had a row under "Needs you" on the web: one that is opened there keeps it while it is open.
  const stoodFirst = useRef(new Set<string>());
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
  const web = hostEnv().browserPage === true;
  // On the web a read one leaves "Needs you" for its day, so the rows are as many as its number says (the one that is open keeps its
  // place until it is closed). The newest notice about a computer that is down is the one row of both: it stays, read or not, until
  // that is over, and an older one about the same stands at its day, as does one about what Billing's row says.
  const { rows: besideNotices, shared, covered } = useNeedsBeside(web ? all : undefined);
  // Chats and Bots that wait stand on this page too: until all of it has answered nobody can say that nothing needs the person.
  const waitsHeard = useHeard();
  const heard: Heard = {
    ...waitsHeard,
    reading: waitsHeard.reading || fromComputers.heard.reading,
    unread: [...new Set([...waitsHeard.unread, ...fromComputers.heard.unread])],
    unsure: waitsHeard.unsure || fromComputers.heard.unsure,
  };
  /** Whether a notice that needs the person stands under "Needs you": while unread, in a terminal for the rest of the visit too. */
  const waiting = useCallback((n: Notice) => {
    if (!web) return !n.read || (box !== 'archive' && stood.current.has(n.id));
    if (covered.has(n.id)) return shared.has(n.id);
    return !n.read || (box !== 'archive' && n.id === selected && stoodFirst.current.has(n.id));
  }, [web, box, covered, shared, selected]);
  /** The group a notice belongs to: the one that stands for a computer needs the person, whatever its own level is. */
  const period = useCallback((n: Notice): PeriodId => (shared.has(n.id) ? 'needs' : periodOf(n, now, waiting(n))), [shared, now, waiting]);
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
  // The room of the list itself: beside the reading pane it is a part of the page.
  const column = useRef<HTMLDivElement>(null);
  const narrow = useContainerNarrow(LIST_MIN_PX, column);
  const tight = useContainerNarrow(BUTTON_MIN_PX, column);
  const onePane = useContainerNarrow(BOTH_MIN_PX);
  const opened = useRef<HTMLDivElement>(null);
  const phone = useIsPhone();
  const [kindParam] = useSearchParam('type');
  const [lookParam] = useSearchParam('look');
  const [sortParam] = useSearchParam('sort');
  const [queryParam] = useSearchParam('q');
  const loading = unread.isPending || archive.isPending;
  const listError = unread.error ?? archive.error;
  // A shared-access (token) session: core refuses the account's notices unsent, so Try again could never work; say
  // where they are instead, as Keys and Vault do. The page keeps its frame (title, subtitle); the notice is the list.
  const refused = listError?.code;
  // The tabs stay (one toolbar for both states): Learn reads nothing of the account, and Notices says the same as this.
  const noAccess = refused === 'TOKEN_SESSION_REFUSED' || refused === 'TOKEN_LACKS';
  /** Both reads have answered and brought no notice. */
  const noNotice = !loading && !rows?.length;
  const asksWaiting = useAsks().length + besideNotices.length;
  const reportWords = useReportWords();
  const botReports = unseenBots(useShellData().reports).length;
  const reportsHere = web && served.bots ? botReports : 0;
  /** The list and the reading pane stand beside each other, in one frame. Without any notice there is a list only where somebody else waits. */
  const split = web && !phone && !onePane && !noAccess && !(noNotice && (!!listError || asksWaiting + reportsHere === 0));
  /** Every notice that needs the person, newest first, whatever the filters leave of the list. */
  const needsAll = useMemo(() => (web ? (rows ?? []).filter((n) => period(n) === 'needs').sort((a, b) => timeOf(b) - timeOf(a)) : []), [web, rows, period]);
  useEffect(() => { for (const n of needsAll) stoodFirst.current.add(n.id); }, [needsAll]);
  const hasOnlyLook = web && !box && !kindParam && !searching;
  const isUnfiltered = hasOnlyLook && !lookParam;
  const isAllNeeds = isUnfiltered && needsAll.length > 0 && needsAll.length === rows?.length;
  // Unfiltered, what needs the person is the list's first group, with rows of its own (NeedsFirst): three, then the rest at a press.
  const lifted = isUnfiltered && !isAllNeeds;
  // Where the list holds nothing else (every notice needs the person, or the filter "Needs you"), the notices are the table's rows
  // and only whoever else waits stands over them, in the same group.
  const together = isAllNeeds || (hasOnlyLook && !!lookParam && asksWaiting > 0);
  /** What the one number of "Needs you" counts; 0: the group is not there. */
  const needsNumber = lifted || together ? needsAll.length + asksWaiting : 0;
  const needRows = useMemo(() => (lifted ? needsAll : []), [lifted, needsAll]);
  const listRows = useMemo(() => (needRows.length ? rows?.filter((n) => !needRows.includes(n)) : rows), [rows, needRows]);
  /** The group a row of the list stands in. */
  const listPeriod = useCallback((n: Notice) => (lifted ? periodOf(n, now, false) : period(n)), [now, lifted, period]);
  // The notices whose row under "Needs you" is in sight, as NeedsFirst says it.
  const needsInSight = useRef<readonly string[]>([]);
  const tellInSight = useCallback((ids: readonly string[]) => { needsInSight.current = ids; }, []);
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
    stoodFirst.current.clear();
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

  /** Whether a row reads as unread: any notice it stands for is. On the web a fold that is open does not once its notice is read,
   *  as the pane says; a mark that did not go through leaves it unread. Closed, it does again while others in it are unread. */
  const isUnread = (n: Notice): boolean => {
    const members = membersOf(n);
    const isOpenAndRead = web && members.length > 1 && n.id === selected && (n.read || ackOf(n.id) === 'done');
    return !isOpenAndRead && members.some((m) => !m.read);
  };
  /** On the web a row's labels, at the end of its title's line, over the time: security, money, news from Hoody, an urgent one of a
   *  computer. All are the same plain word; the level is the sign's lamp. */
  const labelsOf = (n: Notice): ReactNode => {
    const { security, kind } = eventOf(n);
    const labels = [n.from?.urgent && t('pc.urgent'), security ? t('tag.security') : kind === 'billing' && t('kind.billing'), kind === 'news' && t('kind.news')].filter((w): w is string => !!w);
    return labels.length > 0 ? rowLabels(labels) : null;
  };
  // What a row says about its notice beside the title. On the web how many it stands for, right after it, then its labels.
  const rowMarks = (n: Notice): ReactNode[] => {
    const ev = eventOf(n);
    const count = membersOf(n).length;
    const many = count > 1 && <Tag key="count">{t('fold.count', { n: count })}</Tag>;
    if (web) return [many, labelsOf(n)].filter(Boolean);
    const urgent = n.from?.urgent && <StatusPill key="urgent" tone="accent">{t('pc.urgent')}</StatusPill>;
    const security = ev.security && <Tag key="security">{t('tag.security')}</Tag>;
    const news = ev.kind === 'news' && <Tag key="news" tone="accent">{t('kind.news')}</Tag>;
    return [
      n.from && <ComputerHover key="computer" within id={n.from.id} name={n.from.name}><Tag><ComputerLink plain name={n.from.name} id={n.from.id} /></Tag></ComputerHover>,
      urgent,
      showsLevel(n) && <StatusPill wrap key="level" tone={n.read ? 'neutral' : levelTone(n)}>{t(`sev.${n.severity}`)}</StatusPill>,
      security,
      news,
      many,
    ].filter(Boolean);
  };
  // The second line, as the bell's: which one it is about (rowDetail.ts) or, where the title says it all, its sentence; then where.
  // What a program on a computer sent says its own words, and where is that computer. While a search is typed the sentence stands there:
  // the word that was looked for may be in it. A notice without any words says what it is about: no row has an empty second line.
  // `when`: the time at its end; a row under "Needs you" has it after its button.
  const rowSays = (n: Notice, when: ReactNode): ReactNode => {
    const { what, where } = rowDetail(membersOf(n));
    const sentence = noticeLead(plainMessage(n)) || kindLabel(n);
    return rowLine({
      what: n.from || searching ? sentence : what || sentence,
      where: n.from ? <ComputerHover within id={n.from.id} name={n.from.name}><ComputerLink plain cut name={n.from.name} id={n.from.id} /></ComputerHover> : where,
      when,
    });
  };
  /** A row's sign: what the notice is about. On the web with the lamp of a warning or an error while it is unread. */
  const signOf = (n: Notice): ReactNode => {
    const { kind } = eventOf(n);
    if (web) return rowSign(SIGN[kind], [t(`kind.${kind}`), ...(showsLevel(n) ? [t(`sev.${n.severity}`)] : [])], showsLevel(n) && isUnread(n) ? LAMP[n.severity] : undefined);
    return kindMark(SIGN[kind], t(`kind.${kind}`));
  };

  const columns = useMemo(
    () =>
      messageColumns<Notice>({
        ids: { mark: 'kind', title: 'title', line: 'message', when: 'when' },
        labels: { mark: t('col.type'), title: t('col.title'), line: t('col.message'), when: t('col.when') },
        unread: isUnread,
        unreadLabel: t('unreadDot'),
        open: (n) => n.id === selected,
        mark: signOf,
        title: (n) => n.title || t('untitled'),
        marks: rowMarks,
        // A message of several paragraphs (news) keeps its first one here; the inspector has the rest.
        line: (n) => (web ? rowSays(n, n.at && <When at={n.at} text={narrow ? formatAge(n.at) : shortWhen(n.at)} />) : noticeLead(plainMessage(n))),
        lineText: (n) => plainMessage(n),
        // On the web the time ends the second line, as in the bell.
        when: (n) => (web ? null : n.at ? <When at={n.at} /> : ''),
        whenValue: (n) => n.at ?? '',
        whenAtMenu: !web,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the cells read t, the open notice and the feed's folds
    [t, feed, web, narrow, selected],
  );

  // The feed's order (?sort): newest first unless the person asks for the oldest first. What waits stays on top
  // either way; the ages then run the way the rows do.
  const oldestFirst = sortParam === 'when';
  /** The list has first groups of its own (firstGroups): every other row then stands under a head too, if it is the only one. */
  const hasFirst = needsNumber > 0 || (isUnfiltered && reportsHere > 0);
  const multiGroup = useMemo(() => {
    if (!listRows || listRows.length === 0) return false;
    const keys = new Set(listRows.map(listPeriod));
    return hasFirst || keys.size > 1;
  }, [listRows, listPeriod, hasFirst]);
  const group = useMemo(
    () => ({
      key: listPeriod,
      order: oldestFirst ? OLDEST_FIRST : PERIODS,
      // "Needs you" is everything that waits; under a filter some of its notices stand here, by another name.
      label: (k: string) => (web && k === 'needs' && !together ? t('list.act') : t(`period.${k as (typeof PERIODS)[number]}`)),
    }),
    [t, listPeriod, oldestFirst, web, together],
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
        // Every unread one that needs the person, a read one while its computer is down or its payment due, and one opened here keeps its
        // place for the rest of the visit; among the read notices alone, the ones that did need the person.
        value: (n: Notice) => (shared.has(n.id) || (eventOf(n).level === 'needs' && (box === 'archive' || !n.read || stood.current.has(n.id))) ? '1' : '0'),
        options: [{ value: '1', label: t('h.filter.lookOnly') }],
      },
    ],
    [t, feed, keptIds, box, shared],
  );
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

  // With no notice open the pane shows one by itself: the newest that needs the person, else the newest. Under a search or a filter it
  // is one of the rows that are left. It is only shown there, not opened: nothing marks it read but a press.
  const restAmong = (!isUnfiltered && view.matchedRows.length > 0 ? view.matchedRows : rows) ?? [];
  const atRest = split && !current && !loading ? newestOf(restAmong.filter((n) => period(n) === 'needs')) ?? newestOf(restAmong) : undefined;
  /** The notice in the pane: the opened one, or the one it shows by itself. */
  const shown = current ?? atRest;
  const shownEvent = shown ? eventOf(shown) : undefined;
  const primary = shown ? leadOf(shown, shownEvent?.primary) : null;
  const secondLead = shown ? leadOf(shown, shownEvent?.secondary) : null;
  // Two buttons never share words the Hub made: a second link the Hub named like the first (two pages of one site, the
  // second with no words of its own) is named by its address instead. Words the notice gave are shown as written.
  const secondary = secondLead && primary && secondLead.made && secondLead.label === primary.label ? { ...secondLead, label: t('action.linkTo', { host: addressOf(secondLead.href) }) } : secondLead;
  // The fold the shown notice stands for (it is the fold's row): the others are one press away, each on its own row.
  const shownFold = shown ? feed?.folds.get(shown.id) : undefined;
  // The fold the person opened from the shown notice: its notices, newest first, so it can be folded again.
  const openedFold = useMemo(() => {
    if (!shown || shownFold || !all || searching || !eventOf(shown).folds) return undefined;
    const keyOf = (n: Notice) => foldKey(period(n), foldTitle(n), foldsUnread(n));
    const key = keyOf(shown);
    if (!openFolds.has(key)) return undefined;
    const members = all.filter((n) => eventOf(n).folds && keyOf(n) === key).sort((a, b) => Date.parse(b.at ?? '') - Date.parse(a.at ?? ''));
    return members.length >= FOLD_MIN ? { key, members } : undefined;
  }, [shown, shownFold, all, searching, openFolds, period, foldsUnread]);
  const foldAgain = () => {
    if (!openedFold) return;
    // The fold's row is its newest notice: that one stays open, so the row the detail belongs to is still there.
    const lead = openedFold.members[0];
    if (current && lead && lead.id !== selected) select(lead.id, { replace: true });
    setOpenFolds((o) => new Set([...o].filter((k) => k !== openedFold.key)));
  };
  const shownAck = shown ? ackOf(shown.id) : undefined;
  // What became of a mark stands beside the opened notice; of one that is not open the line above the list says it, as of every row.
  const openAck = current ? currentAck : undefined;
  const canMark = !!shown && !shown.read && (!shownAck || (!current && shownAck === 'failed'));
  const shownRead = !!shown && (shown.read || shownAck === 'done');
  // A long name in a button breaks in the browser's pane, like the title: nothing there is cut.
  const wraps = web ? { shrink: true, wrap: true } : {};
  // Where the notice leads is a link: a Hub page through the router, any other address in a new tab.
  const leadButton = (lead: Lead, accent: boolean) => (
    <LinkButton key={lead.id} href={lead.href} variant={accent ? 'primary' : 'secondary'} literal={lead.own} {...wraps}>
      {lead.label}
    </LinkButton>
  );
  // What else the one row stands for, where the notice's own places do not lead there: each computer of a server that ended.
  const alsoLinks = shown ? (shared.get(shown.id) ?? []).filter((r) => r.href !== primary?.href && r.href !== secondary?.href) : [];
  const alsoWords = (r: { go: string; line: string }) => (r.go === primary?.label || r.go === secondary?.label ? r.line : r.go);
  const notice = shown ? (
    <>
      <DetailHeader
        leading={web ? rowSign(SIGN[shownEvent?.kind ?? 'other']) : <Icon name={KIND_ICON[shownEvent?.kind ?? 'other']} tone="muted" />}
        title={<bdi>{shown.title || t('untitled')}</bdi>}
        titleWraps
        // The level, where the notice has one; what it is about is the first word of the line below.
        status={showsLevel(shown) ? <StatusPill tone={levelTone(shown)}>{t(`sev.${shown.severity}`)}</StatusPill> : undefined}
        meta={
          <>
            <span>{shown.from ? <><ComputerLink name={shown.from.name} id={shown.from.id} />{shown.from.app ? <> · {isolated(shown.from.app)}</> : null}</> : kindLabel(shown)}</span>
            {shown.at && <When at={shown.at} {...(web ? { text: shortWhen(shown.at) } : {})} />}
            {shownRead && !shown.from && metaWord(t('state.read'))}
          </>
        }
      />
      <DetailBody>
        <Stack gap={4}>
          {(openAck === 'pending' || openAck === 'failed' || shownFold || openedFold) && (
            <Row gap={2} wrap>
              {openAck === 'pending' && (
                <>
                  <StatusPill tone="warn" tip={t('pendingNamed', { title: titleOf(shown.id) })}>
                    {t('ack.pendingMeta')}
                  </StatusPill>
                  <TextButton onPress={() => void checkAck()}>{t('an.held.check')}</TextButton>
                  <ForgetHold key={shown.id} what="forgetOne" overlayId="notifications-forget-detail" holds={readHolds.has(shown.id) ? [readHolds.get(shown.id) as string] : []} onForget={([hold]) => markRead.forget({ id: shown.id, hold: hold as string })} />
                </>
              )}
              {openAck === 'failed' && (
                <>
                  <StatusPill tone="danger" tip={t('failedNamed', { title: titleOf(shown.id) })}>
                    {t('ack.failedMeta')}
                  </StatusPill>
                  <TextButton onPress={() => void ack(shown.id)}>{t('ack.tryAgain')}</TextButton>
                </>
              )}
              {(shownFold || openedFold) && (
                <>
                  <RowNote>{shownFold ? t('fold.metaMore', { n: shownFold.members.length }) : t('fold.metaEach', { n: openedFold?.members.length ?? 0 })}</RowNote>
                  {shownFold ? (
                    <FoldSwitch each onPress={() => setOpenFolds((o) => new Set([...o, shownFold.key]))} />
                  ) : (
                    <FoldSwitch each={false} onPress={foldAgain} />
                  )}
                </>
              )}
            </Row>
          )}
          {/* The notice's picture above its words, when it has one. Else news from Hoody opens under the Hub's own drawn
              banner (no picture file); every other notice is its words. */}
          {noticeBody(plainMessage(shown), shownEvent?.kind === 'news', shown.image)}
          {/* What to do about it, right under the words (no footer far below a short notice): quiet secondary link before
              the primary accent action, then Mark read. Once a mark-read is pending or failed, the header meta line holds it. */}
          {(primary || secondary || alsoLinks.length > 0 || canMark) && (
            <Row gap={2} wrap>
              {alsoLinks.map((r) => <LinkButton literal key={r.key} href={r.href} variant="secondary" {...wraps}>{alsoWords(r)}</LinkButton>)}
              {secondary && leadButton(secondary, false)}
              {primary && leadButton(primary, !shown.from)}
              {shown.from && <Button chip={false} busy={fromComputers.busy} onPress={() => void dismiss(shownFold?.members ?? [shown])}>{shownFold ? t('pc.dismissMany', { n: shownFold.members.length }) : t('pc.dismiss')}</Button>}
              {canMark && (
                <Button busy={markRead.running} onPress={() => void ack(shown.id)}>
                  {t('read')}
                </Button>
              )}
            </Row>
          )}
        </Stack>
      </DetailBody>
    </>
  ) : null;
  useOpenTop(column, opened, split ? undefined : current?.id);
  // Another notice in the same pane is read from its first line.
  useEffect(() => {
    const box = opened.current?.closest('[data-detail-scroll]');
    if (box) box.scrollTop = 0;
  }, [shown?.id]);
  // The pane stays and its words change, so what had the focus there can be gone: then it goes on to the opened notice's title, and
  // from the × of a closed one to the list, to the row the pane belongs to now.
  const wasOpen = useRef(selected);
  // With one pane (a phone) an opened notice stands in the list's place. Its row and those after it are kept, as they stood: closed, by
  // Escape, the arrow or the browser's Back, the focus goes to that row, or to the next one when it moved away (read, it leaves "Needs you").
  const stoodAt = useRef<{ id: string; lines: readonly string[] } | undefined>(undefined);
  useEffect(() => {
    if (!web || split || !selected || stoodAt.current?.id === selected) return;
    const lines = [...(column.current?.querySelectorAll(LINES) ?? [])].map(lineOf);
    const at = lines.findIndex((x) => x.endsWith(` ${selected}`));
    if (at >= 0) stoodAt.current = { id: selected, lines: lines.slice(at) };
  });
  useEffect(() => {
    const was = wasOpen.current;
    wasOpen.current = selected;
    if (web && !split && was && !selected) {
      const stands = stoodAt.current;
      stoodAt.current = undefined;
      // After the kit, which goes to the list's active row on Escape. A notice opened by its address has no row that is kept: that one then.
      const frame = hostEnv().browserPage === true ? requestAnimationFrame(() => {
        const drawn = new Map([...(column.current?.querySelectorAll<HTMLElement>(LINES) ?? [])].map((el) => [lineOf(el), el] as const));
        const line = drawn.get(stands?.lines.find((x) => drawn.has(x)) ?? '') ?? column.current?.querySelector<HTMLElement>('tr[tabindex="0"]');
        (line?.matches('li') ? line.querySelector<HTMLElement>('a') : line)?.focus();
      }) : 0;
      return () => { if (hostEnv().browserPage === true) cancelAnimationFrame(frame); };
    }
    if (!split || !!was === !!selected || (hostEnv().browserPage === true && document.activeElement !== document.body)) return;
    const next = selected ? opened.current?.querySelector<HTMLElement>('[data-hub-title]') : column.current?.querySelector<HTMLElement>('li[aria-current] a, tr[tabindex="0"]');
    next?.focus({ preventScroll: true });
  }, [selected, split, web]);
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
      // Where the notice leads. On the web every row ends the same way: the ⋯ has it, and the opened notice its button.
      ...(lead ? [{ id: 'go', label: lead.label, inline: !web && !n.from, ...(lead.outside ? { icon: 'external' as const } : {}), onAction: () => follow(lead) }] : []),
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

  // Every notice the account has, both reads together; undefined while either is not known.
  const total = unread.data && archive.data ? unread.data.total + archive.data.total + fromComputers.rows.length : undefined;
  // The unread among the rows the search and filters match: a read row kept under "Unread" (opened or marked here)
  // is a match but no longer unread, and one the filters leave out is no match at all. A fold counts each of its notices.
  const unreadMatched = [...new Set([...needRows, ...view.matchedRows])].reduce((k, n) => k + membersOf(n).reduce((u, m) => u + (m.read ? 0 : 1), 0), 0);
  const matchedAll = [...needRows, ...view.matchedRows].reduce((k, n) => k + membersOf(n).length, 0);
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
    // Under "Needs you" those whose row stands there: not the ones behind "Show more", and none while the group is closed.
    const here = new Set([...drawn.map((n) => n.id), ...needsInSight.current]);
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
  /** The address of an opened notice beside the list as it is now: its filters, its search and its order stay. */
  const itemHref = (id: string): string => {
    const stays = Object.entries({ box: boxParam, type: kindParam, look: lookParam, sort: sortParam, q: queryParam }).filter((x): x is [string, string] => !!x[1]);
    return stays.length > 0 ? `${links.inbox}?${new URLSearchParams([...stays, ['sel', id]]).toString()}` : links.item(id);
  };
  // The list's first groups, in the order of the bell's window (kit/newsOrder.ts): what needs the person, then what the Bots wrote. Their rows are a group's note, over its rows if it has any
  // (the first group where every notice needs the person); they stand on the list's first page.
  const firstGroups: readonly (TableGroup & { count: number })[] = loading || !hasFirst ? [] : inNewsOrder<TableGroup & { count: number }>({
    ...(needsNumber > 0 ? { needs: {
      id: 'needs',
      label: t('period.needs'),
      count: needsNumber,
      countLabel: needsCount(needsNumber),
      ...(needRows.length + asksWaiting > 0 ? { note: (
        <NeedsFirst
          rows={needRows}
          beside={besideNotices}
          hereId={shown?.id}
          leadOf={(n) => leadOf(n, eventOf(n).primary)}
          signOf={signOf}
          saysOf={(n) => rowSays(n, null)}
          labelsOf={labelsOf}
          menuOf={(n, hasButton) => rowEntries(n).filter((e) => !hasButton || e === '-' || e.id !== 'go')}
          itemHref={itemHref}
          isNarrow={narrow}
          isTight={tight}
          onShown={tellInSight}
        />
      ) } : {}),
    } } : {}),
    ...(isUnfiltered && reportsHere > 0 ? { reports: { id: 'reports', label: reportWords.title, count: reportsHere, note: <BotReportRows isNarrow={narrow} isTight={tight} /> } } : {}),
  }).map((g) => g.is);
  /** They stand in the table, which has rows; else above it. */
  const firstInTable = firstGroups.length > 0 && view.rows.length > 0;
  const withFirst = firstInTable && view.page <= 1;
  const useGroups = visibleGroups.length > (firstInTable ? 0 : 1);
  const tableGroups: readonly TableGroup[] | undefined = useGroups && view.groups
    ? [
        ...(withFirst ? firstGroups : []),
        ...view.groups.filter((g) => !withFirst || !firstGroups.some((f) => f.id === g.id)).map((g) => ({ id: g.id, label: g.label, count: g.count })),
      ]
    : undefined;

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
  // Where the person stands today, over the list. With something under "Needs you" that group says it, unless the page does not know
  // all of it.
  const today = isUnfiltered && rows ? (needsNumber > 0 ? (cappedUnread ? t('needs.whyMore', { n: needsNumber }) : undefined) : <HeardLine heard={heard}>{t((unreadNow ?? 0) > 0 ? 'needs.whyNone' : 'needs.whyAll')}</HeardLine>) : undefined;
  const lead = web ? (
    <>
      <PageLead title={t('title')} sign="bell" why={t('lead')} tabs={<PlaceLinks current="inbox" />} more={<>
        {!phone && said}
        {/* From here nothing says which rows of the table are in sight, so more than those that need the person is always asked first. */}
        {phone && showReadAll && <Button busy={markAll.running || bulkRunning} isDisabled={allUnsure} {...(allUnsure ? { disabledReason: t('readHeld') } : {})}
          onPress={() => pressAll([])}>{t('readAll')}</Button>}
      </>} />
      {/* On a phone the head folds its buttons away; what became of a press stays in sight. */}
      {phone && said}
      <Faq faq={{ items: questions }} />
    </>
  ) : null;
  /** The list in the one frame as it is, and with one pane in a card without a head: the tab over it says what it is. */
  const inCard = (rowsOf: ReactNode): ReactNode => (split ? rowsOf : listCard(t('list.all'), rowsOf));
  const nothing = (
    <EmptyState
      icon="bell"
      picture={<Drawing art={artBell} />}
      // While a computer has not said what its programs reported, this place has the page's name. Who has not answered stands over the
      // list; an empty list draws no such line on the web, so it stands under the words here.
      title={t(allHeard(fromComputers.heard) ? 'noneAtAll' : 'title')}
      body={t('noneAtAllHint')}
      hint={web && !allHeard(heard) ? <HeardLine heard={heard}>{null}</HeardLine> : undefined}
      secondary={<FaqLink item={byId.kinds}>{t('noneAtAllMore')}</FaqLink>}
      action={<Button onPress={() => go(links.learn)}>{t('h.tab.learn')}</Button>}
    />
  );
  // Beside the list the pane is never an empty frame: a notice, else (while the lists are on their way) its room, else the page's own
  // words for an Inbox without notices.
  const pane = notice
    ? (split ? readingPane(notice, opened, !current) : openCard(notice, opened))
    : split ? readingPane(<DetailBody>{loading ? <Skeleton rows={4} /> : nothing}</DetailBody>, undefined, true) : null;
  // No table to stand in: then the first groups have heads of their own, over what the table says instead of rows.
  const firstAlone = firstGroups.length > 0 && !firstInTable && rowsBox(firstGroups.map((g) => <TopGroup key={g.id} title={g.label} count={g.countLabel ?? g.count}>{g.note}</TopGroup>), true);

  return feedFrame(
    <ListDetailPage
      mode="side"
      // One pane is the kit's own form for a narrow page; the page says when, so that its frame and its list agree with it.
      detailAt={web && !split ? 'replace' : 'side'}
      // What the pane shows while nothing is open is no notice: it has no × and Esc leads to the list.
      detailStays={split && !current}
      // What is open is the opened notice alone, never the one the pane shows by itself. The page learns its width, and whether there are
      // notices, after it has drawn the pane once: without this the kit took the pane going away for a notice that was closed, and gave the
      // focus to the first control over the list, the page's "?".
      {...(web ? { selected: selected ?? '' } : {})}
      // The arrow keys read on from an open notice; with none open they only move in the list, and nothing is marked read by them.
      {...(web ? { onFollow: (id: string) => { if (selected) select(id, { replace: true }); } } : {})}
      inspectorWidth={PANE_PX}
      // A key of its own in the one frame: a width kept for the pane this page had before means another list.
      storageKey={split ? 'notifications.joined' : 'notifications'}
      banner={split ? lead : undefined}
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
          {!split && lead}
          {!web && <><WaitingChats /><BotReports /></>}
          {inCard(<>{firstAlone}{!(split && noNotice) && rowsBox(<DataTable
            label={
              // No total yet (loading, or a read failed): name the list without a count, never "0 in all".
              total === undefined ? t('title') : t('allList', { n: total })
            }
            view={view}
            columns={columns}
            groupBy={tableGroups ? view.groupOf : undefined}
            groups={tableGroups ?? []}
            // The row of the notice in the pane is the chosen one, also of the one it shows by itself.
            {...(web && shown ? { activeId: shown.id } : {})}
            {...(today ? { toolbarNote: today } : {})}
            // A feed at every width: the title, the whole sentence under it, and where it leads.
            presentation="list"
            markAll={showReadAll && !(web && phone) ? { count: unreadNow ?? 0, label: hidesUnread ? t('readAllInbox') : undefined, busy: markAll.running || bulkRunning, isDisabled: allUnsure, disabledReason: allUnsure ? t('readHeld') : undefined, onPress: pressAll } : undefined}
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
                  // button's number, which counts something else.
                  : isUnfiltered && firstInTable ? '' : t('count.archive', { count: matchedAll })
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
            fill={!web || split}
            // Under "Unread" with nothing unread: good news, not a search that found nothing.
            noMatch={box === 'unread' && unreadTotal === 0 ? t('noneUnread') : undefined}
            empty={nothing}
          />)}</>)}
          {/* The browser-alert tip shows once the list loaded. */}
          {!loading && !listError && hintRow(<NotifyHint kind="inbox" />)}
          <AskReadAll isOpen={askAll || (win === 'read-all' && showReadAll)} onClose={() => { setAskAll(false); if (win === 'read-all') setWin(undefined, { replace: true }); }} onYes={() => void readAll()} overlayId="notifications-read-all" />
        </>, column, split)
        )
      }
      detail={noAccess ? null : pane}
    />,
    split,
  );
}

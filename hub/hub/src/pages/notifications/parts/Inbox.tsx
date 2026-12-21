// The Inbox: a feed of notices (unread or archive) and the kit's side inspector for the selected one (ListDetailPage
// mode side). Each row is a notice's kind, its title, its whole sentence and the one place it leads to (events.ts);
// what waits for the person comes first, then the rest by age, and several alike fold into one line (feed.ts). A priority summary and two shortcuts above the feed say what is unread, the latest news from Hoody and where notices reach the person. Search, the
// Unread | Archive switch, the kind filter and "Needs you" are the table's own toolbar. The selection, box and filters
// live in the URL, so Back and deep links work. Opening an unread notice marks it read; a mark-read whose outcome is
// unknown says so wherever the page shows it, from core's lock (a read-back settles it; it is never resent blindly).
import {
  ActionCards,
  Row,
  RowNote,
  Button,
  DataTable,
  DetailBody,
  DetailHeader,
  EmptyState,
  FaqLink,
  Icon,
  LinkButton,
  ListDetailPage,
  NoAccessState,
  OutcomeSlot,
  PageLinkTo,
  SegmentedControl,
  Stack,
  StatusPill,
  Tag,
  TextButton,
  UnreadMark,
  When,
  createColumnHelper,
  NotifyHint,
  openOutside,
  useContainerNarrow,
  useDataView,
  useDetailPane,
  useGo,
  usePageLink,
  useSearchParam,
  useSelection,
  usePendingToast,
  useStrings,
  type ActionCard,
  type IconName,
  type PageLink,
  type RowActionEntry,
  type TableGroup,
} from '@kit';
import { alive, capture, hostEnv, hubSiteOrigin, identityEpoch, officialPageSite, useCore, type Ctx } from '@core';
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
import { ForgetHold, ForgetReadAll } from './ForgetReadAll';
import { ACTION_PAGE, KINDS, eventOf, tokenNameOf, type ActionId, type KindId } from '../events';
import { FOLD_MIN, PERIODS, buildFeed, foldKey, periodOf } from '../feed';
import { noticeLead, noticePlainText, readAllShown } from '../logic';
import strings from '../strings.en.json';
import { links } from '../links';
import { links as accountLinks } from '../../account/links';
import { links as billingLinks } from '../../billing/links';
import { links as computerLinks } from '../../computers/links';
import { links as homeLinks } from '../../home/links';
import { links as keyLinks } from '../../keys/links';
import { links as supportLinks } from '../../support/links';
import { usePageViews, useTabUnread } from './PageTabs';
import s from './Inbox.module.css';
import { cardsRow, hintRow, isolated, kindMark, metaWord, noticeBody, rowSentence, titleMarks } from './noticeBits';
import { shortWhen } from './when';

const col = createColumnHelper<Notice>();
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
  news: 'logo',
  other: 'bell',
};
/** Under this page width the cards above the feed are left out: on a phone the feed starts at once. */
const CARDS_MIN_PX = 600;
/** A notice's level as the pill's tone. */
const levelTone = (n: Pick<Notice, 'severity'>): 'danger' | 'warn' => (n.severity === 'ERROR' ? 'danger' : 'warn');
/** On a read row the level's mark steps down to the kit's quiet tones (still 3:1 on the card). */
const QUIET_TONE = { danger: 'dangerQuiet', warn: 'warnQuiet' } as const;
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

/** Says whether the open notice fills the pane (one pane: a phone, a terminal too narrow for two): the page's header
 *  then keeps its Mark all read for the list, where it is about what is in sight. */
function PaneWatch({ onOnePane }: { onOnePane: (one: boolean) => void }) {
  const one = useDetailPane()?.onePane === true;
  useEffect(() => {
    onOnePane(one);
    return () => onOnePane(false);
  }, [one, onOnePane]);
  return null;
}

/** The groups when the oldest come first: what waits, then the ages from the far end. */
const OLDEST_FIRST: readonly (typeof PERIODS)[number][] = ['needs', 'earlier', 'week', 'today'];

export function Inbox() {
  const t = useStrings(strings);
  const { byId } = pageFaq(t);
  const go = useGo();
  const [boxParam, setBox] = useSearchParam('box');
  const box: Box = boxParam === 'archive' ? 'archive' : 'unread';
  const [selected, select] = useSelection();

  const unread = useNotices('unread');
  const archive = useNotices('archive');
  const list = box === 'unread' ? unread : archive;
  // A notice read in this view keeps its row (as read) until the box changes, so the inspector and j/k
  // never lose their place; the server's list (and every count) already says it is read.
  const [kept, setKept] = useState<Notice[]>([]);
  // The notices whose mark-read is on its way, as they were at the press. One that a list read meanwhile no longer
  // holds keeps its row until this page has recorded what became of the press: a row never leaves and comes back.
  const askedRows = useRef(new Map<string, Notice>());
  // The folds the person opened (feed.ts): each shows its notices one per row again.
  const [openFolds, setOpenFolds] = useState<ReadonlySet<string>>(NO_FOLDS);
  // Another box forgets the kept rows and the opened folds. The open notice is closed by the switch itself (the
  // person changed the box): a link that names a box and a notice together ("Read it", the bell) keeps its notice.
  const shownBox = useRef(box);
  useEffect(() => {
    if (shownBox.current === box) return;
    shownBox.current = box;
    setKept([]);
    askedRows.current.clear();
    setOpenFolds(NO_FOLDS);
  }, [box]);
  // A search looks at every notice: while one is typed nothing folds, so the row shown is the notice that matched.
  const [searching, setSearching] = useState(false);
  const all = useMemo(() => {
    const live = list.data?.rows;
    if (!live || box !== 'unread' || (kept.length === 0 && askedRows.current.size === 0)) return live;
    const ids = new Set(live.map((n) => n.id));
    const more = kept.filter((n) => !ids.has(n.id));
    for (const n of more) ids.add(n.id);
    // On its way, gone from the unread list, and not yet recorded: the list says it is read.
    for (const n of askedRows.current.values()) if (!ids.has(n.id)) more.push({ ...n, read: true });
    return more.length === 0 ? live : [...live, ...more];
  }, [list.data?.rows, kept, box]);
  // The groups are dated from the moment the list was read: a row does not change group while the person reads.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- a new answer is a new moment
  const now = useMemo(() => Date.now(), [list.data]);
  const waiting = box === 'unread';
  // The feed: several alike fold into their newest one, never the open notice (it keeps its own row).
  const feed = useMemo(() => (all ? buildFeed(all, now, waiting, searching ? 'all' : openFolds, selected ? new Set([selected]) : undefined) : undefined), [all, now, waiting, openFolds, selected, searching]);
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
  const narrow = useContainerNarrow(CARDS_MIN_PX);
  const web = hostEnv().browserPage === true;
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
  const bulkRunning = bulkRun !== null;
  const runs = useRef(0);
  const [allState, setAll] = useState<'done' | 'pending' | 'failed' | null>(null);
  const asked = useRef(new Set<string>());
  // Each account shown gets its own generation (A, B and A again are three): an action started under one never shows
  // its answer, or goes on, under another, nor under the same account shown again. Core counts the changes as they
  // happen (identityEpoch), so two switches before React draws either still count; the view's own count adds a
  // remount's.
  const shownGen = useRef(0);
  const start = (): { ctx: Ctx; gen: number; epoch: number } => ({ ctx: capture(), gen: shownGen.current, epoch: identityEpoch() });
  const still = (at: { ctx: Ctx; gen: number; epoch: number }): boolean => alive(at.ctx) && at.gen === shownGen.current && at.epoch === identityEpoch();

  const current = selected
    ? [...(rows ?? []), ...(unread.data?.rows ?? []), ...(archive.data?.rows ?? [])].find((n) => n.id === selected)
    : undefined;
  const unreadTotal = unread.data?.total;
  // The Inbox tab's count: the list's own total, and the shell's count (the one beside Notifications in the sidebar)
  // while the list has none (loading, or it did not load), so the two never disagree.
  const tabUnread = useTabUnread(unreadTotal);
  // The open notice covers the list (PaneWatch).
  const [overList, setOverList] = useState(false);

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
    return { id, label: t(`action.${id}`), href: href[id], outside: false, own: false };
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
  const checkAll = async () => {
    const at = start();
    const proved = await markAll.readBack();
    if (proved && still(at)) setAll(null);
    return proved;
  };
  // The hold is core's, shared with the Home widget: a Mark all read pressed there shows here too.
  const allHeld = usePendingReadAll();
  const allShown = allHeld ? 'pending' : allState === 'pending' ? null : allState;
  // Leaving the page while one may have gone through moves it to the sticky Check again toast (the row slots
  // themselves move between the list and the inspector, which is no leaving).
  usePendingToast(pendingIds.length > 0 ? PENDING : null, checkAck);
  // What this page saw belongs to the account it was shown for.
  useEffect(() => {
    setSeen({});
    setKept([]);
    askedRows.current.clear();
    setAll(null);
    asked.current.clear();
  }, [account]);
  // The account core shows (known at once, unlike the profile read above): each change is a new generation, and a bulk
  // run of the one before no longer holds the button.
  const coreAccount = useCore().account;
  useEffect(() => {
    shownGen.current++;
    setBulkRun(null);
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
    const shown = readAllShown(await markAll.run());
    // The answer of a press under another account (or this one shown again) is not this view's.
    if (shown && still(at)) setAll(shown);
  };

  /** Every notice a row stands for: itself, or its whole fold (newest first). */
  const membersOf = (n: Notice): readonly Notice[] => feed?.folds.get(n.id)?.members ?? [n];
  /** Marks each of `list` read, one request each, in order. It stops at the first one that may have gone through or
   *  failed and opens it, so its answer is read where it stands. One run at a time (the bulk bar and a fold share it). */
  const markMany = async (list: readonly Notice[]) => {
    const run = ++runs.current;
    setBulkRun(run);
    // The rows are this account's: a switch of account ends the run, and an answer that comes
    // after it is never recorded or selected under the new account (nor under it shown again).
    const at = start();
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
          select(n.id);
          break;
        }
      }
    } finally {
      setBulkRun((b) => (b === run ? null : b));
    }
  };

  // What a row says about its notice beside the title: its level where that matters, a security change, news from
  // Hoody, how many it stands for. Where they are drawn is the surface's choice (noticeBits): after the title on the
  // web, at the start of the sentence in a terminal, whose title line is cut where it ends.
  const rowMarks = (n: Notice): ReactNode[] => {
    const ev = eventOf(n);
    const count = membersOf(n).length;
    return [
      showsLevel(n) && <StatusPill wrap key="level" tone={n.read ? 'neutral' : levelTone(n)}>{t(`sev.${n.severity}`)}</StatusPill>,
      ev.security && <Tag key="security">{t('tag.security')}</Tag>,
      ev.kind === 'news' && <Tag key="news" tone="accent">{t('kind.news')}</Tag>,
      count > 1 && <Tag key="count">{t('fold.count', { n: count })}</Tag>,
    ].filter(Boolean);
  };

  const columns = useMemo(
    () => [
      col.accessor((n) => eventOf(n).kind, {
        id: 'kind',
        header: t('col.type'),
        meta: {
          width: '56px',
          label: t('col.type'),
          priority: 1,
          list: 'lead',
        },
        cell: (c) => {
          if (!web) return null;
          const n = c.row.original;
          const unreadRow = membersOf(n).some((m) => !m.read);
          return (
            <span className={s.mark}>
              {kindMark(KIND_ICON[c.getValue()], showsLevel(n) ? (unreadRow ? levelTone(n) : QUIET_TONE[levelTone(n)]) : unreadRow ? 'ink' : 'muted', t(`kind.${c.getValue()}`))}
            </span>
          );
        },
      }),
      col.accessor('title', {
        header: t('col.title'),
        // The title is the row's name: it wraps whole, never cut. A quiet unread dot leads unread rows on web.
        meta: { pinned: true, minWidth: 240, list: 'primary', listWraps: true },
        cell: (c) => {
          const n = c.row.original;
          const members = membersOf(n);
          const unreadRow = members.some((m) => !m.read);
          return (
            <span className={s.title}>
              {web && unreadRow && <UnreadMark unread label={t('unreadDot')} />}
              <span className={unreadRow ? s.unreadTitle : s.readText} data-read-text={!unreadRow || undefined}>
                <bdi>{c.getValue() || t('untitled')}</bdi>
              </span>
              {titleMarks(rowMarks(n))}
            </span>
          );
        },
      }),
      col.accessor('message', {
        header: t('col.message'),
        // The sentence in full: it wraps onto the lines it needs. A message of several paragraphs (news) keeps its
        // first one here; the inspector has the rest.
        meta: { priority: 1, size: 'fill', minWidth: 192, list: 'meta', listWraps: true, wraps: true },
        cell: (c) => (
          <span className={membersOf(c.row.original).some((m) => !m.read) ? undefined : s.readText} data-read-text={!membersOf(c.row.original).some((m) => !m.read) || undefined}>
            {rowSentence(rowMarks(c.row.original), noticeLead(c.getValue()))}
          </span>
        ),
      }),
      col.accessor((n) => n.at ?? '', {
        id: 'when',
        header: t('col.when'),
        meta: { width: '112px', priority: 1, list: 'status' },
        cell: (c) => {
          const v = c.getValue();
          return v ? <When at={v} {...(web ? { text: shortWhen(v) } : {})} /> : '';
        },
      }),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the cells read t and the feed's folds
    [t, feed, web],
  );

  const noneAtAll = unread.data?.total === 0 && archive.data?.total === 0;
  // The feed's order (?sort): newest first unless the person asks for the oldest first. What waits stays on top
  // either way; the ages then run the way the rows do.
  const [sortParam] = useSearchParam('sort');
  const oldestFirst = sortParam === 'when';
  const multiGroup = useMemo(() => {
    if (!rows || rows.length === 0) return false;
    const keys = new Set(rows.map((r) => periodOf(r, now, waiting)));
    return keys.size > 1;
  }, [rows, now, waiting]);
  const group = useMemo(
    () => ({
      key: (n: Notice) => periodOf(n, now, waiting),
      order: oldestFirst ? OLDEST_FIRST : PERIODS,
      label: (k: string) => t(`period.${k as (typeof PERIODS)[number]}`),
    }),
    [t, now, waiting, oldestFirst],
  );
  // The search and the filters are stable, as the data view asks: new ones each render ran its whole match, facets and
  // groups again.
  // A fold answers for every notice in it: a search finds it by any of their sentences.
  const search = useCallback(
    (n: Notice) => [n.title, t(`kind.${eventOf(n).kind}`), ...(feed?.folds.get(n.id)?.members ?? [n]).map((m) => noticePlainText(m.message))],
    [t, feed],
  );
  const filters = useMemo(
    () => [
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
        value: (n: Notice) => (eventOf(n).level === 'needs' ? '1' : '0'),
        options: [{ value: '1', label: t('h.filter.lookOnly') }],
      },
    ],
    [t],
  );
  const view = useDataView<Notice>({
    rows,
    columns,
    getRowId: (n) => n.id,
    search,
    filters,
    sort: '-when',
    ...(multiGroup ? { group } : {}),
    pageSize: 25,
    isLoading: list.isPending,
    error: list.error,
  });
  const typed = view.q.trim() !== '';
  useEffect(() => setSearching(typed), [typed]);

  // A row action that may or did not go through, for a row that is not open in the inspector.
  const rowNotice =
    rowPending.length > 0 || rowFailed ? (
      <>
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
    const key = foldKey(periodOf(current, now, waiting), current.title);
    if (!openFolds.has(key)) return undefined;
    const members = all.filter((n) => eventOf(n).folds && foldKey(periodOf(n, now, waiting), n.title) === key).sort((a, b) => Date.parse(b.at ?? '') - Date.parse(a.at ?? ''));
    return members.length >= FOLD_MIN ? { key, members } : undefined;
  }, [current, currentFold, all, searching, openFolds, now, waiting]);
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
  const detail = current ? (
    <>
      <PaneWatch onOnePane={setOverList} />
      <DetailHeader
        leading={<Icon name={KIND_ICON[currentEvent?.kind ?? 'other']} tone="muted" />}
        title={<bdi>{current.title || t('untitled')}</bdi>}
        // The level, where the notice has one; what it is about is the first word of the line below.
        status={showsLevel(current) ? <StatusPill tone={levelTone(current)}>{t(`sev.${current.severity}`)}</StatusPill> : undefined}
        meta={
          <>
            <span>{kindLabel(current)}</span>
            {current.at && <When at={current.at} {...(web ? { text: shortWhen(current.at) } : {})} />}
            {currentRead && metaWord(t('state.read'))}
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
          {noticeBody(current.message, currentEvent?.kind === 'news', current.image)}
          {/* What to do about it, right under the words (no footer far below a short notice): quiet secondary link before
              the primary accent action, then Mark read. Once a mark-read is pending or failed, the header meta line holds it. */}
          {(primary || secondary || (!current.read && !currentAck)) && (
            <Row gap={2} wrap>
              {secondary && leadButton(secondary, false)}
              {primary && leadButton(primary, true)}
              {!current.read && !currentAck && (
                <Button busy={markRead.running} onPress={() => void ack(current.id)}>
                  {t('read')}
                </Button>
              )}
            </Row>
          )}
        </Stack>
      </DetailBody>
    </>
  ) : null;
  const rowEntries = (n: Notice): RowActionEntry[] => {
    const lead = leadOf(n, eventOf(n).primary);
    const members = membersOf(n);
    const unreadMembers = members.filter((m) => !m.read);
    const held = unreadMembers.some((m) => ackOf(m.id) === 'pending');
    return [
      // Where the notice leads: the row's one word, in every presentation.
      ...(lead ? [{ id: 'go', label: lead.label, inline: true, ...(lead.outside ? { icon: 'external' as const } : {}), onAction: () => follow(lead) }] : []),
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
    ];
  };

  // A shared-access (token) session: core refuses the account's notices unsent, so Try again could never work; say
  // where they are instead, as Keys and Vault do. The page keeps its frame (title, subtitle); the notice is the list.
  const refused = list.error?.code;
  // The tabs stay (one toolbar for both states): Learn reads nothing of the account, and Notices says the same as this.
  const noAccess = refused === 'TOKEN_SESSION_REFUSED' || refused === 'TOKEN_LACKS';

  const total = box === 'unread' ? unreadTotal : list.data?.total;
  // The unread among the rows the search and filters match: a read row kept in the unread box (opened or marked here)
  // is a match but no longer unread, and one the filters leave out is no match at all. A fold counts each of its notices.
  const unreadMatched = view.matchedRows.reduce((k, n) => k + membersOf(n).reduce((u, m) => u + (m.read ? 0 : 1), 0), 0);
  const matchedAll = view.matchedRows.reduce((k, n) => k + membersOf(n).length, 0);
  const capped = list.data !== undefined && list.data.total > list.data.rows.length && box === 'unread' ? list.data : undefined;
  // A search or a filter leaves some unread notices out of sight: the count then says of how many ("10 of 26 unread").
  const narrowed = box === 'unread' && all !== undefined && matchedAll < all.length && unreadTotal !== undefined && unreadMatched < unreadTotal;
  // Mark all read marks every unread notice the account has, the ones out of sight too (a search, a filter, or the
  // newest-only cap), and any that came in since the list was read. While some are out of sight the button says so in
  // words, never with a count the press may not keep: "Mark the whole Inbox read".
  const hidesUnread = box === 'unread' && unreadTotal !== undefined && unreadMatched < unreadTotal;
  // While an open notice covers the list, the header's Mark all read steps aside; its answer (may have gone through,
  // did not go through) stays.
  const overNotice = overList && !!current;

  // The cards above the feed: show only cards that add real information (no empty-state echo or news-only repetition).
  const unreadRows = unread.data?.rows;
  // More unread than this page read (the newest ones): the counts below are of those, and say so.
  const partial = unread.data !== undefined && unread.data.total > unread.data.rows.length;
  const needsRows = unreadRows?.filter((n) => eventOf(n).level === 'needs') ?? [];
  const needs = needsRows.length;
  // When "Needs you" leads the card, break down ONLY those needs-you notices so the counts sum to the heading.
  const countSource = needs > 0 ? needsRows : (unreadRows ?? []);
  const byKind = KINDS.map((k) => ({ kind: k, count: countSource.reduce((c, n) => c + (eventOf(n).kind === k ? 1 : 0), 0) })).filter((x) => x.count > 0);
  const news = [...(unreadRows ?? []), ...(archive.data?.rows ?? [])].find((n) => eventOf(n).kind === 'news');
  const onlyNews = (unreadRows?.length ?? 0) > 0 && unreadRows!.every((n) => eventOf(n).kind === 'news');
  // "Show what needs you" shows exactly that: the unread box, the one filter, no search, no other filter, page one.
  const showNeeds = () => {
    view.setQ('', { now: true });
    go(links.needs);
  };
  // "Read it" shows the news beside its own row: the link names its box and its notice, and a typed search goes too.
  const readNews = () => {
    if (!news) return;
    view.setQ('', { now: true });
    go(news.read ? links.archived(news.id) : links.item(news.id));
  };
  const showUnreadCard = needs > 0 || ((unreadTotal ?? 0) > 0 && !onlyNews);
  const showNewsCard = !!news && !(onlyNews && unreadRows?.[0]?.id === news.id);
  const cards: ActionCard[] = [
    ...(showUnreadCard
      ? [
          {
            id: 'unread',
            icon: 'bell' as const,
            title: needs > 0 ? t(partial ? 'cards.needsMore' : 'cards.needs', { n: needs }) : t('cards.unread', { n: unreadTotal ?? 0 }),
            body: ((kinds: string) => (partial ? t('cards.inNewest', { n: unreadRows?.length ?? 0, kinds }) : kinds))(
              byKind.map((x) => t('cards.kindCount', { n: x.count, kind: t(`kind.${x.kind}`) })).join(t('cards.join')),
            ),
            ...(needs > 0
              ? {
                  actions: (
                    <Button size="sm" variant="primary" icon="filter" onPress={showNeeds}>
                      {t('cards.showNeeds')}
                    </Button>
                  ),
                }
              : {}),
          },
        ]
      : []),
    ...(showNewsCard && news
      ? [
          {
            id: 'news',
            icon: 'logo' as const,
            title: t('kind.news'),
            body: isolated(news.title || t('untitled')),
            actions: (
              <Button size="sm" icon="arrow-right" onPress={readNews}>
                {t('cards.newsOpen')}
              </Button>
            ),
          },
        ]
      : []),
    {
      id: 'where',
      icon: 'mail',
      title: t('cards.where'),
      body: t('cards.whereBody'),
      actions: (
        <Row gap={3} wrap>
          <PageLinkTo page="notifications" href={links.learnSection('where')}>
            {t('cards.whereOpen')}
          </PageLinkTo>
          <PageLinkTo page="notifications" href={links.learnSection('browser')}>
            {t('cards.setUpAlerts')}
          </PageLinkTo>
        </Row>
      ),
    },
  ];
  // While a notice is open the pane beside it belongs to the feed: the cards come back when it closes. An address that
  // names a notice this account no longer has (an old link) opens nothing, so the cards stay; that is known once both
  // boxes have answered.
  const nothingOpen = !selected || (!current && unread.data !== undefined && (archive.data !== undefined || archive.error != null));
  const showCards = !noAccess && !noneAtAll && !narrow && unread.data !== undefined && nothingOpen;
  const views = usePageViews('inbox', noAccess ? undefined : tabUnread);

  // Omit group headers when the whole list sits in one group; put Mark all read as a quiet text action in the first
  // group header when grouped, or in the page header when ungrouped or holding an outcome.
  const showReadAll = !noAccess && box === 'unread' && (unreadTotal ?? 0) > 0 && !overNotice && allShown === null && !allHeld;
  const visibleGroups = useMemo(() => {
    if (!view.groups || !view.groupOf || view.rows.length === 0) return [];
    const visible = new Set(view.rows.map((r) => view.groupOf!(r)));
    return view.groups.filter((g) => visible.has(g.id));
  }, [view.groups, view.groupOf, view.rows]);
  const useGroups = visibleGroups.length > 1;
  const firstGroupId = useGroups ? visibleGroups[0]?.id : undefined;
  const tableGroups = useMemo<readonly TableGroup[] | undefined>(() => {
    if (!useGroups || !view.groups) return undefined;
    return view.groups.map((g) =>
      showReadAll && g.id === firstGroupId
        ? {
            id: g.id,
            label: g.label,
            count: g.count,
            extraEnd: true,
            extra: (
              <TextButton busy={markAll.running} onPress={() => void readAll()}>
                {hidesUnread ? t('readAllInbox') : t('readAll')}
              </TextButton>
            ),
          }
        : { id: g.id, label: g.label, count: g.count },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- readAll reads current state via refs/mutations
  }, [useGroups, view.groups, showReadAll, firstGroupId, markAll.running, hidesUnread, t]);

  return (
    <ListDetailPage
      mode="side"
      inspectorWidth={440}
      storageKey="notifications"
      views={views}
      header={{
        title: t('title'),
        subtitle: t('lead'),
        // The Inbox / Notices / Get notified tabs open directly under the header: their line closes it.
        tabsFollow: true,
        actions:
          !noAccess && (allHeld || (box === 'unread' && (allShown !== null || (showReadAll && !firstGroupId)))) ? (
            <>
              {/* wrap: once the header gives its actions a line of their own, a long outcome sentence wraps there
                  instead of running past the edge; the slot still swaps the button for its line. */}
              <OutcomeSlot
                wrap
                outcome={allShown}
                detail={allShown === 'pending' ? t('ack.allPendingDetail') : allShown === 'failed' ? t('ack.allFailed') : undefined}
                doneText={t('allRead')}
                onCheck={checkAll}
                onRetry={() => void readAll()}
              >
                {showReadAll && !firstGroupId ? (
                  <TextButton busy={markAll.running} onPress={() => void readAll()}>
                    {hidesUnread ? t('readAllInbox') : t('readAll')}
                  </TextButton>
                ) : null}
              </OutcomeSlot>
              {allHeld && <ForgetReadAll holds={allHolds} onForget={markAll.forget} overlayId="notifications-forget-all" />}
            </>
          ) : undefined,
      }}
      toolbar={noAccess ? undefined : rowNotice}
      list={
        noAccess ? (
          <NoAccessState title={t('token.title')} body={t('token.body')} signOut />
        ) : (
        <>
          {showCards && cardsRow(<ActionCards label={t('cards.label')} cards={cards} equal />)}
          <DataTable
            label={
              // No total yet (loading, or the list did not load): name the list without a count, never "0 in all".
              total === undefined
                ? t(box === 'unread' ? 'unreadListName' : 'archiveListName')
                : t(box === 'unread' ? 'unreadList' : 'archiveList', { n: total })
            }
            view={view}
            columns={columns}
            groupBy={tableGroups ? view.groupOf : undefined}
            groups={tableGroups ?? []}
            // A feed at every width: the title, the whole sentence under it, and where it leads.
            presentation="list"
            // Unread | Archive picks the list read (?box, default unread): the feed's own switch, in sight at every
            // width (list rows fold the filters behind one button). With no notice in either box there is nothing
            // to switch.
            toolbarEnd={
              noneAtAll ? undefined : (
                <SegmentedControl
                  variant="folder"
                  fullWidth={narrow}
                  label={t('which')}
                  param="box"
                  // The person changed the box: the notice open in the other one closes.
                  onChange={() => select(undefined, { replace: true })}
                  items={[
                    { id: 'unread', label: t('unread') },
                    { id: 'archive', label: t('archive') },
                  ]}
                />
              )
            }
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
              capped
                ? t('count.unreadCapped', { n: unreadMatched, total: capped.total })
                : narrowed
                  ? t('count.unreadOf', { n: unreadMatched, total: unreadTotal ?? 0 })
                  : t(box === 'unread' ? 'count.unread' : 'count.archive', {
                      count: box === 'unread' ? unreadMatched : matchedAll,
                    })
            }
            onRetry={() => void list.refetch()}
            onRefresh={() => {
              void unread.refetch();
              void archive.refetch();
            }}
            rowMark={web ? undefined : (n) => (membersOf(n).some((m) => !m.read) ? 'ink' : false)}
            selectable={box === 'unread'}
            bulkActions={(picked) => (
              <Button size="sm" busy={bulkRunning} isDisabled={bulkRunning} onPress={() => void markMany(picked.flatMap((n) => membersOf(n)))}>
                {t('read')}
              </Button>
            )}
            actions={rowEntries}
            storageKey="notifications"
            fill
            empty={
              noneAtAll ? (
                <EmptyState
                  icon="bell"
                  title={t('noneAtAll')}
                  body={t('noneAtAllHint')}
                  secondary={<FaqLink item={byId.kinds}>{t('noneAtAllMore')}</FaqLink>}
                  action={<Button onPress={() => go(links.learn)}>{t('h.tab.learn')}</Button>}
                />
              ) : (
                <EmptyState
                  icon={box === 'unread' ? 'check-circle' : 'bell'}
                  title={t(box === 'unread' ? 'noneUnread' : 'noneArchive')}
                  // Where the read ones went: one press away, the button below.
                  {...(box === 'unread' ? { body: t('noneUnreadBody') } : {})}
                  // An empty list has no toolbar, so no switch: each empty box leads to the other one.
                  action={<Button onPress={() => setBox(box === 'unread' ? 'archive' : undefined, { replace: true })}>{t(box === 'unread' ? 'openArchive' : 'openUnread')}</Button>}
                />
              )
            }
          />
          {/* The browser-alert tip shows only when the "Where you get notified" card is not already in view and the list loaded. */}
          {!showCards && !list.isPending && !list.error && hintRow(<NotifyHint kind="inbox" />)}
        </>
        )
      }
      detail={noAccess ? null : detail}
    />
  );
}

// On the web one conversation takes the work area. Manage all Bots and the phone's
// first screen share the table, its filters and the computer recovery actions.
import {
  ActionMenu,
  AgentHint,
  MarkCell,
  NewVersionLine,
  useKeepPage,
  usePageShown,
  useIsPhone,
  useLocationHash,
  useWindow,
  Button,
  CHAT_SLOTS,
  ChatNames,
  ComputerMark,
  type PageHeaderProps,
  DataTable,
  Drawing,
  EmptyState,
  ConfirmDialog,
  Faq,
  FaqLink,
  ErrorState,
  Icon,
  InfoTip,
  SpeedBars,
  Spinner,
  ListDetailPage,
  RowNote,
  useShellData,
  Monogram,
  StatStrip,
  SrOnly,
  TextButton,
  usePresentation,
  useContainerNarrow,
  STACK_MAX_PX,
  type Stat,
  Skeleton,
  StatusPill,
  Tooltip,
  artBotHello,
  artComputerNone,
  artComputerOff,
  createColumnHelper,
  When,
  formatRelative,
  useCopyEntry,
  useGo,
  useDataView,
  useSearchParam,
  useSelection,
  useServerTips,
  useStrings,
  ComputerReads,
  ShutOutState,
  shutComputerOf,
  GroupNotes,
  ItemList,
  type DataTableProps,
  type ComputerReadFailure,
  OutcomeBanner,
  Tag,
  HeldFromLink,
  agentLogin,
  PickLinked,
  usePickRow,
  useSearch,
  Stack,
  ComputerLink,
  CountryFlag,
  flagged,
  followPageLink,
  lazyPanel,
  matchScreen,
  useSubPath,
  usePageLink,
  usePageShortcuts,
  useRestartNotice,
  useStood,
  useStopQuestion,
  useStoredPaneFlag,
  type GateDraftStore,
} from '@kit';
import hintStrings from '@kit/widgets/AgentHint.strings.en.json';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { BotAhead } from './ahead';
import type { UnusedAnswers } from './parts/gate-sent';
import { queuedLabel } from './parts/queuedLabel';
import { links as computerLinks } from '../computers/links';
import { BotPitch } from './parts/BotPitch';
import { NeedServer } from './parts/NeedServer';
import { type BotRow, type Computer, computerOf as readComputer, restartTarget, messageWaitsKey, useAgentLogin, useDelegates, useBotAction, useBotModelLabels, useBots, useComputers, useLinkOffer, useLinkUrls, useModels, useRealms, useShownComputer, useStartComputer, type HeldSend, type RunOutcome, type StartHold } from './data';
import { rowMeans, useCan, useVisible, useNewVersion, alive, capture, computerSel, computersByHandle, filterComputer, hostEnv, isComputerRow, namesOneComputer, pickComputer, stillUnseen, useReportsSeenRev, useAgentScopeFacts, useComputersAll, useCore, type ComputerRow, type Ctx } from '@core';
import { AgentSignIn, useAgentSignIn, useSignedInSaid, type SignInComp } from '@app/AgentSignIn';
import { BOT_STATUSES, STATUS_RANK, compareBots, listSummary, needsYou, parseBotKey } from './logic';
import { rowActiveTasks } from './task.logic';
import { botLinks } from './links';
import { pageFaq } from './faq';
import { backToFeed, leaveFeed } from './fromFeed';
import { BotPane } from './parts/BotPane';
import { AwayLine } from './parts/AwayLine';
import { BackToFeed } from './parts/BackToFeed';
import { LISTED_COMPUTERS, type Instead } from './parts/computerAway';
import { GuideConnectLink, STATUS_TONE, useBotLogs, useComputerGoes } from './parts/Bits';
import { GoneCreates } from './parts/GoneCreates';
import { railStatus } from './parts/RailLine';
import { isFresh, ReportMark } from './parts/ReportMark';
import { BotMark } from './parts/BotMark';
import { BotWindows, useConfirmationAddress } from './menu/windows';
import { PageLead } from '@kit/look';
import { rememberBot } from './menu/places';
import { PhoneList } from './one/PhoneList';
import { Start } from './start/Start';
import { botActions } from './menu/actions';
import { BotRailMeta, listNameClass, renderTeamCard, TeamTabs, priorityGroup, teamGridClass } from './parts/Team';
import p from './parts/pane.module.css';
import desk from './parts/place/desk.module.css';
import { jobShown } from './ready/said';
import { ReadyButton, ReadyPicks, ReadyWait, readyOffered } from './ready/Ways';
import readyStrings from './ready/Ready.strings.en.json';
import { SCREENS } from './screens';
import strings from './strings.en.json';

// New Bot (the create form, its model chooser and provider setup) is its own chunk: still rendered with the page, so its
// state and ?drawer=new deep link behave the same; only its code arrives after the list's first frame.
const NewBotDrawer = lazyPanel(() => import('./parts/newbot2/NewBotWindow'), 'NewBotWindow');
const Ready = lazyPanel(() => import('./ready/Ready'), 'Ready', { fallback: <ReadyWait /> });

const col = createColumnHelper<BotRow>();
/** A pasted link of a Bot finds it, an address of a computer the Bots on it. */
const BOT_MEANS = rowMeans<BotRow>((r) => ({ to: botLinks.item(r.key), computer: r.computerId }));
type TableGroup = NonNullable<DataTableProps<BotRow>['groups']>[number];
/** The Paused group's id, and the prefix of its computers' groups: a `~` is in no computer id or priority group id. */
const PAUSED = '~paused~';

/** The Bots, or the ready-made Bots at the addresses below /bots/ready. */
export default function BotsRoute() {
  useKeepPage('recent');
  const screen = matchScreen(useSubPath('/bots'), SCREENS);
  return screen === null || screen.id === 'bots' ? <BotsPage /> : <Ready {...screen.params} />;
}
BotsRoute.Ahead = BotAhead;

/** What this page has to say above its lists, alone: the overview shows it under its own (pages/home). */
export function BotNotices() {
  return <BotsPage notes />;
}

function BotsPage({ notes = false }: { notes?: boolean }) {
  const t = useStrings(strings);
  const ready = useStrings(readyStrings);
  const hintText = useStrings(hintStrings);
  const copyEntry = useCopyEntry();
  const { items, byId } = pageFaq(t);
  const go = useGo();
  const computersLink = usePageLink('computers');
  const feedLink = usePageLink('feed');
  const computerGoes = useComputerGoes();
  const botLogs = useBotLogs();
  const computersQ = useComputers();
  // The shell reads the same first page of computers and knows whether the list goes on: the Bots on later ones are not here.
  const isCut = useShellData().computersMore === true;
  const botsQ = useBots();
  const realmsQ = useRealms();
  const modelsQ = useModels();
  const offerQ = useLinkOffer();
  const urls = useLinkUrls();
  const start = useStartComputer();
  const resume = useBotAction();
  // The computer whose Resume was pressed last, with the context of that press: what a refused one names, only while that
  // context lives (another realm or account never sees it). One that may have gone through names its own (core holds it).
  const [resumedOn, setResumedOn] = useState<{ computerId: string; ctx: Ctx } | null>(null);
  // Try again shows busy until its reads answer: a failed computer's note stays up while it is read again (useBotLists
  // holds the failure), so without this the press would show nothing at all. Declared before every use (the grouped notes
  // read it while the table's groups are built).
  const [retrying, setRetrying] = useState(false);
  // What a person has written on each Bot's waiting card and not sent, by Bot: in this page's memory only.
  const [cardDrafts] = useState(() => new Map<string, GateDraftStore>());
  const [unusedAnswers] = useState<UnusedAnswers>(() => new Map());
  /** The computer whose missing sign-in the open Bot's page tells (BotPane onAloneLine). */
  const [aloneLine, setAloneLine] = useState<string | null>(null);
  /** The open Bot's conversation alone (Focus mode), kept over a reload of this tab. It holds for the Bot it was switched on for
   *  and the ones the slim line itself leads to; any other Bot, and one opened after the page was left, shows with its menus. */
  const [focusOn, setFocusOn] = useStoredPaneFlag('bots', 'focus');
  const [selected] = useSelection();
  const [aloneFor, setAloneFor] = useState<readonly string[]>(() => (selected ? [selected] : []));
  const focused = focusOn && !!selected && aloneFor.includes(selected);
  const setFocused = useCallback((on: boolean, to?: string) => {
    if (on && selected) setAloneFor(to === undefined ? [selected] : [selected, to]);
    setFocusOn(on);
  }, [selected, setFocusOn]);
  useEffect(() => { if (focusOn && !focused) setFocusOn(false); }, [focusOn, focused, setFocusOn]);
  // A page one leaves is hidden or taken away: both end its effects. One that only runs its effects anew has not been left.
  const leaving = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    clearTimeout(leaving.current);
    return () => { leaving.current = setTimeout(() => setFocusOn(false), 0); };
  }, [setFocusOn]);
  // The terminal can switch between two rows without moving the conversation's scroll.
  const [, setSel] = useSearchParam('sel');
  const search = useSearch();
  const hash = useLocationHash();
  const phone = useIsPhone();
  const web = hostEnv().browserPage === true;
  const visible = useVisible();
  const [hint, setHint] = useWindow('bots-agent');
  const [windowName, setWindowName] = useSearchParam('win');
  const windows = useMemo(() => web ? { name: windowName, set: setWindowName } : null, [web, windowName, setWindowName]);
  // Return to the same filters, without carrying a task, tab or confirmation into another Bot.
  const backToBots = () => {
    const params = new URLSearchParams();
    params.set('view', 'all');
    for (const field of ['computer', 'realm', 'status', 'link', 'apps', 'needs', 'sort', 'page', 'q']) {
      const value = search[field];
      if (value !== undefined) params.set(field, value);
    }
    go(params.size ? `/bots?${params}` : botLinks.list, { replace: true });
  };
  // A Bot the Feed opened has a way back to it while this load serves the Feed; another Bot chosen here leaves the Feed's two
  // words of the address behind.
  const choose = (key: string, opts?: { replace?: boolean; keepScroll?: boolean }) => {
    const left = key === selected ? undefined : leaveFeed(search, key);
    if (left === undefined) setSel(key, opts);
    else go(left, opts);
  };
  const select = (key: string) => choose(key, selected ? { keepScroll: true } : undefined);
  const [drawer, setDrawer] = useSearchParam('drawer');
  const [initial] = useSearchParam('initial');

  const computers = useMemo(() => computersQ.data ?? [], [computersQ.data]);
  // The computer the top bar shows: New Bot starts on it.
  const shownComputer = useShownComputer(computers);
  // Global is no realm of the account's list, but Bots live there: without its row such a Bot has no realm and no way to its computer.
  const realms = useMemo(() => [...(realmsQ.data ?? []).filter((r) => r.id !== 'global'), { id: 'global', name: t('realm.global'), isGlobal: true }], [realmsQ.data, t]);
  const models = useMemo(() => modelsQ.data ?? [], [modelsQ.data]);
  // A Bot that follows the AI page shows the model the AI page gives it, read once per computer and realm.
  const labeled = useBotModelLabels(botsQ.data);
  // A report this window has shown is gone from every row at once; the open Bot's page still gets the agent's own word (`labeled`).
  const seenRev = useReportsSeenRev();
  const bots = useMemo(
    () => (labeled ?? []).map((r) => (r.realm === 'global' ? { ...r, realmName: t('realm.global') } : r)).map((r) => ({ ...r, report: stillUnseen(r.key, r.uid, r.report), wrote: stillUnseen(r.key, r.uid, r.wrote) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seenRev is what stillUnseen reads
    [labeled, seenRev, t],
  );
  const shownRow = computers.find((c) => c.id === shownComputer);
  const agentLogin = useAgentLogin(shownRow, !!shownRow && (shownRow.suspended > 0 || bots.some((b) => b.computerId === shownRow.id)));
  const computerOf = (id: string): Computer | undefined => computers.find((c) => c.id === id);
  // All its Bots were read: not while it is read, when that failed, while it does not run, or when its list leaves some out (more
  // than it gives, or paused ones, which it only counts). A computer that left the account has none.
  const botsRead = (c: Computer | undefined) => !c || (c.state === 'running' && c.listState === 'ok' && !c.reading && !c.hasMore && c.suspended === 0);
  const running = computers.filter((c) => c.state === 'running');
  const stopped = computers.filter((c) => c.state === 'stopped');

  // The Bots that need the person first (a question, a pause at its limit, groups asking in), then by status and the latest
  // activity; the data view keeps this order until the user sorts a column.
  const ordered = useMemo(() => [...bots].sort((a, b) => Number(needsYou(b)) - Number(needsYou(a)) || compareBots(a, b)), [bots]);

  usePageShortcuts([{ key: 'n', label: t('shortcut.new'), run: () => setDrawer('new'), enabled: running.length > 0 }]);

  // The words the Link column shows for a row (its cell and its measured width share them).
  const linkWord = (v: BotRow['link']) => (v === 'active' ? t('ui.on') : v === 'none' ? t('ui.off') : t(`link.status.${v}`));
  // A working link with its visitors off answers only the owner's other Bots: the list says so instead of "On".
  const linkWordOf = (r: BotRow) => (r.link === 'active' && r.linkPrivate === true ? t('link.private') : linkWord(r.link));

  // Measured columns: Computer, Model, Link and Last take their words' width (their declared widths
  // stay their floors); the name takes the rest. Status, Realm and Chat apps draw pills and tags, which the cell-font
  // measure cannot size: they keep their widths and cut with the cell tooltip.
  // Bots group by computer once they span more than one (a computer with only a note counts: its note lives in its group):
  // a row under its computer's header does not name it again, in the list or the table (no COMPUTER column then).
  const noted = computers.filter((c) => c.hasMore);
  const spanning = new Set([...bots.map((b) => b.computerId), ...noted.map((c) => c.id)]).size > 1;
  // On the web every form shares its groups: who needs the person stands first. The terminal's table groups by computer.
  const [present, setPresent] = usePresentation('bots', web ? 'list' : 'cards');
  const rail = parseBotKey(selected) !== null;
  const stacked = useContainerNarrow(STACK_MAX_PX + 1);
  const webRail = web && stacked && present === 'list';
  const webCards = web && present === 'cards' && !rail;
  const byPriority = web;
  const webTable = web && !webRail && !webCards;
  const grouped = spanning && !byPriority && (present !== 'cards' || rail);
  // The terminal's card rows (model on its own meta line, the reach foot under it) are the page's list only. Beside an
  // open Bot the rows are the rail's two lines, as on the web: a row of four lines showed 8 Bots where 16 fit, and the
  // foot in the rail's 36 cells wrapped the app names letter by letter beside a privacy note.
  const termCards = hostEnv().browserPage !== true && present === 'cards' && !rail;
  // A realm on every row says something only when the Bots listed are not all in one (a realm chosen, or one realm in use).
  const realmsVary = new Set(bots.map((b) => b.realm)).size > 1;
  // A Bot's chat apps as one ChatNames text: each app's mark and name, a space between them.
  const appsText = (r: BotRow): string => r.chatApps.map((k) => CHAT_SLOTS[k]).join(' ');
  // The Bot works, or tasks of its do: its picture lives, as on its conversation's line. (A terminal draws no picture.)
  const works = (r: BotRow): boolean => !r.locked && (r.status === 'working' || rowActiveTasks(r) > 0);
  // What the Bot is doing, or when it last did something, in one plain line; in a terminal a working Bot shows the kit's dots.
  const nowLine = (r: BotRow): ReactNode => {
    if (r.locked) return t('now.locked');
    // Its tasks wait on the person, the Bot itself does not: how many, before anything else (their work stands still).
    if (r.ownStatus) return t('bg.waiting', { count: r.tasksWaiting ?? 1 });
    // Groups asking a chat app to let them in come before work in progress: they wait on the person (Let in).
    if (r.chatsWaiting > 0) return t('list.chatsWaiting', { count: r.chatsWaiting });
    if (r.status === 'working')
      return hostEnv().browserPage === true ? t('now.working') : (
        <>
          <Spinner />
          {/* The card line drops plain spaces between its parts (one flex row): a no-break space keeps the gap. */}
          {`\u00a0${t('now.working')}`}
        </>
      );
    if (r.status === 'waiting') return t(r.messageWaits ? messageWaitsKey(r.messageWaits) : 'now.waiting');
    if (r.status === 'paused') return t('now.paused');
    if (r.dayHeld) return t('spend.now');
    if (r.status === 'queued') return t('now.queued', { count: r.queued });
    // Only a Bot nobody wrote to yet (null) is a new one; when its agent does not say (undefined), it is just idle.
    return r.lastActivityAt ? t('now.idle', { when: formatRelative(r.lastActivityAt) }) : r.lastActivityAt === null ? t('now.new') : t('status.idle');
  };
  // Its last activity in a list's column: how long ago, New, or a dash while the agent does not say.
  const lastWord = (r: BotRow): string => (r.lastActivityAt ? formatRelative(r.lastActivityAt) : r.lastActivityAt === null ? t('col.new') : '—');
  // The groups waiting (the table's Chat apps cell; a card says it on its "now" line) and the privacy note of a Bot's
  // chat apps. Privacy on is information, not a fault: quiet words that open what it means and how to turn it off (the
  // kit tip with the FAQ answer).
  const appNotes = (r: BotRow, waiting: boolean): ReactNode => (
    <>
      {waiting && r.chatsWaiting > 0 && (
        <>
          {' '}
          <Tag tone="warn">{t('list.chatsWaiting', { count: r.chatsWaiting })}</Tag>
        </>
      )}
      {r.privacyOn && (
        <>
          {' '}
          <InfoTip text={t('list.privacyTip')} subject={t('list.privacySubject')} faq={{ item: byId.telegramPrivacy, label: t('list.privacyFaq') }}>
            <ChatNames text={t('list.privacyOn', CHAT_SLOTS)} />
          </InfoTip>
        </>
      )}
    </>
  );

  // The computer, chat apps and whole phrases that fit share the quiet line. Keep omitted details in the row's words.
  const railParts = (r: BotRow): { now: ReactNode | null; realm: string | null; privacy: boolean; hidden: ReactNode } => {
    const worded = !r.locked && (r.status === 'waiting' || r.status === 'paused' || r.chatsWaiting > 0);
    const letIn = worded && r.chatsWaiting > 0 && !r.ownStatus;
    const marks = r.chatApps.length > 0;
    const drawnPrivacy = marks && r.privacyOn;
    const idle = !r.locked && !worded && r.status === 'idle';
    const now: ReactNode | null = r.locked
      ? t('now.lockedShort')
      : letIn
        ? t('list.chatsWaiting', { count: r.chatsWaiting })
        : idle
          ? (r.lastActivityAt === undefined ? null : lastWord(r))
          : null;
    // The whole sentence where the line says less: a locked Bot's server, a working Bot's words, a worded Bot's state.
    const said = letIn || idle;
    // A Bot holding Let in says why first (its groups waiting): its realm then stays in its words, never pushing it out.
    const drawnRealm = realmsVary && !letIn;
    return {
      now,
      realm: drawnRealm ? r.realmName : null,
      privacy: drawnPrivacy,
      hidden: (
        <>
          {said ? null : <> · {nowLine(r)}</>}
          {drawnRealm ? null : ` · ${r.realmName}`}
          {r.privacyOn && !drawnPrivacy ? ` · ${t('list.privacyOn', { telegram: t('chan.kind.telegram'), slack: t('chan.kind.slack'), discord: t('chan.kind.discord') })}` : null}
        </>
      ),
    };
  };

  // Table, rail and terminal columns. Cards (the default) and list rows read their roles: the Bot's mark
  // (lead), its name (primary), its status, then one line each for what it is doing now, what it is for, where it
  // lives and its model, and how to reach it in the card's foot. The table keeps its dense columns (Status, Computer,
  // Realm, Chat apps, Model, Link, Last active); the card-only fields never show there.
  // Short status opposite the name. Preserve the full status for assistive technology.
  // An idle Bot whose tasks are at work says so ("2 active", "2 active tasks"; task.logic rowActiveTasks), never Idle.
  const railStatusWord = (r: BotRow): string =>
    r.locked ? t('status.locked') : r.status === 'queued' ? t('status.queuedRail', { count: r.queued }) : r.status === 'waiting' ? t('status.needsYou') : rowActiveTasks(r) ? t('bg.short', { count: rowActiveTasks(r) }) : t(`status.${r.status}`);
  const railStatusFull = (r: BotRow): string => (r.locked ? t('status.locked') : r.status === 'queued' ? queuedLabel(t, r.queued) : rowActiveTasks(r) ? t('bg.active', { count: rowActiveTasks(r) }) : t(`status.${r.status}`));
  const columns = useMemo(
    () => [
      col.display({
        id: 'mark',
        header: t('col.mark'),
        meta: { list: 'lead', table: false },
        // The web mark follows the name across views. Terminal layouts keep their own compact mark.
        cell: (c) => hostEnv().browserPage === true
          ? <BotMark name={c.row.original.name} size="row" live={works(c.row.original)} fresh={isFresh(c.row.original)} />
          : <Monogram name={c.row.original.name} size={rail ? 'md' : 'lg'} tintKey={c.row.original.key} />,
      }),
      col.accessor('name', {
        header: t('col.name'),
        meta: { pinned: true, size: 'fill', list: 'primary' },
        cell: (c) => {
          const r = c.row.original;
          // Locked rows keep the explanation on the name. The compact list already says Locked on its status line.
          const name = r.locked ? (
            <Tooltip content={t('row.locked')}>
              <span className={p.lockedRow}>
                <MarkCell gutter={!webRail} mark={!webRail && <Icon name="lock" size="sm" />}>{c.getValue()}</MarkCell>
              </span>
            </Tooltip>
          ) : <MarkCell gutter={!webRail}>{c.getValue()}</MarkCell>;
          // A name in a list of many: the text face, semibold (listNameClass), in the table, the list and the rail.
          const shown = webTable && !r.locked
            ? <span className={desk.named}><BotMark name={r.name} size="row" live={works(r)} fresh={isFresh(r)} /><span className={listNameClass}>{r.name}</span></span>
            : <span className={listNameClass}>{name}</span>;
          const fresh = r.report ?? r.wrote;
          return fresh ? <ReportMark report={fresh}>{shown}</ReportMark> : shown;
        },
      }),
      col.accessor('status', {
        header: t('col.status'),
        // Fits the longest full form, "99 messages waiting", after the pill's 8 px dot, inside the cell padding.
        meta: { width: '194px', list: 'status' },
        sortingFn: (a, b) => STATUS_RANK[a.original.status] - STATUS_RANK[b.original.status],
        cell: (c) => (
          <>
            {webRail ? (
              railStatus(railStatusWord(c.row.original), railStatusFull(c.row.original), c.row.original.locked ? 'neutral' : STATUS_TONE[c.getValue()], !c.row.original.locked && (c.getValue() === 'waiting' || c.getValue() === 'paused'))
            ) : c.row.original.locked ? (
              <StatusPill tone="neutral">{t('status.locked')}</StatusPill>
            ) : (
              <StatusPill tone={STATUS_TONE[c.getValue()]} dot>
                {c.getValue() === 'queued' ? queuedLabel(t, c.row.original.queued) : railStatusFull(c.row.original)}
              </StatusPill>
            )}
            {/* In the web rail, what its line 2 does not draw, as the row's words. */}
            {webRail && <SrOnly>{railParts(c.row.original).hidden}</SrOnly>}
          </>
        ),
      }),
      // What the Bot is doing or last did, in words.
      col.accessor('lastActivityAt', {
        id: 'now',
        header: t('col.now'),
        meta: { list: webRail ? false : 'meta', table: false },
        cell: (c) => nowLine(c.row.original),
      }),
      // In a rail the row has room for three fields after its status (now, where, chat apps): the role is left to the open Bot.
      col.accessor('role', { header: t('col.role'), meta: { list: rail || webRail ? false : 'meta', table: false, listWraps: true }, cell: (c) => jobShown(c.getValue()) }),
      // Where it lives: its computer (only when the list does not group by computer, whose header names it) and realm.
      col.accessor((r) => `${computerOf(r.computerId)?.name ?? ''} ${r.realmName}`, {
        id: 'where',
        header: t('col.where'),
        meta: { list: webRail ? false : 'meta', table: false },
        cell: (c) => {
          const r = c.row.original;
          const comp = grouped ? undefined : computerOf(r.computerId);
          if (!comp) return r.realmName;
          // The card line is one flex row that drops plain spaces between parts: the separator holds no-break spaces.
          return (
            <>
              <ComputerLink name={comp.name} id={comp.id} variant="inline" cut />
              {` · ${r.realmName}`}
            </>
          );
        },
      }),
      col.accessor((r) => computerOf(r.computerId)?.name ?? '', {
        id: 'computer',
        header: t('col.computer'),
        // 12 px narrower to give Status its dot room: the row's columns still fit where they did, and the name cuts with an ellipsis.
        // Fit: the flag and its gap sit before the name (fitPad), and on the web the computer's sign in the link (21 px).
        meta: { width: web ? '175px' : '154px', priority: 2, size: 'fit', list: false, fitText: (r: BotRow) => computerOf(r.computerId)?.name ?? '', fitPad: web ? 43 : 22,...(spanning && !web ? { table: false as const } : {}) },
        cell: (c) => {
          const comp = computerOf(c.row.original.computerId);
          return comp ? (
            <span className={p.cell}>
              <span aria-hidden="true"><CountryFlag code={comp.flag} computer={comp.id} /></span>
              {/* The link cuts its own name (cut), so no clipping wrapper hides its focus ring. inline, not nav: on a coarse
                  pointer a nav link is a 44 px box, taller than the row. */}
              <ComputerLink name={comp.name} id={comp.id} variant="inline" cut />
            </span>
          ) : null;
        },
      }),
      col.accessor('realmName', { header: t('col.realm'), meta: { width: '140px', priority: 3, list: false } }),
      col.accessor((r) => r.chatApps.join(','), {
        id: 'chatApps',
        header: t('col.apps'),
        // A rail row's third field (each app as its mark); cards leave it out (their apps line is the card's own).
        meta: { width: '230px', priority: 3, list: rail && !webRail ? ('meta' as const) : false, card: false as const },
        // Each app's mark and name as small text (three fit the column whole), then its notes; in a rail each mark alone.
        // No app: the table shows a dash; a rail draws nothing (an empty field takes no place), so a row stays two lines.
        cell: (c) => {
          const r = c.row.original;
          if (r.chatApps.length === 0) return rail ? null : '—';
          return (
            <span className={`${p.cell} ${p.apps} ${p.help}`} data-meta-wraps="">
              <ChatNames text={appsText(r)} marksInRail />
              {appNotes(r, true)}
            </span>
          );
        },
      }),
      // The terminal draws a card as a list row: the model wraps onto its meta lines, past the list's three-field cap.
      // The ways to reach the Bot are the card's foot there too (the kit draws a card row's foot under its meta lines).
      col.accessor('modelLabel', { header: t('col.model'), cell: (c) => <>{c.getValue()}<SpeedBars spec={c.row.original.modelSpec ?? c.row.original.model} within /></>, meta: { width: '140px', priority: 4, size: 'fit', fitText: (r) => r.modelLabel, fitPad: 20, list: webRail ? false : 'meta', listLabel: true, ...(termCards ? { listWraps: true } : {}) } }),
      // One flexible field leaves the response and the row menu aligned.
      col.display({
        id: 'railLine',
        header: t('col.now'),
        meta: { list: webRail ? ('meta' as const) : false, table: false, card: false as const, listFill: true },
        cell: (c) => {
          const { now, realm, privacy } = railParts(c.row.original);
          const bot = c.row.original;
          return (
            <BotRailMeta
              host={grouped ? undefined : computerOf(bot.computerId)}
              waiting={!bot.locked && bot.chatsWaiting > 0 && !bot.ownStatus}
              apps={appsText(bot)}
              now={now}
              realm={realm}
              privacy={privacy ? t('list.privacySubject') : null}
            />
          );
        },
      }),
      col.accessor('link', {
        header: t('col.link'),
        meta: { width: '84px', priority: 3, size: 'fit', list: false, fitText: (r: BotRow) => linkWordOf(r) },
        cell: (c) => linkWordOf(c.row.original),
      }),
      col.accessor('lastActivityAt', {
        id: 'lastActivityAt',
        header: t('col.last'),
        meta: { width: '110px', priority: 4, size: 'fit', list: false, fitText: (r: BotRow) => lastWord(r) },
        cell: (c) =>
          c.getValue() ? (
            <When at={c.getValue() as string} />
          ) : (
            lastWord(c.row.original)
          ),
      }),
      // How to reach it, in the card's foot: its chat apps (with the privacy note) and its public link.
      col.display({
        id: 'reach',
        header: t('col.reach'),
        // Not in the terminal's rail (see termCards): the open Bot's own page says how to reach it.
        meta: { list: false, table: false, card: rail && hostEnv().browserPage !== true ? (false as const) : ('foot' as const) },
        // Every way to reach the Bot besides the Hub, or that the Hub is the only one.
        cell: (c) => {
          const r = c.row.original;
          const link = r.link === 'active';
          // A private link (visitors off) is no public way in: the lock and "Your Bots only", as the list says.
          const linkPrivate = link && r.linkPrivate === true;
          return (
            <>
              {r.chatApps.length === 0 && !link && t('reach.hubOnly')}
              {r.chatApps.length > 0 && <ChatNames text={appsText(r)} />}
              {link && (
                <Tag sign={{ icon: linkPrivate ? 'lock' : 'link' }}>
                  {linkPrivate ? t('link.private') : t('reach.link')}
                </Tag>
              )}
              {appNotes(r, false)}
            </>
          );
        },
      }),
    ],
    // computerOf reads `computers`; linkWord reads `t`
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [t, computers, spanning, grouped, rail, termCards, webRail, webTable, realmsVary],
  );

  const loading = computersQ.isPending || botsQ.isPending;
  const checking = computers.some((c) => c.reading);
  const startingUp = computers.some((c) => c.state === 'starting');
  const refreshComputers = computersQ.refetch;
  useEffect(() => {
    if (!startingUp) return;
    const timer = setInterval(() => void refreshComputers({ cancelRefetch: false }), 15_000);
    return () => clearInterval(timer);
  }, [startingUp, refreshComputers]);
  // ?computer=<id> naming a computer that is not running: its Bots are not listed, so say why instead of a bare no-match;
  // one that names no computer here says so, whether or not anything runs (the raw id is never printed).
  // The param is the filter's own value, a computer id; Computers, Logs and Guide link with core's computerSel (older links with
  // its handle, name.last4), which reads as that computer at once and is rewritten to the id in place (an id that is also a
  // handle never rewrites). A handle two computers have names neither: both are shown, the person picks (`twins`).
  const [rawParam, setRawParam] = useSearchParam('computer');
  const pickRow = usePickRow();
  // This page's list is the first page of a longer one: an older link's one match here counts only once every page was read (core
  // useComputersAll) and holds no second one.
  const named = rawParam && !computers.some((c) => c.id === rawParam) ? computersByHandle(computers, rawParam) : [];
  const older = named.length > 0 && !namesOneComputer(rawParam!);
  // The open Bot's computer when this page's list does not hold it: only the whole list can say whether it is gone.
  const openAt = parseBotKey(selected)?.computerId;
  const offList = openAt !== undefined && computersQ.data !== undefined && !computerOf(openAt) && !bots.some((b) => b.key === selected) ? openAt : undefined;
  const every = useComputersAll({ enabled: older || offList !== undefined });
  // Offline nothing is being read: the page says what it can tell now.
  const reading = !every.paused && (every.loading || every.more || every.refreshing);
  // Its computer is among those this page lists, yet not in the page's own older list: it is newer. That list is read again by itself, once.
  const offAt = offList === undefined ? -1 : (every.rows ?? []).findIndex((c) => c.id === offList && every.listed.has(offList));
  const newer = !reading && offAt >= 0 && offAt < LISTED_COMPUTERS ? offList : undefined;
  // In neither list. The whole list may be up to 30 s old, older than the computer or than its end: it too is read again, once, before
  // the page says anything by it. `own` and `whole`: the computer (in this realm) each list was read again for.
  const absent = !reading && offList !== undefined && offAt < 0 && every.complete && !every.failed && !every.refreshing;
  const { realm: shownRealm, target, account, switching, loggingOut } = useCore();
  const pageShown = usePageShown();
  const versionTarget = shownRow ? restartTarget(shownRow.id) : null;
  // On the overview it is a line of Needs you (pages/home/parts/useVersions.ts).
  const canReadVersion = !notes && pageShown && !loading && !checking && !computersQ.isError && !botsQ.isError &&
    shownRow?.state === 'running' && shownRow.listState === 'ok' && !shownRow.agentOut && !agentLogin.out &&
    versionTarget?.container.id === target?.container.id;
  const { fact: version } = useNewVersion(versionTarget?.container.id, canReadVersion);
  const awayKey = offList === undefined ? undefined : `${shownRealm}~${offList}`;
  const [ownRead, setOwnRead] = useState<string>();
  const [wholeRead, setWholeRead] = useState<string>();
  const { retry: rereadAll } = every;
  useEffect(() => {
    if (awayKey === undefined) {
      setOwnRead(undefined);
      setWholeRead(undefined);
      return;
    }
    if (newer !== undefined && ownRead !== awayKey) {
      setOwnRead(awayKey);
      void refreshComputers();
    } else if (!absent) return;
    if (wholeRead === awayKey) return;
    setWholeRead(awayKey);
    rereadAll();
  }, [awayKey, newer, absent, ownRead, wholeRead, refreshComputers, rereadAll]);
  const elsewhere = older ? computersByHandle([...(every.rows ?? []), ...every.doubtful]
    .filter((c) => isComputerRow(c) && pickComputer([c as ComputerRow], { realm: shownRealm, remembered: c.id }) === c)
    .map((c) => readComputer(c as Parameters<typeof readComputer>[0])), rawParam).filter((c) => !named.some((x) => x.id === c.id)) : [];
  const ends = !older || ((every.complete || every.unproven) && !reading && !every.failed);
  const byHandle = named.length === 1 && ends && elsewhere.length === 0 ? named[0] : undefined;
  const twins = byHandle || (older && reading) ? [] : [...named, ...elsewhere];
  // This page lists the Bots of its own first page of computers: a match on a later page opens on Computers instead of an empty list here.
  const hrefOfTwin = (c: Computer): string => (named.some((x) => x.id === c.id) ? `/bots?${new URLSearchParams({ ...search, computer: computerSel(c) }).toString()}` : computerLinks.item(computerSel(c)));
  const computerParam = byHandle?.id ?? rawParam;
  useEffect(() => {
    if (byHandle) setRawParam(byHandle.id, { replace: true });
  }, [byHandle, setRawParam]);
  const stoppedFilter = computerParam ? stopped.find((c) => c.id === computerParam) : undefined;
  const stoppedFilterName = stoppedFilter?.name;
  const unknownFilter = !!computerParam && !computers.some((c) => c.id === computerParam);
  // The agent prompt names the filtered computer, else the realm's computers. A filter the list cannot resolve is
  // never widened: a full id is named by that id, anything else asks which computer (filterComputer).
  const agentFilter = filterComputer(computerParam, computerParam && !unknownFilter ? computerParam : undefined);
  const agentFacts = useAgentScopeFacts(agentFilter.computer, agentFilter.ask);
  const view = useDataView<BotRow>({
    rows: loading ? undefined : ordered,
    columns,
    getRowId: (r) => r.key,
    means: BOT_MEANS,
    search: (r) => [r.name, r.id, r.role, jobShown(r.role), r.modelLabel, computerOf(r.computerId)?.name, r.realmName],
    filters: [
      { id: 'status', label: t('filter.status'), value: (r) => r.status, options: BOT_STATUSES.map((x) => ({ value: x, label: t(`status.${x}`) })) },
      { id: 'computer', label: t('filter.computer'), value: (r) => r.computerId, options: [...computers.map((c) => ({ value: c.id, label: c.name, mark: <ComputerMark color={c.color} /> })), ...(unknownFilter && computerParam ? [{ value: computerParam, label: t('filter.computer.unknown') }] : [])] },
      { id: 'realm', label: t('filter.realm'), value: (r) => r.realm, options: realms.map((r) => ({ value: r.id, label: r.name })) },
      { id: 'link', label: t('filter.link'), value: (r) => (r.link === 'active' ? 'on' : 'off'), options: [{ value: 'on', label: t('filter.link.on') }, { value: 'off', label: t('filter.link.off') }] },
      { id: 'apps', label: t('filter.apps'), value: (r) => (r.chatApps.length > 0 ? 'on' : 'off'), options: [{ value: 'on', label: t('filter.apps.on') }, { value: 'off', label: t('filter.apps.off') }] },
      // What the summary's "Need you" shows: a question waiting, a pause at its limit, or groups asking to be let in.
      { id: 'needs', label: t('filter.needs'), value: (r) => (needsYou(r) ? 'yes' : undefined), options: [{ value: 'yes', label: t('filter.needs.yes') }] },
    ],
    isLoading: loading,
    error: botsQ.data ? null : botsQ.error,
    pageSize: 20,
  });
  const rows = view.rows;

  // The summary above the list: how many Bots, how many are busy, how many need the person (Bots paused after a sign-in
  // change included), how many a chat app reaches. Each count's caption shows those Bots (a filter in the URL), or all again.
  const sum = listSummary(bots, computers.reduce((n, c) => n + c.suspended, 0));
  const showing = (id: string, value: string) => {
    const v = view.filterValue(id);
    return v?.kind === 'single' && v.value === value;
  };
  const shows = (id: string, value: string, name: string): ReactNode =>
    showing(id, value) ? (
      <TextButton onPress={() => view.setFilter(id, undefined)} aria-label={t('strip.showAllBots')}>
        {t('strip.showAll')}
      </TextButton>
    ) : (
      <TextButton onPress={() => view.setFilter(id, { kind: 'single', value })} aria-label={name}>
        {t('strip.show')}
      </TextButton>
    );
  const stats: Stat[] = [
    { label: t('strip.bots'), value: sum.bots, detail: t('strip.botsOn', { count: sum.computers }) },
    {
      label: t('strip.needs'),
      value: sum.needs + sum.suspended,
      ...(sum.needs + sum.suspended > 0 ? { status: 'warn' as const } : {}),
      // Tasks at work whose agent does not say whether they wait: that they are active, never "Nothing waiting".
      detail: sum.needs > 0 ? shows('needs', 'yes', t('strip.showNeeds')) : sum.suspended > 0 ? t('strip.suspended', { count: sum.suspended }) : sum.tasksUntold > 0 ? t('bg.active', { count: sum.tasksUntold }) : t('strip.needsNone'),
    },
    { label: t('strip.working'), value: sum.working, detail: sum.working > 0 ? shows('status', 'working', t('strip.showWorking')) : t('strip.workingNone') },
    { label: t('strip.inChat'), value: sum.inChat, detail: sum.inChat > 0 ? shows('apps', 'on', t('strip.showInChat')) : t('strip.inChatNone') },
  ];
  // A browser has them as the page's tabs (its lead, below).
  const summary = hostEnv().browserPage ? undefined : <StatStrip label={t('strip.label')} items={stats} />;
  // "more Bots than the list can show" is said only where it is true and useful: the computer has
  // rows, no search is narrowing them (a search finds only what was read), and the person has paged to the end of what was
  // read (before that, the pager still has rows to give).
  const moreSayable = view.q.trim() === '' && view.query.q.trim() === '' && view.page >= view.pages;
  const sayMore = (c: Computer): boolean => moreSayable && bots.some((b) => b.computerId === c.id);
  const notesNow = (c: Computer): boolean => c.hasMore && sayMore(c);
  // Bots paused after a sign-in change: the agent never lists them, it only counts them per computer (suspended_count). So
  // they are a Paused group of their own, under "Needs your attention" (or first, by computer): one line per computer with
  // its count, the reason and its Resume (that computer's Bots). A computer with Bots in the list counts its paused ones as
  // "2 more Bots", so no listed Bot reads as one of them. While the table draws no groups (no match, one computer, no Bot
  // listed), the same lines stand above it (PausedList).
  const pausedOn = computers.filter((c) => c.suspended > 0);
  const serverTips = useServerTips();
  const pausedWords = (c: Computer): string => t(bots.some((b) => b.computerId === c.id) ? 'paused.more' : 'list.count', { count: c.suspended });
  const pausedGroups: TableGroup[] = pausedOn.length === 0 ? [] : [
    { id: PAUSED, label: t('status.paused'), countLabel: t('list.count', { count: sum.suspended }), count: sum.suspended, showEmpty: true },
    ...pausedOn.map((c): TableGroup => ({
      id: PAUSED + c.id,
      parent: PAUSED,
      label: flagged(c.flag, c.name),
      ...serverTips(c.id),
      count: c.suspended,
      countLabel: pausedWords(c),
      text: t('paused.why'),
      extra: <Button size="sm" busy={resume.running} onPress={() => resumeOn(c.id)} aria-label={t('paused.resumeOn', { name: c.name })}>{t('notice.resume')}</Button>,
      extraEnd: true,
      showEmpty: true,
    })),
  ];
  const pausedInTable = (byPriority || grouped) && bots.length > 0 && view.matched > 0;
  // Paused Bots still have their own actions. Unread computers are accounted for once
  // above the list, never as empty groups with an invented zero count.
  const groups: TableGroup[] = (() => {
    if (byPriority) {
      const labels = { requests: t('list.groupNeed'), active: t('list.busy'), others: t('list.quiet'), helpers: t('list.idleHelpers') };
      return (['requests', 'paused', 'active', 'others', 'helpers'] as const).flatMap((id): TableGroup[] => {
        if (id === 'paused') return pausedGroups;
        const count = rows.filter((r) => priorityGroup(r) === id).length;
        return count ? [{ id, label: labels[id], countLabel: t('list.count', { count }), defaultCollapsed: id === 'helpers' }] : [];
      });
    }
    if (!grouped) return [];
    const ids = [...new Set([...rows.map((r) => r.computerId), ...computers.filter(notesNow).map((c) => c.id)])];
    const fix = (id: string) => computers.some((c) => c.id === id && c.suspended > 0);
    const rank = (id: string) => (fix(id) ? -1 : Math.min(Number.MAX_SAFE_INTEGER, ...rows.filter((r) => r.computerId === id).map((r) => STATUS_RANK[r.status])));
    return [...pausedGroups, ...ids
      .sort((a, b) => rank(a) - rank(b))
      .map((id): TableGroup => {
        const c = computers.find((x) => x.id === id);
        const n = rows.filter((r) => r.computerId === id).length;
        return {
          id,
          label: c ? flagged(c.flag, c.name) : id,
          ...serverTips(id),
          // The count in words (countLabel): "2 Bots", and "No Bots" for a group that holds only its note.
          // Failed reads have their own notice above the list. A computer
          // whose only Bots are paused shows no count of them (its paused count says "1 paused").
          // Paused Bots are counted in the same quiet words, after it: "3 Bots · 1 paused", or "1 paused" alone.
          countLabel: [n > 0 ? t('list.count', { count: n }) : c && c.suspended > 0 ? '' : t('group.countNone'), c && c.suspended > 0 ? t('group.paused', { count: c.suspended }) : ''].filter(Boolean).join(' · '),
          ...(c && notesNow(c) ? { note: <GroupNotes name={c.name} notes={[{ id: 'more', text: t('notice.more') }]} /> } : {}),
        };
      })];
  })();


  // The press carries the paused count it saw: a later read counting none then proves the resume went through.
  const resumeOn = (computerId: string): void => {
    setResumedOn({ computerId, ctx: capture() });
    void resume.run({ action: 'resume', computerId, suspended: computers.find((c) => c.id === computerId)?.suspended });
  };
  const failed = (computersQ.isError && !computersQ.data) || (botsQ.isError && !botsQ.data);
  const staleList = !failed && (computersQ.isError || botsQ.isError);
  const parsedSel = parseBotKey(selected);
  const shown = web && visible && pageShown && !loggingOut && !switching;
  // Nobody is chosen: the start of AI & Bots (start/Start.tsx) takes the whole page. With no computer that runs, the page itself
  // says what is missing.
  // (The bare address is the overview, drawn by pages/home; a phone's list of Bots and chats has the address of its own.)
  const landing = web && !hash && Object.keys(search).every((k) => k === 'view' && search.view === 'list') && !failed && !staleList;
  const atStart = landing && (loading || running.length > 0);

  const listed = labeled?.find((r) => r.key === selected);
  // A drawer or confirmation can cover Messages even when the log is already loaded.
  // BotPane additionally checks the active tab, task, identity, log sequence and freshness.
  const covered = !!(drawer || search.settings || search.do || search.win || search.msg || search.wsel || (phone && search.details));
  const paneRow = web && (!shown || covered) && (listed?.report || listed?.wrote) ? { ...listed, report: undefined, wrote: undefined } : listed;
  const rememberedUid = listed && !listed.locked && !covered && !staleList ? listed.uid : undefined;
  useEffect(() => {
    if (!shown || !account || !selected || rememberedUid === undefined || !hostEnv().visible()) return;
    rememberBot(account, shownRealm, { key: selected, uid: rememberedUid });
  }, [shown, account, selected, rememberedUid, shownRealm]);
  const refetch = () => {
    setRetrying(true);
    void Promise.allSettled([computersQ.refetch(), botsQ.refetch()]).then(() => setRetrying(false));
  };
  // What keeps the open Bot itself from being read: no list of computers at all, or no address for its own one. Only a running one's
  // missing address is a failed read in the list (data.ts useComputers). One that starts is read again by itself (above).
  const openOn = parsedSel ? computerOf(parsedSel.computerId) : undefined;
  const noAddress = openOn && openOn.state !== 'starting' && (openOn.server === '' || (openOn.readError as { code?: unknown } | undefined)?.code === 'NO_AGENT_URL') ? openOn : undefined;
  // Its computer is not in this page's list (offList above): the whole list decides, and while it is read nothing is said.
  const awayPane = (): Instead => {
    const again = () => { refetch(); every.retry(); };
    // This page's own read can only bring a newer computer (above); any other's words stay while it reads.
    if (reading || (newer !== undefined && (ownRead !== awayKey || computersQ.isFetching)) || (absent && wholeRead !== awayKey)) return 'wait';
    if (offAt >= LISTED_COMPUTERS) {
      const c = readComputer(every.rows![offAt] as Parameters<typeof readComputer>[0]);
      return { is: 'later', name: c.name, onOpen: computerGoes(c).openComputer };
    }
    if (every.failed) return { error: every.error, onRetry: again };
    if (newer !== undefined && computersQ.isError) return { error: computersQ.error, onRetry: again };
    // A list remembered from before proves nothing: offline its new read is held back, and it still counts as whole.
    return absent ? { is: 'gone', everyRealm: shownRealm === 'all' } : { is: 'unsure', onRetry: again };
  };
  const instead: Instead | undefined = failed ? { error: computersQ.error ?? botsQ.error, onRetry: refetch }
    : noAddress ? { error: noAddress.readError ?? { kind: 'not_sent', code: 'NO_AGENT_URL' }, onRetry: () => { void (computersQ.retryBots(noAddress.id) ?? refetch)(); } }
      : offList ? awayPane() : undefined;
  // No computer at all: the start page is the whole page, and the opened Bot is a line above it (AwayLine), never a second pane.
  const onlyStart = !loading && !failed && computers.length === 0;

  const firstRequest = webCards ? rows.find(needsYou) : undefined;
  // Bound the overview to one existing Tasks read. A task is only shown on its own
  // working Bot. Other cards and unavailable reads use the list status as usual.
  const firstWorking = webCards && !atStart ? rows.find((r) => !r.locked && r.status === 'working' && !r.chatsWaiting) : undefined;
  const tasks = useDelegates(firstWorking?.key, firstWorking?.uid);
  const task = tasks.isError ? undefined : tasks.delegates.find((d) => d.state === 'working');
  const { responseFor, rowMenu } = botActions({ t, copyEntry, go, select, urls, computerOf, computerGoes, botLogs, webCards });

  // A short all-stopped list and the filtered stopped screen already own their Start actions.
  // A stopped computer is listed only when it is the one the person filtered to, or when nothing runs and the stopped
  // list is long (folded here): one running computer's failed read never lists every stopped computer.
  const gaps = staleList || !!stoppedFilter || computers.some((c) => c.listState !== 'ok' || (c.hasMore && !bots.length) || c.state === 'starting' || c.state === 'attention') || (isCut && !bots.length && running.length > 0);
  const foldedStops = !running.length && !stoppedFilter && stopped.length > 5;
  const unread = computers.filter((c) => c.state === 'stopped'
    ? foldedStops || (running.length > 0 && c.id === computerParam)
    : c.listState !== 'ok' || c.state !== 'running');
  const emptyKind = checking ? 'checking' : running.every((c) => c.listState !== 'ok') ? 'unavailable' : 'incomplete';
  // No list at all because the computers' access rules keep the Hub out: the empty place says so, with the way out, and the strip
  // above it leaves those computers to it.
  const shut = emptyKind === 'unavailable' && bots.length === 0 && !sum.suspended ? running.filter((c) => shutComputerOf(c.readError) !== null) : [];
  // The version is read after the list: one that is known too late for the first row is said at the page's edge, and the line here
  // only has its question. On a wide start it stands under what waits, where it pushes nothing away.
  const conversation = web && !!parsedSel && !onlyStart;
  const updates = !notes && shownRow && version?.programs?.ready === true && !version.later ? [{ id: version.id, name: shownRow.name }] : [];
  const stood = useStood(pageShown && !loading && !conversation && !(atStart && !phone), updates.map((c) => c.id));
  const may = useCan('computers.actions.restart');
  // Whoever may not restart gets no word at the page's edge: for them the line here says it.
  const late = may && versionTarget ? updates.filter((c) => !stood(c.id)) : [];
  const [asked, setAsked] = useState(0);
  const [asking, setAsking] = useState(false);
  useRestartNotice(late, () => setAsked((n) => n + 1), asking);
  const notices = (
    <>
    <ComputerNotesStrip
      computers={grouped && bots.length > 0 && view.matched > 0 ? [] : computers}
      // A phone's first screen is a list with no such place: there the strip says it.
      unread={shut.length && !(atStart && phone) ? unread.filter((c) => !shut.includes(c)) : unread}
      retryFor={computersQ.retryBots}
      actionFor={(c) => {
        // The line names the computer before it.
        if (c.state === 'stopped') return { label: t('list.startShort'), onPress: () => void start.run({ computerId: c.id }), busy: start.running, disabled: start.heldComputer(c.id) };
        const open = computerGoes(c).openComputer;
        return open && c.state !== 'starting' ? { label: t('row.openComputer'), onPress: open } : undefined;
      }}
      // The first page draws no table: there the lines stand among its notices.
      paused={pausedInTable && !atStart ? [] : pausedOn}
      pausedWords={pausedWords}
      sayMore={sayMore}
      allComputers={computers}
      onRetry={refetch}
      retrying={retrying}
      rereadBots={computersQ.rereadBots}
      // The open Bot's page says it for this computer (parts/WorkAlone.tsx): once is enough. A Bot that is gone or could not be read
      // has no such line, and the notice stays.
      {...(shownRow && agentLogin.out && aloneLine !== shownRow.id ? { agentOut: { computer: shownRow, reread: agentLogin.reread } } : {})}
      onResume={resumeOn}
      resuming={resume.running}
      resumed={{ outcome: resume.outcome, computerId: resumedOn && alive(resumedOn.ctx) ? resumedOn.computerId : null, held: () => resume.held(), onCheck: () => void resume.readBack(), onDismiss: (rows) => void resume.dismissShown(rows), onClose: () => resume.reset() }}
      starting={start.running}
      holds={start.holds}
      onCheckStart={() => start.readBack()}
      onDismissStart={(shown) => void start.dismiss(shown)}
    />
    {!notes && shownRow && version?.programs?.ready && !version.later && <NoticeBox><NewVersionLine key={version.programs.newest} computer={{ id: version.id, name: shownRow.name }} target={versionTarget} fact={late.length ? { ...version, later: true } : version} {...(late.length ? { asked, onAsking: setAsking } : {})} /></NoticeBox>}
    </>
  );
  let tableDrawn = false;
  let list;
  if (web && parsedSel && !onlyStart) list = null;
  else if (loading || (older && reading)) {
    const shape = <Skeleton variant={webCards ? 'card' : 'table'} rows={webCards ? 3 : 8} />;
    list = webCards ? (
      <div className={p.loadingCards}>
        {shape}
        {[1, 2, 3].map((i) => <div key={i} aria-hidden="true">{shape}</div>)}
      </div>
    ) : shape;
  }
  else if (failed) list = <ErrorState title={t('list.error')} error={computersQ.error ?? botsQ.error} onRetry={refetch} />;
  else if (computers.length === 0)
    list = (
      <BotPitch more={<ReadyPicks />} before={<NeedServer title={t('list.computerRequired')}>
      <EmptyState
        icon="computer"
        picture={<Drawing art={artComputerNone} />}
        title={t('list.noComputer.title')}
        body={t('list.noComputer.body')}
        action={
          computersLink ? (
            <Button variant="primary" onPress={() => (computersLink.kind === 'hub' ? go(computerLinks.list) : followPageLink(computersLink, go))}>{t('list.noComputer.action')}</Button>
          ) : undefined
        }
      />
      </NeedServer>} />
    );
  else if (twins.length > 0)
    list = <PickLinked partial={twins.length === 1} rows={twins.map((c) => pickRow({ id: c.id, name: c.name, color: c.color }, { href: hrefOfTwin(c), server: c.server, state: c.shown }))} />;
  else if (running.length === 0 && unknownFilter)
    list = (
      <EmptyState
        icon="computer"
        title={t('list.noMatchUnknown')}
        action={
          <Button variant="ghost" onPress={view.clearAll}>
            {t('list.stoppedComputer.all')}
          </Button>
        }
      />
    );
  else if (running.length === 0 && stoppedFilter)
    list = (
      <EmptyState
        icon="play"
        picture={<Drawing art={artComputerOff} />}
        title={t('list.stoppedComputer.title', { name: stoppedFilter.name })}
        body={t('list.stoppedComputer.body', { name: stoppedFilter.name })}
        action={
          <Button busy={start.running} isDisabled={start.heldComputer(stoppedFilter.id)} onPress={() => void start.run({ computerId: stoppedFilter.id })}>
            {t('list.startShort')}
          </Button>
        }
        secondary={
          <Button variant="ghost" onPress={view.clearAll}>
            {t('list.stoppedComputer.all')}
          </Button>
        }
      />
    );
  else if (running.length === 0)
    list = (
      <EmptyState
        // None is known to be stopped: they need a look, not a start.
        icon={stopped.length ? 'play' : 'warn'}
        picture={stopped.length ? <Drawing art={artComputerOff} /> : undefined}
        title={t(stopped.length ? 'list.noRunning.title' : 'list.attention')}
        body={t(stopped.length ? 'list.noRunning.body' : 'list.attentionBody')}
        action={!foldedStops && stopped.length > 0 &&
          <div className={p.stoppedList}>
            <ul className={p.stoppedRows} aria-label={t('list.noRunning.title')}>
              {stopped.map((comp, i) => (
                <li key={comp.id} className={p.stoppedRow}>
                  <span className={p.cell}>
                    <span aria-hidden="true"><CountryFlag code={comp.flag} computer={comp.id} /></span>
                    <span className={listNameClass}><ComputerLink name={comp.name} id={comp.id} variant="inline" /></span>
                  </span>
                  <Button
                    size="sm"
                    variant={i === 0 ? 'primary' : 'secondary'}
                    busy={start.running}
                    isDisabled={start.heldComputer(comp.id)}
                    onPress={() => void start.run({ computerId: comp.id })}
                    aria-label={t('list.start', { name: comp.name })}
                  >
                    {t('list.startShort')}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        }
      />
    );
  else {
    tableDrawn = true;
    const empty = shut.length > 0 ? <ShutOutState computers={shut.map((c) => ({ computer: c.id, name: c.name }))} /> : bots.length === 0 ? (
      <EmptyState
        icon="hoody-bots"
        picture={sum.suspended || checking || gaps ? undefined : <Drawing art={artBotHello} />}
        title={sum.suspended ? t('list.suspended') : checking || gaps ? t(`list.${emptyKind}`) : t('empty.title')}
        body={sum.suspended ? t('list.suspendedBody') : checking || gaps ? t(`list.${emptyKind}Body`) : t('empty.body')}
        hint={!checking && !gaps && <ChatNames text={t('empty.reach', CHAT_SLOTS)} />}
        action={(!gaps || sum.suspended > 0) && !checking &&
          <>
            {!sum.suspended && <ReadyButton first />}
            <Button variant={sum.suspended || readyOffered() ? 'secondary' : 'primary'} icon="plus" onPress={() => setDrawer('new')}>
              {t('action.new')}
            </Button>
          </>
        }
        secondary={!checking && !gaps &&
          <>
            <GuideConnectLink />
            <FaqLink item={byId.whatIsBot}>{t('empty.more')}</FaqLink>
          </>
        }
      />
    ) : undefined;
    const firstUse = !bots.length && !checking && !gaps && !sum.suspended && !view.isFiltered;
    list = firstUse ? <Stack>{empty}<ReadyPicks /></Stack> : (
      <DataTable
        storageKey="bots"
        toolbarNote={bots.length > 0 ? notices : undefined}
        label={t('title')}
        view={view}
        {...(web ? { search: t('search') } : {})}
        columns={columns}
        // Honour the saved choice at every width. A phone starts with compact rows.
        presentation={present === 'cards' ? 'cards' : 'auto'}
        cardRender={webCards ? (bot, { menu }) => renderTeamCard(t, {
          bot, menu, host: computerOf(bot.computerId), action: responseFor(bot), primary: bot.key === firstRequest?.key,
          task: bot.key === firstWorking?.key ? task : undefined, now: nowLine(bot), notes: appNotes(bot, false),
        }) : undefined}
        // On a phone the kit folds the presentation switch into the view options.
        presentChoice={{ value: present, onChange: setPresent }}
        countLabel={(n) => t('list.count', { count: n })}
        pagerNamed
        className={webRail ? p.botList : webCards ? teamGridClass : webTable ? desk.listCard : undefined}
        railTextWord
        onRefresh={refetch}
        onRowAction={(r) => !r.locked && select(r.key)}
        activeId={selected}
        groupBy={byPriority ? priorityGroup : grouped ? (r) => r.computerId : undefined}
        groups={groups}
        attentionGroup={byPriority ? 'requests' : undefined}
        actions={rowMenu}
        noMatch={stoppedFilterName ? t('list.noMatchStopped', { name: stoppedFilterName }) : unknownFilter ? t('list.noMatchUnknown') : undefined}
        empty={empty}
      />
    );
  }

  const allStopped = running.length === 0 && stopped.length > 0;

  const needing = bots.filter((b) => b.key !== selected && needsYou(b));
  const compact = conversation || (web && phone);
  const creationInEmpty = tableDrawn && bots.length === 0 && !checking && (!gaps || sum.suspended > 0);
  const offerReady = (!creationInEmpty || sum.suspended > 0) && readyOffered();
  const header: PageHeaderProps = {
    title: !conversation && web && search.view === 'all' ? t('menu.manage') : t('title'),
    subtitle: conversation ? undefined : t('subtitle'),
    context: allStopped && !conversation ? t('subtitle.noRunning') : undefined,
    primaryQuiet: !!firstRequest || !!parsedSel,
    meta: conversation && !phone && sum.needs > 0 ? (
      <Button variant="ghost" size="sm" onPress={() => go('/bots?view=all&needs=yes')}>
        {t('focus.moreNeed', { count: sum.needs })}
      </Button>
    ) : undefined,
    menu: web && computers.length > 0 ? (
      <ActionMenu label={t('bot.more')} items={[
        ...(compact && offerReady ? [{ id: 'ready', icon: 'bot' as const, label: ready('title'), onAction: () => go(botLinks.ready) }] : []),
        { id: 'agent', icon: 'agent', label: hintText('hint.label'), onAction: () => setHint(true) },
      ]} />
    ) : undefined,
    actions: (
      <>
        <AgentHint page="bots" facts={agentFacts} {...(web && computers.length > 0 ? { isOpen: hint, onOpenChange: setHint } : {})} />
        {(!compact || computers.length === 0) && offerReady && <ReadyButton />}
      </>
    ),
    primary: running.length === 0 || creationInEmpty ? undefined : {
      label: t('action.new'), icon: 'plus', onPress: () => setDrawer('new'),
    },
  };
  const notice = staleList ? <ComputerReads failures={[{
    id: 'inventory', inventory: true, context: t('list.last'), error: computersQ.error ?? botsQ.error,
    retry: refetch, busy: retrying,
  }]} /> : onlyStart && instead && instead !== 'wait' ? <AwayLine away={instead} /> : undefined;

  // In a browser All Bots has the head every page has, above its filters; the terminal keeps the layout's own.
  const lead = web && !conversation && !focused ? (
    <PageLead
      title={t('menu.manage')} sign="bot" why={header.context ?? header.subtitle} more={<>{header.actions}{header.menu}</>}
      action={header.primary && <Button variant="primary" icon="plus" onPress={() => setDrawer('new')}>{t('action.new')}</Button>}
      tabs={tableDrawn && bots.length > 0 && !parsedSel ? <TeamTabs view={view} sum={sum} /> : undefined}
    />
  ) : undefined;
  const above = conversation ? undefined : tableDrawn && bots.length > 0 ? (parsedSel ? undefined : summary) : notices;
  // Said on the list itself too: the menu that says it may be folded in, and the terminal has none.
  const cutNote = isCut && !parsedSel && !loading ? <NoticeBox><RowNote>{t('notice.cut')}</RowNote></NoticeBox> : undefined;

  // A phone has no menu beside the page: its first screen is the list itself.
  if (notes) return loading || failed ? null : notices;
  if (atStart) return (
    <>
      {phone ? <PhoneList rows={bots} computerName={(id) => computerOf(id)?.name ?? ''} notices={loading ? undefined : notices} reading={loading || checking} unsure={loading || botsQ.isError || computersQ.isError || gaps} /> : <Start notices={loading ? undefined : notices} noticesFirst={pausedOn.length > 0 || (resume.outcome !== 'idle' && resume.outcome !== 'done')} />}
      <Faq faq={{ items }} />
      <GoneCreates listed={computersQ.data} />
    </>
  );
  return (
    <BotWindows.Provider value={windows}>
      <ListDetailPage
        storageKey="bots"
        detailAt={web ? 'replace' : 'side'}
        onClose={web ? backToBots : undefined}
        faq={conversation ? undefined : { items }}
        header={lead || (conversation && !focused) ? undefined : header}
        banner={notice}
        toolbar={lead || cutNote ? <Stack>{lead}{above}{cutNote}</Stack> : above}
        list={list}
        focused={focused && !!parsedSel}
        onFollow={(key) => choose(key, { replace: true })}
        detail={parsedSel && !onlyStart ? (
          <BackToFeed href={feedLink && !focused ? backToFeed(search.from, search.feed) : undefined} botKey={selected as string}>
            <BotPane
              focused={focused}
              onFocused={setFocused}
              needing={needing}
              agentHint={web && !focused ? <AgentHint page="bots" facts={agentFacts} /> : undefined}
              onAll={web ? () => go(phone ? botLinks.phoneList : botLinks.all) : undefined}
              onAloneLine={setAloneLine} covered={covered} row={paneRow} botKey={selected as string} computers={computers} realms={realms} models={models} listLoaded={!loading && !failed && botsRead(computerOf(parsedSel.computerId))} instead={instead} cardDrafts={cardDrafts} unusedAnswers={unusedAnswers} />
          </BackToFeed>
        ) : null}
      />
      <NewBotDrawer
        open={drawer === 'new'}
        // The drawer has asked by then (its `guardParams`), or the Bot is made.
        onClose={() => setDrawer(undefined, { gone: true })}
        computers={computers}
        computersLoading={computersQ.isPending}
        realms={realms}
        bots={bots}
        models={models}
        offer={offerQ.data}
        renewOffer={offerQ.refetch}
        initialComputer={initial}
        currentComputer={shownComputer}
        onOpenBot={(key, giveLink) => go(giveLink ? `${botLinks.tab(key, 'link')}&drawer=link` : botLinks.item(key))}
      />
      {/* An open Bot has them too: they draw nothing here, the "?" of its head opens them. */}
      {conversation && !focused && <Faq faq={{ items: pageFaq(t, { apps: botLinks.tab(selected as string, 'apps'), helpers: botLinks.settings(selected as string, 'workers') }).items }} />}
      {/* A create held for a computer the list does not show: freed once that computer is proved gone. */}
      <GoneCreates listed={computersQ.data} />
    </BotWindows.Provider>
  );
}

/** The sign-in of the shown computer's agent (the schedules way). Its Bots read was refused because the agent is signed out: the
 *  sign-in brings them back. `listed`: its Bots are listed all the same, so the note says what they cannot do meanwhile. The
 *  note goes once the agent is signed in, so a toast says that it is. An older agent's refusal does not say whether it is signed
 *  out: the box says so. */
function AgentOutNote({ computer: c, reread, listed = false }: { computer: Computer; reread: (computerId: string) => Promise<boolean>; listed?: boolean }) {
  const t = useStrings(strings);
  const unsure = !listed && agentLogin(c.readError) === 'unsure';
  const comp = useMemo<SignInComp>(() => ({ id: c.id, name: c.name, agent: { writer: false, writerWhy: 'login', signIn: listed ? 'renew' : 'offer', unsure } }), [c.id, c.name, listed, unsure]);
  const said = useSignedInSaid(c.name, () => reread(c.id));
  const state = useAgentSignIn(comp, null, said);
  return <AgentSignIn comp={comp} state={state} place="own" {...(listed ? { need: t('notice.agentOut', { computer: c.name }) } : {})} />;
}

/** One notice of the strip in its own box (a rule under it; the first page draws it as a plain line, home/now/now.module.css). */
function NoticeBox({ children }: { children: ReactNode }) {
  return <div className={p.noticeBox} data-notice="">{children}</div>;
}

/** The Paused group's lines where the table draws no groups (no Bot matches, one computer, no Bot listed): one kit row per
 *  computer with Bots paused after a sign-in change, its count and the reason, and its Resume (that computer's Bots). */
function PausedList({ computers, words, onResume, resuming }: { computers: readonly Computer[]; words: (c: Computer) => string; onResume: (computerId: string) => void; resuming: boolean }) {
  const t = useStrings(strings);
  return (
    <NoticeBox>
      <ItemList
        label={t('status.paused')}
        items={computers.map((c) => ({
          id: c.id,
          title: flagged(c.flag, c.name),
          leading: 'pause' as const,
          status: { tone: STATUS_TONE.paused, label: t('status.paused') },
          meta: [words(c), t('paused.why')] as const,
          actions: { inline: [{ id: 'resume', label: t('notice.resume'), name: t('paused.resumeOn', { name: c.name }), onPress: () => onResume(c.id), busy: resuming }] as const },
        }))}
      />
    </NoticeBox>
  );
}

/** What the list's Resume last did, for the notices: its outcome, the computer it was pressed on, and what frees one that may have gone through. */
export interface ResumeShown {
  outcome: RunOutcome;
  computerId: string | null;
  /** The sends this mount holds as "may have gone through", read now (undefined: fixture mode, where the hook's own note is
   *  what Stop tracking clears). */
  held: () => ReadonlyArray<HeldSend> | undefined;
  /** Reads the Bots again; sends nothing. */
  onCheck: () => void;
  /** The warned Dismiss of exactly the sends its warning showed. */
  onDismiss: (rows: ReadonlyArray<HeldSend>) => void;
  /** Closes a refusal's note. */
  onClose: () => void;
}

/** One computer's held start: "may have gone through" with Check again, and the warned Stop tracking for a start this
 *  mount sent. The warning belongs to the hold it was opened for (the kit's one rule, useStopQuestion): another hold of
 *  the computer in its place, or none, closes it, and its confirm frees that hold only. */
function StartHeldNotice({ h, name, onCheck, onDismiss }: { h: StartHold; name: string | null; onCheck: () => void; onDismiss: (shown: { computerId: string; hold: string }) => void }) {
  const t = useStrings(strings);
  const token = h.hold;
  const stop = useStopQuestion(token, h.ours && token !== null);
  const warning = useConfirmationAddress('bots-start', stop.open, stop.close);
  return (
    <NoticeBox>
      <OutcomeBanner kind="pending" title={name ? t(h.op === 'start' ? 'start.heldTitle' : 'start.heldTitleOther', { name }) : undefined} onCheck={h.ours ? onCheck : undefined} onDismiss={h.ours && token !== null ? () => {
        stop.ask(() => onDismiss({ computerId: h.computerId, hold: token }));
        warning.open();
      } : undefined} dismissWarned />
      {!h.ours && (
        <span className={p.note}>
          {t('start.elsewhere')} <HeldFromLink page={h.from?.page || 'computers'}>{t('start.elsewhereLink')}</HeldFromLink>
        </span>
      )}
      <ConfirmDialog
        sign="computer"
        overlayId="bots-view-start-dismiss"
        isOpen={warning.visible}
        onOpenChange={(o) => !o && stop.close()}
        title={name ? t('start.dismissTitleNamed', { name }) : t('start.dismissTitle')}
        body={t('start.dismissBody')}
        confirmLabel={t('start.dismissGo')}
        onConfirm={() => { warning.finish(); stop.confirm(); }}
      />
    </NoticeBox>
  );
}

/** The list's notices, one stack: a held start, the sign-in, then each computer's notes. In the table's `toolbarNote`, or above an empty state. */
export function ComputerNotesStrip({ computers, unread = computers.filter((c) => c.listState !== 'ok' || c.state !== 'running'), retryFor, actionFor, paused = [], pausedWords, allComputers, holds, onRetry, retrying = false, rereadBots, onResume, resuming, resumed, starting, onCheckStart, onDismissStart, sayMore = () => true, agentOut }: {
  /** The shown computer when its running agent lost its sign-in while its Bots are still listed, and the read that says it is back. */
  agentOut?: { computer: Computer; reread: () => Promise<boolean> };
  unread?: readonly Computer[];
  retryFor?: (id: string) => (() => unknown) | undefined;
  actionFor?: (c: Computer) => ComputerReadFailure['action'];
  computers: readonly Computer[]; paused?: readonly Computer[]; pausedWords?: (c: Computer) => string; allComputers: readonly Computer[]; holds: readonly StartHold[]; onRetry: () => void; retrying?: boolean; sayMore?: (c: Computer) => boolean; rereadBots?: (computerId: string) => Promise<boolean>; onResume: (computerId: string) => void; resuming: boolean; resumed?: ResumeShown; starting: boolean; onCheckStart: () => void; onDismissStart: (shown: { computerId: string; hold: string }) => void }) {
  const t = useStrings(strings);
  const { target } = useCore();
  // A Resume that may have gone through shows here with Check again (a read) and the warned Dismiss; a refused one says so.
  const resumeKind = resumed && (resumed.outcome === 'pending' || resumed.outcome === 'failed' || resumed.outcome === 'not_sent' || resumed.outcome === 'stale') ? resumed.outcome : null;
  const resumeRows = resumed && resumeKind === 'pending' ? resumed.held() : [];
  const resumeHeld = resumeRows ?? [];
  // Stop tracking frees only what this mount holds (fixture mode: its own note). A hold another mount or tab sent shows
  // with Check again only: its own page frees it.
  const resumeFreeable = resumeRows === undefined || resumeRows.length > 0;
  const heldOn = resumeHeld.length === 1 ? (resumeHeld[0]?.identity as { computerId?: unknown } | undefined)?.computerId : undefined;
  // Pending names only the computer of the one send this mount holds (fixture mode: the press's): a hold another mount or
  // tab sent may be another computer's.
  const resumeAt = resumeKind === 'pending' && resumeRows !== undefined ? (typeof heldOn === 'string' ? heldOn : null) : (resumed?.computerId ?? null);
  // The warning belongs to the sends shown when it armed (the kit's one rule, useStopQuestion): its confirm frees those,
  // never one held after, and other sends in their place, or a settled Resume, close it.
  const resumeStop = useStopQuestion(resumeRows === undefined ? undefined : resumeHeld.map((r) => r.hold).join(' '), !!resumed && resumeKind === 'pending' && resumeFreeable);
  const warning = useConfirmationAddress('bots-resume', resumeStop.open, resumeStop.close);
  // Sign-in acts only on the selected computer, independent of the list's grouping.
  const signedOut = rereadBots ? allComputers.find((c) => c.agentOut === true && c.id === target?.container?.id) : undefined;
  // A computer's "more Bots" note counts only where the page says it now (sayMore).
  const rows = computers.filter((c) => c.hasMore && sayMore(c));
  // The selected signed-out computer has the sign-in box above: no second row for it (its Try again cannot help).
  const failures = unread.filter((c) => c.id !== signedOut?.id).map((c): ComputerReadFailure => ({
    id: c.id, name: c.name, error: c.readError, at: c.readAt,
    reason: c.state !== 'running' ? c.state : c.agentOut ? (agentLogin(c.readError) === 'unsure' ? 'signInUnsure' : 'signedOut') : c.listState === 'other_realm' ? 'chooseRealm' : undefined,
    retry: c.state === 'running' && c.listState === 'failed' ? retryFor?.(c.id) ?? onRetry : undefined,
    action: actionFor?.(c), busy: retrying,
  }));
  if (failures.length === 0 && rows.length === 0 && paused.length === 0 && !starting && holds.length === 0 && !signedOut && !agentOut && resumeKind === null) return null;
  const nameOf = (id: string): string | null => allComputers.find((c) => c.id === id)?.name ?? null;
  const resumeName = resumeAt ? nameOf(resumeAt) : null;
  return (
    <>
      {holds.map((h) => <StartHeldNotice key={h.computerId} h={h} name={nameOf(h.computerId)} onCheck={onCheckStart} onDismiss={onDismissStart} />)}
      {resumed && resumeKind === 'pending' && (
        <NoticeBox>
          <OutcomeBanner kind="pending" /* noDetails: an unknown outcome has no rejection to show */ title={resumeName ? t('notice.resumeHeld', { name: resumeName }) : t('notice.resumeHeldAny')} onCheck={resumed.onCheck} /* Stop tracking only when this mount holds sends it can free: another sender's hold is freed by its own page */ {...(resumeFreeable ? { onDismiss: () => { const rows = resumed.held() ?? []; resumeStop.ask(() => resumed.onDismiss(rows)); warning.open(); }, dismissWarned: true } : {})} />
        </NoticeBox>
      )}
      {resumed && resumeKind !== null && resumeKind !== 'pending' && (
        <NoticeBox>
          <OutcomeBanner kind={resumeKind} /* noDetails: the hook keeps the refusal's kind, not the rejection */ attempt={resumeKind} onDismiss={resumed.onClose} />
        </NoticeBox>
      )}
      <ConfirmDialog
        sign="bot"
        overlayId="bots-view-resume-dismiss"
        isOpen={warning.visible}
        onOpenChange={(o) => !o && resumeStop.close()}
        title={resumeName ? t('start.dismissTitleNamed', { name: resumeName }) : t('start.dismissTitle')}
        body={t('start.dismissBody')}
        confirmLabel={t('start.dismissGo')}
        onConfirm={() => { warning.finish(); resumeStop.confirm(); }}
      />
      {signedOut && rereadBots ? <NoticeBox><AgentOutNote key={signedOut.id} computer={signedOut} reread={rereadBots} /></NoticeBox>
        : agentOut ? <NoticeBox><AgentOutNote key={agentOut.computer.id} computer={agentOut.computer} reread={agentOut.reread} listed /></NoticeBox> : null}
      {failures.length > 0 && <div className={p.readActions}><ComputerReads failures={failures} /></div>}
      {paused.length > 0 && <PausedList computers={paused} words={pausedWords ?? ((c) => t('list.count', { count: c.suspended }))} onResume={onResume} resuming={resuming} />}
      {rows.map((c) => (
        <GroupNotes key={c.id} name={c.name} named notes={[{ id: 'more', text: t('notice.more') }]} />
      ))}
    </>
  );
}

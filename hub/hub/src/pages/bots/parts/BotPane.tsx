import { edgeSays, errorInfo, plan, serverDisplay } from '@core';
// One Bot's page: a header with its facts as links and tabs (Messages, Tasks, Files, Feed, Chat apps, Link and keys). What waits for the
// person is a card among the messages, counted on that tab; the other tabs name it in one line, with the way there. Settings and the other forms are drawers
// that live in the URL (?settings=, ?drawer=), so Back closes them. Every fact is a link to where
// it lives.
import { BotMark } from './BotMark';
import { HeadCompact } from '@kit/layouts/headCompact';
import { botCopies } from '../menu/copies';
import { RealmHover, ServerHover, useCopyEntry } from '@kit';
import { NamedMenu } from '@kit/overlays/NameMenu';
import { usePagesOf } from '@kit/pick';
import {
  BackButton,
  Button,
  CardScope,
  ComputerLink,
  ConfirmDialog,
  CountryFlag,
  DetailHeader,
  EmptyState,
  ErrorState,
  formatDateTime,
  formatNumber,
  Band,
  FocusLine,
  SignText,
  Icon,
  IconButton,
  Link,
  NeedsBar,
  OutcomeBanner,
  PageLinkTo,
  RowNote,
  Popover,
  Skeleton,
  SpeedBars,
  StatusPill,
  Tabs,
  Tag,
  TextButton,
  lazyPanel,
  showToast,
  useContainerNarrow,
  useGateArm,
  useIsPhone,
  useSearchParam,
  useWindow,
  useSelection,
  useStringParts,
  useStrings,
  type GateEntry,
  type MenuEntry,
  useDrawerParam,
  useChromeHidden,
  useFocusMode,
  useGo,
  useLevelName,
  usePageShortcuts,
  usePathname,
  useSearch,
  useWipeOn,
} from '@kit';
import { memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentProps, type ReactElement, type ReactNode } from 'react';
import {
  useBotAction,
  useHeldLinkDeletes,
  DELETE_BOT_CODES,
  useBotFolder,
  useBotLink,
  useBotMine,
  useBotView,
  useFileCap,
  useLeadFiles,
  useChannelChange,
  useChannelsPause,
  useChannels,
  useClaudeSet,
  useCreateLink,
  useDecideGate,
  useDelegates,
  useFinishedDelegates,
  useKeyAccessCap,
  useKeyChange,
  useBotEffortCap,
  useKeyFilesCap,
  useLinkOffer,
  useLoadOlder,
  useLog,
  useReportSeen,
  useMintKey,
  usePanic,
  useKeyRevokeAll,
  usePatchLink,
  useRepoint,
  useRotateKey,
  useSaveGuardrails,
  useSaveSettings,
  useStopDelegate,
  useStopTurn,
  useFrozenTurn,
  useFrozenUid,
  useBotModelLabel,
  useBotModelSpec,
  computerTarget,
  heldAttempt,
  restartTarget,
  isFreeSwitch,
  taskHome,
  useGateWhole,
  type BotRow,
  type Channel,
  type Computer,
  type ModelRow,
  type RealmInfo,
  type LogRow,
} from '../data';
import { appMarks } from '../tabApps';
import { besideOf, feedOfSide, feedTabOf } from '../fromFeed';
import { botLinks } from '../links';
import { computerHandle, hostEnv } from '@core';
import { links as computerLinks } from '../../computers/links';
import { AgentTooOld } from './AgentTooOld';
import { holdsForToday } from '../spend';
import { AwayNote } from './BotStop';
import { SpendNote } from './SpendNote';
import { useSideHost } from '../../ai/beside/sideHost';
import { useDoors } from '../../ai/crew/Shelf';
import { Late } from '@kit/agent/Late';
import { Figure } from '@kit/chat/Figure';
import { OUTLINE_SHOW, useOutlineHides } from '@kit/chat/Outline';
import { StateNote } from '@kit/chat/StateNote';
import { CHAT_GROUND, GateDraftKey, GateDrafts, keepDrafts, useBotSource, useEarlyHead, usePageShown, usePageLink, useStopQuestion, type BotHome, type GateDraftStore } from '@kit';
import { chatLink } from '../../ai/links';
import { useTellFeed } from '../../ai/menu/shown';
import { activityBotName, DEFAULT_MODEL, claudeSessionOf, decisionWasOurs, dialogOwnOutcome, gateStateOf, heldAfter, leadAgentWaiting, leadDiffersFromNow, leadModelNow, leadModelWaiting, leadNow, leadPatch, leadWaiting, withOlder, parseBotKey, primaryOf, rowPlace, settingsSectionOf, statusOf, tabOf, type BotTab } from '../logic';
import { useFilesSession } from '../add/useFiles';
import { useDropDraft } from '../sayDrafts';
import strings from '../strings.en.json';
import { jobShown } from '../ready/said';
import { MessageFacts, shownWords } from './MessageCards';
import { StatePill } from './StatePill';
import { ActivityTab, bringTopIntoView, type RowPlaceView } from './ActivityTab';
import { usePlanWaits, type UseFree } from './PlanCard';
import { LISTED_COMPUTERS, type Away, type Instead } from './computerAway';
import awayWords from './ComputerAway.strings.en.json';
import { HeldDangerConfirm, useBotLogs, useComputerGoes } from './Bits';
import { useFoldedList } from './foldList';
import { FACTS_IN_CELL } from './RowFacts';
import { waitingOf } from '../chatFlow';
import { withFeedAsks } from '../chatStatus';
import { Decision, focusGate, GateCard, KeptAnswer } from './GateCard';
import { notesInDock } from './paneLayout';
import { detailsPanel, detailsToggle, focusLost, foldedInto, hiddenByPage, holdsFocus, keyboardHeld, onDocumentFocus, openerNow, overlayOpen, tabNow, takesKeyboard } from './paneFocus';
import { TaskAskCard } from './TaskAskCard';
import { useBoardAdd } from '../../board/useBoardAdd';
import { askGate, besideWait, leaveOut, notLeft, shownWait, stillWaits, taskWaitKey, waitItems, waitWhat, type LeftOut } from '../waits';
import { gateShowOf, gateViewOf } from '../model-adapters';
import { blindModel, ordinaryNow, ordinaryRestart, specLabel } from '../models.logic';
import { newestSaid, useDecided, useGateSent, useUnusedAnswers, type UnusedAnswers } from './gate-sent';
import { MessageTaskHost, PendingMessages, openTaskOf } from './MessageTask';
import { MadeContext, newestReports, useBotFiles, type MadeHere } from '../made.data';
import fileStrings from './Files.strings.en.json';
import { BotExport, useBotExport } from './BotExport';
import { FeedTab, focusFeed, useFeedBeside, useFeedSide, useFeedTab } from './InFeed';
import feedStrings from './InFeed.strings.en.json';
import { keysCueFor, LinkTab, type FreshKey, type KeysCue } from './LinkTab';
import { AutoApprove, AutoApproveNote, autoStateOf, settingsLeaveOpen } from './AutoApprove';
import { BotAllow, BotAllowConfirm, useAllowSwitch } from './BotAllow';
import { useSettingsLastSaves } from './settingsLastSave';
import { BotThink, hasThink, LevelNote, levelWaits, onPlan } from './HelperThink';
import { Say, type Leaving, type SentNow } from './Say';
import { useSampleTail } from '../ready/sampleSeam';
import { useAloneLogin, WorkAlone } from './WorkAlone';
import { useWorkView } from '../map/workView';
import { OwnAsk } from '../map/OwnAsk';
import { WorkTab, type StoppedTask } from './WorkTab';
import { lineOf, stopPlace, turnStartOf } from '../activityState';
import { markStop, useStoppedTurn } from '../stopMarks';
import { replyCut, RUN_TAKEN, useConn, useOnline, useReconciled, useRunStart, useSteadyLine } from './useBotActivity';
import { plainPress } from './taskWords';
import { backgroundWordsOf } from '../task.logic';
import { botRunsOn, taskFactsOf } from '../taskAbout.logic';
import s from './pane.module.css';
import { BotSide } from './place/BotSide';
import { UpdateRow, useUpdate } from './place/UpdateSide';
import { Reach } from './place/Reach';
import { providerOf } from '@kit/chat/bot';
import { ChatPlaceContext } from '../../ai/parts/Pane.pure';
import { BotHead, BotLead } from '../one/BotHead';
import { About, type AboutRow } from './place/About';
import { Machine } from './place/Machine';
import look from '../../ai/chatlook/chatlook.module.css';
import { Places, type Place } from './place/Places';
import desk from './place/desk.module.css';

// Bot-to-Bot permissions (the section, its reads and the SDK helper) only show on Link and keys: their own chunk, loaded
// there. The tab asks whether a link carries a pair through peers.store.ts, which does not load them.
const BotPeers = lazyPanel(() => import('./Peers'), 'BotPeers');
// The pane's drawers (Settings, the link and key drawers, the archive) are their own chunks too: still rendered with the
// pane, as before, so their state, focus return and deep links (?settings=, ?drawer=) behave the same; only their code
// arrives after the pane's first frame. Code that does not arrive leaves the pane as it is (kit lazyPanel).
const SettingsDrawer = lazyPanel(() => import('./SettingsDrawer'), 'SettingsDrawer', { closed: (p) => p.section === undefined });
const GiveLinkDrawer = lazyPanel(() => import('./LinkDrawers'), 'GiveLinkDrawer');
const KeyDrawer = lazyPanel(() => import('./LinkDrawers'), 'KeyDrawer');
const LimitsDrawer = lazyPanel(() => import('./LinkDrawers'), 'LimitsDrawer');
const RepointDrawer = lazyPanel(() => import('./LinkDrawers'), 'RepointDrawer');
const ArchiveDrawer = lazyPanel(() => import('./ArchiveDrawer'), 'ArchiveDrawer');
// Chat apps (the tab, its add flow, people, chats and settings drawers) loads when its tab is opened.
const ChatAppsTab = lazyPanel(() => import('./ChatAppsTab'), 'ChatAppsTab');
// Files, with its drawing, too.
const FilesTab = lazyPanel(() => import('./FilesTab'), 'FilesTab');
/** Under a plain name the page-anatomy walk reads as a provider (as TaskView's). */
const MadeProvider = MadeContext.Provider;

/** A question (Stop, Restart, Delete) or a side panel of this Bot's page. Closed and staying closed it shows nothing, so it is not drawn
 *  again with the page, which draws at every row and every read of the Bot; it opens, and closes, with what the page knows then. `of`:
 *  the Bot. */
const Closable = memo(function Closable({ children }: { open: boolean; of: string; children: ReactNode }) {
  return <>{children}</>;
}, (a, b) => !a.open && !b.open && a.of === b.of);

interface Props {
  row: BotRow | undefined;
  botKey: string;
  computers: readonly Computer[];
  realms: readonly RealmInfo[];
  models: readonly ModelRow[];
  /** The list of the Bot's computer was read: a Bot with no row is then really gone. */
  listLoaded: boolean;
  /** What the page shows while the Bot's computer cannot be reached through the list of computers: the list or its address could not be
   *  read, or it is not in the list. The Bot is not read then. The list says some of it too, but where the Bot's page is the only
   *  pane (a phone, a narrow terminal) nobody sees the list. */
  instead?: Instead;
  /** What a person has written on each Bot's waiting card and not sent, by Bot; the page holds it. */
  cardDrafts: Map<string, GateDraftStore>;
  /** The answers that were not used and are not closed yet, by Bot; the page holds them. */
  unusedAnswers: UnusedAnswers;
  /** The line about the missing sign-in is on this page, for that computer; null: it is not (parts/WorkAlone.tsx). */
  onAloneLine?: (computerId: string | null) => void;
  /** Focus mode: the conversation alone, held by the page (the list and the page's header step aside with it). */
  focused?: boolean;
  /** It holds for the Bot shown; `to`: the slim line leads to that Bot, and it goes along. */
  onFocused?: (on: boolean, to?: string) => void;
  /** The other Bots that need the person: said in Focus mode, where the list is out of sight. */
  needing?: readonly Pick<BotRow, 'key' | 'name'>[];
  /** To the overview of all Bots, from this one's face on a phone, where the menu is a press further away (web). */
  onAll?: () => void;
  /** "Ask your agent" for this page. */
  agentHint?: ReactNode;
  /** The Bot opened by itself: called at the first press or key in it. */
  onTouched?: () => void;
  /** A drawer or a question stands over the page: what is under it is not being read. */
  covered?: boolean;
}

type Confirm = 'stop' | 'reset' | 'forget' | 'purge' | 'delete';
const CONFIRMS: readonly string[] = ['stop', 'reset', 'forget', 'purge', 'delete'];

/** Below this width the header is a phone's (the kit's own fold line for actions). */
const PHONE_BELOW = 600;
/** The menu without what the head already shows (the computer is a link there), and no line left over at an end or twice. */
const tidy = (menu: readonly MenuEntry[], out: readonly string[]): MenuEntry[] => menu
  .filter((x) => x === '-' || !('id' in x) || !out.includes(x.id))
  .filter((x, i, all) => x !== '-' || (i > 0 && i < all.length - 1 && all[i - 1] !== '-'));
/** From this width the page has room for the Feed beside the conversation, once the list is folded: its 400 px leave the thread a
 *  phone's width at least. */
const FEED_BESIDE_FROM = 860;

/** Where a Bot's own session lives (its computer, as the shown record and handle, and the Bot's realm); null until known. */
function botHome(key: string, computer: Computer | undefined): BotHome | null {
  const k = parseBotKey(key);
  if (!k || !computer || computer.id !== k.computerId) return null;
  const t = computerTarget(k.computerId);
  if (t.project.id === '') return null;
  const server = t.container.server_name;
  return { computer: computerHandle(computer), realm: k.realm, at: { project: t.project.id, id: computer.id, name: computer.name, ...(server ? { server } : {}) } };
}

/** A read answered "no": no access (or a sign-in not taken), or no such Bot there (401, 403, 404, 410). */
function refusedForGood(e: unknown): boolean {
  const { kind, status } = (e ?? {}) as { kind?: unknown; status?: unknown };
  return kind === 'forbidden' || kind === 'not_found' || status === 403 || status === 404 || status === 410;
}

/** How soon a request its task's conversation no longer names is asked for again when the list still names it. */
const ASK_GONE_MS = 5000;
/** The store of a card's unsent words and its request, under plain names the page-anatomy walk reads as providers. */
const DraftStore = GateDrafts.Provider;
const DraftKey = GateDraftKey.Provider;

/** What this page takes from the Bot's row in the list. */
type PaneRow = Pick<BotRow, 'computerId' | 'realm'> & Partial<Pick<BotRow, 'chatApps' | 'chatsWaiting' | 'lastActivityAt'>>;

/** What its list says of a Bot that it named before and names no more. `rests`: its computer's sign-in changed, so the list only counts
 *  it, and counts more resting Bots than when it last named this one. `gone`: the whole list was read again and that count is no
 *  higher, so the Bot was deleted, also while others rest there. `stopped`: its computer does not run. `unread`: the list is not read again yet.
 *  null: listed, or never named here. */
function useLeftOut(listed: BotRow | undefined, botKey: string, computers: readonly Computer[]): 'rests' | 'gone' | 'stopped' | 'unread' | null {
  const at = computers.find((c) => c.id === parseBotKey(botKey)?.computerId);
  const seen = useRef<{ key: string; resting: number } | null>(null);
  if (listed && at) seen.current = { key: botKey, resting: at.suspended };
  if (listed || !at) return null;
  if (at.state === 'stopped') return 'stopped';
  if (seen.current?.key !== botKey) return null;
  if (at.suspended > seen.current.resting) return 'rests';
  return at.state === 'running' && at.listState === 'ok' && !at.reading && !at.hasMore ? 'gone' : 'unread';
}

/** The Bot's row; without one, while its computer's list was not read (it just started, or the read fails) or the Bot only rests, what
 *  the Bot's key and its own chat apps say: the page then needs only the Bot's own answer, and never says for want of a row that the
 *  Bot is gone. */
function usePaneRow(listed: BotRow | undefined, botKey: string, computers: readonly Computer[], listLoaded: boolean, apps: readonly Channel[] | undefined): PaneRow | undefined {
  const at = parseBotKey(botKey);
  const computerId = !listLoaded && computers.some((c) => c.id === at?.computerId) ? at?.computerId : undefined;
  const realm = at?.realm;
  const own = useMemo<PaneRow | undefined>(() => (computerId !== undefined && realm !== undefined ? { computerId, realm, ...(apps ? { chatApps: [...new Set(apps.map((c) => c.kind))] } : {}) } : undefined), [computerId, realm, apps]);
  return listed ?? own;
}

/** The page of a Bot that is not there. `away`: its computer is not in this page's list; that is said then, not that the Bot is gone. */
function NoBot({ away, onBack }: { away: Away | undefined; onBack: () => void }) {
  const t = useStrings(strings);
  const w = useStrings(awayWords);
  const retry = away?.is === 'unsure' ? away.onRetry : undefined;
  const open = away?.is === 'later' ? away.onOpen : undefined;
  return (
    <div className={s.centeredState}>
      <CardScope>
        <EmptyState
          icon={away ? 'not-found' : 'warn'}
          title={away?.is === 'gone' ? w('gone') : away?.is === 'unsure' ? w('unsure') : away?.is === 'later' ? w('later') : t('bot.gone')}
          body={away?.is === 'gone' ? (away.everyRealm ? w('goneEverywhereBody') : w('goneBody')) : away?.is === 'unsure' ? w('unsureBody') : away?.is === 'later' ? w('laterBody', { name: away.name, max: formatNumber(LISTED_COMPUTERS) }) : t('bot.goneBody')}
          action={retry ? <Button onPress={retry}>{t('action.tryAgain')}</Button>
            : open ? <Button onPress={open}>{t('row.openComputer')}</Button>
              : <BackButton onPress={onBack}>{t('bot.backToList')}</BackButton>}
          secondary={retry || open ? <BackButton variant="ghost" onPress={onBack}>{t('bot.backToList')}</BackButton> : undefined}
        />
      </CardScope>
    </div>
  );
}

/** A Bot that is read sooner than this shows no waiting shapes first. Short: once a long conversation has come, the browser draws all
 *  of it before it can show anything else, and the pane stood empty until then. */
const SHAPES_AFTER_MS = 100;

export function BotPane({ row: listed, botKey, computers, realms, models, listLoaded: listRead, instead, cardDrafts, unusedAnswers, onAloneLine, focused = false, onFocused, needing = [], onAll, agentHint, onTouched, covered = false }: Props) {
  const pagesOf = usePagesOf();
  const leftOut = useLeftOut(listed, botKey, computers);
  const resting = leftOut === 'rests';
  // A Bot that was listed before is judged by that; one opened by its link, by whether its computer's list was read.
  // `gone` is told by counts, which can be wrong (one Bot wakes while this one begins to rest): it waits while a form is open over the
  // page (Settings, a message to a task, a link or key drawer), whose unsaved text would go with it.
  const [settings, setSettings] = useSearchParam('settings');
  const [drawer, setDrawer] = useSearchParam('drawer');
  const [msgParam, openMsg, closeMsg] = useDrawerParam('msg');
  const formOpen = settings !== undefined || drawer !== undefined || msgParam !== undefined;
  const listLoaded = leftOut === null ? listRead : leftOut === 'gone' && !formOpen;
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const [, select] = useSelection();
  // Settings opens through the kit's drawer opener and closes through its closer, so closing it steps back over the history entry
  // its opening pushed (Back afterwards never reopens it, and a task view under it keeps its own entry); a section changed inside it
  // takes that entry's place.
  const [, openSettings, closeSettings] = useDrawerParam('settings');
  const [tabParam, setTabParam] = useSearchParam('tab');
  // `tab=settings` in an address means the settings: the menu marks them, so they open.
  const settingsByTab = tabParam === 'settings';
  useEffect(() => {
    if (!settingsByTab) return;
    setTabParam(undefined, { replace: true });
    setSettings('model', { replace: true });
  }, [settingsByTab, setTabParam, setSettings]);
  // The tab "Feed" always stands where this Hub has a Feed page (InFeed.tsx FeedTab); `feed` is the one it shows.
  const feedTab = useFeedTab(botKey);
  useTellFeed(botKey, !!feedTab);
  const [feedParam, setFeedParam] = useSearchParam('feed');
  const onTabFeed = useCallback((feed: string) => setFeedParam(feed === '' ? undefined : feed, { replace: true, keepScroll: true }), [setFeedParam]);
  const asked = tabOf(tabParam);
  const tab: BotTab = asked === 'feed' && !feedTab ? 'activity' : asked;
  const tf = useStrings(fileStrings);
  const tFeed = useStrings(feedStrings);
  // The Activity tab's Details panel: toggled from the header, kept in the address so a reload or a shared link
  // keeps it; closed by default, as on the AI page. The toggle shows on the Activity tab only (the panel is that tab's).
  const [hostingOpen, setHostingOpen] = useWindow('bot-hosting');
  const [detailsParam, setDetailsParam] = useSearchParam('details');
  const detailsOpen = detailsParam === '1';
  const sheet = useContainerNarrow(1080);
  const sideNarrow = sheet;
  const outlineHidden = useOutlineHides();
  const [list, setList] = useSearchParam('list');
  const detailsGo = useRef<'panel' | 'toggle' | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);
  // The web's own header (the terminal keeps its one button), and its phone form: icons beside the ⋯ (kit DetailHeader tools).
  const web = FACTS_IN_CELL;
  // In the AI panel beside another page, whose own bar stays.
  const inPanel = useContext(ChatPlaceContext) !== null;
  const phone = useContainerNarrow(PHONE_BELOW) && web;
  // The Bot's Feed beside the conversation, in the place of Details: a choice this browser remembers, where there is room for both.
  const feedNarrow = useContainerNarrow(FEED_BESIDE_FROM);
  const feedBeside = useFeedBeside(botKey);
  const canSide = web && !feedNarrow && feedBeside === true;
  const [sideKept, keepSide] = useFeedSide();
  const feedGo = useRef<'panel' | 'toggle' | null>(null);
  /** The Feed the side has to show before it gets the keyboard; null: whichever it shows. */
  const feedMeant = useRef<string | null>(null);
  /** The Bot whose Feed was opened from its own conversation (openFeed): it stands beside this one only, and nothing is remembered. */
  const [sideHere, setSideHere] = useState<string | null>(null);
  /** The side goes. What the browser remembers changes only where it was remembered. */
  const dropSide = useCallback(() => { setSideHere(null); if (sideKept) keepSide(false); }, [sideKept, keepSide]);
  const setSide = useCallback((on: boolean) => {
    feedGo.current = on ? 'panel' : 'toggle';
    feedMeant.current = null;
    if (on) keepSide(true); else dropSide();
  }, [keepSide, dropSide]);
  const revealDetails = useRef<((el: HTMLElement | null) => void) | null>(null);
  // How often the panel was closed on this Bot (by the header's button or the panel's own Close): after a close the header's
  // Details button asks for the keyboard back (paneFocus takesKeyboard: the terminal, where nothing else would take it). Its
  // ask never turns off again (turning it off while it holds the keyboard drops it); each close draws the button anew, so
  // the ask is made once per close.
  const [closes, setCloses] = useState<{ bot: string; n: number }>({ bot: '', n: 0 });
  const closedHere = closes.bot === botKey ? closes.n : 0;
  const setDetails = useCallback((open: boolean, why: 'panel' | 'toggle' | null) => {
    detailsGo.current = why;
    if (!open) setCloses((c) => ({ bot: botKey, n: (c.bot === botKey ? c.n : 0) + 1 }));
    // keepScroll: the router's scroll reset would move the reader off their place in the thread.
    setDetailsParam(open ? '1' : undefined, { replace: true, keepScroll: true });
  }, [setDetailsParam, botKey]);
  const viewQ = useBotView(botKey);
  const bv = viewQ.bot;
  const fileCap = useFileCap(botKey, bv !== undefined);
  // Whether the Bot's current conversation takes files (read only while the composer would offer them).
  useFilesSession(botKey, bv?.uid ?? '', bv?.sessionId);
  const takesFiles = fileCap === true && bv?.files?.accept_owner === true;
  const leadFiles = useLeadFiles(botKey, bv?.sessionId, bv?.uid ?? '', takesFiles);
  // Also for the Files beside the talk, once that is open, and for the files the Bot sent (a copy of one goes there).
  const botFolder = useBotFolder(botKey, bv?.sessionId, bv?.uid ?? '', fileCap === true || detailsOpen);
  const linkQ = useBotLink(botKey);
  const offerQ = useLinkOffer();
  // The Bot's tasks are read once its identity is known, and keyed by it: a Bot made again under the same address never shows
  // the tasks (open or finished) cached for the Bot before it.
  const taskUid = bv?.uid;
  const delegatesQ = useDelegates(bv ? botKey : undefined, taskUid);
  // Tasks are asked for again through one door: a read already out is never cancelled (a busy thread's rows, a reply's end,
  // Refresh would otherwise cancel each read before it answers, and the wait it would show never shows); one more read
  // follows it instead (taskAgain, below).
  const taskAgain = useRef(false);
  const askTasks = useRef(() => {});
  // The Bot whose tasks are read: its address and identity, '' while its view is not read (no task read then, nor one owed).
  const taskBot = bv ? `${botKey}|${taskUid ?? ''}` : '';
  useLayoutEffect(() => {
    askTasks.current = () => {
      if (taskBot === '') return;
      if (delegatesQ.isFetching) taskAgain.current = true;
      else void delegatesQ.refetch({ cancelRefetch: false });
    };
  });
  const [finishedParam] = useSearchParam('finished');
  // Before its tasks are read the Bot says itself how many are open, so the page takes its final form at once.
  const tasksRead = delegatesQ.data !== undefined;
  const taskCount = tasksRead ? delegatesQ.delegates.filter((d) => d.state !== 'closed').length : bv?.tasksOpen;
  const [taskSearch] = useSearchParam('wq');
  const [wselParam, openTaskOver] = useDrawerParam('wsel');
  const work = useWorkView({ on: web && tab === 'work', narrow: phone, bot: botKey, finished: finishedParam === '1', searched: !!taskSearch, open: wselParam !== undefined, tasks: taskCount, read: tasksRead });
  const mapOn = work.view === 'map';
  // A task open over the Messages tab (taskOverHref) is looked for as on the Tasks tab, finished ones too.
  const taskOver = tab === 'activity' && wselParam !== undefined;
  const finishedQ = useFinishedDelegates((tab === 'work' || taskOver) && bv ? botKey : undefined, finishedParam === '1', taskUid);
  const logQ = useLog(botKey, { stream: true });
  const loadOlder = useLoadOlder(botKey);
  const [older, setOlder] = useState<{ key: string; rows: LogRow[]; hasOlder: boolean } | null>(null);
  // Older rows belong to the conversation they were loaded in: after Restart, Clear or a Bot made again none of them stands in the new one.
  const olderKey = `${botKey}|${bv?.uid ?? ''}|${bv?.sessionId ?? ''}`;
  const olderNow = older && older.key === olderKey ? older : null;
  const logPage = logQ.page ? withOlder(logQ.page, olderNow) : undefined;
  const chanRead = useChannels(botKey);
  const chanList = chanRead.chat?.channels;
  const chanAsked = useMemo(() => withFeedAsks(chanList ?? [], bv?.closed, bv?.shut), [chanList, bv?.closed, bv?.shut]);
  const chanQ = { ...chanRead, chat: chanRead.chat && { ...chanRead.chat, channels: chanAsked } };
  const row = usePaneRow(listed, botKey, computers, listLoaded, chanQ.chat?.channels);

  const ctx = {botKey, uid: bv?.uid ?? '', revision: bv?.guardrailRevision };
  const linkId = linkQ.link?.id ?? '';
  const decide = useDecideGate({ botKey, gate: bv?.gate ?? null }, [viewQ]);
  const stopTurn = useStopTurn({ botKey });
  const action = useBotAction({ botKey, uid: ctx.uid });
  // The warned Dismiss of a pending banner: the sends the banner showed when Dismiss was pressed, freed only on
  // confirm, and only while those sends are still the ones held (the kit's one rule, useStopQuestion): other sends in
  // their place, or a settled change, close the warning.
  const stopAction = useStopQuestion(heldAttempt(action), action.outcome === 'pending');
  const stopStop = useStopQuestion(heldAttempt(stopTurn), stopTurn.outcome === 'pending');
  const [tracking, askTracking, closeTracking] = useDrawerParam('win');
  const question = tracking === 'bot-track-action' ? stopAction : tracking === 'bot-track-stop' ? stopStop : null;
  const [acted, setActed] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  // Another of these actions may have gone through: nothing more is sent before that one is checked (its notice has Check again), so
  // this one's dialog says so and never shows that answer as its own.
  const otherHeld = (k: string) => action.outcome === 'pending' && acted !== k;
  const dropDraft = useDropDraft();
  const runAction = (k: 'reset' | 'forget' | 'purge' | 'delete') => {
    setActed(k);
    return action.run({ action: k, ...(actUid !== undefined ? { uid: actUid } : {}) }).then((r) => {
      setHeld((h) => heldAfter(h, k, r.outcome));
      if (k === 'delete' && r.outcome === 'done') dropDraft(botKey, actUid ?? '');
      return r;
    });
  };
  // Why Delete Bot stopped, when it said (a link step: data.ts DELETE_BOT_CODES); shown on that failure's own line only.
  const deleteWhy = acted === 'delete' && action.outcome === 'failed' ? DELETE_BOT_CODES.find((c) => c === action.code) : undefined;
  const leaveAction = () => {
    setHeld(null);
    setConfirm(null);
  };
  const save = useSaveSettings(ctx);
  // Allow everything, changed in the message box (BotAllow): a save of its own, with its own outcome. One that is not confirmed is said and
  // checked (AutoApproveNote), never sent again.
  const autoSave = useSaveSettings(ctx, 'auto');
  const allow = useAllowSwitch(bv ?? undefined, autoSave);
  // Its confirm, by the Bot it was opened for: another Bot's page never shows it.
  const [allowAsked, setAllowAsked] = useState<string | null>(null);
  // The Bot's thinking level, changed in the message box: a save of its own (BotThink).
  const thinkSave = useSaveSettings(ctx, 'think');
  // "Accept files from me", turned on from the message box's "+" (add/useAdd.tsx).
  const filesSave = useSaveSettings(ctx, 'files');
  const levelOwn = useBotEffortCap(parseBotKey(botKey)?.computerId);
  const plans = useClaudeSet(botKey, onPlan(bv)).data;
  const saveRules = useSaveGuardrails(ctx);
  // Which of Settings' two saves was started last, for each Bot (the owner of a refusal they hold): kept beside them, for as
  // long as their outcomes live. Per Bot, as the outcomes are: a save on another Bot never hides this Bot's refusal.
  const [settingsLast, setSettingsLast] = useSettingsLastSaves();
  const createLink = useCreateLink(ctx);
  const patchLink = usePatchLink(linkId);
  const panic = usePanic(linkId, botKey);
  const revokeAll = useKeyRevokeAll(linkId, parseBotKey(botKey)?.computerId, botKey);
  const repoint = useRepoint({ ...ctx, linkId });
  const mint = useMintKey(linkId, parseBotKey(botKey)?.computerId);
  const rotate = useRotateKey(linkId);
  const keyChange = useKeyChange(linkId, parseBotKey(botKey)?.computerId);
  const stopDelegate = useStopDelegate(botKey, [delegatesQ]);
  // The setting the Allow everything button opened Settings at: the drawer focuses it once (its switch, never changed).
  const [settingsFocus, setSettingsFocus] = useState<'allow-everything' | undefined>(undefined);
  const msgTask = openTaskOf(msgParam, delegatesQ.delegates);
  const chanChange = useChannelChange(botKey, bv?.uid ?? '');
  const chanPause = useChannelsPause({ botKey, uid: bv?.uid ?? '' });
  // The delete of the link shown now: that link's own change (with no link read it shows and sends nothing, and never
  // stands for one of the Bot's other actions). A delete whose answer was lost is found again from the holds core keeps,
  // by the link id each recorded (after a reload, and under a replacement link): the Link tab gives each its own banner.
  const deleteLink = useBotAction({ botKey, uid: ctx.uid, linkId });
  const heldLinkDeletes = useHeldLinkDeletes(botKey);

  // A rotated key's secret, with the Bot it was made for: drawn only under that Bot (the wipe below runs after the commit).
  const [fresh, setFresh] = useState<(FreshKey & { bot: string }) | null>(null);
  // A first link made now: the Bot whose Link tab still owes the "make a key" cue (LinkTab marks its
  // keys part once and gives New key the keyboard, then clears this). Page state only: a reload never brings it back.
  const [keysCue, setKeysCue] = useState<KeysCue | null>(null);
  // Where the keyboard was as the link drawer opened (the drawer hands focus back there on close): read in the opening
  // frame, before the drawer takes focus, as the kit's useFocusReturn reads its invoker.
  const linkOpener = useRef<Element | null>(null);
  const linkWasOpen = useRef(false);
  if (drawer === 'link' && !linkWasOpen.current) linkOpener.current = openerNow();
  linkWasOpen.current = drawer === 'link';
  const go = useGo();
  const search = useSearch();
  const pathname = usePathname();
  // A task opened from the Messages tab (the background line's panel) opens over it, in place: the tab, the message being
  // written and its files stay as they are under the task view (closing it, Escape or Back returns to them).
  const taskOverHref = useCallback((sid: string) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(search)) if (k !== 'wsel' && k !== 'msg') q.set(k, v);
    q.set('wsel', sid);
    return `${pathname}?${q.toString()}`;
  }, [search, pathname]);
  // The chat app the Link tab's line sent the person to: its drawer opens on Settings (ChatAppsTab settingsOf).
  const [appSettings, setAppSettings] = useState('');
  const openAppSettings = (id: string) => {
    setAppSettings(id);
    go(`${pathname}?${new URLSearchParams({ ...search, tab: 'apps', app: id }).toString()}`);
  };
  // The card "Where people write to it": an app's window opens over the place shown. While an earlier change may have gone
  // through, it leads to Chat apps, which says so and checks it.
  const [appParam, setAppParam] = useSearchParam('app');
  const [appOver, setAppOver] = useState<ComponentProps<typeof ChatAppsTab>['over']>(undefined);
  const reachApp = (id: string, over: NonNullable<typeof appOver>) => {
    if (chanChange.outcome === 'pending') { setTabParam('apps'); return; }
    chanChange.reset();
    setAppOver(over);
    setAppParam(id);
  };
  const mine = useBotMine(botKey, linkQ.data !== undefined && linkQ.link === null);
  // What the page shows now, read when a create answers (the answer can come after the person moved on, or after this
  // pane is gone: then `mounted` is false and the answer changes nothing).
  const live = useRef({ mounted: true, botKey, drawer, link: linkQ.link, search, pathname });
  useEffect(() => {
    live.current = { mounted: true, botKey, drawer, link: linkQ.link, search, pathname };
  });
  useEffect(
    () => () => {
      live.current.mounted = false;
    },
    [],
  );
  // The confirmations live in the URL too, so the list's row menu can open them (?do=reset).
  const [doParam, setDo] = useSearchParam('do');
  const confirm = (CONFIRMS.includes(doParam ?? '') ? doParam : null) as Confirm | null;
  const setConfirm = (c: Confirm | null) => setDo(c ?? undefined, { replace: true });
  /** The action of question `k` is done: the question closes while it is still the one open, on the Bot it was asked for. */
  const doneAsking = (k: Confirm): boolean => {
    const now = live.current;
    if (!now.mounted || now.botKey !== botKey || now.search.do !== k) return false;
    setConfirm(null);
    return true;
  };
  // The turn the Stop confirm is for: the first turn the view reads while it is open, frozen while it is open, so Stop never names a
  // later one. Opened by the URL (?do=stop from the list included) before the view was read, it waits for that read: the pane draws
  // a skeleton until then, so the confirm opens on the first read's turn.
  // The confirm names when the Hub picked the turn it shows (not the turn's start, nor proof it still runs: the view may be a
  // cached read), and asks it to stop only if it still runs. A confirm that froze no turn and then sees one says so (stopLater):
  // that turn is stopped only from a Stop opened again on it. A frozen turn the view no longer shows (stopMoved) is still the one
  // Stop sends, so the body says later turns are not stopped.
  const stopFrozen = useFrozenTurn(confirm === 'stop', botKey, bv == null ? undefined : (bv.turnId ?? null));
  // The Bot a reset, forget, purge or Delete confirm is for: its uid when the confirm opened, sent by runAction, so a Bot
  // replaced under the same id while the confirm is open is refused by the agent rather than reset or deleted.
  const actUid = useFrozenUid(confirm !== null && confirm !== 'stop', `${botKey}|${confirm ?? ''}`, bv?.uid);
  const stopTurnId = stopFrozen?.turn ?? null;
  // A Stop that was taken while tasks the Bot started run on: one line says so, until its next turn or until it is closed.
  const [ranOn, setRanOn] = useState<{ bot: string; turn: string } | null>(null);
  if (ranOn && bv?.turnRunning && bv.turnId !== ranOn.turn) setRanOn(null);
  /** Stops the turn on screen at once, as at an agent (web). The question comes only where it has something to say: no turn is known
   *  yet, the browser is offline, a Stop of it is on its way already, or the Stop failed or got no answer. */
  const stopNow = () => {
    const turn = bv?.turnId;
    if (hostEnv().browserPage !== true || !turn || !online || stoppingNow || stopTurn.running || stopTurn.outcome === 'pending') { setConfirm('stop'); return; }
    // The button goes with the turn. The keyboard goes to the chat box beside it; after a press with the pointer to the open place,
    // never to the chat box (a phone's keyboard would open).
    paneRef.current?.querySelector<HTMLElement>(tab === 'activity' && byKeyboard.current ? '[data-say-dock] textarea' : '[role="tab"][aria-selected="true"]')?.focus();
    const ended = markStop(botKey, turn);
    void stopTurn.run({ turnId: turn }).then((r) => {
      const took = r.outcome === 'done' && r.data?.matched !== false;
      ended(took);
      if (took) setRanOn({ bot: botKey, turn });
      else if (r.outcome !== 'done' && live.current.mounted && live.current.botKey === botKey) setConfirm('stop');
    });
  };
  const stopLater = stopFrozen !== null && stopTurnId === null && bv?.turnId != null;
  const stopMoved = stopFrozen !== null && stopTurnId !== null && bv != null && (bv.turnId ?? null) !== stopTurnId;
  const stopBody = stopLater
    ? t('bot.stopLater')
    : stopFrozen !== null && stopTurnId !== null
      ? stopMoved
        ? t('bot.stopMoved', { time: formatDateTime(stopFrozen.at) })
        : t('bot.stopAt', { time: formatDateTime(stopFrozen.at) })
      : t('bot.stopBody');
  const gateRef = useRef<HTMLDivElement>(null);
  const bot = bv;
  const { exportEntry, exportWindow } = useBotExport(botKey, bot?.name ?? '');
  // A full conversation and inspector need the space of the master list at intermediate
  // desktop widths (foldList.ts).
  const inspecting = hostEnv().browserPage === true && detailsOpen && tab === 'activity';
  const inspectable = !!row && !!bot;
  const closeInspector = useCallback(() => setDetails(false, 'toggle'), [setDetails]);
  // Details takes the place of the Feed while it is open, and gives it back.
  const sideOn = canSide && (sideKept || sideHere === botKey) && tab === 'activity';
  const siding = sideOn && !inspecting;
  const besides = inspecting || siding;
  /** Somebody opened the list where there is room for one of them only: both make room. */
  const closeBesides = useCallback(() => {
    if (inspecting) setDetails(false, 'toggle');
    if (!sideOn) return;
    if (inspecting) dropSide(); else setSide(false);
  }, [inspecting, sideOn, setDetails, dropSide, setSide]);
  const toggleSide = () => {
    if (siding) { setSide(false); return; }
    if (inspecting) setDetails(false, null);
    setSide(true);
  };
  // Only somebody who opened it here gets the keyboard into it: a page that opens with it leaves the chat box alone.
  useEffect(() => {
    const what = feedGo.current;
    if (!what || (what === 'panel') !== siding) return;
    // The side is drawn before the address names the Feed that was pressed: the card of the one before it goes at once, and the
    // keyboard would go with it.
    if (what === 'panel' && feedMeant.current !== null && feedMeant.current !== (feedParam ?? '')) return;
    feedGo.current = null;
    if (paneRef.current) focusFeed(paneRef.current, what);
  }, [siding, feedParam]);
  // The Feed stands in one place: its tab pressed while it is at the side brings it there.
  const sideOf = useRef('');
  useEffect(() => {
    if (tab === 'feed' && sideOf.current === botKey) dropSide();
    sideOf.current = sideOn ? botKey : '';
  }, [tab, sideOn, botKey, dropSide]);
  // A way on this tab to the tab "Feed" (the side's own button, and openFeed where there is no room for both): what was pressed is
  // gone then, so the keyboard goes to the tab.
  const feedPressed = useRef(false);
  const toFeedTab = (feed: string): void => { feedPressed.current = true; go(feedTabOf(search, feed)); };
  useEffect(() => {
    if (tab !== 'feed' || !feedPressed.current) return;
    feedPressed.current = false;
    tabNow(paneRef.current)?.focus({ preventScroll: true });
  }, [tab]);
  const showBeside = () => { setSide(true); go(besideOf(search, feedParam ?? '')); };
  /** The line over the chat box and the row in Details: beside this conversation, and in the tab where there is no room for both. A
   *  press on one Bot's question opens no Feed beside the others, so it is not remembered. */
  const openFeed = (feed: string): void => {
    if (!canSide) { toFeedTab(feed); return; }
    feedGo.current = 'panel';
    feedMeant.current = feed;
    setSideHere(botKey);
    // As Details does: no step of its own for Back, and the reader stays at their place in the talk.
    go(besideOf(search, feed), { replace: true, keepScroll: true });
  };
  // Addresses of before this tab, kept in a bookmark or a chat, mean the Feed at the side. Without room for it, or where the tab has
  // something else to say, they open the tab. The room is measured once the page is drawn.
  const [drawn, setDrawn] = useState(false);
  useEffect(() => setDrawn(true), []);
  const sideFeed = feedTab && drawn ? feedOfSide(detailsParam) : null;
  const itsState = computers.find((c) => c.id === row?.computerId)?.state;
  const sideWaits = feedBeside === null && (itsState === undefined || itsState === 'running');
  const sideTo = sideFeed === null || sideWaits ? null : canSide ? besideOf(search, sideFeed) : feedTabOf(search, sideFeed);
  useEffect(() => {
    if (sideTo === null) return;
    if (canSide) keepSide(true);
    go(sideTo, { replace: true });
  }, [sideTo, canSide, keepSide, go]);
  // Another Bot picked in the list opens at its top. The pane stays mounted and the pick keeps every scroller where it is
  // (view.tsx select), and in a low window the pane itself scrolls (pane.module.css), header and name with it. The Messages
  // tab finds its own place (activityScroll.ts fitThread).
  const bodyRef = useRef<HTMLDivElement>(null);
  const drawnBot = useRef(botKey);
  useLayoutEffect(() => {
    if (drawnBot.current === botKey) return;
    drawnBot.current = botKey;
    if (hostEnv().browserPage !== true || tab === 'activity') return;
    for (const el of [paneRef.current, bodyRef.current]) if (el) el.scrollTop = 0;
  }, [botKey, tab]);
  const putList = useCallback((value: string | undefined) => setList(value, { replace: true, keepScroll: true }), [setList]);
  // What it holds has this width: its end padding (data-bar-in) is none of it.
  const tightPane = useCallback(() => { const el = hostEnv().browserPage === true ? paneRef.current : null; const w = el ? el.clientWidth - (parseFloat(getComputedStyle(el).paddingInlineEnd) || 0) : 0; return w > 0 && w < 1140; }, []);
  useFoldedList({ on: hostEnv().browserPage === true, besides, ready: inspectable, list, setList: putList, close: closeBesides, tight: tightPane });
  // A linked inspector can arrive after the route, once the Bot finishes loading.
  // Give it the keyboard then too, without taking focus from a linked dialog.
  useEffect(() => {
    const why = detailsGo.current;
    detailsGo.current = null;
    const root = paneRef.current;
    if (!root) return;
    if (why === 'toggle') {
      detailsToggle(root)?.focus({ preventScroll: true });
    } else if (inspecting && inspectable && !overlayOpen()) {
      detailsPanel(root)?.focus({ preventScroll: true });
    } else if (why === 'panel' && hostEnv().browserPage !== true) {
      (revealDetails.current ?? bringTopIntoView)(detailsPanel(root));
    }
  }, [detailsOpen, inspecting, inspectable, botKey]);
  const hasGate = bot?.gate != null;
  const gateKey = bot?.gate ? `${bot.gate.id}:${bot.gate.generation ?? 0}` : '';
  // One approval gone and another in its place: a press meant for the first answers nothing. In a terminal each card has that
  // wait itself (GateCard.term.tsx); a second one here would start later and hold a key back that the card takes.
  // The Bot belongs to the key: each counts its approvals from 1, so another Bot's can have the same number.
  const cardKey = gateKey && `${botKey}:${gateKey}`;
  // The decision sent for the open gate outlives a tab change's remount of the card, and ends with its gate (gate-sent.ts).
  const [cardSent, onCardSent] = useGateSent(botKey, gateKey, bot != null);
  // Words typed for a question that was already answered: their card stands in the question's place, also once the question is gone.
  const { unused, keep: keepUnused, close: closeUnused } = useUnusedAnswers(unusedAnswers, botKey);
  const unusedKeys = unused.map((a) => a.n).join(' ');
  // Only while the answer sent for it is known here: a later question of the same name (gate-sent.ts) is a new one and is drawn.
  const asks = hasGate && !(cardSent !== null && unused.some((a) => a.card === cardKey));
  // The whole call it asks for: its own read names one line of it.
  const whole = useGateWhole(botKey, bot?.gate ?? null, () => void viewQ.refetch());
  // Everything that waits for the person here: the Bot's own request, then its tasks' (waits.ts). Messages shows one card at a time.
  // One that its task's conversation no longer names is left out until the list is read again (askGone), so the next one comes at once.
  const [askLeft, setAskLeft] = useState<LeftOut>(new Map());
  // The card says "Allowed once" as soon as the answer is accepted, before the Bot is read again: nothing waits for the person then.
  // With a task's request behind it that one comes up at once, and the thread says the decision (`decided`).
  const gateShow = gateShowOf(gateStateOf(decide.outcome, decide.code, cardSent !== null), cardSent, decisionWasOurs(decide.details, decide.idem));
  const gateDecided = gateShow.k === 'decided';
  const allWaits = notLeft(waitItems(asks ? cardKey : '', delegatesQ.data ? delegatesQ.delegates : []), askLeft, delegatesQ.dataUpdatedAt);
  // One decided elsewhere, or an answer that was not used, is news: its card stays until the read shows it gone.
  const goesOn = gateShow.k === 'decided' && gateShow.kind !== 'elsewhere' && gateShow.kind !== 'notUsed' && allWaits.some((x) => x.k === 'task');
  const waits = goesOn ? allWaits.filter((x) => x.k === 'task') : allWaits;
  const [cardAt, setCardAt] = useState('');
  // The request a task's card has gone on to before the list names it, and what a person has written on each card and not sent.
  const [cardNow, setCardNow] = useState('');
  const shownKey = shownWait(waits, cardAt, cardNow);
  if (shownKey !== cardAt) setCardAt(shownKey);
  const shownWaits = waits.find((x) => x.key === shownKey);
  // Whether another request stood in the card's place before this one, however long ago: a task's card, drawn anew with a guard of its
  // own (TaskAskCard.tsx), cannot know it.
  const [stood, setStood] = useState({ key: '', before: false });
  if (shownKey !== stood.key) setStood({ key: shownKey, before: stood.before || stood.key !== '' });
  const goBeside = (step: 1 | -1) => {
    setCardNow('');
    setCardAt(besideWait(waits, shownKey, step));
  };
  // One store for each Bot, held by the page: the words are there again after a look at another Bot.
  const drafts = useMemo<GateDraftStore>(() => {
    const has = cardDrafts.get(botKey) ?? new Map();
    cardDrafts.set(botKey, has);
    return has;
  }, [cardDrafts, botKey]);
  // Only by lists that were read: one that is out drops nobody's words.
  const waitsRead = bot != null && delegatesQ.data !== undefined;
  useEffect(() => {
    if (waitsRead) keepDrafts(drafts, (key) => stillWaits(waits, cardNow, key));
  });
  const swapped = useGateArm(shownKey, { ready: !(shownWaits?.k === 'own' && whole?.read.k === 'loading') });
  const armed = hostEnv().browserPage === true ? swapped : undefined;
  const waiting: GateEntry | null = shownWaits?.k === 'task'
    ? { key: shownWaits.key, ref: { id: shownWaits.ask.id, generation: 0 }, gate: gateViewOf(askGate(shownWaits.ask)), helper: false, addressing: false, held: null, decision: null }
    : bot?.gate
      ? { key: gateKey, ref: { id: bot.gate.id, generation: bot.gate.generation ?? 0 }, gate: gateViewOf(bot.gate, whole?.read), helper: false, addressing: false, held: null, decision: null }
      : null;

  // A secret never outlives its Bot or the page; nor does a cue owed to another Bot. A cue not yet shown ends here (its
  // watch of the person's own moves with it); once shown, LinkTab holds it and ends it.
  const cueRef = useRef(keysCue);
  // The Bot on screen now. The pane stays mounted across a Bot change (view.tsx renders it unkeyed), so a rotate answered
  // after the person picked another Bot reaches onRotated below; it is shown only while its own Bot is on screen.
  const botRef = useRef(botKey);
  // The rotate hook still holds the answer it handed over (the key in `fresh`): each drop of the key shown below drops it
  // there too (its reset; a rotate that may have gone through stays held), so no copy of the key outlives the one drawn.
  const rotateReset = useRef(rotate.reset);
  useEffect(() => {
    cueRef.current = keysCue;
    botRef.current = botKey;
    rotateReset.current = rotate.reset;
  });
  const dropFresh = (): void => {
    setFresh(null);
    rotateReset.current();
  };
  useEffect(() => {
    setFresh(null);
    return () => {
      setFresh(null);
      cueRef.current?.end();
      setKeysCue(null);
    };
  }, [botKey]);
  // Leaving the Link tab drops a cue not yet shown (coming back later is not "now") and the key shown there, as a route
  // change does: coming back never shows its secret again.
  const prevTab = useRef(tab);
  useEffect(() => {
    if (prevTab.current === 'link' && tab !== 'link') {
      setFresh(null);
      rotateReset.current();
      cueRef.current?.end();
      setKeysCue(null);
    }
    prevTab.current = tab;
  }, [tab]);
  // A key held while its tab is not on screen (a rotate answered after the person left Link and keys shows on the way
  // back) still ends with the place: realm switch, sign-out, page hide. SecretField wipes only while it is mounted.
  useWipeOn(dropFresh, undefined, fresh !== null);

  // Opening a Bot that waits for you puts the keyboard on its card (focusGate: its answer field, or the card itself), after the
  // list hands focus on, unless the person holds the keyboard by then (keyboardHeld): a card that arrives while they type,
  // with an overlay open or with focus elsewhere in the Hub leaves their focus where it is (else the rest of their letters
  // would reach the page's shortcuts).
  useEffect(() => {
    if (!hasGate) return;
    const id = setTimeout(() => {
      const card = gateRef.current;
      if (card && !hiddenByPage(card) && !keyboardHeld(card)) focusGate(card);
    }, 80);
    return () => clearTimeout(id);
  }, [botKey, hasGate]);

  // One that waits for nobody puts it in the message box (Say, useOpeningFocus), once: a Bot seen on another tab was opened
  // there, and coming to Activity later takes the keyboard from no one.
  const openingOver = useRef('');
  useEffect(() => { if (tab !== 'activity') openingOver.current = botKey; }, [tab, botKey]);

  // A newer gate replaces the card (its key changes): if the keyboard was on the old card, it goes to the new one;
  // focus anywhere else stays put (the replacement is not an arrival).
  const cardHadFocus = useRef(false);
  useEffect(() => {
    const on = (e: FocusEvent) => {
      cardHadFocus.current = e.target instanceof Node && (gateRef.current?.contains(e.target) ?? false);
    };
    // Left by a click on plain text (no focusin follows): forgotten, as for the folded button below.
    const off = (e: FocusEvent) => {
      const was = e.target;
      if (!cardHadFocus.current || e.relatedTarget || !(was instanceof Node) || !gateRef.current?.contains(was)) return;
      queueMicrotask(() => { if (was.isConnected && focusLost()) cardHadFocus.current = false; });
    };
    return onDocumentFocus(on, off);
  }, []);
  // A header button that folds while it has the keyboard (a running Bot starts to need a fix) leaves the keyboard where it
  // went: on its icon beside the ⋯, else on the ⋯. Any later commit checks: the fold has no event of its own.
  const foldFocused = useRef<Element | null>(null);
  useEffect(() => {
    const on = (e: FocusEvent) => {
      foldFocused.current = e.target instanceof Element ? e.target.closest('[data-header-fold]') : null;
    };
    // Focus that leaves the button for no element (a click on plain text: no focusin follows) forgets it, so a later
    // fold does not pull the keyboard to the ⋯. Checked after the commit's own work: a button the fold removed is no
    // longer connected and stays remembered.
    const off = (e: FocusEvent) => {
      const was = foldFocused.current;
      if (!was || !(e.target instanceof Node) || !was.contains(e.target)) return;
      queueMicrotask(() => {
        if (foldFocused.current === was && was.isConnected && !holdsFocus(was)) foldFocused.current = null;
      });
    };
    return onDocumentFocus(on, off);
  }, []);
  useEffect(() => {
    const was = foldFocused.current;
    if (!was || was.isConnected || !focusLost()) return;
    foldFocused.current = null;
    foldedInto(paneRef.current, was)?.focus({ preventScroll: true });
  });
  // So does the card of an answer that was not used, in the question's place. Closed, with no other card there, it leaves the
  // keyboard on the tab on screen.
  const cardClosed = useRef(false);
  useEffect(() => {
    const closed = cardClosed.current;
    cardClosed.current = false;
    const id = setTimeout(() => {
      const card = gateRef.current;
      if (!cardHadFocus.current || !focusLost() || overlayOpen()) return;
      if (card) { if (!hiddenByPage(card)) focusGate(card); return; }
      // Decided, with nothing else to decide: on to the message box, as after a Stop. After a tap the shown tab takes it, which has no
      // text: a phone's keyboard never opens by itself.
      if (!closed && (hostEnv().browserPage !== true || !paneRef.current || hiddenByPage(paneRef.current))) return;
      const box = closed || (!byKeyboard.current && !matchMedia('(pointer: fine)').matches) ? null
        : paneRef.current?.querySelector<HTMLElement>('[data-say-dock] textarea');
      (box ?? tabNow(paneRef.current))?.focus({ preventScroll: true });
    }, 80);
    return () => clearTimeout(id);
  }, [shownKey, unusedKeys]);

  // The person asked for the card (Show, `w`): a terminal's card takes the keyboard on that count (GateCard `asked`).
  const [cardAsked, setCardAsked] = useState(0);
  const askCard = () => setCardAsked((n) => n + 1);
  // Show on another tab: Messages opens, and once its card is drawn the keyboard goes to it, never to an answer. A task's card is
  // drawn when its conversation has opened (`cardReady`).
  // The wish is for the request in turn at the press: it ends with that request, with another tab, and once the person writes elsewhere.
  const cardWanted = useRef('');
  const [cardReady, setCardReady] = useState('');
  const cardDrawn = useCallback(() => setCardReady(shownKey), [shownKey]);
  const shownTask = shownWaits?.k === 'task' ? shownWaits.task.sessionId : '';
  const cardShows = useCallback((id: string) => setCardNow(taskWaitKey(shownTask, id)), [shownTask]);
  // A task's request that its conversation no longer names: the open list is read again. A list that still names it then shows it
  // again; it is not asked for in a loop.
  const askGone = useCallback(() => {
    const next = leaveOut(askLeft, shownKey, Date.now(), ASK_GONE_MS);
    if (!next) return;
    setAskLeft(next);
    askTasks.current();
  }, [shownKey, askLeft]);
  const showCard = () => {
    if (tab === 'activity') { askCard(); return; }
    cardWanted.current = shownKey;
    setTabParam(undefined);
  };
  useEffect(() => {
    const card = gateRef.current;
    if (cardWanted.current === '') return;
    if (tab !== 'activity' || cardWanted.current !== shownKey) { cardWanted.current = ''; return; }
    if (!card || (shownWaits?.k === 'task' && cardReady !== shownKey)) return;
    cardWanted.current = '';
    if (keyboardHeld(card)) return;
    focusGate(card);
    askCard();
  }, [tab, shownKey, shownWaits?.k, cardReady]);
  // Focus mode is the conversation's: on another tab there is none, and a way that leads to one ends it.
  const canFocus = web && tab === 'activity' && onFocused !== undefined;
  const focus = focused && canFocus;
  // The Bot the person was with when they went to one that waits for them: one press back, as long as Focus mode lasts.
  const [cameFrom, setCameFrom] = useState<{ key: string; name: string } | null>(null);
  const leaveFocus = useCallback(() => { setCameFrom(null); onFocused?.(false); }, [onFocused]);
  useFocusMode(focus, leaveFocus);
  useEffect(() => {
    if (focused && !canFocus) leaveFocus();
    // Ended by the page (another Bot was opened): the way back of the slim line ends with it.
    if (!focused) setCameFrom(null);
  }, [focused, canFocus, leaveFocus]);
  usePageShortcuts([
    { key: 'f', label: t('shortcut.focus'), run: () => onFocused?.(!focus), enabled: canFocus },
    { key: 's', label: t('shortcut.settings'), run: () => openSettings('model') },
    // Tab reaches the card only after the page's own controls. In the thread the Activity tab has this key (its Show).
    { key: 'w', label: t('shortcut.waiting'), run: showCard, enabled: waits.length > 0 && tab !== 'activity' },
  ]);

  const computer = computers.find((c) => c.id === row?.computerId);
  const logRows = logPage?.rows;
  const botFiles = useBotFiles({ botKey, bot: bv ?? undefined, computer, tasks: delegatesQ.delegates, rows: logRows, open: tab === 'files' });
  const made = botFiles.files;
  const reports = useMemo(() => newestReports(logRows), [logRows]);
  const madeHere = useMemo<MadeHere | null>(
    () => (made ? { files: made, botKey, computers, own: computer, reports, taskHref: (id) => `${botLinks.tab(botKey, 'files')}&ftask=${encodeURIComponent(id)}` } : null),
    [made, botKey, computers, computer, reports],
  );
  const alone = useAloneLogin(computer);
  // The line about the timer waits until the Bot can answer again: what its chat asks for (a sign-in, an update) comes first. This page
  // speaks for the computer meanwhile, so the notice above the list does not take the line's place.
  const aloneWaits = usePlanWaits(bot, logPage?.rows);
  const aloneFor = aloneWaits && alone.out ? computer?.id : undefined;
  useLayoutEffect(() => {
    if (aloneFor === undefined) return undefined;
    onAloneLine?.(aloneFor);
    return () => onAloneLine?.(null);
  }, [aloneFor, onAloneLine]);
  const onPhone = useIsPhone();
  // An open chat has the whole screen of a phone: no bar above it, none below. Its own head leads back to the list.
  useChromeHidden(onPhone && web && !focus && !inPanel, onAll, { ownWayOut: true });
  // Closed at a phone's chat box, the line about the sign-in stands above the tabs, until the next visit or the next lost sign-in.
  const [aloneClosed, setAloneClosed] = useState<string | null>(null);
  useEffect(() => {
    if (!alone.out) setAloneClosed(null);
  }, [alone.out]);
  // The Activity tab reads the Bot through BotSource: the log page unchanged, and the live reply of the session the view names
  // now (never cached: a reset names another one). Off the Activity tab no session is held.
  const home = botHome(botKey, computer);
  // Where the Bot's tasks' chats live (the Bot's computer and realm; the fixtures' shared atlas under hub:dev).
  const tasksHome = taskHome(botKey, computer);
  // The newest Bot reply row the log holds: a finished live reply stays shown until a newer one arrives (its own row).
  const replies = (logPage?.rows ?? []).filter((r) => r.kind === 'bot').map((r) => r.seq);
  const replyMark = replies.reduce((m, q) => (q > m ? q : m), -1);
  const botSource = useBotSource(
    botKey,
    // A reply that ends asks the Bot again too: whether its turn goes on is the view's to say, at once, not at its next poll.
    { page: logPage, sid: tab === 'activity' ? (bv?.sessionId ?? null) : null, turnId: bv?.turnId ?? null, mark: replyMark, replies, onReplyEnd: () => { void logQ.refetch(); void viewQ.refetch(); askTasks.current(); } },
    home,
  );
  const sampleTail = useSampleTail(botKey);
  const tail = sampleTail ?? botSource.tail();

  // ── What is in flight (activityState.ts): one line at the conversation's end (the header's status stays the view's own) ──
  const online = useOnline();
  const connNow = useConn(botKey, { online, streamLive: logQ.live, viewFailed: viewQ.isError && bv !== undefined, logReadAt: logQ.dataUpdatedAt, logFailed: logQ.isError });
  // Back after the connection was lost: `reconnecting` until a view read since answers (a reopened stream or one log read
  // does not say what runs now: a turn, a card, tasks), however long that takes.
  const { conn, backAt } = useReconciled(botKey, connNow, viewQ.dataUpdatedAt, (join) => void viewQ.refetch({ cancelRefetch: !join }));
  // A reply whose text has not moved since the connection came back (backAt), while a view read since says no turn runs:
  // the last text of a reply the loss cut off, not one being written (its row comes with the next log read).
  // A reply's key is its session's own ("r9"): the Bot and the session go with it.
  const tailKey = tail ? `${botKey}|${bv?.uid ?? ''}|${bv?.sessionId ?? ''}|${tail.key}` : '';
  const [tailMoved, setTailMoved] = useState<{ key: string; text: string; at: number } | null>(null);
  // Null for text just come: when it moved is now, never the last text's time (the first words after a loss are live at once).
  const movedAt = tail && tailMoved?.key === tailKey && tailMoved.text === tail.text ? tailMoved.at : null;
  if (tail && !tail.done && tail.text && movedAt === null) setTailMoved({ key: tailKey, text: tail.text, at: Date.now() });
  // Once cut, it stays so until that reply itself moves or another replaces it (a later turn is not its stream going on); a
  // view that did not read the turn (turnUnread) says nothing either way.
  const tailNow = tail && !tail.done ? `${tailKey}\u0000${tail.text}` : null;
  const cutNow = !!tail && !tail.done && replyCut(movedAt, backAt, viewQ.dataUpdatedAt, bv?.turnRunning === true || bv?.turnUnread === true);
  const [cutOf, setCutOf] = useState<string | null>(null);
  if (cutNow && tailNow !== null && cutOf !== tailNow) setCutOf(tailNow);
  const tailCut = tailNow !== null && (cutNow || cutOf === tailNow);
  // A reply is being written while its text streams; one that ended (its row on its way), was cut off, or stands while the Bot
  // runs a tool after it is not (the turn itself says "Working…" then, and nothing once it is over).
  const writing = !!tail?.text && tail.writing && !tailCut;
  // It ended: the source says so, or its row took its place (the log's newest reply row moved on since it was first seen).
  // Words followed by a tool are not the reply's end, nor is a conversation no longer read.
  // When the Bot's reply last ended, and its turn: a view read before that which still says the same turn runs is an old
  // view, and its "Working" is not said (the reply's end asks the view again, above). Only an end seen in the thread: off
  // the Activity tab the reply is not followed (its stream is let go), which is not its end.
  // Per Bot: another Bot shown (or this one shown again) starts afresh, so a reply let go on a switch is never taken for its end.
  const noReply = { key: botKey, on: false, turn: null, at: 0, mark: -1 };
  const [reply, setReply] = useState<{ key: string; on: boolean; turn: string | null; at: number; mark: number }>(noReply);
  const replyNow = reply.key === botKey ? reply : noReply;
  const replyOver = tail ? tail.done : replyMark > replyNow.mark;
  if (reply.key !== botKey) setReply(noReply);
  else if (tab !== 'activity') {
    if (replyNow.on || replyNow.at > 0) setReply(noReply);
  } else if (writing && !replyNow.on) setReply({ key: botKey, on: true, turn: bv?.turnId ?? null, at: 0, mark: replyMark });
  // Its first words can come before a view names the turn: the first turn named while it is written is its own (a turn once
  // known is never replaced: a later one is another reply's).
  else if (writing && replyNow.turn === null && bv?.turnRunning === true && bv.turnId) setReply({ ...replyNow, turn: bv.turnId });
  else if (!writing && replyNow.on) setReply(replyOver ? { ...replyNow, on: false, at: Date.now() } : noReply);
  const oldTurn = replyNow.at > 0 && !writing && bv?.turnRunning === true && (bv.turnId ?? null) === replyNow.turn && viewQ.dataUpdatedAt <= replyNow.at;
  // The turn a confirmed Stop is for, from the confirm on: "Stopping…" while the view still says that turn runs (never for
  // another turn that started meanwhile, which keeps its own Stop). Cleared when the Stop did not match or failed, and a while
  // after the Bot took it (stopMarks.ts): a turn that runs on all the same can be answered and stopped again.
  // Per Bot: another Bot whose view names the same turn id is never "Stopping…", and a Stop there leaves this one's alone.
  const stoppedTurn = useStoppedTurn(botKey);
  // Whether the pane, its dialogs included, was last used from the keyboard and not with a tap or a click: where the focus goes
  // after a confirmed Stop (its returnFocus).
  const byKeyboard = useRef(false);
  const stoppingNow = stoppedTurn !== undefined && bv?.turnRunning === true && bv.turnId === stoppedTurn;
  // Tasks are asked for again at once when the view says something changed about them (open tasks, a turn starting or
  // ending, a waiting card), when the computer answers again, and while tasks are open when the thread gains a row (a
  // task that comes to wait for approval changes no count: it is not left to the next poll).
  // The thread's newest row; null until its page is read (that first page is what is there, not news).
  const lastSeq = logPage ? logPage.rows.reduce((m, r) => (r.seq > m ? r.seq : m), -1) : null;
  const taskWake = `${bv?.tasksOpen ?? ''}|${bv?.turnRunning === true}|${!!bv?.gate}|${conn === 'ok'}`;
  // `old`: when the thread shown as another Bot's view came in was read (the thread is read by address): it is the last Bot's,
  // and the next one read is this Bot's first page, what is there and not news.
  const logAt = logQ.dataUpdatedAt;
  const taskWakeWas = useRef<{ key: string; bot: string; wake: string; seq: number | null; old: number | null }>({ key: botKey, bot: taskBot, wake: taskWake, seq: lastSeq, old: null });
  // A wake while a read is out asks for one more read after it (askTasks), never a new one in its place.
  useEffect(() => {
    const was = taskWakeWas.current;
    // (a Bot at another address has a thread of its own)
    const old = was.bot === taskBot ? was.old : was.key === botKey && was.bot !== '' && taskBot !== '' ? logAt : null;
    const stale = old !== null && logAt === old;
    taskWakeWas.current = { key: botKey, bot: taskBot, wake: taskWake, seq: stale ? null : lastSeq, old: stale ? old : null };
    // Another Bot (another address, one made again under it, or its view gone or first read): a read the last one still owed
    // is not this one's, and its own first read starts by itself (useDelegates above).
    if (was.bot !== taskBot) {
      taskAgain.current = false;
      return;
    }
    const rowCame = (bv?.tasksOpen ?? 0) > 0 && was.seq !== null && lastSeq !== null && lastSeq > was.seq;
    if (conn !== 'ok' || (was.wake === taskWake && !rowCame)) return;
    askTasks.current();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only a change of what the view says, or a new row, wakes the read
  }, [taskWake, lastSeq, logAt, taskBot]);
  useEffect(() => {
    if (delegatesQ.isFetching || !taskAgain.current || taskBot === '') return;
    taskAgain.current = false;
    // Never in place of one a wake in the same render started.
    void delegatesQ.refetch({ cancelRefetch: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the read that was out has answered
  }, [delegatesQ.isFetching]);
  // The Bot's last read was refused, not lost: the notice (staleView) has that error under its Details, and the line says nothing
  // of the connection.
  const refused = online && viewQ.isError && refusedForGood(viewQ.error);
  // Once that read shows the approval gone, the line that says the decision stays, with what the Bot does now, until the thread goes on.
  const decidedNow = bv?.gate?.type === 'confirm' && gateShow.k === 'decided' && (gateShow.kind === 'once' || gateShow.kind === 'deny') ? gateShow.kind : null;
  const decidedBefore = useDecided({
    botKey,
    gateKey,
    now: decidedNow,
    newest: newestSaid(logPage?.rows),
    over: bv != null && !bv.gate && !bv.turnRunning,
  });
  const decided = decidedBefore ?? (goesOn ? decidedNow : null);
  // The message the Bot has just taken (Say): the line says the Bot works on it before a read names its turn, unless its reply
  // has ended meanwhile; one that waits says so itself, in the thread.
  const [sent, setSent] = useState<SentNow | null>(null);
  const [leaving, setLeaving] = useState<readonly Leaving[]>([]);
  const taken = sent?.state === 'posted' && viewQ.dataUpdatedAt <= sent.at && replyNow.at <= sent.at;
  const turnOn = (bv?.turnRunning === true && !oldTurn) || taken;
  // The Bot's tasks at work or waiting: the open list once read, else the Bot's own count.
  const taskList = delegatesQ.data ? delegatesQ.delegates : undefined;
  const bgWords = backgroundWordsOf(taskList, bv?.tasksBusy);
  const lineTarget = refused ? null : bv
    ? lineOf({
      // A fixture's log page can say it reconnects (shots); a live page's connection is useConn's.
      conn: conn === 'ok' && logPage?.live === 'reconnecting' ? 'reconnecting' : conn,
      turnRunning: turnOn,
      reading: taken,
      writing,
      gate: !!bv.gate && !gateDecided,
      stopping: stoppingNow,
      queued: bv.queued,
      tasksBusy: bgWords !== null,
      tasksWait: bgWords?.kind === 'tasks' && bgWords.bg.working === 0,
    })
    : undefined;
  // Per Bot and per Bot under its key: a replaced Bot never shows the old one's settling words.
  const line = useSteadyLine(`${botKey}|${bv?.uid ?? ''}`, lineTarget);
  const turnAt = useRunStart(botKey, turnOn ? (!taken && bv?.turnId) || RUN_TAKEN : null, turnStartOf(logPage?.rows));
  // The task whose Stop was pressed on the line: its view opens over the messages and asks there (WorkTab), where every answer
  // of that Stop has its place.
  const [stopAsked, setStopAsked] = useState<{ bot: string; task: string } | null>(null);
  // A stopped task whose background program may still run (WorkTab says it): kept here, where it outlives the Tasks tab.
  const stoppedOf = `${botKey}|${bv?.uid ?? ''}`;
  const [stopLeft, setStopLeft] = useState<{ bot: string; task: StoppedTask } | null>(null);
  // A runtime row joins its task by session id: the chat lives on the Bot's computer, in the Bot's realm.
  const aiLink = usePageLink('ai');
  const placeOf = (r: LogRow): RowPlaceView | null => {
    const p = computer ? rowPlace(r, delegatesQ.delegates, computer, computers) : null;
    if (!p) return null;
    // The reference needs only the computer's handle and the realm (BotSource's home also needs the computer's project).
    const realm = parseBotKey(botKey)?.realm;
    const path = computer && realm !== undefined && aiLink ? chatLink({ computer: computerHandle(computer), realm, sid: p.sid, id: computer.id }) : '';
    return { ...p, href: path || null };
  };
  const realm = realms.find((r) => r.id === row?.realm);
  // Beside the talk: the programs and files of the computer the Bot lives on, while that one answers.
  const [sideAsked] = useSearchParam('side');
  const reached = web && computer && conn === 'ok' ? computer : undefined;
  const doors = useDoors(reached && realm ? { id: reached.id, name: reached.name, handle: computerHandle(reached), realm: realm.id, folder: botFolder } : null);
  const sideTarget = reached ? restartTarget(reached.id) : null;
  const update = useUpdate(computer, computer ? restartTarget(computer.id) : null, turnOn ? bv?.name : undefined);
  const tasksAt = tasksHome?.at, talkRealm = tasksHome?.realm ?? '';
  const talkChat = useMemo(() => (tasksAt ? { id: tasksAt.id, project: tasksAt.project, name: tasksAt.name, ...(tasksAt.server ? { server: tasksAt.server } : {}) } : null), [tasksAt?.id, tasksAt?.project, tasksAt?.name, tasksAt?.server]); // eslint-disable-line react-hooks/exhaustive-deps -- the computer by its parts
  const talkBoard = useBoardAdd(talkChat);
  const talkLinks = talkChat ? { chat: talkChat, realm: talkRealm, openHub: go, boardAdd: talkBoard } : undefined;
  const sideHost = useSideHost({ target: sideTarget, computer: reached?.name ?? '', handle: reached ? computerHandle(reached) : '', folder: botFolder, doors, go });
  const computerGoes = useComputerGoes();
  const copyEntry = useCopyEntry();
  const botLogs = useBotLogs();
  // A Bot that follows the AI page names the model it gives: never a blank chip.
  const modelLabel = useBotModelLabel(botKey, bot);
  const modelSpec = useBotModelSpec(botKey, bot);
  const levelName = useLevelName();
  // Each open task's card (parts/TaskAbout), by its session; made again only when a read brought something new.
  const openRows = delegatesQ.data ? delegatesQ.delegates : undefined;
  const taskFacts = useMemo(() => {
    const own = bot ? botRunsOn(bot, modelSpec) : null;
    return new Map((openRows ?? []).map((d) => [d.sessionId, taskFactsOf(d, own, computer, computers)]));
  }, [openRows, bot, modelSpec, computer, computers]);
  // What the Bot's conversation runs on now (Claude Code: with its model, '' for the default), and what a saved Runs on switches it to at the next conversation.
  // A view whose Runs on the Hub cannot read says so (never a guessed Hoody AI models tag).
  const runsUnread = bot !== undefined && bot.lead === undefined;
  const runsNow = bot?.lead ? (leadNow(bot) ?? bot.lead.backend) : 'llm';
  const onClaude = runsNow === 'acp';
  // The current Claude Code conversation's model as it reported it (null: not reported, said as Claude Code alone); with no
  // conversation, the saved one the next conversation takes.
  const claudeModel: string | null = bot ? (leadNow(bot) === 'acp' ? leadModelNow(bot) : (bot.lead?.delegatedModel ?? '')) : '';
  // Antigravity rather than Claude Code: the current conversation's agent, else the saved one the next conversation takes.
  const onAgy = bot ? (leadNow(bot) === 'acp' ? bot.lead?.sessionAgent === 'antigravity' : bot.lead?.delegatedAgent === 'antigravity') : false;
  const switchesTo = bot ? leadWaiting(bot) : null;
  // A model-only save while a Claude Code conversation runs: the model the next conversation takes.
  const agentNext = bot && switchesTo === null ? leadAgentWaiting(bot) : null;
  const modelNext = bot && switchesTo === null && agentNext === null ? leadModelWaiting(bot) : null;
  // The ordinary model the conversation runs where another one is saved: said as the model now, and the saved one as the next.
  const ordinary = bot ? ordinaryNow(bot, modelSpec) : null;
  // Settings' save is running or may have gone through: a restart now could start the conversation before the choice lands.
  const settingsBusy = save.running || save.outcome === 'pending';
  // A restart asked for from Settings > Runs on is for the conversation it saw and a choice that waited: checked again at the
  // confirm, so one already restarted (another conversation now) or a choice that no longer waits is not restarted for nothing.
  const [restartFor, setRestartFor] = useState<{ sessionId: string | null } | null>(null);
  // A conversation that has not said its model keeps the restart, as Settings does.
  const ordinaryWaits = bot ? ['waits', 'cant_tell'].includes(ordinaryRestart(bot, modelSpec) ?? '') : false;
  const restartGone = restartFor !== null && bot !== undefined && ((bot.sessionId ?? null) !== restartFor.sessionId || !bot.lead || !(ordinaryWaits || leadDiffersFromNow(bot, bot.lead)));
  // Its plan is at its limit (PlanCard): Hoody Free answers instead. The model is saved, and the running conversation keeps the one it
  // began with, so the restart is asked for right after, of this Bot alone. A save that may have gone through is never sent again:
  // it is read back, and what the Bot then says decides. Another save of Settings nobody knows the outcome of is not this one: nothing is
  // sent, said or let go of for it here, and the card names Settings, which has its Check again.
  const heldSaves = () => {
    const all = save.held() ?? [];
    const free = all.filter((h) => isFreeSwitch(h.identity, bot?.model ?? ''));
    return { free, onlyOther: all.length > 0 && free.length === 0 };
  };
  const useFree = async (check: boolean): Promise<'done' | 'pending' | 'failed'> => {
    if (!bot?.lead || save.running || (!check && heldSaves().onlyOther)) return 'failed';
    let unknown = check || save.outcome === 'pending';
    if (!unknown) {
      setSettingsLast({ bot: `${bot.key}:${bot.uid}`, hook: 'save', section: 'model' });
      // The model goes with it also where it reads Hoody Free already: another save may have changed it since, and the read back proves it.
      const patch = { model: DEFAULT_MODEL, ...leadPatch({ backend: 'llm', model: bot.lead.delegatedModel }, bot.lead) };
      const r = await save.run({ patch, uid: bot.uid, revision: bot.guardrailRevision });
      unknown = r.outcome === 'pending' || r.code === 'READ_BACK_FIRST';
      if (!unknown && (r.outcome !== 'done' || r.data?.leadIgnored)) return 'failed';
      if (r.code === 'READ_BACK_FIRST' && heldSaves().onlyOther) return 'failed';
    }
    if (unknown) {
      if (!(await save.readBack()) && !heldSaves().onlyOther) return 'pending';
      const now = await viewQ.refetch();
      if (now.isError) return 'pending';
      const is = now.data?.[botKey];
      if (is?.uid !== bot.uid || is.lead?.backend !== 'llm' || is.model !== DEFAULT_MODEL) return 'failed';
    }
    if (live.current.mounted && live.current.botKey === botKey) {
      setRestartFor(null);
      setConfirm('reset');
    }
    return 'done';
  };
  const shownSaves = heldSaves();
  useFree.attempt = heldAttempt({ held: () => (save.held() ? shownSaves.free : undefined) });
  // A save that never arrived is never found by reading it back: the person can stop tracking it, as Settings offers.
  const free: UseFree = Object.assign(useFree, {
    drop: () => { void save.dismissShown(shownSaves.free); void viewQ.refetch(); },
    settings: shownSaves.onlyOther ? () => openSettings('model') : undefined,
    running: save.running,
  });
  // ?drawer=key opens New key; ?drawer=key:<id> edits that key, and only that key: gone from the list, the drawer says so.
  const keyId = drawer?.startsWith('key:') ? drawer.slice(4) : undefined;
  // Asked of the Bot's computer only where a key's right shows (this tab, the key form) and only when the API knows rights.
  const accessCap = useKeyAccessCap(parseBotKey(botKey)?.computerId, linkQ.link?.keyAccess === true && (tab === 'link' || drawer === 'key' || keyId !== undefined));
  const filesCap = useKeyFilesCap(parseBotKey(botKey)?.computerId, linkQ.link?.keyFiles === true && (drawer === 'key' || keyId !== undefined));

  // No computer, or not this one's address: the Bot's own read never starts, so the page neither waits for it nor calls the Bot gone.
  const lost = !row || !bot ? instead : undefined;
  // Focus mode hides the list, so another Bot that needs the person is said in the slim line: a press goes to it (the first of
  // several) in Focus mode, and from there one press goes back.
  const here = { key: botKey, name: bot?.name ?? listed?.name ?? '' };
  const nextOne = needing[0];
  const slimLine = (icon?: ReactNode, state?: ReactNode) => (
    <FocusLine
      icon={icon}
      title={here.name}
      status={state}
      {...(nextOne ? {
        waitingLabel: needing.length === 1 ? t('focus.oneNeeds', { name: nextOne.name }) : t('focus.moreNeed', { count: needing.length }),
        waitingName: needing.length === 1 ? nextOne.name : formatNumber(needing.length),
        onWaiting: () => { setCameFrom((was) => was ?? here); onFocused?.(true, nextOne.key); select(nextOne.key); },
      } : {})}
      {...(cameFrom && cameFrom.key !== botKey ? {
        backLabel: t('focus.back', { name: cameFrom.name }),
        backName: cameFrom.name,
        onBack: () => { setCameFrom(null); onFocused?.(true, cameFrom.key); select(cameFrom.key); },
      } : {})}
      leaveLabel={t('focus.leave')}
      onLeave={leaveFocus}
    />
  );
  const staleView = viewQ.isError || resting || leftOut === 'stopped';
  const pageShown = usePageShown();
  const early = useEarlyHead();
  useReportSeen({
    botKey, uid: bv?.uid ?? '', ...(listed?.uid === bv?.uid ? { report: listed?.report, wrote: listed?.wrote } : {}),
    on: pageShown && !covered && tab === 'activity' && !taskOver && !staleView && !logQ.isError && !viewQ.isPending,
    rows: logPage?.rows, readAt: logQ.dataUpdatedAt,
  });
  // While a Bot is read, or cannot be, the slim line and its way out stay.
  const lined = (body: ReactElement) => (focus ? <div className={s.pane} data-bot-pane="" data-focus="">{slimLine()}{body}</div> : body);
  // Its computer is known to be stopped and the Bot was never read here: that is said at once, with its Start, before the Bot is asked.
  const stoppedAt = !bot && hostEnv().browserPage === true ? computers.find((c) => c.id === parseBotKey(botKey)?.computerId && c.state === 'stopped') : undefined;
  if (stoppedAt) return lined(<div className={s.centeredState}><AwayNote computer={stoppedAt} off of="none" onRetry={() => void viewQ.refetch()} /></div>);
  const reading = lost === 'wait' || (!lost && (viewQ.isPending || (!row && !listLoaded)));
  // On a phone its face and name stand there while it is read, as they did on the way in.
  if (reading && early && !focus && !inPanel) return pageShown ? <early.Layer at={{ kind: 'bot', key: botKey }} /> : null;
  if (reading) return lined(<Late after={SHAPES_AFTER_MS}><Skeleton variant="detail" rows={6} /></Late>);
  // The error takes the pane only while this Bot was never read. After that a failed refresh (a refused one too) keeps the page as
  // last read, says so (`staleView`, in the notices, the read's own error under its Details), and leaves the message being written
  // and its files where they are. On the Messages tab the activity line says beside it that the browser is offline or the computer
  // not answering, when that is why.
  const unread = lost ? ('error' in lost ? lost : undefined) : viewQ.isError && !bot ? { error: viewQ.error, onRetry: () => void viewQ.refetch() } : undefined;
  if (unread) return lined(<ErrorState title={t('bot.loadError')} error={unread.error} onRetry={unread.onRetry} />);
  // Deleting takes the public link away first, and then the Bot itself could not be reached: not while nothing current is known of it.
  const noDelete = resting ? t('paused.why') : staleView && !listed ? t('bot.stale') : undefined;
  // The proxy answered in the computer's place: stopped, paused, locked or behind a password. The notice gives that reason and its
  // way on, as the error page does. One slow or missing answer is no such reason: the notice says the page may be out of date.
  const edge = viewQ.isError ? edgeSays(errorInfo(viewQ.error).code) : null;
  const computerSays = edge === 'stopped' || edge === 'paused' || edge === 'locked' || edge === 'password';
  // Stopped or paused: the line at the message box says that too. On a phone the notice is out of view there.
  const awayWhy = edge === 'stopped' || edge === 'paused' ? edge : undefined;
  // It starts again: nothing runs there yet, so the line does not say that work may go on.
  const comesUp = edge === 'starting' || edge === 'settingUp';
  if (!row || !bot) return lined(<NoBot away={lost && 'is' in lost ? lost : undefined} onBack={onAll ?? (() => select(undefined))} />);

  // The waiting card, drawn once: at the end of the thread on the Messages tab. The other tabs name what waits in one line, with the
  // way to it (askLine): nothing is allowed where the whole call is not seen.
  // Its choices wait while the page is offline: a decision then could not be sent. Send waits the same (Say). They wait too while
  // the turn that asks is being stopped, also when this page was left and opened again meanwhile; a Stop that failed, is not
  // known or did not match gives them back (stoppingNow).
  const gate = bot.gate;
  const gateChat = gate?.session && aiLink && tasksHome ? chatLink({ computer: tasksHome.computer, realm: tasksHome.realm, sid: gate.session, ...(tasksHome.at ? { id: tasksHome.at.id } : {}) }) : '';
  // The Bot's Allow everything setting itself (Settings > Behaviour, its switch focused, never changed): the header's button, a task's
  // approval card and the message box's menu open it.
  const openAllowSetting = () => {
    setSettingsFocus('allow-everything');
    openSettings('behaviour');
  };
  // A task's approval card offers it only while it is confirmed off for the Bot and all its tasks (not mixed or unknown), and the
  // message box holds no unconfirmed change of it (`autoSave`), nor Settings (`allowOpen`).
  const allowHeld = save.running || save.outcome === 'pending';
  const allowOpen = settingsLeaveOpen(save, settingsLast[`${bot.key}:${bot.uid}`], bot.guardrailRevision, thinkSave.running || filesSave.running);
  const allowAway = staleView || !online;
  const allowOffer = !staleView && !allowOpen && autoStateOf(bot) === 'off' &&!autoSave.running && autoSave.outcome !== 'pending' ? openAllowSetting : undefined;
  const place = waits.length > 1 && !(shownWaits?.k === 'own' && gateDecided)
    ? { n: waits.findIndex((x) => x.key === shownKey) + 1, of: waits.length, onPrevious: () => goBeside(-1), onNext: () => goBeside(1) }
    : undefined;
  // The Bot's own request, with its words: a conversation started anew counts from 1 again, so the number alone may be another one's.
  const ownDraftKey = `${cardKey}:${gate?.summary ?? ''}`;
  const gateCard = shownWaits?.k === 'task' ? (
    <TaskAskCard
      key={`task:${shownWaits.task.sessionId}`}
      ref={gateRef}
      task={shownWaits.task}
      ask={shownWaits.ask}
      botName={activityBotName(bot)}
      place={place}
      after={stood.before}
      home={tasksHome}
      readOnly={!online || Boolean(delegatesQ.error)}
      allowAll={allowOffer}
      onOpen={() => openTaskOver(shownWaits.task.sessionId)}
      onGone={askGone}
      onReady={cardDrawn}
      onShows={cardShows}
      onNotUsed={(view, answer) => keepUnused({ card: shownWaits.key, bot: botKey, gate: view, answer })}
      asked={cardAsked}
    />
  ) : asks && gate ? (
    <GateCard
      key={ownDraftKey} place={place} ref={gateRef} bot={bot} change={decide} armed={armed} sent={cardSent} onSent={onCardSent} asked={cardAsked} whole={whole}
      onOpen={gateChat ? () => go(gateChat) : undefined}
      onNotUsed={(answer) => keepUnused({ card: cardKey, bot: botKey, gate: gateViewOf(gate), answer })}
      unavailable={!online ? t('gate.offline') : stoppingNow ? t('line.stopping') : undefined}
    />
  ) : null;
  const waitCard = gateCard ? <DraftStore value={drafts}><DraftKey value={shownWaits?.k === 'own' ? ownDraftKey : ''}>{gateCard}</DraftKey></DraftStore> : gateCard;
  // The keyboard's card (gateRef) is the one that waits, else the last of the kept ones.
  const card = unused.length === 0 ? waitCard : (
    <>
      {unused.map((a, i) => (
        <KeptAnswer key={`unused:${a.n}`} ref={shownKey === '' && i === unused.length - 1 ? gateRef : undefined} gate={a.gate} answer={a.answer} onClose={() => { cardClosed.current = true; closeUnused(a.n); }} />
      ))}
      {waitCard}
    </>
  );
  // How many still wait (one just decided here waits no more), and the one in turn, in one line.
  const waitCount = allWaits.length - (asks && gateDecided ? 1 : 0);
  // The map shows everything that waits itself, once there is a list to draw it from (WorkTab).
  const saidByMap = mapOn && delegatesQ.data !== undefined;
  const inTurn = shownWaits?.k === 'own' && gateDecided ? waits.find((x) => x.k === 'task') : shownWaits;
  const inTurnView = inTurn?.k === 'task' ? gateViewOf(askGate(inTurn.ask)) : gate ? gateViewOf(gate, whole?.read) : null;
  const waitingFor = inTurnView ? { who: { name: activityBotName(bot), kind: inTurnView.kind, what: waitWhat(inTurnView) }, count: waitCount } : {};
  const status = statusOf(bot);
  // A paused chat app asks nothing (the Chat apps badge is hidden by the same fact), so its attention rows go while the channel settings
  // say paused: the Bot's view can be a refetch behind the pause (or a second writer's), and its Fix would open a tab with nothing to fix.
  const appsPaused = chanQ.chat?.settings?.paused === true;
  const attentionRows = appsPaused ? bot.attention.filter((a) => a.row !== 'channels') : bot.attention;
  const attention = attentionRows.length > 0;
  // The header's Give it a link shows only while links can be made; a closed door leaves the Link tab's reason. A door not read yet keeps it (the drawer says why).
  const primary = primaryOf(bot, attention, linkQ.link === null && (offerQ.data?.door ?? 'ready') === 'ready');
  const canExpect = bot.caps.botExpect;
  const editingKey = linkQ.link?.keys.find((k) => k.id === keyId) ?? null;
  const openTasks = delegatesQ.delegates.filter((d) => d.state !== 'closed').length;
  const places: Place<typeof tab>[] = [
    { id: 'activity', label: t('tab.activity'), sign: 'chat', waits: waitCount, unit: t('tab.appsUnit') },
    { id: 'work', label: t('tab.work'), sign: 'list', count: openTasks },
    { id: 'files', label: tf('tab'), sign: 'folder' },
    ...(feedTab ? [{ id: 'feed' as const, label: tFeed('row'), sign: 'feed' as const, waits: feedTab.waits, unit: t('tab.appsUnit') }] : []),
    // How many apps wait for the person. Telegram's privacy is a choice: it is not counted.
    { id: 'apps', label: t('tab.apps'), sign: 'plug', waits: (chanQ.chat?.channels ?? []).filter((c) => waitingOf(c, appsPaused).some((w) => w.kind !== 'privacy')).length, unit: t('tab.appsUnit'), ...(row.chatApps ? { marks: appMarks(row.chatApps, chanQ.chat?.channels, appsPaused, t) } : {}) },
    { id: 'link', label: t('tab.link'), sign: 'key' },
  ];
  // On a phone a place is a screen of its own: the browser's way back leads from it to the talk.
  const goPlace = (id: typeof tab) => setTabParam(id === 'activity' ? undefined : id, { replace: !phone || id === 'activity' });
  // An idle Bot's header says its tasks at work in place of Idle ("1 task needs approval · 1 working"). What moves in the header
  // is the Bot's picture alone, as on the conversation's line, smaller, while it or a task of its works as far as can be known.
  // From the confirmed Stop on the line says "Stopping…": the head does not say "Working" beside it.
  // It says "Working" for the Bot's own turn only: after a Stop its tasks run on, and the line at the message box names them.
  const headStatus = stoppingNow ? 'idle' as const : status;
  const headWorks = status === 'working' && !stoppingNow && conn === 'ok' && !staleView;
  const works = conn === 'ok' && !staleView && !stoppingNow && (status === 'working' || (status === 'idle' && bgWords !== null && (bgWords.kind === 'active' || bgWords.bg.working > 0)));
  // A plain press on a link to a section opens Settings here, through its opener (one history entry, which closing steps back over).
  const settingsHere = (section: string) => (e: Parameters<typeof plainPress>[0] & { preventDefault: () => void }) => {
    if (!plainPress(e)) return;
    e.preventDefault();
    openSettings(section);
  };
  const fixInApps = attention && attentionRows.every((a) => a.row === 'channels');
  // `gone` here and below: the drawer has asked by then (its `guardParams`), or what it was for is done.
  // A drawer closes itself only: a save may answer after the person went on to another Bot or drawer.
  const closeDrawer = () => {
    const now = live.current;
    if (!now.mounted || now.botKey !== botKey || now.drawer !== drawer) return;
    if (drawer === 'linkset' && now.search.win?.startsWith('bot-delete-link:')) {
      const query = new URLSearchParams(now.search);
      query.delete('win');
      query.delete('drawer');
      go(`${now.pathname}?${query.toString()}`, { gone: true, replace: true });
    } else setDrawer(undefined, { gone: true });
  };
  // The create of a link is done (Give it a link). A Bot with no key yet goes to the Link and keys tab in place of the
  // drawer's history entry (Back does not reopen the drawer), with the keys cue owed; keys already there close the
  // drawer as before. Nothing when the person has left this Bot or closed the drawer meanwhile.
  const linkDone = (forKey: string) => {
    const now = live.current;
    if (!now.mounted || now.botKey !== forKey || now.drawer !== 'link') return;
    if (now.link && now.link.keysKnown && now.link.keys.length > 0) {
      closeDrawer();
      return;
    }
    setKeysCue(keysCueFor(forKey, linkOpener.current));
    // The URL as it is now (the person may have changed a filter while the create ran): drawer out, tab=link, the rest kept.
    const next = new URLSearchParams();
    for (const [k, v] of Object.entries(now.search)) {
      if (k === 'drawer' || k === 'tab' || v === undefined) continue;
      next.set(k, typeof v === 'string' ? v : JSON.stringify(v));
    }
    next.set('tab', 'link');
    go(`${now.pathname}?${next.toString()}`, { replace: true, gone: true });
  };

  const { openComputer } = computerGoes(computer);
  // The Bot's own ⋯ holds its address and its computer too, and every conversation verb (the list's row menu
  // keeps only what is not about the conversation). Copy address is offered only once the Bot has one.
  const address = linkQ.link?.url || null;
  const goes: MenuEntry[] = [
    ...(address ? [{ id: 'copy', label: t('row.copyLink'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
    ...copyEntry(botCopies({ id: bot.id, uid: bot.uid, name: bot.name, computerId: computer?.id })),
    ...(openComputer ? [{ id: 'computer', label: t('row.openComputer'), icon: 'computer' as const, onAction: openComputer }] : []),
    ...botLogs(computer, botKey, linkQ.data === undefined ? undefined : linkQ.link),
  ];
  // Consistent header on every tab: one primary/secondary button, everything else in one frameless ⋯ menu.
  // On the Activity tab Stop is the activity line's (at its end, on screen on a phone, also while the Bot waits for the
  // person): the header's main button stays put while turns come and go. Elsewhere, and wherever the line cannot carry it, the header has it: one Stop
  // for a running turn, always (stopPlace). Only a turn the view names can be stopped (the confirm sends that turn, and the
  // Bot says whether it still ran).
  // On the web Settings keeps its place on every tab, unless Fix goes to the same settings; the terminal has room for one button.
  const stopAt = stopPlace({ online, turn: bot.turnRunning && !!bot.turnId, messages: tab === 'activity', stopping: stoppingNow, line: line?.k ?? null });
  const mainIsStop = stopAt === 'header';
  // Groups that ask to join: said in the Chat apps list, its first rows. One count for the button and the menu.
  const onlyGroups = fixInApps && attentionRows.every((a) => a.key === 'chatwait');
  const groupsAsk = Math.max(1, row?.chatsWaiting ?? 1);
  // On the Chat apps tab the list itself says what to fix, with its action, once it does: it is a read of its own, which can
  // fail or be older than the Bot's. On a phone the ⋯ holds Give it a link, so it takes no line of the header.
  const listSays = (chanQ.chat?.channels ?? []).some((c) => waitingOf(c, appsPaused).some((w) => !onlyGroups || w.kind === 'requested'));
  const saidHere = web && fixInApps && tab === 'apps' && listSays;
  const mainIsFix = !mainIsStop && primary === 'fix' && !saidHere;
  // Fix opens the settings at the model, where Settings goes too: one button for it.
  const fixIsSettings = mainIsFix && !fixInApps;
  const linkOpen = primary === 'link' && tab !== 'link';
  const mainIsLink = !mainIsStop && !mainIsFix && linkOpen && !phone;
  const mainIsSettings = !web && !mainIsStop && !mainIsFix && !mainIsLink;
  const topEntries: MenuEntry[] = [
    // Where the talk's outline has no margin to stand in, the menu opens it.
    ...(outlineHidden && tab === 'activity' ? [{ id: 'outline', label: t('bot.outline'), icon: 'menu' as const, onAction: () => { window.dispatchEvent(new Event(OUTLINE_SHOW)); } }] : []),
    ...(canFocus ? [{ id: 'focus', label: t('focus.enter'), icon: 'maximize' as const, shortcut: 'f', onAction: () => onFocused(true) }] : []),
    ...(!web && !mainIsSettings ? [{ id: 'settings', label: t('bot.settingsButton'), icon: 'sliders' as const, shortcut: 's', onAction: () => openSettings('model') }] : []),
    ...(!mainIsFix && primary === 'fix' && !saidHere ? [{ id: 'fix', label: web && onlyGroups ? t('bot.primary.groupWaiting', { count: groupsAsk }) : fixInApps ? t('bot.primary.fixApps') : t('bot.primary.fix'), icon: 'warn' as const, onAction: () => (fixInApps ? setTabParam('apps') : openSettings('model')) }] : []),
    ...(phone && linkOpen ? [{ id: 'give-link', label: t('link.give'), icon: 'link' as const, onAction: () => setDrawer('link') }] : []),
  ];
  // An agent too old for these says why on each item (the band above says it in full).
  const menu: MenuEntry[] = [
    ...(topEntries.length > 0 ? [...topEntries, '-' as const] : []),
    ...(goes.length > 0 ? [...goes, '-' as const] : []),
    ...exportEntry,
    { id: 'reset', label: t('conv.reset'), icon: 'reload', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => { setRestartFor(null); setConfirm('reset'); } },
    { id: 'forget', label: `${t('conv.forget')}…`, icon: 'x', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => setConfirm('forget') },
    { id: 'purge', label: t('conv.purge'), icon: 'trash', tone: 'danger', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => setConfirm('purge') },
    '-',
    { id: 'delete', label: t('danger.delete'), icon: 'trash', tone: 'danger', isDisabled: !canExpect || noDelete !== undefined, disabledReason: canExpect ? noDelete : t('menu.needsUpdate'), onAction: () => setConfirm('delete') },
  ];

  // What the Fix button is for, on the header's first line: the first attention line of the place the button
  // opens (a chat app's for Chat apps, the model's or the checker's for the settings). A group asking to join names itself
  // on its button ("A group is waiting", "2 groups are waiting"), so it adds no line.
  const firstWhy = fixInApps ? attentionRows.find((a) => a.key === 'chatapp') : attentionRows.find((a) => a.key === 'provider' || a.key === 'checker');
  const why =
    primary !== 'fix' || !firstWhy
      ? null
      : firstWhy.key === 'chatapp'
        ? t(`bot.why.${firstWhy.why ?? 'auth_failed'}`)
        : firstWhy.key === 'provider' || firstWhy.key === 'checker'
          ? t(`bot.why.${firstWhy.key}`)
          : null;
  // With the reason said beside the name, the button says only "Fix" (its name keeps where it goes), so the header keeps its
  // two rows at 1350 px.
  // The label is drawn by t() inside the button; count is read only by the waiting-groups plural.
  const fixButton = (full: 'bot.primary.fix' | 'bot.primary.fixApps' | 'bot.primary.groupWaiting', onPress: () => void, count = 1) =>
    why ? (
      <Button key="primary" data-header-fold="fix" onPress={onPress} aria-label={t(full, { count })}>
        {t('bot.primary.fixShort')}
      </Button>
    ) : (
      <Button key="primary" data-header-fold="fix" onPress={onPress}>{t(full, { count })}</Button>
    );
  const primaryButton =
    // The waiting card is on screen: it is the one place to decide, so the header offers no second button.
    primary === 'fix' ? (
      // A chat app is fixed in the Chat apps tab (the model settings hold nothing for it); anything else in the settings.
      fixInApps ? (
        fixButton(
          onlyGroups ? 'bot.primary.groupWaiting' : 'bot.primary.fixApps',
          () => setTabParam('apps'),
          // One group or several: the count is the list row's, the number its Chat apps cell says (one until the list has it).
          groupsAsk,
        )
      ) : (
        fixButton('bot.primary.fix', () => openSettings('model'))
      )
    ) : primary === 'link' && tab !== 'link' ? (
      // The Link tab offers its own Give it a link: the header does not say it twice.
      <Button key="primary" icon="link" onPress={() => setDrawer('link')}>
        {t('link.give')}
      </Button>
    ) : null;

  const settingsButton = (
    <Button key="settings" data-header-fold="settings" variant="secondary" chip={false} icon="sliders" aria-keyshortcuts="S" aria-label={t('bot.settingsButton')} onPress={() => openSettings('model')}>
      {t('bot.settings')}
    </Button>
  );

  // The hosting popover names the server and realm, each a link to where it lives, then the computer in a sentence.
  const hostLabel = computer?.placement ? serverDisplay(computer.placement).label : null;
  const hostPage = pagesOf.server(computer?.id, computer?.placement?.id) ?? computerLinks.servers;
  const metaMore = [hostLabel, realm ? realm.name : null].filter((x): x is string => x !== null);
  const metaMoreBody = (
    <>
      {metaMore.length > 0 && (
        <span className={s.metaGroup}>
          {hostLabel ? (
            <ServerHover computer={computer?.id}><PageLinkTo href={hostPage} variant="plain" plain>
              <Tag sign={{ pixel: 'server' }}><bdi>{hostLabel}</bdi></Tag>
            </PageLinkTo></ServerHover>
          ) : null}
          {realm && (
            <RealmHover realm={realm.id}><Link href={botLinks.byRealm(realm.id)} variant="plain"><Tag sign={{ icon: 'realm' }}>{realm.name}</Tag></Link></RealmHover>
          )}
        </span>
      )}
      {computer && (
        <>
          {/* One sentence with the name as text: a link inside it split it into columns in the terminal ("This Bot / runs on").
              The computer chip in the header is the link. */}
          <p className={s.help}>{tp('bot.hostingBody', { computer: computer.name })}</p>
          <RowNote>{t('bot.defaultHelp')}</RowNote>
        </>
      )}
    </>
  );
  const hosting = (computer || realm) && (
    <Popover
      label={t('bot.hostingTitle')}
      title={t('bot.hostingTitle')}
      trigger={<IconButton icon="info" size="sm" label={t('bot.hostingTitle')} />}
      isOpen={hostingOpen}
      onOpenChange={setHostingOpen}
    >
      {metaMoreBody}
    </Popover>
  );
  // The model by its one name (core plan.planModelName for a plan's model), as the lists and cards say it.
  const savedAgy = bot?.lead?.delegatedAgent === 'antigravity';
  const savedName = plan.planModelName(plan.planSpec(savedAgy ? 'antigravity' : 'claude', bot?.lead?.delegatedModel ?? ''));
  const savedOrdinary = bot?.lead?.backend === 'llm';
  const levelNext = bot ? levelWaits(bot, { models, plans }, levelOwn) : null;
  const nextTag = switchesTo || agentNext !== null || modelNext !== null || (savedOrdinary && ordinary !== null)
    ? levelNext ? t('runs.tag.next.modelLevel', { model: savedOrdinary ? modelLabel : savedName, level: levelName(levelNext) })
      : t('runs.tag.next.model', { model: savedOrdinary ? modelLabel : savedName })
    : null;
  const modelText = runsUnread
    ? t('runs.tag.unknown')
    : onClaude
      ? plan.planModelName(plan.planSpec(onAgy ? 'antigravity' : 'claude', claudeModel ?? ''))
      // The name the computer's own list gives it ("Hoody Fast"); its bare id only while that list is not read.
      : ordinary !== null ? models.find((m) => m.spec === ordinary)?.label || specLabel(ordinary)
        : models.find((m) => m.spec === bot?.model)?.label || modelLabel;
  const purpose = web ? shownWords(jobShown(bot.role)) : '';
  const workingTask = web && conn === 'ok' && !staleView && !delegatesQ.error
    ? taskList?.find((task) => task.state === 'working' && shownWords(task.title) !== '')
    : undefined;
  const doing = workingTask ? shownWords(workingTask.title) : '';
  const lives = (
    <>
      {computer ? (
        <span className={s.metaGroup}>
          <span aria-hidden="true"><CountryFlag code={computer.flag} computer={computer.id} /></span>
          <ComputerLink name={computer.name} id={computer.id} variant="nav" />
          {hosting}
        </span>
      ) : hosting}
    </>
  );
  const thinks = (
    <>
      <Link href={botLinks.settings(botKey, runsUnread || onClaude || nextTag ? 'runs' : undefined)} variant="nav" onClick={settingsHere(runsUnread || onClaude || nextTag ? 'runs' : 'model')}>
        <SignText sign={{ pixel: 'ai' }}>{modelText}</SignText>{!runsUnread && !onClaude && <SpeedBars spec={ordinary ?? modelSpec} within />}
      </Link>
      {/* A saved Runs on that waits for the next conversation: what it switches to, beside what runs now. */}
      {nextTag !== null && (
        <Link href={botLinks.settings(botKey, 'runs')} variant="nav" onClick={settingsHere('runs')}>{nextTag}</Link>
      )}
    </>
  );
  const allows = (
    <>
      {/* Allow everything: the setting's name and state (Mixed or Unknown while a task has not confirmed); it opens the setting
          itself (Behaviour, the switch focused) and never changes it. Saving… / Unconfirmed: a change the header's former switch
          held over a reload. */}
      <AutoApprove bot={bot} save={autoSave} open={allowOpen} onOpen={openAllowSetting} />
    </>
  );
  // The terminal keeps its facts in its header; on the web they stand behind the Bot's job (About), each opening its setting.
  const meta = web ? undefined : <>{lives}{thinks}{allows}</>;
  // Its tasks and its computer stand beside the place where there is room, and give way to Details and the Feed.
  // The map of its tasks takes the whole width, and what waits is answered on it.
  const beside = web && !focus && !sideNarrow && !(tab === 'activity' && besides) && !staleView && !mapOn;
  const aboutRows: AboutRow[] = [
    ...(purpose ? [{ id: 'job', label: t('place.job'), value: <Link href={botLinks.settings(botKey, 'behaviour')} variant="nav" onClick={settingsHere('behaviour')}>{purpose}</Link> }] : []),
    { id: 'model', label: t('model.title'), value: thinks },
    { id: 'allowed', label: t('place.allowed'), value: allows },
    ...(realm ? [{ id: 'realm', label: t('col.realm'), value: <RealmHover realm={realm.id}><Link href={botLinks.byRealm(realm.id)} variant="nav">{realm.name}</Link></RealmHover> }] : []),
    ...(hostLabel ? [{ id: 'server', label: t('place.server'), value: <ServerHover computer={computer?.id}><PageLinkTo href={hostPage} variant="nav" plain>{hostLabel}</PageLinkTo></ServerHover> }] : []),
  ];
  const aboutBot = web && !phone && (
    <About name={bot.name} job={purpose} rows={aboutRows}>
      {!beside && computer && <Machine computer={computer} />}
      {computer && <p className={s.help}>{tp('bot.hostingBody', { computer: computer.name })}</p>}
    </About>
  );

  // The pane's notices: pinned between the header and the tabs, or, on the Activity tab where the pane says so
  // (paneLayout notesInDock: the terminal, whose thread opens at its end), in the tab's dock with the chat box.
  // A Bot that cannot be read has one notice about its computer already.
  // A phone opens the messages at their end, with everything above the tabs scrolled away: there the line stands at the chat box,
  // and can be closed. Not while a request waits: its card needs that room, and is answered first.
  const aloneDocked = onPhone && tab === 'activity' && waits.length === 0 && aloneClosed !== botKey && !notesInDock(true);
  const aloneLine = alone.out && !aloneWaits && !staleView && computer ? <WorkAlone key={computer.id} computer={computer} computers={computers} login={alone} onShown={onAloneLine} onClose={aloneDocked ? () => setAloneClosed(botKey) : undefined} /> : null;
  // The Files tab says itself that the computer is stopped, and what that means for the files.
  const saidByFiles = tab === 'files' && leftOut === 'stopped' && !resting;
  // On the Messages tab in a browser, a computer that is off or does not answer, and the Bot's own limit, are said at the chat box, as in
  // an agent's chat (BotStop). Other failures of the read keep the notice with their own reason.
  const atBox = hostEnv().browserPage === true && tab === 'activity';
  const isOff = leftOut === 'stopped' || edge === 'stopped';
  // No answer arrived at all, and it is not this browser that is offline.
  const noAnswer = viewQ.isError && online && errorInfo(viewQ.error).status === null && errorInfo(viewQ.error).code !== 'CANCELLED';
  const awayNote = atBox && computer && staleView && !resting && (isOff || noAnswer)
    ? <AwayNote computer={computer} off={isOff} onRetry={() => void viewQ.refetch()} /> : null;
  const offHere = hostEnv().browserPage === true && isOff && !resting && (tab === 'work' || tab === 'apps' || tab === 'link') ? computer : undefined;
  const pausedNote = atBox && !awayNote && bot.pausedAtLimit
    ? <StateNote kind="paused" title={t('bot.pausedTitle')} text={bot.autonomy ? t('bot.pausedBodyCount', { used: bot.autonomy.used, max: bot.autonomy.max }) : t('bot.pausedBody')} /> : null;
  const limitNote = !awayNote && bot.dayLimit != null && holdsForToday(bot.spendToday) ? <SpendNote bot={bot} onChangeLimit={() => openSettings('guardrails')} /> : null;
  const tasksRunOn = ranOn?.bot === botKey && !bot.turnRunning ? delegatesQ.delegates.filter((d) => d.state === 'working' || d.state === 'waiting').length : 0;
  // In the conversation it stands at the message box, or on top of the panel beside it (ActivityTab); a terminal says it only there.
  const updateNote = beside || !web || tab === 'activity' ? null : update;
  const hasNotes = updateNote !== null || tasksRunOn > 0 || (aloneLine !== null && !aloneDocked) || (staleView && !saidByFiles && !awayNote) || (bot.pausedAtLimit && !atBox) || (limitNote !== null && !atBox) || !canExpect || action.outcome === 'pending' || stopTurn.outcome === 'pending' || (stopTurn.outcome === 'done' && stopTurn.data?.matched === false) || ['pending', 'failed', 'stale', 'not_sent'].includes(autoSave.outcome) || thinkSave.outcome === 'pending';
  // Focus mode has nothing but the slim line above the conversation: there they stand at the chat box too, on a phone in sight.
  const notesDocked = focus || notesInDock(tab === 'activity');
  const notes = (
    <>
      {updateNote && <UpdateRow update={updateNote} />}
      {resting && (
        <Band size="table" tone="warn" /* noDetails: nothing failed; the Bot rests, and the list of its computer has Resume */ actions={<TextButton onPress={onAll ?? (() => select(undefined))}>{t('bot.backToList')}</TextButton>}>
          {t('paused.why')}
        </Band>
      )}
      {/* On the Bot's other pages a stopped computer has its Start too: "Try again" could not help. */}
      {offHere && <div className={s.offHere}><AwayNote computer={offHere} off of="page" onRetry={() => void viewQ.refetch()} /></div>}
      {staleView && !resting && !saidByFiles && !awayNote && !offHere && (
        <Band size="table" tone="warn" error={viewQ.error} actions={<TextButton onPress={() => void viewQ.refetch()}>{t('action.tryAgain')}</TextButton>}>
          {computerSays ? undefined : t('bot.stale')}
        </Band>
      )}
      {!atBox && limitNote}
      {bot.pausedAtLimit && !atBox && (
        <OutcomeBanner
          kind="stale"
          title={t('bot.pausedTitle')}
          body={bot.autonomy ? t('bot.pausedBodyCount', { used: bot.autonomy.used, max: bot.autonomy.max }) : t('bot.pausedBody')}
        />
      )}
      {!canExpect && (computer
        ? <AgentTooOld computer={computer} words={t('bot.needsUpdate')} onReady={() => void viewQ.refetch()} {...(bot.turnRunning ? { works: bot.name } : {})} />
        : <Band size="table">{t('bot.needsUpdate')}</Band>)}
      {action.outcome === 'pending' && <OutcomeBanner kind="pending" onCheck={() => action.readBack()} onDismiss={() => { const rows = action.held() ?? []; stopAction.ask(() => action.dismissShown(rows)); askTracking('bot-track-action'); }} dismissWarned />}
      {stopTurn.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('bot.stopUnknown')} onCheck={() => stopTurn.readBack()} onDismiss={() => { const rows = stopTurn.held() ?? []; stopStop.ask(() => stopTurn.dismissShown(rows)); askTracking('bot-track-stop'); }} dismissWarned />}
      {stopTurn.outcome === 'done' && stopTurn.data?.matched === false && <Band size="table">{t('bot.stopEnded')}</Band>}
      {tasksRunOn > 0 && (
        <Band size="table" actions={tab === 'work' ? undefined : <TextButton onPress={() => goPlace('work')}>{t('bot.stopSeeTasks')}</TextButton>} onDismiss={() => setRanOn(null)}>
          {t('bot.stopRunOn', { count: tasksRunOn })}
        </Band>
      )}
      <AutoApproveNote save={autoSave} />
      <LevelNote save={thinkSave} />
      {!aloneDocked && aloneLine}
    </>
  );

  // Details stands beside the talk: from another place its button leads there and opens it.
  const toDetails = () => {
    if (tab === 'activity') { setDetails(!detailsOpen, detailsOpen ? 'toggle' : 'panel'); return; }
    setTabParam(undefined, { replace: !phone });
    setDetails(true, 'panel');
  };

  // One state: what has to be put right says more than the state it leaves the Bot in.
  const statePills = web && why ? <StatusPill tone="warn" icon="warn">{why}</StatusPill> : (
    <>
      <StatePill bot={bot} tasks={taskList} />
      {why && (
        <>
          {' '}
          <StatusPill tone="warn" icon="warn">{why}</StatusPill>
        </>
      )}
    </>
  );

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc is handled before ListDetailPage would leave the Bot. Portalled dialogs own their keys.
    <div ref={paneRef} className={web ? `${s.pane} ${look.chat} ${CHAT_GROUND}${focus ? '' : ` ${desk.desk}`}` : s.pane} data-bar-in={web && !focus ? 'pane' : undefined} data-side={beside ? '' : undefined} data-screen={(onPhone || inPanel) && phone && !focus && tab === 'activity' ? '' : undefined} data-bot-pane="" data-chat-room="" data-focus={focus ? '' : undefined} {...(hostEnv().browserPage === true ? { onKeyDownCapture: () => { byKeyboard.current = true; onTouched?.(); }, onPointerDownCapture: () => { byKeyboard.current = false; onTouched?.(); } } : {})} onKeyDown={(event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || focus || !event.currentTarget.contains(event.target as Node) || overlayOpen()) return;
      // The Feed at the side stays until it is closed: Esc closes it only where the keyboard is in it, never from the chat box.
      const inSide = siding && (event.target as Element).closest('[data-feed-panel]') !== null;
      if (!inspecting && !inSide) return;
      event.preventDefault();
      event.stopPropagation();
      if (inspecting) closeInspector(); else setSide(false);
    }}>
      {web && !focus && <div className={desk.plate} data-chat-ground={tab === 'activity' ? '' : undefined} aria-hidden="true" />}
      {focus ? slimLine(<BotMark name={bot.name} size="header" live={works} />, statePills) : phone ? (
        <BotHead
          bot={{ name: bot.name, status: headStatus, works: headWorks, why, computer, realm }} rows={aboutRows}
          onBack={onAll} waiting={needing.length}
          main={mainIsStop ? <IconButton icon="stop" label={t(stoppingNow ? 'line.stopping' : 'bot.stop')} onPress={stopNow} /> : mainIsFix ? primaryButton : null}
          menu={[{ id: 'details', label: t('details.open'), icon: 'panel-right', onAction: toDetails }, '-', ...tidy(menu, ['focus', 'computer'])]}
        />
      ) : web ? (
        <BotLead
          bot={{ name: bot.name, status: headStatus, works: headWorks, why, computer, realm }} about={aboutBot}
          main={mainIsStop
            ? <Button key="stop" variant="secondary" chip={false} icon="stop" onPress={stopNow}>{t(stoppingNow ? 'line.stopping' : 'bot.stop')}</Button>
            : (mainIsFix || mainIsLink) && primaryButton}
          panelOpen={inspecting} onPanel={toDetails}
          menu={<>
            {/* Settings and its Feed stand in the line of places below; here is only the way to have the Feed beside the talk. */}
            <HeadCompact.Provider value>{agentHint}</HeadCompact.Provider>
            <NamedMenu about={{ name: bot.name, mark: <Figure name={bot.name} /> }} items={[
              ...(canSide && tab === 'activity' ? [{ id: 'feed-side', label: siding ? tFeed('side.close') : tFeed('side.menu'), icon: 'page-feed' as const, onAction: toggleSide }, '-' as const] : []),
              ...tidy(menu, ['computer']),
            ]} />
          </>}
        />
      ) : <DetailHeader
        className={s.head}
        title={bot.name}
        titleFacts={purpose || doing ? {
          rows: [
            ...(purpose ? [{ label: t('behaviour.role'), value: purpose }] : []),
            ...(doing ? [{ label: t('tab.work'), value: doing }] : []),
            { label: t('model.title'), value: modelText },
          ],
        } : undefined}
        leading={<BotMark name={bot.name} size="header" live={works} />}
        status={statePills}
        meta={meta}
        actions={
          <>
            {mainIsStop ? (
              <Button key="stop" variant="secondary" chip={false} icon="stop" onPress={() => setConfirm('stop')}>
                {t('bot.stop')}
              </Button>
            ) : mainIsFix || mainIsLink ? (
              primaryButton
            ) : settingsButton}
            {/* Details stays on the header on the Activity tab, whatever else the header holds: the keyboard comes back to it. */}
            {tab === 'activity' && (
              <Button
                // A new button per close in the terminal, one persistent button on the web.
                key={takesKeyboard(true) ? `details-${closedHere}` : 'details'}
                data-header-fold="details"
                data-details-toggle
                variant="ghost"
                aria-label={detailsOpen ? t('details.close') : t('details.open')}
                pressed={detailsOpen}
                // eslint-disable-next-line jsx-a11y/no-autofocus -- terminal only (takesKeyboard): return to the button that opened Details
                autoFocus={takesKeyboard(closedHere > 0)}
                onPress={() => setDetails(!detailsOpen, detailsOpen ? 'toggle' : 'panel')}
              >{t('details.open')}</Button>
            )}
          </>
        }
        menu={menu}
      />}


      <PendingMessages botKey={botKey} tasks={delegatesQ.delegates} openId={msgTask?.sessionId} />

      {!focus && !web && <Tabs
        label={bot.name}
        param="tab"
        sticky
        className={s.tabsInset}
        items={[
          { id: 'activity', label: t('tab.activity'), badgeUnit: () => t('tab.appsUnit'), ...(waitCount > 0 ? { badge: waitCount, badgeTone: 'attention' as const } : {}) },
          { id: 'work', label: openTasks > 0 ? `${t('tab.work')} · ${openTasks}` : t('tab.work') },
          { id: 'files', label: tf('tab') },
          ...(feedTab ? [{ id: 'feed', label: tFeed('row'), badgeUnit: () => t('tab.appsUnit'), ...(feedTab.waits > 0 ? { badge: feedTab.waits, badgeTone: 'attention' as const } : {}) }] : []),
          // Every chat app the Bot can use as its mark: connected ones in ink with their state, the others grey (tabApps.ts).
          { id: 'apps', label: t('tab.apps'), ...(row.chatApps ? { marks: appMarks(row.chatApps, chanQ.chat?.channels, appsPaused, t) } : {}) },
          { id: 'link', label: t('tab.link') },
        ]}
      />}
      {!focus && web && (
        <Places label={bot.name} value={tab} onChange={goPlace} places={places} settings={{ label: t('bot.settings'), name: t('bot.settingsButton'), onPress: () => openSettings('model') }} end={!phone && !beside && computer && <Machine computer={computer} />} />
      )}
      {beside && <BotSide update={update} bot={bot} computer={computer} computers={computers} tasks={taskList} stale={Boolean(delegatesQ.error) || !online} failed={Boolean(delegatesQ.error)} files={botFiles} onTask={openTaskOver} shown={tab} reach={<Reach
        key={bot.key} linkFailed={linkQ.data === undefined && Boolean(linkQ.error)} bot={bot} channels={chanQ.chat?.channels} failed={Boolean(chanQ.error)} paused={appsPaused}
        link={linkQ.data === undefined ? undefined : linkQ.link ?? null} offer={offerQ.data} mine={mine}
        onAdd={(kind) => reachApp('new', { kind })} onApp={(id, at) => reachApp(id, { at })}
        onGiveAddress={() => setDrawer('link')} onNewKey={() => setDrawer('key')} linkHref={botLinks.tab(bot.key, 'link')}
      />} />}

      {hasNotes && !notesDocked && <div className={`${s.pinned} ${desk.notes}`}>{notes}</div>}

      {/* Off Messages, what waits is one line with the way to its card. */}
      {tab !== 'activity' && ((waitCount > 0 && !saidByMap) || unused.length > 0) && (
        <div className={`${s.askLine} ${desk.ask ?? ''}`}>
          <NeedsBar gates={[]} {...(waitCount > 0 && !saidByMap ? waitingFor : { says: t('gate.notUsedLine', { bot: activityBotName(bot) }) })} onShow={showCard} wide flush={hostEnv().browserPage === true} />
        </div>
      )}


      <MadeProvider value={madeHere}>
      <div ref={bodyRef} data-pane-tab={tab} data-own-title={web && !focus && ['work', 'link', 'files'].includes(tab) ? 'cards' : undefined}
        data-opener={tab === 'activity' && hostEnv().browserPage === true && focus && !detailsOpen && !siding ? '' : undefined}
        className={tab === 'activity' ? s.paneBody : `${s.paneBody} ${s.cards}`}>
        {tab === 'activity' && (
          <MessageFacts bot={bot} computer={computer} tasks={taskList} reached={conn === 'ok' && !staleView && !delegatesQ.error} channels={chanQ.chat?.channels}>
          <ActivityTab
            // One Bot's thread: a Bot change remounts it, so it opens at the end whatever the last Bot's reader did.
            key={botKey}
            page={botSource.page()}
            tail={tail?.text ?? null}
            // A reply whose stream cannot be trusted now (offline, reconnecting, the computer not answering) is not drawn as
            // being written: no caret, no "is replying".
            tailDone={!writing || conn !== 'ok'}
            placeOf={placeOf}
            taskFacts={taskFacts}
            loading={logQ.isPending}
            error={logQ.isError}
            errorDetail={logQ.error}
            onRetry={() => void logQ.refetch()}
            loadingOlder={loadOlder.running}
            olderFailed={loadOlder.outcome === 'failed'}
            onOpenArchive={() => setDrawer('archive')}
            exporter={<BotExport key={bot.uid} botKey={botKey} name={bot.name} />}
            onLoadOlder={() => {
              const before = logPage?.rows[0]?.seq;
              if (before === undefined) return;
              void loadOlder.run({ before }).then((r) => {
                const got = r.data;
                if (r.outcome === 'done' && got) setOlder((cur) => ({ key: olderKey, rows: [...got.rows, ...(cur && cur.key === olderKey ? cur.rows : [])], hasOlder: got.hasOlder }));
              });
            }}
            bot={bot}
            computerName={computer?.name}
            onUseFree={canExpect && bot.lead ? free : undefined}
            row={row}
            link={linkQ.link}
            onOpenSettings={openSettings}
            onGiveLink={() => setDrawer('link')}
            onOpenLink={() => setTabParam('link')}
            onOpenApps={() => setTabParam('apps')}
            appsPaused={appsPaused}
            tasks={delegatesQ.data ? delegatesQ.delegates : undefined}
            onMessageTask={(d) => openMsg(d.sessionId)}
            card={card ?? undefined}
            onAskCard={askCard}
            // Its own card says the decision while it stands; the next request's card has the line above it.
            decided={decided && shownWaits?.k !== 'own' ? <Decision kind={decided} botKey={botKey} /> : undefined}
            stopped={awayNote ?? limitNote ?? pausedNote ?? undefined}
            notes={notesDocked && hasNotes ? <>{notes}{aloneDocked && aloneLine}</> : aloneDocked ? aloneLine : undefined}
            waiting={waiting}
            waitingFor={waitingFor}
            working={bot.turnRunning}
            alertTip={waitCount > 0 || unused.length > 0 ? 'never' : works ? 'now' : undefined}
            line={(awayWhy || comesUp) && line?.k === 'unreachable' ? { ...line, ...(awayWhy ? { why: awayWhy } : { work: false }) } : line}
            turnAt={turnAt}
            work={{
              tasks: taskList,
              busyCount: bot.tasksBusy,
              stale: Boolean(delegatesQ.data && delegatesQ.error),
              readAt: delegatesQ.dataUpdatedAt,
              unreadFailed: Boolean(!delegatesQ.data && delegatesQ.error),
              taskHref: taskOverHref,
              onOpenTask: openTaskOver,
              aiHref: (sid) => (aiLink && tasksHome ? chatLink({ computer: tasksHome.computer, realm: tasksHome.realm, sid, ...(tasksHome.at ? { id: tasksHome.at.id } : {}) }) : ''),
              tasksHref: botLinks.tab(botKey, 'work'),
            }}
            leaving={leaving}
            waits={sent?.state === 'queued' ? sent : null}
            saidAt={sent && !sent.found ? sent.at : null}
            onStop={stopAt === 'line' ? stopNow : undefined}
            // As its row on the Tasks tab offers it: not offline, not on an out-of-date list, not while a stop's outcome is unknown.
            onStopTask={online && !delegatesQ.error && stopDelegate.outcome !== 'pending' ? (sid) => { setStopAsked({ bot: botKey, task: sid }); openTaskOver(sid); } : undefined}
            details={detailsOpen}
            panel={{ host: sideHost, folder: botFolder, computers, asked: sideAsked, links: talkLinks }}
            onDetails={(open) => setDetails(open, open ? 'panel' : 'toggle')}
            onFeed={openFeed}
            update={beside ? null : update}
            side={siding ? { feed: feedParam ?? '', onFeed: onTabFeed, onTab: toFeedTab, onClose: () => setSide(false) } : undefined}
            revealRef={revealDetails}
            composer={<Say key={`${botKey}:${bot.uid}`} bot={bot} botKey={botKey} fileCap={fileCap} leadFiles={leadFiles} adds={{ folder: botFolder, computers, onSettings: openSettings, ...(canExpect ? { onRestart: () => { setRestartFor(null); setConfirm('reset'); }, save: filesSave } : {}) }} rows={logPage?.rows} viewAt={viewQ.dataUpdatedAt} onReadView={() => void viewQ.refetch()} onOpenVoiceSettings={() => openSettings('voice')} stale={staleView} openingOver={openingOver} onAskCard={waiting ? askCard : undefined} blind={runsUnread || onClaude ? null : blindModel(models, ordinary ?? modelSpec ?? bot.model)} onSent={setSent} onLeaving={setLeaving} next={nextTag} model={{ model: { label: runsUnread ? '' : modelText, provider: providerOf(onClaude ? claudeModel ?? '' : modelSpec ?? bot.model, onClaude ? (onAgy ? 'antigravity' : 'claude') : '') }, onOpen: () => openSettings(runsUnread || onClaude ? 'runs' : 'model') }} allow={web && <BotAllow bot={bot} tasks={delegatesQ.delegates} allow={allow} isHeld={allowHeld} open={allowOpen} isAway={allowAway} onAll={() => setAllowAsked(botKey)} onSettings={openAllowSetting} />} think={hasThink({ bot, models, plans, takes: levelOwn }) && <BotThink bot={bot} models={models} plans={plans} takes={levelOwn} save={thinkSave} />} />}
          />
          </MessageFacts>
        )}
        {tab === 'link' && (
          <LinkTab
            // One Bot's tab: a Bot change remounts it, so a cue taken for the last Bot (its mark, timer and focus job) ends there.
            key={botKey}
            bot={bot}
            botKey={botKey}
            link={linkQ.link}
            loading={linkQ.isPending}
            offer={offerQ.data}
            fresh={fresh !== null && fresh.bot === botKey ? fresh : null}
            onDropSecret={dropFresh}
            patch={patchLink}
            panic={panic}
            revokeAll={revokeAll}
            heldDeletes={{ botKey, uid: ctx.uid, ids: heldLinkDeletes }}
            linkHeld={repoint.running || repoint.outcome === 'pending' || deleteLink.running || deleteLink.outcome === 'pending'}
            rotate={rotate}
            keyChange={keyChange}
            accessCap={accessCap}
            onOpenLinkDrawer={() => setDrawer('link')}
            onOpenLimits={() => setDrawer('linkset')}
            onOpenRepoint={() => setDrawer('repoint')}
            onNewKey={() => setDrawer('key')}
            onEditKey={(id) => setDrawer(`key:${id}`)}
            onRotated={(secret, name) => {
              // This render's Bot is the one the rotate was sent for; another Bot's page never shows its key.
              if (botRef.current === botKey) setFresh({ bot: botKey, secret, name });
            }}
            keysCue={keysCue !== null && keysCue.key === botKey ? keysCue : null}
            onKeysCueSeen={() => setKeysCue(null)}
            chatApps={{ channels: chanQ.chat?.channels, paused: appsPaused, reading: chanQ.isPending }}
            onAppSettings={openAppSettings}
            peers={<BotPeers bot={bot} botKey={botKey} computers={computers} />}
          />
        )}
        {tab === 'apps' && <ChatAppsTab bot={bot} channels={chanQ.chat?.channels} settings={chanQ.chat?.settings} loading={chanQ.isPending} change={chanChange} pause={chanPause} settingsOf={appSettings} />}
        {/* Opened from the card beside another place: the app's window alone, over that place. */}
        {/* The address says it: after a reload the window stands there again. */}
        {tab !== 'apps' && appParam !== undefined && <ChatAppsTab bot={bot} channels={chanQ.chat?.channels} settings={chanQ.chat?.settings} loading={chanQ.isPending} change={chanChange} pause={chanPause} over={appOver ?? {}} />}
        {/* The Tasks tab; over the Messages tab, only its task view (taskOver: opened from the line's tasks, or its Stop). */}
        {(tab === 'work' || taskOver) && (
          <WorkTab
            drawerOnly={tab !== 'work'}
            onHelpers={() => openSettings('workers')}
            stopAsked={stopAsked?.bot === botKey ? stopAsked.task : null}
            onStopAsked={() => setStopAsked(null)}
            left={stopLeft?.bot === stoppedOf ? stopLeft.task : null}
            onLeft={(task) => setStopLeft(task && { bot: stoppedOf, task })}
            delegates={delegatesQ.delegates}
            computers={computers}
            stop={stopDelegate}
            canStop
            finished={{ open: finishedParam === '1', ...finishedQ }}
            loading={!delegatesQ.data && !delegatesQ.error}
            error={delegatesQ.data ? undefined : delegatesQ.error}
            staleError={delegatesQ.data ? delegatesQ.error ?? undefined : undefined}
            readAt={delegatesQ.dataUpdatedAt}
            readFrom={delegatesQ.sentAt}
            fetching={delegatesQ.isFetching}
            // Never cancels a read already on its way: one more follows it (askTasks).
            onRefresh={() => askTasks.current()}
            onMessageTask={(d) => openMsg(d.sessionId)}
            // A task's chat lives on the Bot's computer, in the Bot's realm, wherever the task runs (taskHome): the task view
            // reads it there, and Open in AI goes there without switching the top bar's computer.
            view={{
              botName: bot.name,
              botUid: bot.uid,
              botComputerId: row?.computerId ?? parseBotKey(botKey)?.computerId ?? '',
              home: tasksHome,
              aiHref: (sid) => (aiLink && tasksHome ? chatLink({ computer: tasksHome.computer, realm: tasksHome.realm, sid, ...(tasksHome.at ? { id: tasksHome.at.id } : {}) }) : ''),
              allowAll: allowOffer,
            }}
            map={web ? {
              view: work.view, show: work.show,
              // A request that is answered already, though the Bot's last read still names it, waits no more on the map either.
              bot: asks ? bot : { ...bot, gate: null }, rows: logPage?.rows, onBot: () => goPlace('activity'),
              ownCard: mapOn && asks && gate ? (
                <DraftStore value={drafts}><DraftKey value={ownDraftKey}>
                  <OwnAsk
                    askKey={ownDraftKey} bot={bot} change={decide} sent={cardSent} onSent={onCardSent} whole={whole}
                    onOpen={gateChat ? () => go(gateChat) : undefined}
                    onNotUsed={(answer) => keepUnused({ card: cardKey, bot: botKey, gate: gateViewOf(gate), answer })}
                    unavailable={!online ? t('gate.offline') : stoppingNow ? t('line.stopping') : undefined}
                  />
                </DraftKey></DraftStore>
              ) : null,
              onNotUsed: (id, view, answer) => keepUnused({ card: id, bot: botKey, gate: view, answer }),
            } : undefined}
          />
        )}
        {tab === 'feed' && <FeedTab key={botKey} botKey={botKey} name={bot.name} computer={computer} realmName={realm?.name ?? listed?.realmName ?? row.realm} visitors={linkQ.link?.visitors === true} feed={feedParam ?? ''} onFeed={onTabFeed} onBeside={canSide ? showBeside : undefined} onOpenLink={() => setTabParam('link')} />}
        {tab === 'files' && <FilesTab key={botKey} bot={bot} botKey={botKey} here={botFiles} computers={computers} computer={computer} onSettings={() => openSettings('files')} onWrite={() => setTabParam('activity')} />}
      </div>
      </MadeProvider>

      <SettingsDrawer
        section={settings === undefined ? undefined : settingsSectionOf(settings)}
        // Another section is the same drawer: it takes its entry's place, so one close steps back over it.
        // It keeps every section's edits, so nothing is asked on the way.
        onSection={(next) => setSettings(next, { replace: true, gone: true })}
        onClose={() => { setSettingsFocus(undefined); closeSettings(); }}
        focus={settings === 'behaviour' ? settingsFocus : undefined}
        onFocused={() => setSettingsFocus(undefined)}
        bot={bot}
        models={models}
        computers={computers}
        save={save}
        saveRules={saveRules}
        lastSave={settingsLast}
        onSaveStart={setSettingsLast}
        onRestart={
          canExpect
            ? () => {
                // Checked again at the press: a save that started since the button drew holds the restart.
                if (settingsBusy) return;
                setRestartFor({ sessionId: bot.sessionId ?? null });
                setSettings(undefined, { gone: true });
                setConfirm('reset');
              }
            : undefined
        }
      />
      {/* The form's task is one of the open list's; while that list's last refresh failed it may have ended, and while the Bot's own
          failed a request it waits on may not be shown (any message ends it): Send waits (said). */}
      <Closable open={msgParam !== undefined} of={stoppedOf}><MessageTaskHost botKey={botKey} task={msgTask} uid={bot.uid} asked={msgParam} settled={Boolean(delegatesQ.data && !delegatesQ.error && !delegatesQ.isFetching)} onClose={closeMsg} reads={[logQ]} declines={hasGate} question={bot?.gate?.type === 'question'} gateId={bot?.gate ? `${bot.gate.id}~${bot.gate.generation}` : null} stale={Boolean(delegatesQ.data && delegatesQ.error)} botStale={staleView} waitWhy={online ? undefined : t('say.whyOffline')} /></Closable>
      <Closable open={drawer === 'link'} of={stoppedOf}><GiveLinkDrawer open={drawer === 'link'} onClose={closeDrawer} bot={bot} offer={offerQ.data} renewOffer={offerQ.refetch} create={createLink} onDone={() => linkDone(botKey)} /></Closable>
      <Closable open={drawer === 'key' || keyId !== undefined} of={stoppedOf}><KeyDrawer computerId={parseBotKey(botKey)?.computerId} open={drawer === 'key' || keyId !== undefined} onClose={closeDrawer} editing={editingKey} editId={keyId} known={linkQ.data !== undefined && (linkQ.link?.keysKnown ?? true)} linkId={linkId} mint={mint} edit={keyChange} url={linkQ.link?.url} taken={(linkQ.link?.keys ?? []).filter((k) => k.id !== keyId).map((k) => k.name)} keyIds={linkQ.link?.keysKnown ? linkQ.link.keys.map((k) => k.id) : undefined} rights={linkQ.link?.keyAccess === true} accessCap={accessCap} filesOffered={linkQ.link?.keyFiles === true && filesCap === true} /></Closable>
      <Closable open={drawer === 'linkset'} of={stoppedOf}><LimitsDrawer open={drawer === 'linkset'} onClose={closeDrawer} link={linkQ.link} patch={patchLink} remove={deleteLink} /></Closable>
      <Closable open={drawer === 'repoint'} of={stoppedOf}><RepointDrawer open={drawer === 'repoint'} onClose={closeDrawer} bot={bot} computers={computers} repoint={repoint} /></Closable>
      <Closable open={drawer === 'archive'} of={stoppedOf}><ArchiveDrawer open={drawer === 'archive'} onClose={closeDrawer} botKey={botKey} name={bot.name} uid={bot.uid} editable={bot.caps.botExpect} claudeSession={claudeSessionOf(bot)} agyLead={bot.lead?.sessionAgent === 'antigravity'} /></Closable>

      <Closable open={question?.open === true} of={stoppedOf}><ConfirmDialog sign="lock"
        overlayId="bots-pane-dismiss"
        isOpen={question?.open === true}
        onOpenChange={(o) => { if (!o) { stopAction.close(); stopStop.close(); closeTracking(); } }}
        title={t('start.dismissTitle')}
        body={t('start.dismissBody')}
        confirmLabel={t('start.dismissGo')}
        onConfirm={() => { question?.confirm(); closeTracking(); }}
      /></Closable>
      {exportWindow}
      {web && <Closable open={allowAsked === botKey} of={stoppedOf}><BotAllowConfirm bot={bot} allow={allow} isAsked={allowAsked === botKey} canSend={!allowAway && !allowHeld && !allowOpen && !allow.isUnread && !autoSave.running && autoSave.outcome !== 'pending'} onClose={() => setAllowAsked(null)} /></Closable>}
      <Closable open={confirm === 'stop'} of={stoppedOf}><ConfirmDialog sign="bot"
        overlayId="bots-pane-stop"
        isOpen={confirm === 'stop'}
        onOpenChange={(o) => !o && setConfirm(null)}
        // Opened from the activity line, whose Stop goes once the Stop is on its way ("Stopping…"): the keyboard goes back
        // to the chat box beside it, never to the page's title at the top (measured: focus on the "Bots" heading). After a tap
        // or a click it goes to the shown tab, which takes no text: a phone's keyboard never opens by itself.
        returnFocus={() => (hostEnv().browserPage === true ? paneRef.current?.querySelector<HTMLElement>(byKeyboard.current ? '[data-say-dock] textarea' : '[role="tab"][aria-selected="true"]') ?? null : null)}
        title={t('bot.stopTitle', { name: bot.name })}
        body={stopBody}
        confirmIcon="stop"
        confirmLabel={t('bot.stopGo')}
        confirmDisabled={stopTurnId === null || !online}
        busy={stopTurn.running}
        outcome={stopTurn.outcome === 'failed' || stopTurn.outcome === 'pending' ? { kind: stopTurn.outcome } : undefined}
        onCheck={() => stopTurn.readBack()}
        onConfirm={() => {
          if (stopTurnId !== null) {
            const turn = stopTurnId;
            // The line says "Stopping…" for this turn only (stoppingNow) from the confirm on, and after a matched Stop while
            // the view still shows that turn running (also when the answer did not say whether it matched: the view says what
            // runs); a Stop that failed, is not known, or did not match says it no more. One the Bot took already for this turn
            // keeps its mark, whatever a second one answers.
            const ended = markStop(botKey, turn);
            void stopTurn.run({ turnId: turn }).then((r) => {
              ended(r.outcome === 'done' && r.data?.matched !== false);
              if (r.outcome === 'done') doneAsking('stop');
            });
          }
        }}
      /></Closable>
      {(['reset', 'forget'] as const).map((k) => (
        <Closable key={k} open={confirm === k} of={stoppedOf}><ConfirmDialog sign="bot"
          overlayId="bots-pane-conversation-confirm"
          isOpen={confirm === k}
          onOpenChange={(o) => {
            if (o) return;
            setRestartFor(null);
            leaveAction();
          }}
          title={t(`conv.${k}.title`, { name: bot.name })}
          body={k === 'reset' && restartGone ? t('runs.restartNotNeeded') : t(`conv.${k}.what`)}
          consequences={k === 'reset' && restartGone ? undefined : [t('conv.tasksKeep')]}
          confirmIcon={k === 'reset' ? 'reload' : 'x'}
          confirmLabel={t(`conv.${k}`)}
          confirmDisabled={held === k || otherHeld(k) || (k === 'reset' && (settingsBusy || restartGone))}
          confirmDisabledReason={otherHeld(k) ? t('conv.checkFirst') : undefined}
          busy={action.running}
          outcome={dialogOwnOutcome(action.outcome, acted, k)}
          onCheck={() => action.readBack()}
          onConfirm={() => {
            if (k === 'reset' && restartGone) return;
            void runAction(k).then((r) => {
              if (r.outcome === 'done' && doneAsking(k)) setRestartFor(null);
            });
          }}
        /></Closable>
      ))}
      <Closable open={confirm === 'purge'} of={stoppedOf}><HeldDangerConfirm sign="lock"
        overlayId="bots-pane-purge"
        held={held === 'purge' || otherHeld('purge')}
        heldReason={otherHeld('purge') ? t('conv.checkFirst') : undefined}
        isOpen={confirm === 'purge'}
        onOpenChange={(o) => !o && leaveAction()}
        title={t('conv.purge.title')}
        body={t('conv.purge.what')}
        confirmText={bot.name}
        consequences={[t('conv.tasksKeep')]}
        confirmLabel={t('conv.purge')}
        busy={action.running}
        outcome={dialogOwnOutcome(action.outcome, acted, 'purge')}
        onCheck={() => action.readBack()}
        onConfirm={() => void runAction('purge').then((r) => r.outcome === 'done' && doneAsking('purge'))}
      /></Closable>
      <Closable open={confirm === 'delete'} of={stoppedOf}><HeldDangerConfirm sign="bot"
        overlayId="bots-pane-delete"
        held={held === 'delete' || otherHeld('delete') || noDelete !== undefined}
        heldReason={otherHeld('delete') ? t('conv.checkFirst') : noDelete}
        isOpen={confirm === 'delete'}
        onOpenChange={(o) => !o && leaveAction()}
        title={t('danger.delete.title', { name: bot.name })}
        // The Bot's link goes first (data.ts deleteBotFlow): said before the press when the page knows of one, and as a
        // maybe while the links are not read (the flow reads them fresh either way).
        body={t('delete.loss')}
        consequences={[...(linkQ.link ? [t('delete.link')] : linkQ.data ? [] : [t('delete.maybeLink')]), t('delete.tasks'), t('delete.files'), t('delete.timers')]}
        consequenceIcons={[...(linkQ.link || !linkQ.data ? (['link'] as const) : []), 'stop', 'file', 'clock']}
        confirmText={bot.name}
        confirmLabel={t('danger.deleteGo')}
        busy={action.running}
        outcome={deleteWhy ? { kind: 'failed', message: t(`danger.delete.${deleteWhy}`) } : dialogOwnOutcome(action.outcome, acted, 'delete')}
        // The link that is in the way is removed in a tab of this very Bot: its name in the sentence leads there.
        {...(deleteWhy === 'BOT_LINK_OTHER' ? { outcomeDetail: <>{t('danger.delete.BOT_LINK_OTHER')} <TextButton look="sentence" onPress={() => { leaveAction(); goPlace('link'); }}>{tFeed('visited.go')}</TextButton></> } : {})}
        onCheck={() => action.readBack()}
        onConfirm={() =>
          void runAction('delete').then((r) => {
            if (r.outcome === 'done') {
              doneAsking('delete');
              if (live.current.mounted && live.current.botKey === botKey) select(undefined);
              if (r.data?.timerLeft) showToast({ title: t('delete.timerLeft', { name: bot.name }), tone: 'warn' /* noDetails: the delete worked; this says what may be left */ });
            }
            // The link went and the Bot stayed: the Link tab shows it now, not at its next poll.
            else if (r.code === 'BOT_LINK_GONE_BOT_KEPT') void linkQ.refetch();
          })
        }
      /></Closable>
    </div>
  );
}

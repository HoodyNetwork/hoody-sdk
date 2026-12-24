import { serverDisplay } from '@core';
// One Bot's page: a header with its facts as links, the waiting card pinned above the tabs, and
// four tabs (Activity, Link and keys, Chat apps, Work). Settings and the other forms are drawers
// that live in the URL (?settings=, ?drawer=), so Back closes them. Every fact is a link to where
// it lives.
import { BotMark } from './BotMark';
import {
  Button,
  CardScope,
  ConfirmDialog,
  CountryFlag,
  DetailHeader,
  EmptyState,
  ErrorState,
  formatDateTime,
  Band,
  Icon,
  IconButton,
  Link,
  NotifyHint,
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
  useContainerNarrow,
  useGateArm,
  useSearchParam,
  useSelection,
  useStringParts,
  useStrings,
  type GateEntry,
  type MenuEntry,
  useDrawerParam,
  useGo,
  usePageShortcuts,
  usePathname,
  useSearch,
  useWipeOn,
} from '@kit';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  useBotAction,
  useHeldLinkDeletes,
  DELETE_BOT_CODES,
  useBotLink,
  useBotView,
  useFileCap,
  useLeadFiles,
  useChannelChange,
  useChannelsPause,
  useChannels,
  useCreateLink,
  useDecideGate,
  useDelegates,
  useFinishedDelegates,
  useKeyAccessCap,
  useKeyChange,
  useLinkOffer,
  useLoadOlder,
  useLog,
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
  taskHome,
  type BotRow,
  type Computer,
  type ModelRow,
  type RealmInfo,
  type LogRow,
} from '../data';
import { appMarks } from '../tabApps';
import { botLinks } from '../links';
import { computerHandle, computerHref, computerSel, hostEnv } from '@core';
import { links as computerLinks } from '../../computers/links';
import { useBotSource, usePageLink, useStopQuestion, type BotHome } from '@kit';
import { chatLink } from '../../ai/links';
import { claudeSessionOf, decisionWasOurs, dialogOwnOutcome, gateStateOf, heldAfter, leadAgentWaiting, leadDiffersFromNow, leadModelNow, leadModelWaiting, leadNow, leadWaiting, withOlder, parseBotKey, primaryOf, rowPlace, settingsSectionOf, statusOf, tabOf, type BotTab } from '../logic';
import strings from '../strings.en.json';
import { ActivityTab, bringTopIntoView, type RowPlaceView } from './ActivityTab';
import { HeldDangerConfirm, STATUS_TONE, useComputerGoes } from './Bits';
import { queuedLabel } from './queuedLabel';
import { focusGate, GateCard } from './GateCard';
import { notesInDock } from './paneLayout';
import { detailsPanel, detailsToggle, focusLost, hiddenByPage, holdsFocus, keyboardHeld, moreTrigger, onDocumentFocus, openerNow, overlayOpen, takesKeyboard } from './paneFocus';
import { gateShowOf, gateViewOf } from '../model-adapters';
import { useGateSent } from './gate-sent';
import { MessageTaskHost, PendingMessages, openTaskOf } from './MessageTask';
import { keysCueFor, LinkTab, type FreshKey, type KeysCue } from './LinkTab';
import { AutoApprove, AutoApproveNote, autoStateOf } from './AutoApprove';
import { useSettingsLastSaves } from './settingsLastSave';
import { Say } from './Say';
import { WorkTab } from './WorkTab';
import { lineOf, stopPlace } from '../activityState';
import { markStop, useStoppedTurn } from '../stopMarks';
import { replyCut, useConn, useOnline, useReconciled, useSteadyLine } from './useBotActivity';
import { BackgroundWork } from './BackgroundWork';
import { backgroundWords, plainPress } from './taskWords';
import { backgroundWordsOf } from '../task.logic';
import s from './pane.module.css';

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

interface Props {
  row: BotRow | undefined;
  botKey: string;
  computers: readonly Computer[];
  realms: readonly RealmInfo[];
  models: readonly ModelRow[];
  listLoaded: boolean;
}

type Confirm = 'stop' | 'reset' | 'forget' | 'purge' | 'delete';
const CONFIRMS: readonly string[] = ['stop', 'reset', 'forget', 'purge', 'delete'];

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

export function BotPane({ row, botKey, computers, realms, models, listLoaded }: Props) {
  const t = useStrings(strings);
  const tp = useStringParts(strings);
  const [, select] = useSelection();
  const [drawer, setDrawer] = useSearchParam('drawer');
  // Settings opens through the kit's drawer opener and closes through its closer, so closing it steps back over the history entry
  // its opening pushed (Back afterwards never reopens it, and a task view under it keeps its own entry); a section changed inside it
  // takes that entry's place.
  const [settings, setSettings] = useSearchParam('settings');
  const [, openSettings, closeSettings] = useDrawerParam('settings');
  const [tabParam, setTabParam] = useSearchParam('tab');
  const tab: BotTab = tabOf(tabParam);
  // The Activity tab's Details panel: toggled from the header, kept in the address so a reload or a shared link
  // keeps it; closed by default, as on the AI page. The toggle shows on the Activity tab only (the panel is that tab's).
  const [detailsParam, setDetailsParam] = useSearchParam('details');
  const detailsOpen = detailsParam === '1';
  const sheet = useContainerNarrow(1140);
  const [list, setList] = useSearchParam('list');
  const foldedList = useRef(false);
  const detailsGo = useRef<'panel' | 'toggle' | null>(null);
  const paneRef = useRef<HTMLDivElement>(null);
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
  const fileCap = useFileCap(botKey, bv?.files !== undefined);
  // Whether the Bot's current conversation takes files (read only while the composer would offer them).
  const leadFiles = useLeadFiles(botKey, bv?.sessionId, bv?.uid ?? '', fileCap && bv?.files?.accept_owner === true);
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
  const [wselParam, openTaskOver] = useDrawerParam('wsel');
  // A task open over the Messages tab (taskOverHref) is looked for as on the Tasks tab, finished ones too.
  const taskOver = tab === 'activity' && wselParam !== undefined;
  const finishedQ = useFinishedDelegates((tab === 'work' || taskOver) && bv ? botKey : undefined, finishedParam === '1', taskUid);
  const logQ = useLog(botKey, { stream: true });
  const loadOlder = useLoadOlder(botKey);
  const [older, setOlder] = useState<{ key: string; rows: LogRow[]; hasOlder: boolean } | null>(null);
  const olderNow = older && older.key === botKey ? older : null;
  const logPage = logQ.page ? withOlder(logQ.page, olderNow) : undefined;
  const chanQ = useChannels(botKey);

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
  const [acted, setActed] = useState<string | null>(null);
  const [held, setHeld] = useState<string | null>(null);
  const runAction = (k: 'reset' | 'forget' | 'purge' | 'delete') => {
    setActed(k);
    return action.run({ action: k, ...(actUid !== undefined ? { uid: actUid } : {}) }).then((r) => {
      setHeld((h) => heldAfter(h, k, r.outcome));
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
  // The header's former Allow everything switch had its own save (the same as Settings, its own outcome). Nothing sends on it now
  // (the button opens Settings); an unconfirmed change it held is still said and checked (AutoApproveNote), never sent again.
  const autoSave = useSaveSettings(ctx, 'auto');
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
  const [msgParam, openMsg, closeMsg] = useDrawerParam('msg');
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
  // A full conversation and inspector need the space of the master list at intermediate
  // desktop widths. Give back only a list we folded. The header's list control stays independent.
  const inspecting = hostEnv().browserPage === true && detailsOpen && tab === 'activity' && !sheet;
  const inspectable = !!row && !!bot;
  useLayoutEffect(() => {
    if (hostEnv().browserPage !== true) return;
    if (!inspecting) {
      if (foldedList.current && list === '0') setList(undefined, { replace: true, keepScroll: true });
      foldedList.current = false;
      return;
    }
    if (foldedList.current && list !== '0') {
      // Explicitly showing the list while the inspector owns its space.
      foldedList.current = false;
      setDetails(false, 'toggle');
      return;
    }
    const pane = paneRef.current;
    if (inspectable && list !== '0' && pane && pane.clientWidth > 0 && pane.clientWidth < 1140) {
      foldedList.current = true;
      setList('0', { replace: true, keepScroll: true });
    }
  }, [inspecting, inspectable, list, setList, setDetails]);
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
  const swapped = useGateArm(cardKey);
  const armed = hostEnv().browserPage === true ? swapped : undefined;
  // The decision sent for the open gate outlives a tab change's remount of the card, and ends with its gate (gate-sent.ts).
  const [cardSent, onCardSent] = useGateSent(botKey, gateKey, bot != null);
  const waiting: GateEntry | null = bot?.gate
    ? { key: gateKey, ref: { id: bot.gate.id, generation: bot.gate.generation ?? 0 }, gate: gateViewOf(bot.gate), helper: false, addressing: false, held: null, decision: null }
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
    return onDocumentFocus(on);
  }, []);
  // A header button that folds into the ⋯ while it has the keyboard (a running Bot starts to need a fix) leaves the
  // keyboard on the ⋯, where the button went. Any later commit checks: the fold has no event of its own.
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
    moreTrigger(paneRef.current)?.focus({ preventScroll: true });
  });
  useEffect(() => {
    if (gateKey === '') return;
    const id = setTimeout(() => {
      const card = gateRef.current;
      if (card && cardHadFocus.current && focusLost() && !hiddenByPage(card) && !overlayOpen()) focusGate(card);
    }, 80);
    return () => clearTimeout(id);
  }, [gateKey]);

  usePageShortcuts([{ key: 's', label: t('shortcut.settings'), run: () => openSettings('model') }]);

  const computer = computers.find((c) => c.id === row?.computerId);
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
  const tail = botSource.tail();

  // ── What is in flight (activityState.ts): one line above the chat box (the header's status stays the view's own) ──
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
  // The card says "Allowed once" as soon as the answer is accepted, before the Bot is read again: nothing waits for the person then.
  const gateDecided = gateShowOf(gateStateOf(decide.outcome, decide.code, cardSent !== null), cardSent, decisionWasOurs(decide.details, decide.idem)).k === 'decided';
  const lineTarget = refused ? null : bv
    ? lineOf({
      // A fixture's log page can say it reconnects (shots); a live page's connection is useConn's.
      conn: conn === 'ok' && logPage?.live === 'reconnecting' ? 'reconnecting' : conn,
      turnRunning: bv.turnRunning && !oldTurn,
      writing,
      gate: !!bv.gate && !gateDecided,
      stopping: stoppingNow,
      queued: bv.queued,
      // The tasks themselves are BackgroundWork's to say; here only whether work may go on while the connection is gone.
      tasksBusy: backgroundWordsOf(delegatesQ.data ? delegatesQ.delegates : undefined, bv.tasksBusy) !== null,
    })
    : undefined;
  // Per Bot and per Bot under its key: a replaced Bot never shows the old one's settling words.
  const line = useSteadyLine(`${botKey}|${bv?.uid ?? ''}`, lineTarget);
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
  const computerGoes = useComputerGoes();
  // A Bot that follows the AI page names the model it gives: never a blank chip.
  const modelLabel = useBotModelLabel(botKey, bot);
  const modelSpec = useBotModelSpec(botKey, bot);
  // What the Bot's conversation runs on now (Claude Code: with its model, '' for the default), and what a saved Runs on switches it to at the next conversation.
  // A view whose Runs on the Hub cannot read says so (never a guessed Hoody AI models tag).
  const runsUnread = bot !== undefined && bot.lead === undefined;
  const runsNow = bot?.lead ? (leadNow(bot) ?? bot.lead.backend) : 'llm';
  const onClaude = runsNow === 'acp';
  // The current Claude Code conversation's model as it reported it; with no conversation, the saved one the next takes.
  // The current Claude Code conversation's model as it reported it (null: not reported, said as Claude Code alone); with no
  // conversation, the saved one the next conversation takes.
  const claudeModel: string | null = bot ? (leadNow(bot) === 'acp' ? leadModelNow(bot) : (bot.lead?.delegatedModel ?? '')) : '';
  // Antigravity rather than Claude Code: the current conversation's agent, else the saved one the next conversation takes.
  const onAgy = bot ? (leadNow(bot) === 'acp' ? bot.lead?.sessionAgent === 'antigravity' : bot.lead?.delegatedAgent === 'antigravity') : false;
  const switchesTo = bot ? leadWaiting(bot) : null;
  // A model-only save while a Claude Code conversation runs: the model the next conversation takes.
  const agentNext = bot && switchesTo === null ? leadAgentWaiting(bot) : null;
  const modelNext = bot && switchesTo === null && agentNext === null ? leadModelWaiting(bot) : null;
  // Settings' save is running or may have gone through: a restart now could start the conversation before the choice lands.
  const settingsBusy = save.running || save.outcome === 'pending';
  // A restart asked for from Settings > Runs on is for the conversation it saw and a choice that waited: checked again at the
  // confirm, so one already restarted (another conversation now) or a choice that no longer waits is not restarted for nothing.
  const [restartFor, setRestartFor] = useState<{ sessionId: string | null } | null>(null);
  const restartGone = restartFor !== null && bot !== undefined && ((bot.sessionId ?? null) !== restartFor.sessionId || !bot.lead || !leadDiffersFromNow(bot, bot.lead));
  // ?drawer=key opens New key; ?drawer=key:<id> edits that key, and only that key: gone from the list, the drawer says so.
  const keyId = drawer?.startsWith('key:') ? drawer.slice(4) : undefined;
  // Asked of the Bot's computer only where a key's right shows (this tab, the key form) and only when the API knows rights.
  const accessCap = useKeyAccessCap(parseBotKey(botKey)?.computerId, linkQ.link?.keyAccess === true && (tab === 'link' || drawer === 'key' || keyId !== undefined));

  if (viewQ.isPending || (!row && !listLoaded)) return <Skeleton variant="detail" rows={6} />;
  // The error takes the pane only while this Bot was never read. After that a failed refresh (a refused one too) keeps the page as
  // last read, says so (`staleView`, in the notices, the read's own error under its Details), and leaves the message being written
  // and its files where they are. On the Messages tab the activity line says beside it that the browser is offline or the computer
  // not answering, when that is why.
  if (viewQ.isError && !bot) return <ErrorState title={t('bot.loadError')} error={viewQ.error} onRetry={() => void viewQ.refetch()} />;
  const staleView = viewQ.isError;
  if (!row || !bot)
    return (
      <div className={s.centeredState}>
        <CardScope>
          <EmptyState
            icon="warn"
            title={t('bot.gone')}
            body={t('bot.goneBody')}
            action={<Button onPress={() => select(undefined)}>{t('bot.backToList')}</Button>}
          />
        </CardScope>
      </div>
    );

  // The waiting card, drawn once: at the end of the thread on the Activity tab, above the tabs on the others.
  // Its choices wait while the page is offline: a decision then could not be sent. Send waits the same (Say). They wait too while
  // the turn that asks is being stopped, also when this page was left and opened again meanwhile; a Stop that failed, is not
  // known or did not match gives them back (stoppingNow).
  const card = hasGate ? <GateCard key={cardKey} ref={gateRef} bot={bot} change={decide} armed={armed} sent={cardSent} onSent={onCardSent} hint={<NotifyHint kind="bot" />} unavailable={!online ? t('gate.offline') : stoppingNow ? t('line.stopping') : undefined} /> : null;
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
  // The Bot's tasks at work (BackgroundWork, above the message bar): the open list once read, else the Bot's own count. An
  // idle Bot's header says them in place of Idle ("1 task needs approval · 1 working"), still: the dock line is the one live mark.
  const taskList = delegatesQ.data ? delegatesQ.delegates : undefined;
  const bgWords = backgroundWordsOf(taskList, bot.tasksBusy);
  // A plain press on a link to a section opens Settings here, through its opener (one history entry, which closing steps back over).
  const settingsHere = (section: string) => (e: Parameters<typeof plainPress>[0] & { preventDefault: () => void }) => {
    if (!plainPress(e)) return;
    e.preventDefault();
    openSettings(section);
  };
  // The Bot's Allow everything setting itself (Settings > Behaviour, its switch focused, never changed): the header's button and
  // a task's approval card open it; the change is made, confirmed and read back there only.
  const openAllowSetting = () => {
    setSettingsFocus('allow-everything');
    openSettings('behaviour');
  };
  // A task's approval card offers it only while it is confirmed off for the Bot and all its tasks (not mixed or unknown), and the
  // header's former switch holds no unconfirmed change of it (its old save slot, `autoSave`).
  const allowOffer = !staleView && autoStateOf(bot) === 'off' && !autoSave.running && autoSave.outcome !== 'pending' ? openAllowSetting : undefined;
  const fixInApps = attention && attentionRows.every((a) => a.row === 'channels');
  const closeDrawer = () => setDrawer(undefined);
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
    go(`${now.pathname}?${next.toString()}`, { replace: true });
  };

  const { openComputer, openLogs } = computerGoes(computer);
  // The Bot's own ⋯ holds its address and its computer too, and every conversation verb (the list's row menu
  // keeps only what is not about the conversation). Copy address is offered only once the Bot has one.
  const address = linkQ.link?.url || null;
  const goes: MenuEntry[] = [
    ...(address ? [{ id: 'copy', label: t('row.copyLink'), icon: 'copy' as const, copy: address, onAction: () => undefined }] : []),
    ...(bot.uid ? [{ id: 'copy-id', label: t('bot.copyId'), icon: 'copy' as const, copy: bot.uid, onAction: () => undefined }] : []),
    ...(openComputer ? [{ id: 'computer', label: t('row.openComputer'), icon: 'computer' as const, onAction: openComputer }] : []),
    ...(openLogs ? [{ id: 'logs', label: t('row.logs'), icon: 'logs' as const, onAction: openLogs }] : []),
  ];
  // Consistent header on every tab: one primary/secondary button, everything else in one frameless ⋯ menu.
  // On the Activity tab Stop is the activity line's (at its end, on screen on a phone, also while the Bot waits for the
  // person): the header's main button stays put while turns come and go. Elsewhere, and wherever the line cannot carry it, the header has it: one Stop
  // for a running turn, always (stopPlace). Only a turn the view names can be stopped (the confirm sends that turn, and the
  // Bot says whether it still ran).
  const stopAt = stopPlace({ online, turn: bot.turnRunning && !!bot.turnId, messages: tab === 'activity', stopping: stoppingNow, line: line?.k ?? null });
  const mainIsStop = stopAt === 'header';
  const mainIsFix = !mainIsStop && primary === 'fix';
  const mainIsLink = !mainIsStop && !mainIsFix && primary === 'link' && tab !== 'link';
  const mainIsSettings = !mainIsStop && !mainIsFix && !mainIsLink;
  const topEntries: MenuEntry[] = [
    ...(!mainIsSettings ? [{ id: 'settings', label: t('bot.settingsButton'), icon: 'sliders' as const, shortcut: 's', onAction: () => openSettings('model') }] : []),
    ...(!mainIsFix && primary === 'fix' ? [{ id: 'fix', label: fixInApps ? t('bot.primary.fixApps') : t('bot.primary.fix'), icon: 'warn' as const, onAction: () => (fixInApps ? setTabParam('apps') : openSettings('model')) }] : []),
  ];
  // An agent too old for these says why on each item (the band above says it in full).
  const menu: MenuEntry[] = [
    ...(topEntries.length > 0 ? [...topEntries, '-' as const] : []),
    ...(goes.length > 0 ? [...goes, '-' as const] : []),
    { id: 'reset', label: t('conv.reset'), icon: 'reload', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => { setRestartFor(null); setConfirm('reset'); } },
    { id: 'forget', label: t('conv.forget'), icon: 'x', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => setConfirm('forget') },
    { id: 'purge', label: t('conv.purge'), icon: 'trash', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => setConfirm('purge') },
    '-',
    { id: 'delete', label: t('danger.delete'), icon: 'trash', tone: 'danger', isDisabled: !canExpect, disabledReason: canExpect ? undefined : t('menu.needsUpdate'), onAction: () => setConfirm('delete') },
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
      <Button key="primary" onPress={onPress} aria-label={t(full, { count })}>
        {t('bot.primary.fixShort')}
      </Button>
    ) : (
      <Button key="primary" onPress={onPress}>{t(full, { count })}</Button>
    );
  const primaryButton =
    // The waiting card is on screen: it is the one place to decide, so the header offers no second button.
    primary === 'fix' ? (
      // A chat app is fixed in the Chat apps tab (the model settings hold nothing for it); anything else in the settings.
      fixInApps ? (
        fixButton(
          attentionRows.every((a) => a.key === 'chatwait') ? 'bot.primary.groupWaiting' : 'bot.primary.fixApps',
          () => setTabParam('apps'),
          // One group or several: the count is the list row's, the number its Chat apps cell says (one until the list has it).
          Math.max(1, row?.chatsWaiting ?? 1),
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

  // The hosting popover names the server and realm, each a link to where it lives, then the computer in a sentence.
  const hostLabel = computer?.placement ? serverDisplay(computer.placement).label : null;
  const metaMore = [hostLabel, realm ? realm.name : null].filter((x): x is string => x !== null);
  const metaMoreBody = (
    <>
      {metaMore.length > 0 && (
        <span className={s.metaGroup}>
          {hostLabel ? (
            <PageLinkTo href={computerLinks.servers} variant="plain" plain>
              <Tag>
                <Icon name="server" size="sm" /> <bdi>{hostLabel}</bdi>
              </Tag>
            </PageLinkTo>
          ) : null}
          {realm && (
            <Link href={botLinks.byRealm(realm.id)} variant="plain"><Tag><Icon name="realm" size="sm" /> {realm.name}</Tag></Link>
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
      className={s.hostingPopover}
    >
      {metaMoreBody}
    </Popover>
  );
  const nextTag = switchesTo
    ? switchesTo === 'acp' && bot?.lead?.delegatedAgent === 'antigravity' ? t('runs.tag.next.agent.antigravity') : t(`runs.tag.next.${switchesTo}`)
    : agentNext !== null
      ? t(`runs.tag.next.agent.${agentNext}`)
      : modelNext !== null
        ? t('runs.tag.next.model', { model: modelNext || t('runs.tag.default') })
        : null;
  const modelText = runsUnread
    ? t('runs.tag.unknown')
    : onClaude
      ? onAgy
        ? (claudeModel === null ? t('runs.tag.agyNoModel') : t('runs.tag.agy', { model: claudeModel || t('runs.tag.default') }))
        : claudeModel === null ? t('runs.tag.noModel') : t('runs.tag', { model: claudeModel || t('runs.tag.default') })
      : modelLabel;
  const meta = (
    <>
      {computer ? (
        <span className={s.metaGroup}>
          <PageLinkTo href={computerHref(computerSel(computer))} variant="nav" plain>
            <CountryFlag code={computer.flag}>{computer.name}</CountryFlag>
          </PageLinkTo>
          {hosting}
        </span>
      ) : hosting}
      <Link href={botLinks.settings(botKey, runsUnread || onClaude || nextTag ? 'runs' : undefined)} variant="nav" onClick={settingsHere(runsUnread || onClaude || nextTag ? 'runs' : 'model')}>
        <Icon name="ai" size="sm" /> {modelText}{!runsUnread && !onClaude && <SpeedBars spec={modelSpec} within />}
      </Link>
      {/* A saved Runs on that waits for the next conversation: what it switches to, beside what runs now. */}
      {nextTag !== null && (
        <Link href={botLinks.settings(botKey, 'runs')} variant="nav" onClick={settingsHere('runs')}>{nextTag}</Link>
      )}
      {/* Allow everything: the setting's name and state (Mixed or Unknown while a task has not confirmed); it opens the setting
          itself (Behaviour, the switch focused) and never changes it. Saving… / Unconfirmed: a change the header's former switch
          held over a reload. */}
      <AutoApprove bot={bot} save={autoSave} onOpen={openAllowSetting} />
    </>
  );

  // The pane's notices: pinned between the header and the tabs, or, on the Activity tab where the pane says so
  // (paneLayout notesInDock: the terminal, whose thread opens at its end), in the tab's dock with the chat box.
  const hasNotes = staleView || bot.pausedAtLimit || !canExpect || action.outcome === 'pending' || stopTurn.outcome === 'pending' || (stopTurn.outcome === 'done' && stopTurn.data?.matched === false) || autoSave.outcome === 'pending' || autoSave.outcome === 'failed';
  const notesDocked = notesInDock(tab === 'activity');
  const notes = (
    <>
      {staleView && (
        <Band size="table" tone="warn" error={viewQ.error} actions={<TextButton onPress={() => void viewQ.refetch()}>{t('action.tryAgain')}</TextButton>}>
          {t('bot.stale')}
        </Band>
      )}
      {bot.pausedAtLimit && (
        <OutcomeBanner
          kind="stale"
          title={t('bot.pausedTitle')}
          body={bot.autonomy ? t('bot.pausedBodyCount', { used: bot.autonomy.used, max: bot.autonomy.max }) : t('bot.pausedBody')}
        />
      )}
      {!canExpect && (
        <Band
          size="table"
          actions={
            computer ? (
              <PageLinkTo page="computers" href={computerHref(computerSel(computer))} variant="inline">
                {t('row.openComputer')}
              </PageLinkTo>
            ) : undefined
          }
        >
          {t('bot.needsUpdate')}
        </Band>
      )}
      {action.outcome === 'pending' && <OutcomeBanner kind="pending" onCheck={() => action.readBack()} onDismiss={() => { const rows = action.held() ?? []; stopAction.ask(() => action.dismissShown(rows)); }} dismissWarned />}
      {stopTurn.outcome === 'pending' && <OutcomeBanner kind="pending" title={t('bot.stopUnknown')} onCheck={() => stopTurn.readBack()} onDismiss={() => { const rows = stopTurn.held() ?? []; stopStop.ask(() => stopTurn.dismissShown(rows)); }} dismissWarned />}
      {stopTurn.outcome === 'done' && stopTurn.data?.matched === false && <Band size="table">{t('bot.stopEnded')}</Band>}
      <AutoApproveNote save={autoSave} />
    </>
  );

  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- Esc is handled before ListDetailPage would leave the Bot. Portalled dialogs own their keys.
    <div ref={paneRef} className={s.pane} data-bot-pane="" {...(hostEnv().browserPage === true ? { onKeyDownCapture: () => { byKeyboard.current = true; }, onPointerDownCapture: () => { byKeyboard.current = false; } } : {})} onKeyDown={(event) => {
      if (event.key !== 'Escape' || event.defaultPrevented || !inspecting || !event.currentTarget.contains(event.target as Node) || overlayOpen()) return;
      event.preventDefault();
      event.stopPropagation();
      setDetails(false, 'toggle');
    }}>
      <DetailHeader
        className={s.head}
        title={bot.name}
        leading={<BotMark name={bot.name} size="header" />}
        status={
          <>
            {/* A live state has a dot; a paused Bot's state is a warning, with its mark (the tone alone reads as neutral in mono). */}
            {status === 'idle' && bgWords ? (
              <StatusPill
                tone={bgWords.kind === 'tasks' && bgWords.bg.waiting > 0 ? 'warn' : bgWords.kind === 'tasks' ? 'info' : 'neutral'}
                {...(bgWords.kind === 'tasks' && bgWords.bg.waiting > 0 ? { icon: 'warn' as const } : { dot: true })}
              >
                {backgroundWords(bgWords, t)}
              </StatusPill>
            ) : (
              // Still while the connection is gone: the status is the last one read, not what goes on now.
              <StatusPill live={status === 'working' && conn === 'ok'} tone={STATUS_TONE[status]} {...(STATUS_TONE[status] === 'warn' ? { icon: 'warn' as const } : { dot: true })}>
                {status === 'queued' ? queuedLabel(t, bot.queued) : t(`status.${status}`)}
              </StatusPill>
            )}
            {why && (
              <>
                {' '}
                <StatusPill tone="warn" icon="warn">{why}</StatusPill>
              </>
            )}
          </>
        }
        meta={meta}
        actions={
          <>
            {mainIsStop ? (
              <Button key="stop" variant="secondary" chip={false} icon="stop" onPress={() => setConfirm('stop')}>
                {t('bot.stop')}
              </Button>
            ) : mainIsFix || mainIsLink ? (
              primaryButton
            ) : (
              <Button key="settings" data-header-fold variant="secondary" chip={false} icon="sliders" aria-keyshortcuts="S" aria-label={t('bot.settingsButton')} onPress={() => openSettings('model')}>
                {t('bot.settings')}
              </Button>
            )}
            {/* Details stays on the header on the Activity tab, whatever else the header holds: the keyboard comes back to it. */}
            {tab === 'activity' && (
              <Button
                // A new button per close in the terminal, one persistent button on the web.
                key={takesKeyboard(true) ? `details-${closedHere}` : 'details'}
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
      />

      {((hasGate && tab !== 'activity') || (hasNotes && !notesDocked)) && (
        <div className={s.pinned}>
          {tab !== 'activity' && card}
          {!notesDocked && notes}
        </div>
      )}

      <PendingMessages botKey={botKey} tasks={delegatesQ.delegates} openId={msgTask?.sessionId} />

      <Tabs
        label={bot.name}
        param="tab"
        sticky
        className={s.tabsInset}
        items={[
          { id: 'activity', label: t('tab.activity') },
          { id: 'work', label: openTasks > 0 ? `${t('tab.work')} · ${openTasks}` : t('tab.work') },
          // Every chat app the Bot can use as its mark: connected ones in ink with their state, the others grey (tabApps.ts).
          { id: 'apps', label: t('tab.apps'), marks: appMarks(row.chatApps, chanQ.chat?.channels, appsPaused, t) },
          { id: 'link', label: t('tab.link') },
        ]}
      />

      <div className={s.paneBody}>
        {tab === 'activity' && (
          <ActivityTab
            // One Bot's thread: a Bot change remounts it, so it opens at the end whatever the last Bot's reader did.
            key={botKey}
            page={botSource.page()}
            tail={tail?.text ?? null}
            // A reply whose stream cannot be trusted now (offline, reconnecting, the computer not answering) is not drawn as
            // being written: no caret, no "is replying".
            tailDone={!writing || conn !== 'ok'}
            placeOf={placeOf}
            loading={logQ.isPending}
            error={logQ.isError}
            errorDetail={logQ.error}
            onRetry={() => void logQ.refetch()}
            loadingOlder={loadOlder.running}
            olderFailed={loadOlder.outcome === 'failed'}
            onOpenArchive={() => setDrawer('archive')}
            onLoadOlder={() => {
              const before = logPage?.rows[0]?.seq;
              if (before === undefined) return;
              void loadOlder.run({ before }).then((r) => {
                const got = r.data;
                if (r.outcome === 'done' && got) setOlder((cur) => ({ key: botKey, rows: [...got.rows, ...(cur && cur.key === botKey ? cur.rows : [])], hasOlder: got.hasOlder }));
              });
            }}
            bot={bot}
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
            notes={notesDocked && hasNotes ? notes : undefined}
            waiting={waiting}
            working={bot.turnRunning}
            line={line}
            onStop={stopAt === 'line' ? () => setConfirm('stop') : undefined}
            details={detailsOpen}
            detailsSheet={sheet}
            onDetails={(open) => setDetails(open, open ? 'panel' : 'toggle')}
            revealRef={revealDetails}
            composer={
              <>
                {/* The Bot's tasks at work, right above the message bar (one more child of the dock, after Jump to newest). */}
                <BackgroundWork
                  key={`bg:${botKey}`}
                  tasks={taskList}
                  busyCount={bot.tasksBusy}
                  stale={Boolean(delegatesQ.data && delegatesQ.error)}
                  readAt={delegatesQ.dataUpdatedAt}
                  unreadFailed={Boolean(!delegatesQ.data && delegatesQ.error)}
                  taskHref={taskOverHref}
                  onOpenTask={openTaskOver}
                  aiHref={(sid) => (aiLink && tasksHome ? chatLink({ computer: tasksHome.computer, realm: tasksHome.realm, sid, ...(tasksHome.at ? { id: tasksHome.at.id } : {}) }) : '')}
                  tasksHref={botLinks.tab(botKey, 'work')}
                />
                <Say key={`${botKey}:${bot.uid}`} bot={bot} botKey={botKey} fileCap={fileCap} leadFiles={leadFiles} rows={logPage?.rows} viewAt={viewQ.dataUpdatedAt} onReadView={() => void viewQ.refetch()} onOpenVoiceSettings={() => openSettings('voice')} stale={staleView} openingOver={openingOver} />
              </>
            }
          />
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
            peers={<BotPeers bot={bot} botKey={botKey} computers={computers} />}
          />
        )}
        {tab === 'apps' && <ChatAppsTab bot={bot} channels={chanQ.chat?.channels} settings={chanQ.chat?.settings} loading={chanQ.isPending} change={chanChange} pause={chanPause} />}
        {/* The Tasks tab; over the Messages tab, only its task view (taskOver: opened from the background line's panel). */}
        {(tab === 'work' || taskOver) && (
          <WorkTab
            drawerOnly={tab !== 'work'}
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
          />
        )}
      </div>

      <SettingsDrawer
        section={settings === undefined ? undefined : settingsSectionOf(settings)}
        // Another section is the same drawer: it takes its entry's place, so one close steps back over it.
        onSection={(next) => setSettings(next, { replace: true })}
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
                setSettings(undefined);
                setConfirm('reset');
              }
            : undefined
        }
      />
      {/* The form's task is one of the open list's; while that list's last refresh failed it may have ended, and while the Bot's own
          failed a request it waits on may not be shown (any message ends it): Send waits (said). */}
      <MessageTaskHost botKey={botKey} task={msgTask} uid={bot.uid} asked={msgParam} settled={Boolean(delegatesQ.data && !delegatesQ.error && !delegatesQ.isFetching)} onClose={closeMsg} reads={[logQ]} declines={hasGate} question={bot?.gate?.type === 'question'} gateId={bot?.gate ? `${bot.gate.id}~${bot.gate.generation}` : null} stale={Boolean(delegatesQ.data && delegatesQ.error)} botStale={staleView} waitWhy={online ? undefined : t('say.whyOffline')} />
      <GiveLinkDrawer open={drawer === 'link'} onClose={closeDrawer} bot={bot} offer={offerQ.data} create={createLink} onDone={() => linkDone(botKey)} />
      <KeyDrawer open={drawer === 'key' || keyId !== undefined} onClose={closeDrawer} editing={editingKey} editId={keyId} known={linkQ.data !== undefined && (linkQ.link?.keysKnown ?? true)} linkId={linkId} mint={mint} edit={keyChange} url={linkQ.link?.url} taken={(linkQ.link?.keys ?? []).filter((k) => k.id !== keyId).map((k) => k.name)} keyIds={linkQ.link?.keysKnown ? linkQ.link.keys.map((k) => k.id) : undefined} rights={linkQ.link?.keyAccess === true} accessCap={accessCap} />
      <LimitsDrawer open={drawer === 'linkset'} onClose={closeDrawer} link={linkQ.link} patch={patchLink} remove={deleteLink} />
      <RepointDrawer open={drawer === 'repoint'} onClose={closeDrawer} bot={bot} computers={computers} repoint={repoint} />
      <ArchiveDrawer open={drawer === 'archive'} onClose={closeDrawer} botKey={botKey} name={bot.name} uid={bot.uid} editable={bot.caps.botExpect} claudeSession={claudeSessionOf(bot)} agyLead={bot.lead?.sessionAgent === 'antigravity'} />

      <ConfirmDialog
        overlayId="bots-pane-dismiss"
        isOpen={stopAction.open || stopStop.open}
        onOpenChange={(o) => { if (!o) { stopAction.close(); stopStop.close(); } }}
        title={t('start.dismissTitle')}
        body={t('start.dismissBody')}
        confirmLabel={t('start.dismissGo')}
        tone="danger"
        onConfirm={() => (stopAction.open ? stopAction : stopStop).confirm()}
      />
      <ConfirmDialog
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
              if (r.outcome !== 'done') return;
              setConfirm(null);
            });
          }
        }}
      />
      {(['reset', 'forget'] as const).map((k) => (
        <ConfirmDialog
          overlayId="bots-pane-conversation-confirm"
          key={k}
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
          confirmDisabled={held === k || (k === 'reset' && (settingsBusy || restartGone))}
          busy={action.running}
          outcome={dialogOwnOutcome(action.outcome, acted, k)}
          onCheck={() => action.readBack()}
          onConfirm={() => {
            if (k === 'reset' && restartGone) return;
            void runAction(k).then((r) => {
              if (r.outcome !== 'done') return;
              setRestartFor(null);
              setConfirm(null);
            });
          }}
        />
      ))}
      <HeldDangerConfirm
        overlayId="bots-pane-purge"
        held={held === 'purge'}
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
        onConfirm={() => void runAction('purge').then((r) => r.outcome === 'done' && setConfirm(null))}
      />
      <HeldDangerConfirm
        overlayId="bots-pane-delete"
        held={held === 'delete'}
        isOpen={confirm === 'delete'}
        onOpenChange={(o) => !o && leaveAction()}
        title={t('danger.delete.title', { name: bot.name })}
        // The Bot's link goes first (data.ts deleteBotFlow): said before the press when the page knows of one, and as a
        // maybe while the links are not read (the flow reads them fresh either way).
        body={t('delete.loss')}
        consequences={[...(linkQ.link ? [t('delete.link')] : linkQ.data ? [] : [t('delete.maybeLink')]), t('delete.tasks')]}
        consequenceIcons={linkQ.link || !linkQ.data ? ['link', 'stop'] : ['stop']}
        confirmText={bot.name}
        confirmLabel={t('danger.deleteGo')}
        busy={action.running}
        outcome={deleteWhy ? { kind: 'failed', message: t(`danger.delete.${deleteWhy}`) } : dialogOwnOutcome(action.outcome, acted, 'delete')}
        onCheck={() => action.readBack()}
        onConfirm={() =>
          void runAction('delete').then((r) => {
            if (r.outcome === 'done') {
              setConfirm(null);
              select(undefined);
            }
            // The link went and the Bot stayed: the Link tab shows it now, not at its next poll.
            else if (r.code === 'BOT_LINK_GONE_BOT_KEPT') void linkQ.refetch();
          })
        }
      />
    </div>
  );
}

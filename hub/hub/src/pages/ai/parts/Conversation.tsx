// The open chat on /ai/c/<sid>. Its source comes from the chat's own reference
// (computer handle, realm, session id; never the top bar) through kit/agent/conversations, so a reload or a hand-off from
// New chat looks the same. The kit's ConversationView draws it: the header, the transcript with its gates, Details
// (Activity, Edits, Usage) taking the pane's place at m and l. The source is the ACTIVE one (through
// kit/agent/conversationsActive), so Send, Stop and the gate card's buttons act, each only when the capability table allows
// and otherwise saying why. An outcome without proof stays "may have gone through" and nothing sends it again.
// The chat runs on its OWN computer (chatComputer.ts: its link's handle, found in the shown realm's computer list), whatever
// the top bar shows: the transcript, Send, Stop, the gates, Details, the menus, "/" and "@", pictures and the pause band all go
// there, and the top bar keeps its computer. A computer that cannot be found, or cannot serve the chat now (stopped, on its
// way up, failed, its agent not answering), says so in one band under the header with its way forward (ComputerBand.tsx);
// nothing is ever opened or sent on another computer as a stand-in.
import { useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type MutableRefObject, type ReactNode } from 'react';
import { headName } from '@kit/agent/headName';
import { useTellMissingChat } from '@kit/agent/missingChat';
import { onLiveEnded } from '@kit/agent/useLiveSession';
import { SlimHead, type SlimParts } from '@kit/agent/slim/SlimHead';
import { SlimLimit, useLimitOut } from '@kit/agent/slim/SlimLimit';
import { providerOf } from '@kit/chat/bot';
import { MessageBox } from '@kit/chat/MessageBox';
import { botLinks } from '../../bots/links';
import { failedAsk } from '@kit/agent/slim/failedAsk';
import slimStrings from '@kit/agent/slim/slim.strings.en.json';
import { ChatModelBox, copyOpened, type StartPick } from '../../../ask/panel/ModelBox';
import { useDoors } from '../crew/Shelf';
import { useSideHost } from '../beside/sideHost';
import { plainBlocks, type DeedWords } from './browserSteps';
import { useDeedWords } from './useDeedWords';
import type { Side } from '@kit/chat/side/useSidePanel';
import { useKeptPlace } from './keptPlace';
import { usePageSource } from './pageSource';
import { ChatPlaceContext, useChatGo } from './Pane.pure';
import { agent, chooseComputer, computerSel, computerState, hostEnv, isRealmOrGlobal, plan, useCore, useRealms, type Target } from '@core';
import { attach as A, readFiles, revoke, subscribePause } from '@ask/io';
import {
  AllowEverythingConfirm, ApprovalMode, GateAllowAll, GateComputer, allowEverythingOffered, useApproval, useApprovalModeNote,
  Button, choseModel, Composer, ConfirmDialog, type ConversationView, ReviewDoors, ReviewReports, lastReviewed, copyReply, createPauseStore, IconButton, useModelCatalogue, PauseBand, RateLimitChip, ShellJobRows, SplitLayout, TextButton, ThinkLevel, composerCount, composerPlain, createUsageStore, mentionsKept, ContinueOnHoody, continueOnHoodyItems, skippedQuestion, useHeldQuestion,forkItems, forkWholeItems, formatBytes, formatNumber, mainWaits, shownShellJobs,
  CONV_AUTO as AUTO, CONV_MAX as MAX, ChatLinkHost, StepPictureHost, type StepPictureReader, readSessionImage, queuedIsCommand, queuedOf, setQueued, useQueuedSend, usePageLink, type LinkTarget, useActiveConversationHold, useChatThinking, useChromeHidden, useConvComposer, useIsPhone, useNow, useSearchParam, useShellData, useSizeClass, useStrings, useWhy, useWindowTitleDetail,
  type ActiveSource, type ChatThinking, type ComposerFiles, type ComposerNote, type ConvRef, type ConvSnapshot, type DraftFile, type ForkHost, type ForkOutcome, type PendingRef, type ShellJobStops, type ShellJobStopsSnapshot, type TurnItems,
  type DetailsTab, type ShownComputer, type ConvComputer, type ConvMeta,
} from '@kit';
import { type ConversationViewProps, type TalkAt, useEarlyHead } from '@kit';
import { AgentTalk, TermTalk } from '../../bots/one/AgentTalk';
import type { HomeComputer } from '../../bots/parts/place/BotSide';
import { useAiRealm } from '../aiRealm';
import { ownModelLinks } from './ownModelLinks';
import { linkBoardAddPath } from '../../board/links';
import { noteName } from '../../notes/links';
import { chatAgentLink, chatLink, links, skillsFromChat } from '../links';
import { forkOrigins, type ForkAt } from './forkOrigins';
import { keyOf } from './chats.logic';
import { useAutoApproveTurn } from './autoApproveTurn';
import { attemptTarget, attemptsOf, takeBackToDraft } from './conversationAttempts';
import { ChatBot, useChatBotName } from './ChatBot';
import { ChatHead } from './Main';
import { ChatStop } from './ChatStop';
import { ComputerBand, type ComputerBandState } from './ComputerBand';
import { ConvMenu, type MenuAsk } from './ConvMenu';
import { useChatOpeningFocus } from './openingFocus';
import { ReviewChip } from './ReviewChip';
import { PlanEnded } from './PlanEnded';
import { SessionPanel } from './SessionPanel';
import { UsageTurns } from './usageTurns';
import { attemptKey, type ChatId } from './closeAttempts';
import { lostFiles } from './lostFiles';
import { listShows } from './RowChat';
import { useAiChats, useAiPause, useRealmName } from './Pane';
import { trimAttempts, type TrimAttempt } from './trimAttempts';
import { useTrimMenu, type TrimNow } from './trimItems';
import { notHereKey, useSlashCommands, type HostRuns, type SkillDoors, type SlashAt, type SlashCommand } from './slashCommands';
import { SkillPanel, useSkillBeside } from './slashSkills';
import { SlashTurns, turnArg, type TurnAsk, type TurnAskOf, type TurnProviders } from './slashTurns';
import { chatAgent, hasNoTools } from './capability';
import { useAgents, useAgentsOn } from '../agents/data';
import { useChatRowUnread, useChatSessionRow, useOpenChatComputer, useReadsHeld } from './chatComputer';
import { chatChanged } from './chatChanged';
import { useMentionFiles, type MentionAt } from './mentionFiles';
import { ownWords, useMentionHost, useMentionSource, withMentions } from '../../mention/links';
import { beside } from '@kit/chat/before/before.pure';
import { sentIn, useSentHere } from '@kit/chat/before/useSentHere';
import { fromOf } from './attachOrigin';
import { AttachDialogs, useAttachSources, type AttachDialogsShown } from './attachSources';
import { pageFaq } from '../faq';
import aiStrings from '../strings.en.json';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';
import { FILE_READ_MAX, readFileBytes } from '../../files/links';
import { liveTarget } from '../liveTarget';
import { seesNoPictures } from '../seesPictures';

/** What a chat's own "/" command asks the page for: a chat menu dialog, or a Details tab. */
type HostAsk = MenuAsk['what'] | 'usage' | 'session';

export interface ConversationProps {
  sid: string;
  /** The link's computer handle and realm (the chat's own reference). */
  computer: string;
  realm: string;
  /** The end of the computer's id the link carries (links.ts idTail); '' or absent: a link from before. */
  idEnd?: string;
  /** The chat list, placed by the conversation's frame. */
  pane: ReactNode;
}

const NO_DRAFT: readonly DraftFile[] = [];
/** The files each chat's last send took, the host's own and the page's, by id. It outlives the page, as the kit's record of that send does. */
const sentWith = new Map<string, string>();
const fileIds = (source: ActiveSource, atts: readonly A.Att[]): string => [...(source.draftFiles?.() ?? NO_DRAFT), ...atts].map((x) => x.id).sort().join(' ');
const NO_SOURCE = () => () => {};
/** The card's "Allow everything in this chat…" ask (kit GateAllowAll), under a plain name the page-anatomy walk reads as a provider. */
const AllowAllProvider = GateAllowAll.Provider;
/** The computer the chat's approval cards act on, named in their heading (kit GateComputer), under the same kind of plain name. */
const CardComputerProvider = GateComputer.Provider;
/** What can be done about a review that did not finish (kit reviewDoors), under the same kind of plain name. */
const ReviewDoorsProvider = ReviewDoors.Provider;

/** `status`: the computer list's status word for the chat's computer ('' when it has none). */
/** `onTop`: the chat's computer is the top bar's. `modelHref`: this chat's own model switch, for a chat of another computer
 *  ('' on the top bar's, where Models & keys is its computer's page). `untitled`: what stands for a title nobody could read ('' while the
 *  chat answers: one without a title is a new chat). `naming`: its title is still being read. */
interface Host { botName: string; untitled: string; naming: boolean; computer: string; realm: string; title: string | null; folder: string; agent: string; agentHref: string; status: string; onTop: boolean; modelHref: string }

/** The computer's state for the header's chip: the engine's own word on it while it cannot serve the chat (newer than the
 *  list); running while its agent answers (`heard`: past the engine's check, reachable, its state known: the list may still say
 *  stopped after a Start); else the list row's status word (core computerState); undefined while neither says. */
function chipState(engine: ConvComputer | undefined, status: string, heard: boolean): ConvMeta['computerState'] {
  if (engine) return engine.k === 'stopped' ? 'stopped' : engine.k === 'failed' ? 'attention' : engine.k === 'unreachable' ? (status ? computerState(status) : undefined) : 'starting';
  if (heard) return 'running';
  return status ? computerState(status) : undefined;
}

/** The source with the page's words: the computer's and realm's names, and the title and folder from the chat list. Every
 *  operation is the source's own, unchanged: a wrapper that dropped them would leave the gate cards read-only. The page draws
 *  the computer's own recovery (ComputerBand) when the source says the computer cannot serve the chat, so the source's reach
 *  line saying the same is left out then. */
function withHost(src: ActiveSource, host: Host, trim: TrimAttempt | undefined, pending: string, later: string, never: string, switchLabel: string, deeds: DeedWords): ActiveSource {
  let last: { inner: ConvSnapshot; view: ConvSnapshot } | null = null;
  const snapshot = (): ConvSnapshot => {
    const inner = src.snapshot();
    if (last && last.inner === inner) return last.view;
    const state = chipState(inner.computer, host.status, inner.facts.reach === 'ok' && inner.facts.state !== 'loading');
    const meta = inner.meta ? { ...inner.meta, botName: host.botName, computer: host.computer, realm: host.realm, ...(host.folder ? { folder: host.folder } : {}), ...(host.agent ? { agent: host.agent, ...(host.agentHref ? { agentHref: host.agentHref } : {}) } : {}), ...(state ? { computerState: state } : {}) } : undefined;
    // While the chat's own name is read, its first message does not stand in for it: that would be another name a moment later.
    const view: ConvSnapshot = { ...inner, title: host.title?.trim() ? host.title : host.naming ? '' : inner.title?.trim() ? inner.title : host.untitled || inner.title, ...(meta ? { meta } : {}) };
    if (!host.onTop) view.blocks = ownModelLinks(view.blocks, host.modelHref, switchLabel);
    view.blocks = plainBlocks(view.blocks, deeds);
    if (inner.computer) {
      // The blocks as rewritten above (a stopped chat's saved "Open AI models" stays this chat's own), less the reach line.
      view.blocks = view.blocks.filter((b) => b.key !== 'reach');
      // Nothing of the chat could be read yet (no saved copy): one quiet line says when it shows, never "Reading this chat…"
      // for as long as the computer cannot answer. An agent that answers, but not for this chat: the source's own line, for nothing
      // shows by itself later. A computer whose server ended: that they can't be shown any more (the band says why).
      if (view.blocks.length === 0) view.blocks = inner.computer.chat ? inner.blocks.filter((b) => b.key === 'reach') : [{ k: 'line', key: 'reach', text: inner.computer.expired ? never : later, tone: 'muted' }];
    }
    if (trim) {
      const blocks = view.blocks.filter(b => !b.trimHold);
      view.blocks = [...blocks, { k: 'line', key: 'trim', tone: 'muted', text: pending, trimHold: trim, recheck: true }];
    }
    last = { inner, view };
    return view;
  };
  return {
    refreshHistory: src.refreshHistory ?? (trim ? () => trim.calls.turns(trim.chat.sid, trim.chat.realm) : undefined),
    stopTrackingTrim: attempt => {
      if (!trim) return src.stopTrackingTrim?.(attempt);
      if (attempt !== trim || !trimAttempts.drop(trim)) return;
      const held = src.snapshot().blocks.find(b => b.trimHold)?.trimHold;
      if (held) src.stopTrackingTrim?.(held);
    },
    validateTrim: src.validateTrim, removeEarlier: src.removeEarlier,
    kind: src.kind, ref: src.ref, snapshot, subscribe: (f) => src.subscribe(f), watch: (w, r) => src.watch(w, r), can: (a, g) => src.can(a, g),
    ...(src.approvals ? { approvals: src.approvals } : {}),
    send: (d, o) => src.send(d, o), stop: (sc) => src.stop(sc), decide: (g, d) => src.decide(g, d), answer: (g, a) => src.answer(g, a),
    check: (q) => src.check(q), dismissDecision: (g, tok) => src.dismissDecision(g, tok), canDismiss: (g) => src.canDismiss(g),
    ...(src.shellJobs ? { shellJobs: () => src.shellJobs!() } : {}),
    // The account's usage-limit reading: the source's own, only where it has an agent stream.
    ...(src.rateLimit ? { rateLimit: () => src.rateLimit!() } : {}),
    // Check again on a turn whose end could not be read (a read, never a send): the source's own, only where it has it.
    ...(src.recheckOutcome ? { recheckOutcome: () => src.recheckOutcome!() } : {}),
    // Start the chat's stopped computer, and read the computer and its agent again: the source's own, only where it has them.
    ...(src.startComputer ? { startComputer: () => src.startComputer!() } : {}),
    ...(src.reopen ? { reopen: () => src.reopen!() } : {}),
    // Row actions under a message: the source's own, only where it has them.
    ...(src.resend ? { resend: (p: PendingRef) => src.resend!(p) } : {}),
    ...(src.retry ? { retry: src.retry.bind(src) } : {}),
    ...(src.takeBack ? { takeBack: (p: PendingRef) => src.takeBack!(p) } : {}),
    ...(src.withdraw ? { withdraw: (p: PendingRef, then: 'remove' | 'edit') => src.withdraw!(p, then) } : {}),
    // The files the host holds for the next message (a message taken back brings its files there): the source's own, only where it has them.
    ...(src.draftFiles ? { draftFiles: () => src.draftFiles!() } : {}),
    ...(src.dropDraftFile ? { dropDraftFile: (id: string) => src.dropDraftFile!(id) } : {}),
    // Fork from a reply: the source's own, only where it has it.
    ...(src.fork ? { fork: (o?: { turn: number; pin?: number }) => src.fork!(o) } : {}),
    // Read at each use: it comes and goes with what the agent names, and this wrapper outlives a read of the agent.
    get continueOnHoody() { return src.continueOnHoody ? () => src.continueOnHoody!() : undefined; },
    get keepsLevel() { return src.keepsLevel === true; },
    // A fork left pending is recovered through the same source (Check the fork, the list of unconfirmed forks).
    ...(src.checkFork ? { checkFork: (k1: string) => src.checkFork!(k1) } : {}),
    ...(src.hideFork ? { hideFork: (k1: string) => src.hideFork!(k1) } : {}),
    ...(src.forks ? { forks: () => src.forks!() } : {}),
    // Allow everything goes through the source's own switch (the engine's), and a change of it is told to the source: only where it has them.
    ...(src.setAutoApprove ? { setAutoApprove: (want: boolean, at?: Parameters<NonNullable<ActiveSource['setAutoApprove']>>[1]) => src.setAutoApprove!(want, at) } : {}),
    ...(src.approvalChanged ? { approvalChanged: () => src.approvalChanged!() } : {}),
    // A requested review's Stop and Check again, and the session's review reports: the source's own, only where it has them.
    ...(src.stopReview ? { stopReview: (taskId: string) => src.stopReview!(taskId) } : {}),
    ...(src.checkReview ? { checkReview: () => src.checkReview!() } : {}),
    ...(src.reviewReports ? { reviewReports: () => src.reviewReports!() } : {}),
  };
}

const noJobs = (): (() => void) => () => undefined;
const noJobsSnap = (): ShellJobStopsSnapshot | null => null;

/** The chat's shell jobs under Activity → Running now: the source's own store, drawn only while it has a row to show,
 *  so the panel's "nothing is running" words stay right. Ages are read at each render; the clock only redraws once a minute
 *  while the chat has a store (its value is never used, so a new store or a render between ticks never shows an old time). */
function useShellJobs(source: ActiveSource | null): ReactNode {
  const stops: ShellJobStops | null = useMemo(() => source?.shellJobs?.() ?? null, [source]);
  const snap = useSyncExternalStore(stops ? stops.subscribe : noJobs, stops ? stops.snapshot : noJobsSnap);
  useNow(stops !== null, 60_000);
  const now = Date.now();
  return stops && snap && shownShellJobs(snap).length > 0 ? <ShellJobRows stops={stops} now={now} /> : undefined;
}

/** The chat's model as its agent reports it, for the message box and the head. Read for the chat, again when Details opens or closes, and
 *  whenever a change of a chat's model ended (Details › Session has the same switch). What was read stays until the next read answers, so
 *  the box never falls back to "Choose a model" while it has one; a read that fails, or names none, takes it away. Null until read.
 *  `member`: the person's own plan the chat runs on (Claude's, Google's), null for none; fixed for a chat. */
function useHeadModel(target: Target | null, closed: boolean, sid: string, realm: string, rev: number): { spec: string | null; member: plan.PlanMember | null } {
  const [ended, setEnded] = useState(0);
  useEffect(() => onLiveEnded((key) => { if (key.endsWith(`|${sid}`)) setEnded((n) => n + 1); }), [sid]);
  const chat = target ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${sid}` : '';
  const k = target ? `${chat}|${rev}|${ended}|${closed}` : '';
  const [read, setRead] = useState<{ chat: string; model: string | null } | null>(null);
  const [kind, setKind] = useState<{ chat: string; member: plan.PlanMember | null } | null>(null);
  useEffect(() => {
    if (!target) return;
    let mounted = true;
    void agent.readLive(agent.liveApi(target, realm), sid).then((r) => {
      if (!mounted || r.stale) return;
      const on = r.live?.fixed.backend;
      // An Antigravity chat has its model in a field of its own (core live.ts).
      setRead({ chat, model: (on === 'antigravity' ? r.live?.agyModel : r.live?.model) ?? null });
      if (on) setKind({ chat, member: on === 'hoody' ? null : on === 'antigravity' ? 'antigravity' : 'claude' });
    }, () => { if (mounted) setRead(null); });
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `k` names the target and the chat
  }, [k]);
  return { spec: read && read.chat === chat ? read.model : null, member: kind !== null && kind.chat === chat ? kind.member : null };
}

/** The computer's own label of the model a chat on the person's plan runs on, read once in the chat's realm. null until that read
 *  settled (the chip waits, so no id is shown first); '' when the computer has none, and for a chat on no plan. */
function usePlanLabel(target: Target | null, realm: string, spec: string | null): string | null {
  const on = spec === null ? null : plan.planModelOf(spec);
  const k = target && on ? `${target.project.id}|${target.container.id}|${target.container.server_name ?? ''}|${realm}|${on.member}` : '';
  const [read, setRead] = useState<{ k: string; models: readonly { id: string; label: string }[] } | null>(null);
  useEffect(() => {
    if (!target || k === '') return undefined;
    let live = true;
    const member = on?.member;
    void agent.readClaude(agent.agentApi(target, realm)).then((r) => { if (live && !r.stale) setRead({ k, models: (member === 'claude' ? r.set.models : r.agy.models) ?? [] }); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `k` names the target, the realm and the plan
  }, [k]);
  if (!on) return '';
  return read?.k === k ? read.models.find((m) => m.id === on.model)?.label ?? '' : null;
}

/** Continue on Hoody under a turn that met the limit, with the account's last usage reading. */
function LimitOffer({ source, use }: { source: ActiveSource; use: () => TurnItems }) {
  const read = useCallback(() => source.rateLimit?.() ?? null, [source]);
  return <ContinueOnHoody use={use} reading={useSyncExternalStore(source.subscribe, read)} />;
}

/** A trim cut the chat's history on its computer, and the open source still holds the transcript it had. Opening the chat again (the hold is
 *  released, a new one is taken) reads it as it is now: the page is shown again under a new key. */
export function Conversation(props: ConversationProps) {
  const [again, setAgain] = useState(0);
  return <ConversationOpen key={again} {...props} onReload={() => setAgain((n) => n + 1)} />;
}

/** The most one step picture's read takes (the files route's own bound, at most 16 MiB). */
const STEP_PICTURE_MAX = Math.min(FILE_READ_MAX, 16 * 1024 * 1024);

function ConversationOpen({ sid, computer, realm, idEnd = '', pane, onReload }: ConversationProps & { onReload: () => void }) {
  const t = useStrings(strings);
  // The AI FAQ's settle answer: the ⋯ menu's Rename, Close and Delete and a reply's Remove what follows link it while their change waits.
  const tp = useStrings(aiStrings);
  const { byId } = pageFaq(tp);
  const why = useWhy();
  const go = useChatGo();
  // Set where the chat is drawn beside another page (the AI panel).
  const place = useContext(ChatPlaceContext);
  const openingOver = useRef('');
  // A phone gives an open chat the whole screen: its own head line leads back to the list of Bots and agents, or to the chats alone
  // where this load serves no Bots.
  const toList = usePageLink('bots')?.kind === 'hub' ? botLinks.phoneList : links.tab;
  useChromeHidden(useIsPhone() && place === null, () => go(toList), { ownWayOut: true });
  const c = useAiChats();
  const pause = useAiPause();
  const realmName = useRealmName();
  const { selected: shownRealm, pinned: realmPin } = useRealms();
  const account = useCore().account ?? '';
  // The page New chat starts on the model last picked for this computer: another provider's model pressed in this chat is such a pick.
  const ref = useMemo<ConvRef>(() => ({ computer, realm, sid }), [computer, realm, sid]);
  // The chat's OWN computer, by its link's handle: the top bar's when it is that one, else the one computer of the shown realm's
  // list with that handle. Every read and write of this chat goes there; the top bar keeps its own computer. Without a name there
  // is no handle, so nothing opens on a guess.
  // Looked up by the AI layout, once for this chat and the list beside it.
  const own = useOpenChatComputer();
  // A link whose realm this sign-in cannot act in opens nothing and says so: a sign-in bound to one realm sends every agent
  // call there whatever the call names (core agentRealm), so another realm's chat would be read in its place; and a link with
  // no readable realm names no chat.
  const realmOk = isRealmOrGlobal(realm) && (realmPin === null || realmPin === 'all' || realm === realmPin);
  const found = realmOk && own.k === 'found' ? own : null;
  const shown: ShownComputer | null = found?.at ?? null;
  // The chat's record of what is typed, sent and stopped is kept under its computer's ID: a computer renamed meanwhile gives the chat a
  // new link, never an empty box, and a second computer with the handle never gets the text. While the computer is not known for a
  // moment the id last known for this link stands (no box is drawn then); never known: the handle (nothing was typed yet).
  const linkKey = `${attemptTarget(account, computer, realm, sid)}|${idEnd}`;
  const lastId = useRef<{ link: string; id: string } | null>(null);
  if (shown) lastId.current = { link: linkKey, id: shown.id };
  const ownId = lastId.current?.link === linkKey ? lastId.current.id : '';
  // Also what tells this chat from the one with the same session id on a second computer with the handle: only the link's end differs.
  const attempts = attemptTarget(account, ownId || computer, realm, sid);
  // Nothing is opened while the computer is not known (never on the top bar's computer as a stand-in).
  const { source: inner, opening } = useActiveConversationHold(shown ? ref : null, shown);
  // `here`: the chat's computer is known, so its calls have a target (whatever the top bar shows). `onTop`: it is the top bar's.
  const here = !!found;
  const onTop = !!found?.here;
  // The computer list still being read (the only time a shown computer has no name yet): the chat is about to open, not unreadable.
  const { computersRead: listRead, computers: shellComputers } = useShellData();
  const namesReading = !!c && c.handle === '' && listRead === 'loading';
  const target = found?.target ?? null;
  // The chat's row: the top bar's list row when that list holds it; else read on the chat's own computer, whatever the top bar
  // shows (another computer's chat, and the top bar's own one the loaded list does not hold: an older chat, a direct link).
  // A rename, close or delete reads either again (the list's reload, chatChanged).
  // (For the top bar's own computer, once its list has answered: before that it is about to hold the chat.)
  const topRow = onTop ? c?.chats.rows?.find((r) => r.key === keyOf(realm, sid)) : undefined;
  const topAnswered = !!c && (c.chats.rows !== undefined || c.chats.error !== null);
  const rowAt = here && !topRow && (!onTop || topAnswered) ? target : null;
  const ownRow = useChatSessionRow(rowAt, realm, sid);
  const rowUnread = useChatRowUnread(rowAt, realm, sid);
  // On a phone the name the early head showed on the way in stands until the row answers (shell/arriving/TalkWait.tsx): only this chat's.
  const talk: TalkAt = { kind: 'chat', sid, computer, realm, idend: idEnd };
  const head = useEarlyHead(), held = useReadsHeld();
  const early = head?.nameShown(talk) ?? null;
  // Only a phone's head has the quiet bar for a name on its way. Offline nothing is on its way: the chat says what it has.
  const naming = head !== null && !held && early === null && !topRow && !ownRow && ((onTop && !topAnswered) || rowUnread);
  const row = topRow ? { title: topRow.title, folder: topRow.cwd, agent: topRow.agent ?? '', origin: topRow.origin ?? (topRow.rowState ? null : undefined) } : ownRow;
  // Whose chat it is, at the start of the header's line. A chat of no Bot, and one nothing is known of, has none.
  const origin = row?.origin;
  const botName = useChatBotName(target, realm, origin);
  const owner = origin ? <ChatBot at={target} realm={realm} origin={origin} /> : undefined;
  // The engine's own word on the chat's computer while it cannot serve the chat (ConvComputer), as one key ('' while it can):
  // `+` a start runs, `!` the last Start was refused, `-` its server ended (no Start), `?` its agent answers, but not for this chat. The
  // band below draws it.
  const readComputer = useCallback(() => { const x = inner?.snapshot().computer; return x ? `${x.k}${x.starting ? '+' : x.refused ? '!' : x.expired ? '-' : x.chat ? '?' : ''}` : ''; }, [inner]);
  const computerNow = useSyncExternalStore(inner ? inner.subscribe : NO_SOURCE, readComputer, readComputer);
  // When the chat's computer comes up while the chat is open (first the engine says it cannot serve the chat, then its agent
  // is heard: reachable, its state read), the computer list is read again once, so its status words follow. No word yet is
  // not "came up": a Try again that opens the check again clears the band before anything answered, and another chat opened on
  // that computer starts with no word. Only the same chat's source counts.
  const readHeard = useCallback(() => { const x = inner?.snapshot(); return !!x && !x.computer && x.facts.reach === 'ok' && x.facts.state !== 'loading'; }, [inner]);
  const heardNow = useSyncExternalStore(inner ? inner.subscribe : NO_SOURCE, readHeard, readHeard);
  const upKey = target ? `${target.project.id}|${target.container.id}` : '';
  const down = useRef<{ key: string; src: typeof inner } | null>(null);
  const foundRetry = found?.retry;
  useEffect(() => {
    if (computerNow) { down.current = { key: upKey, src: inner }; return; }
    const was = down.current;
    // Not heard yet: the computer may still be down (a check under way); its word is waited for, for this same chat.
    if (!heardNow && was && was.key === upKey && was.src === inner) return;
    down.current = null;
    if (heardNow && inner && upKey && was && was.key === upKey && was.src === inner) foundRetry?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the engine's word on the computer, for this computer, moves it
  }, [computerNow, heardNow, upKey, inner]);
  const status = found?.status ?? '';
  // The agent's page reads the TOP BAR's computer (agents/AgentsView): the agent is a link there only for a chat on it, else plain text.
  // The Memory page reads the top bar's computer in the page's realm (aiRealm), or Global (?realm=global): its shortcut goes
  // only where that is this chat's computer and realm.
  const pageRealm = useAiRealm().realm;
  const memoryHref = !onTop ? '' : realm === 'global' ? `${links.memory}?realm=global` : realm === pageRealm ? links.memory : '';
  // The Skills page works on the top bar's computer too: "Manage skills" leads there only from a chat on it, with the way back.
  const skillsHref = onTop ? skillsFromChat(chatLink({ computer, realm, sid, ...(shown ? { id: shown.id } : {}) }), realm, pageRealm, realmPin !== null) : '';
  // Pages that act on the top bar's computer (Models & keys) are no destination for another computer's chat: its transcript's
  // "Open AI models" goes to this chat's own model switch instead (the chat, Details → Session → Model).
  const modelHref = onTop ? '' : chatLink({ computer, realm, sid, ...(shown ? { id: shown.id } : {}) }, 'model');
  // Its agent answers, but not for this chat (gone, or not reachable for this account): it has no title to show, and it is no new
  // chat. Nor is one that cannot be reached at all.
  const readReach = useCallback(() => { const f = inner?.snapshot().facts; return f ? f.reach : 'ok'; }, [inner]);
  const reach = useSyncExternalStore(inner ? inner.subscribe : NO_SOURCE, readReach, readReach);
  useTellMissingChat(sid, reach, heardNow);
  const untitled = reach === 'ok' ? '' : t(reach === 'missing' ? 'conv.title.missing' : 'conv.title.unread');
  // A chat that is not there has no field to write in: nothing sent there would arrive. The field stays where the person has already
  // written something, and where the chat answered while this page was open (it may be back in a moment).
  const boxOf = useRef('');
  if (heardNow || attemptsOf(attempts).draft.trim() !== '') boxOf.current = attempts;
  const noBox = reach === 'missing' && boxOf.current !== attempts;
  const host: Host = { botName, untitled, naming, computer: found ? found.name : computer, realm: realmName(realm), title: row?.title ?? early, folder: row?.folder ?? '', agent: row?.agent ?? '', agentHref: onTop && row?.agent ? chatAgentLink(row.agent, realm, shownRealm, realmPin !== null) : '', status, onTop, modelHref };
  const hostKey = `${host.botName}|${host.untitled}|${host.naming}|${host.computer}|${host.realm}|${host.title ?? ''}|${host.folder}|${host.agent}|${host.agentHref}|${host.status}|${host.onTop}|${host.modelHref}`;
  // The terminal's window title names the open chat (term/shell/windowTitle.tsx; the web reads nothing from it).
  useWindowTitleDetail(host.title);
  useSyncExternalStore(trimAttempts.subscribe, trimAttempts.version, trimAttempts.version);
  const attempt = shown ? trimAttempts.get(attemptKey({ computer, realm, sid, target: shown.id })) : undefined;
  const trim = attempt?.phase === 'unknown' ? attempt : undefined;
  const pending = t('conv.trimUnknown');
  const later = t('conv.at.later', { computer: host.computer });
  const never = t('conv.at.never');
  const switchLabel = t('conv.switchModel');
  const deeds = useDeedWords();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- hostKey names every word of the host
  const source = useMemo(() => (inner ? withHost(inner, host, trim, pending, later, never, switchLabel, deeds) : null), [inner, hostKey, trim, pending, later, never, switchLabel, deeds]);
  const jobsExtra = useShellJobs(source);
  // The reply's links read against this chat's own computer and its realm's list (the Board's chat tile does the same).
  const linkChat = shown;
  const servesBoard = !!usePageLink('board');
  const boardAdd = useMemo(() => (servesBoard && linkChat ? (tg: LinkTarget, runs = linkChat) => linkBoardAddPath(runs, tg) : undefined), [servesBoard, linkChat]);
  // Ask the agent to fix it: into this chat's draft, as Edit puts a message taken back.
  const ask = useCallback((text: string) => takeBackToDraft(attempts, text), [attempts]);
  // Words written in the panel's new chat and not sent yet come along, once.
  const words = useRef(place?.from?.words ?? '');
  useEffect(() => { const w = words.current; if (!ownId || !w.trim()) return; words.current = ''; ask(w); }, [ask, ownId]);

  // The panel beside the talk; the address may ask for one of its tabs (?side=changes).
  const [sideAsked] = useSearchParam('side');
  const [detailsOpen, setDetailsOpen] = useState(sideAsked !== undefined);
  const [tabAsks, setTabAsks] = useState(0);
  const showBeside = useRef<Side['show'] | null>(null);
  const beside = useCallback<Side['show']>((what) => showBeside.current?.(what), []);
  const [modelFocus, setModelFocus] = useState(0);
  // /clear's confirm: the composer asks with what Clear does; the dialog is drawn beside the view, never in its slots.
  const [clearRun, setClearRun] = useState<(() => void) | null>(null);
  const askClear = useCallback((run: () => void) => setClearRun(() => run), []);
  useEffect(() => { setClearRun(null); }, [attempts]);
  // The chat's own "/" commands: /rename and /exit open the chat menu's Rename and Close, /usage the Usage tab, and
  // /effort and /verbosity the Session tab where they are set. The same dialogs and controls, never a copy.
  const [menuAsk, setMenuAsk] = useState<MenuAsk | null>(null);
  const askCount = useRef(0);
  const [tab, setTab] = useState<DetailsTab | undefined>(undefined);
  const askHost = useCallback((what: HostAsk, seed?: string) => {
    if (what === 'usage' || what === 'session') { setTab(what); setTabAsks((n) => n + 1); return; }
    askCount.current += 1;
    setMenuAsk({ what, n: askCount.current, ...(seed !== undefined ? { seed } : {}) });
  }, []);
  const switchModel = useCallback(() => {
    askHost('session');
    setModelFocus(n => n + 1);
  }, [askHost]);
  // A review that did not finish leads to the menu's own Review now and Automatic review, on the chat's last work only.
  const readReviewed = useCallback(() => (source ? lastReviewed(source.snapshot().blocks) : ''), [source]);
  const reviewed = useSyncExternalStore(source ? source.subscribe : NO_SOURCE, readReviewed, readReviewed);
  const reviewDoors = useMemo(() => (here && reviewed ? { turnId: reviewed, again: () => askHost('reviewNow'), settings: () => askHost('autoReview'), other: () => askHost('otherReviewer') } : null), [here, reviewed, askHost]);
  const [detailLink, setDetailLink] = useSearchParam('details');
  // A Switch model link (?details=model) asks once: the ask is taken out of the address once it is done, so the same link
  // followed again (Details closed meanwhile) asks again, and Back does not ask again. It waits for the chat's source: without
  // one there is no Details to open, and a Try again would have lost the ask.
  const detailsReady = here && source !== null;
  useEffect(() => {
    if (detailLink !== 'model' || !detailsReady) return;
    switchModel();
    setDetailLink(undefined, { replace: true, keepScroll: true });
  }, [detailLink, detailsReady, sid, switchModel, setDetailLink]);
  useEffect(() => { setMenuAsk(null); }, [attempts]);
  // A message still queued is not sent from a chat the person left (another chat, another page): said when they come back.
  // The composer alone going away (the chat could not be shown for a moment) says its own words (LiveComposer).
  useEffect(() => () => { const q = queuedOf(attempts); if (q === 'on' || q === 'gone') setQueued(attempts, 'left'); }, [attempts]);
  // A handled ask is dropped here, at page scope: a ConvMenu mounted again later sees none.
  const askDone = useCallback((n: number) => setMenuAsk((a) => (a && a.n === n ? null : a)), []);
  const [sizeRef, size] = useSizeClass<HTMLDivElement>('l');
  // The pictures a step made are read from this chat's computer, one file per picture, bounded, only while their step is open.
  const picProject = target?.project.id ?? '', picComputer = target?.container.id ?? '', picServer = target?.container.server_name ?? '';
  const pictures = useMemo<StepPictureReader | null>(() => (here && picProject && picComputer && picServer ? {
    read: (path, signal) => readFileBytes({ id: picComputer, name: '', project_id: picProject, server_name: picServer, status: '', rules: 'unknown' }, path, { maxBytes: STEP_PICTURE_MAX, signal }),
    // A picture sent with a message of this chat, read back from the agent's record (a reopened chat).
    stored: (id, signal) => readSessionImage({ project: { id: picProject }, container: { id: picComputer, server_name: picServer } }, realm, sid, id, signal),
  } : null), [here, picProject, picComputer, picServer, realm, sid]);
  // The chat the stored-picture reads belong to (shared with the side dock showing the same chat).
  const pictureSession = `${picComputer}|${realm}|${sid}`;
  // The pause band: the rail's store on the top bar's own computer; another computer's own store (and its event.pause_state).
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one store per computer (the target object may be rebuilt)
  const ownPause = useMemo(() => (target && !onTop ? createPauseStore({ api: agent.pauseApi(liveTarget(target)) }) : null), [onTop, target?.project.id, target?.container.id]);
  const ownPauseId = ownPause && target ? target.container.id : '';
  useEffect(() => (ownPause && ownPauseId ? subscribePause(ownPauseId, (st) => ownPause.apply(st)) : undefined), [ownPause, ownPauseId]);
  const bandPause = onTop ? pause : ownPause;
  // One usage store per chat while it is open, on its own computer; a chat whose computer is not known reads nothing.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one store per chat and computer (the target object may be rebuilt)
  const usage = useMemo(() => (target && here ? createUsageStore({ api: agent.usageApi(liveTarget(target)), id: sid, realm }) : null), [here, target?.container.id, sid, realm]);

  // The chat's approval mode where the person types (kit ApprovalMode). What it shows is the approvals read of THIS chat on its
  // own computer. The mode is changed as Details → Session changes it; Allow everything is switched by the source (the engine's
  // own write, so its send guard keeps the choice), and only after the confirm drawn below. The approval card's "Allow
  // everything in this chat…" opens that same confirm.
  const ap = useApproval(here && source ? target : null, sid, realm);
  const [allAsk, setAllAsk] = useState<string | null>(null);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the target follows the computer (the object may be rebuilt)
  const setYolo = useMemo(() => (source?.setAutoApprove && target ? (want: boolean) => source.setAutoApprove?.(want, target) ?? false : null), [source, target?.project.id, target?.container.id, target?.container.server_name]);
  const apNote = useApprovalModeNote(ap, () => source?.approvalChanged?.());
  // The approvals are read again whenever the chat's own state moves (a reply starts or ends, an approval arrives or goes, the
  // mode the source knows changes, auto-approve switched by any client): a switch made elsewhere, or lost with a restart of the
  // agent, shows at the next of those.
  const readModeSig = useCallback(() => {
    const f = source?.snapshot().facts;
    return f ? `${f.approval}|${f.turn}|${f.gate}|${f.queued}|${f.children}|${f.shells}|${f.asleep === true}|${String(f.auto)}` : '';
  }, [source]);
  const modeSig = useSyncExternalStore(source ? source.subscribe : NO_SOURCE, readModeSig, readModeSig);
  const readKeepsLevel = useCallback(() => source?.keepsLevel === true, [source]);
  const keepsLevel = useSyncExternalStore(source ? source.subscribe : NO_SOURCE, readKeepsLevel, readKeepsLevel);
  const apRetry = useRef(ap.retry);
  apRetry.current = ap.retry;
  const modeSeen = useRef(modeSig);
  useEffect(() => {
    if (modeSeen.current === modeSig) return;
    modeSeen.current = modeSig;
    apRetry.current();
  }, [modeSig]);
  const modeFacts = source?.snapshot().facts ?? null;
  const yoloCap = source?.can('setYolo');
  const allOpts = { computer: host.computer, setYolo, ...(yoloCap && !yoloCap.ok && yoloCap.reason === 'asleep' ? { yoloWhy: why(yoloCap) } : {}) };
  const allOffered = allowEverythingOffered(ap, allOpts);
  const apKey = ap.key;
  const askAll = useCallback(() => setAllAsk(apKey), [apKey]);

  // The chat this page shows NOW and whether it is still mounted: the dialog that carries a delete's answer outlives the menu (and this
  // render's props), so the answer is judged against these, never against the props of the render that built the menu.
  // `id`: its computer's, '' before that is known.
  const showing = useRef({ computer, sid, realm, id: ownId, mounted: true });
  showing.current = { computer, sid, realm, id: ownId, mounted: showing.current.mounted };
  // The list this page reads NOW (the top bar's computer): a finished request judges the list by this, never by the one captured
  // when its menu was built, because the list's refresh reads the query refs of the moment, whatever context the callback holds.
  const listNow = useRef(c);
  listNow.current = c;
  useEffect(() => { showing.current.mounted = true; return () => { showing.current.mounted = false; }; }, []);
  // A finished rename, close or delete reloads the list only when it shows that chat (the same rule as the list's own rows). A delete
  // that was made for THIS chat also leaves it (Back to the list); one made for another chat (a late answer after navigating) never moves the page.
  // The All computers list hears it too (any computer's chat), and so does this chat's own row read (useChatSessionRow).
  const reload = useCallback((chat: ChatId) => {
    const cur = listNow.current;
    if (cur && listShows(cur.at.realm, cur.at.target.container.id, chat)) void cur.chats.refetch();
    chatChanged(chat);
  }, []);
  useEffect(() => inner?.showChat?.(() => reload({ computer, realm, sid, target: ownId })), [inner, reload, computer, realm, sid, ownId]);
  const stillHere = (chat: ChatId) => showing.current.mounted && chat.computer === showing.current.computer && chat.sid === showing.current.sid && chat.realm === showing.current.realm
    && (chat.target === '' || chat.target === showing.current.id);
  // The turn menu on a finished reply. Built once; every read goes through the refs, set each render.
  const menuTarget = here ? target : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the api follows the computer (the target object may be rebuilt)
  const trimCalls = useMemo(() => (menuTarget ? agent.sessionApi(liveTarget(menuTarget)) : null), [menuTarget?.project.id, menuTarget?.container.id]);
  const trimNow = useRef<TrimNow | null>(null);
  trimNow.current = source
    ? { source, calls: trimCalls, chat: { key: attemptKey({ computer, realm, sid, target: menuTarget?.container.id ?? '' }), computer, realm, sid, target: menuTarget?.container.id ?? '' } }
    : null;
  // The container this page shows NOW: a finished trim reopens the chat only when it was made on it (the handle in the URL can name
  // another computer once the list changes, so the computer, realm and sid alone do not name where the trim went).
  const trimTarget = useRef('');
  trimTarget.current = menuTarget?.container.id ?? '';
  const trimDone = useRef<(chat: ChatId, last: number, version?: object) => void>(() => undefined);
  trimDone.current = (chat, last, version) => {
    const here = stillHere(chat) && chat.target !== '' && chat.target === trimTarget.current;
    if (here) inner?.trimmed?.(last, version);
    reload(chat);
    if (here) onReload();
  };
  // Fork from here, first in the same menu: the kit's item, on this chat's source. A fork is a keyed create in the chat's own
  // computer and realm, and the new chat opens through the AI tab's chat link (`chatLink`) ONLY once the create is settled (`opened`).
  // The answer of a fork or a Check can come after the page moved, and the kit keeps the source (and so a toast's Check again / Try again)
  // from the render that made the menu. So the chat an operation is made for is bound to the SOURCE that runs it (`sourceAt`, set when the
  // source is made), recorded by the new session id (forkOrigins), and the new chat is linked under THAT computer and realm only while that
  // chat is still the one shown and mounted (the same rule as a finished trim or delete above). Otherwise nothing opens and the kit says
  // the fork was made.
  const sourceAt = useRef(new WeakMap<object, ForkAt>());
  if (source && !sourceAt.current.has(source)) sourceAt.current.set(source, { computer, realm, sid, ...(shown ? { id: shown.id } : {}) });
  // The header's model chip: one press opens Details › Session, where the model and how hard it thinks are switched.
  const [modelRev, setModelRev] = useState(0);
  const { spec: headSpec, member: planMember } = useHeadModel(here ? target : null, !detailsOpen, sid, realm, modelRev);
  const delegated = planMember !== null;
  const planLabel = usePlanLabel(here ? target : null, realm, headSpec);
  const forkLive = useRef({ source, go, delegated });
  forkLive.current = { source, go, delegated };
  const [forkMenus] = useState(() => {
    const track = async (at: ForkAt, run: () => Promise<ForkOutcome>): Promise<ForkOutcome> => {
      const o = await run();
      if (o.k !== 'opened') return o;
      forkOrigins.put(o.sid, at);
      const g = o.guard;
      // The kit asks the guard once, in the turn it acts: a moved account makes the outcome unknown and nothing opens, so the record goes.
      return g ? { ...o, guard: { ...g, still: () => { const ok = g.still(); if (!ok) forkOrigins.take(o.sid); return ok; } } } : o;
    };
    const host: ForkHost = {
      source: () => {
        const src = forkLive.current.source, at = src ? sourceAt.current.get(src) : undefined;
        if (!src || !at) return null;
        return {
          can: (a: Parameters<typeof src.can>[0]) => src.can(a),
          ...(src.fork ? { fork: (o?: { turn: number; pin?: number }) => track(at, () => src.fork!(o)) } : {}),
          ...(src.continueOnHoody ? { continueOnHoody: () => track(at, () => src.continueOnHoody!()) } : {}),
          ...(src.checkFork ? { checkFork: (k1: string) => track(at, () => src.checkFork!(k1)) } : {}),
          ...(src.forks ? { forks: () => src.forks!() } : {}),
        };
      },
      open: (newSid) => {
        const at = forkOrigins.take(newSid), now = showing.current;
        if (!at || !now.mounted || at.computer !== now.computer || at.realm !== now.realm || at.sid !== now.sid || (at.id ?? now.id) !== now.id) return false;
        const to = chatLink({ computer: at.computer, realm: at.realm, sid: newSid, ...(at.id ? { id: at.id } : {}) });
        if (!to) return false;
        copyOpened(at.sid, newSid);
        forkLive.current.go(to);
        return true;
      },
    };
    // One host for every item: a reply's Fork from here, the header menu's Fork this chat and Continue on Hoody share the identity
    // binding above. The header menu's two are one hook; the page says at each render whether the chat runs on another agent's plan.
    const whole = forkWholeItems(host), hoody = continueOnHoodyItems(host);
    const useMenuItems = (): TurnItems => {
      const a = whole(), b = hoody();
      return forkLive.current.delegated ? { items: [...a.items, ...b.items] } : a;
    };
    return { reply: forkItems(host), whole, hoody, menu: useMenuItems };
  });
  const { turnMenu, providers: replyItems } = useTrimMenu({ now: () => trimNow.current!, onTrimmed: (chat, last, version) => trimDone.current(chat, last, version), faqItem: byId.settle, faqLabel: tp('settle.link') }, forkMenus.reply);
  // A typed /fork or /trim runs these same items.
  const turnItems = useMemo<TurnProviders>(() => ({ reply: replyItems, whole: forkMenus.whole }), [replyItems, forkMenus.whole]);
  const [turnAsk, setTurnAsk] = useState<TurnAsk | null>(null);
  // The add menu's dialogs (a file from a computer, notes) are drawn beside the view, like the confirmations: never in the composer's slot.
  const [attachShown, showAttach] = useState<AttachDialogsShown | null>(null);
  // So is "New skill" from the "/" list, and the look at a skill that is not trusted (slashSkills.tsx).
  const skills = useSkillBeside(attempts, target && here ? { target, realm, cwd: host.folder } : null, host.computer, skillsHref);
  const turnAsks = useRef(0);
  const askTurn = useCallback((a: TurnAskOf) => { turnAsks.current += 1; setTurnAsk({ ...a, n: turnAsks.current }); }, []);
  useEffect(() => { setTurnAsk(null); }, [attempts]);
  // The working bar's Stop (SessionView): the composer's own Stop, handed up by LiveComposer (one attempt, one set of unknown-outcome rules).
  const [workStop, setWorkStop] = useState<WorkStop | null>(null);
  // The header's capability line: said only when the computer's agent list shows this chat's agent with no tools at all.
  // Read in the chat's own realm whenever the shown one is another (under All realms the context's is 'all', which GET /agents
  // refuses unsent); in the realm shown when it is the chat's.
  const allShown = shownRealm === 'all';
  const chatRealm = isRealmOrGlobal(realm) && realm !== shownRealm ? realm : undefined;
  // The top bar's own computer reads the list every page shares; another computer's is read there.
  const agentsWanted = here && host.agent !== '' && (!allShown || chatRealm !== undefined);
  const agentsTop = useAgents(onTop && agentsWanted, chatRealm);
  const agentsOwn = useAgentsOn(here && !onTop ? target : null, agentsWanted, chatRealm);
  const agentList = onTop ? agentsTop : agentsOwn;
  const capAgent = here ? chatAgent(agentList.rows, host.agent) : undefined;
  const chatOnly = !!capAgent && hasNoTools(capAgent);
  // The header names it from the computer's catalogue; the chip waits for that read so it never shows the raw spec first. A
  // catalogue that cannot be read: named by the spec alone. A plan's model is in no catalogue: the plan's own list names it.
  const headWanted = useMemo(() => (headSpec ? [headSpec] : []), [headSpec]);
  const headOnPlan = headSpec !== null && plan.planModelOf(headSpec) !== null;
  const { evidence: headEvidence } = useModelCatalogue(headSpec && !headOnPlan ? target : null, { wanted: headWanted });
  const headPart = headEvidence?.catalogue;
  const headModel = headSpec === null ? null
    : headOnPlan ? (planLabel === null ? null : { spec: headSpec, catalogue: null, label: planLabel })
      : headPart && headPart.state !== 'loading' ? { spec: headSpec, catalogue: headPart.state === 'ok' ? headPart.value.cat : null } : null;
  // "Show my screen" says it when the list names what this model reads and pictures are not in it.
  const blind = seesNoPictures(headModel?.catalogue, headSpec);
  // The chat's plan, for the sentence once it can answer again: the model's name, or the plan's when the model is not read.
  const planName = plan.planModelName(headSpec ?? plan.planSpec(planMember ?? 'claude', ''), planLabel ?? '');
  // The engine's own word on the chat's computer while it cannot serve the chat (ConvComputer), as one key: the band below.
  // The one recovery band (ComputerBand): the chat's computer looked up and not served (no source), or found and not able to
  // serve the chat now (the source says why). Never the top bar's computer.
  const band = ((): ComputerBandState | null => {
    if (source) {
      if (!found || !computerNow) return null;
      const k = computerNow.replace(/[+!?-]$/, '') as ConvComputer['k'];
      const at = { computer: host.computer, handle: computerSel(found.at) };
      if (k === 'stopped') return { k, ...at, start: source.startComputer && !computerNow.endsWith('-') ? () => source.startComputer!() : null, starting: computerNow.endsWith('+'), refused: computerNow.endsWith('!'), expired: computerNow.endsWith('-') };
      if (k === 'starting' || k === 'provisioning') return { k, ...at };
      // Its agent answers, but not for this chat: said of the chat, never "can't reach the agent".
      return { k: computerNow.endsWith('?') ? 'noSource' : k, ...at, retry: source.reopen ? () => source.reopen!() : null };
    }
    if (!realmOk) return { k: 'otherRealm' };
    // Offline the names' read is held back too: the line that says so, never "reading".
    if (opening || (namesReading && own.k !== 'offline')) return null;
    if (own.k === 'reading') return { k: 'finding' };
    if (own.k === 'offline') return { k: 'offline' };
    if (own.k === 'unread') return { k: own.failed ? 'listFailed' : 'notYet', retry: own.retry };
    if (own.k === 'missing') return own.renamed ? { k: 'renamed' } : own.ambiguous ? { k: 'ambiguous' } : { k: 'missing', retry: own.retry, realm: shownRealm === 'all' ? null : realmName(shownRealm) };
    return { k: 'noSource', computer: own.name, handle: computerSel(own.at), retry: onReload };
  })();
  // The chat's own computer, as the shell's list shows it, for the column beside the talk.
  const onList = found ? shellComputers.find((c) => c.id === found.at.id) : undefined;
  const runsOn: HomeComputer | undefined = onList && {
    id: onList.id, name: onList.name, server: onList.server?.name ?? '', flag: onList.flag ?? '', state: onList.running ? 'running' : 'stopped',
    ...(onList.server?.city ? { city: onList.server.city } : {}), ...(onList.color ? { color: onList.color } : {}),
  };
  const doors = useDoors(found && here ? { id: found.at.id, name: found.name, handle: computer, realm, folder: host.folder } : null);
  const sideHost = useSideHost({ target: here ? target ?? null : null, computer: host.computer, handle: computer, folder: host.folder, doors, go, sid });
  const chatRef = useRef<HTMLDivElement | null>(null);
  useKeptPlace(sid, chatRef, place === null && source !== null);
  // Offline the line that says so stands there, as the band above has it, never lines that wait.
  if (!source && head && place === null && own.k !== 'offline' && (opening || namesReading || own.k === 'reading')) return <head.Layer at={talk} />;
  if (!source) {
    const web = hostEnv().browserPage === true;
    const waitsFor = (
            <div className={s.fallback} data-web={web && !place ? '' : undefined}>
              {place ? <SlimHead title={row?.title || (opening || namesReading ? ' ' : t('conv.title.unread'))} onChats={place.list} end={place.end} /> : <ChatHead sid={sid} computer={computer} realm={realm} {...(found ? { name: found.name } : {})} onTop={onTop} title={row ? row.title : t('conv.title.unread')} folder={row?.folder ?? ''} owner={owner} />}
              {/* Still opening, or the top bar's names still being read: reading, never "can't be read" for a chat about to open.
                  Otherwise the computer's lookup says where it stands, with its way forward (ComputerBand). */}
              {band ? <ComputerBand state={band} /> : <p className={s.why}>{opening || namesReading ? t('conv.reading') : t('conv.unavailable')}</p>}
            </div>
    );
    return (
      <div ref={sizeRef} className={s.frame}>
        {/* In a browser the menu has the list: no second column here, as beside the open chat (AgentTalk). */}
        {web ? waitsFor : <SplitLayout size={size} detailsOpen={false} screen="conversation" pane={pane} main={waitsFor} />}
      </div>
    );
  }
  // A model this chat's program can't run, picked in the message box or in Details: a new chat starts on it.
  const newChatOn = (pick: StartPick) => {
    choseModel(pick.spec || (pick.runsWith === 'hoody' ? '' : plan.planSpec(pick.runsWith, '')), pick.level ?? '');
    // The new chat starts on the top bar's computer: this chat's own is shown there first, where it is another one.
    if (shown && !onTop && !place) chooseComputer({ id: shown.id, project_id: shown.project, ...(shown.server !== undefined ? { server_name: shown.server } : {}) });
    go(links.newChat);
  };
  return (
    <div ref={chatRef} className={s.frame}>
      <ChatLinkHost value={{ chat: linkChat, sid, realm, openHub: go, boardAdd, ask, noteName, ...(hostEnv().browserPage === true ? { beside } : {}) }}>
        <StepPictureHost value={pictures} session={pictureSession}>
        <AllowAllProvider value={allOffered ? askAll : null}>
        {/* Approvals name the chat's computer, as Allow everything's confirm does. */}
        <CardComputerProvider value={here ? host.computer : ''}>
        <ReviewDoorsProvider value={reviewDoors}>
        <View
          source={source}
          emptyReady={{ title: t('conv.empty'), body: t('conv.emptyBody') }}
          onStart={noBox ? undefined : (words) => { takeBackToDraft(attempts, words); chatRef.current?.querySelector<HTMLElement>('[data-composer-lane] textarea')?.focus(); }}
          stopSaid={!noBox && !band}
          sideHost={sideHost}
          sideAsked={sideAsked}
          tabAsks={tabAsks}
          showRef={showBeside}
          onRemark={noBox ? undefined : ask}
          pane={pane}
          computer={runsOn}
          restarts={here ? target ?? null : null}
          slim={{ doors, onChats: () => go(place ? links.tab : toList), waiting: c?.chats.needs ?? 0, naming, ...(place ? { end: place.end } : {}) }}
          member={planMember}
          detailsOpen={detailsOpen}
          onDetails={setDetailsOpen}
          tab={tab}
          onTab={setTab}
          onBack={() => go(links.tab)}
          owner={owner}
          composer={noBox ? undefined : <LiveComposer openingOver={openingOver} over={band ? <ComputerBand state={band} /> : undefined} hoodyOn={planMember === null && headSpec && providerOf(headSpec) === 'hoody' ? onList?.id ?? '' : ''} source={source} target={attempts} computer={host.computer} computerId={ownId} blind={blind} onTop={onTop} memoryHref={memoryHref} skillDoors={skills.doors} banded={band !== null} approval={apKey ? (quiet) => <ApprovalMode quiet={quiet} data={ap} busy={modeFacts ? modeFacts.turn || modeFacts.gate !== 'none' || modeFacts.queued || modeFacts.children || modeFacts.shells : null} setAskFor={setAllAsk} onSent={apNote.sent} {...allOpts} /> : null} review={here && target ? <ReviewChip source={source} target={target} session={sid} realm={realm} details={detailsOpen ? tab ?? 'open' : ''} banded={band !== null} onOpen={() => askHost('autoReview')} /> : null} model={here && target ? (list) => <BoxModel list={list} source={source} target={target} session={sid} realm={realm} member={planMember} spec={headSpec ?? ''} name={headModel ? headName(headModel, '') : ''} waits={modeFacts ? modeFacts.gate !== 'none' : false} onChanged={() => setModelRev((n) => n + 1)} useCarry={forkMenus.hoody} onNewChat={newChatOn} /> : null} think={here && target ? <Thinking target={target} session={sid} realm={realm} waits={modeFacts ? modeFacts.gate !== 'none' : false} kept={keepsLevel} cat={headModel?.catalogue ?? null} /> : null} approvalNote={apNote.note} why={why} askClear={askClear} askHost={askHost} askTurn={askTurn} showAttach={showAttach} onStop={setWorkStop} slashAt={target && here ? { target, realm, cwd: host.folder, sid } : null} mentionAt={target && here ? { target, folder: host.folder || '', realm } : null} />}
          takeBackFiles={typeof source.draftFiles === 'function'}
          onTakeBack={(text) => takeBackToDraft(attempts, text)}
          usage={usage ? <UsageTurns source={source} store={usage} /> : undefined}
          reviews={here && typeof source.reviewReports === 'function' ? <ReviewReports source={source} /> : undefined}
          activityExtra={jobsExtra}
          session={here && target ? <SessionPanel target={target} onTop={onTop} session={sid} computer={host.computer} realm={host.realm} realmId={realm} source={source} approval={ap} modelFocus={modelFocus} member={planMember} reading={source.rateLimit?.() ?? null} useCarry={forkMenus.hoody} onNewChat={newChatOn} {...(setYolo ? { setYolo } : {})} /> : undefined}
          // One recovery message at a time: while the computer's own band shows, its agents' pause band (a read the stopped
          // computer may fail) is not drawn under it.
          // In a browser that band stands at the message box, where one writes; without a box, here.
          top={band ? (hostEnv().browserPage === true && !noBox ? undefined : <ComputerBand state={band} />) : bandPause ? <PauseBand store={bandPause} computer={host.computer} /> : undefined}
          turnMenu={turnMenu}
          stop={workStop}
          model={headModel}
          onModel={() => askHost('session')}
          onSwitchModel={here && target ? switchModel : undefined}
          limitOffer={delegated ? <LimitOffer source={source} use={forkMenus.hoody} /> : undefined}
          signIn={planMember !== null && here && target
            ? (turn) => <PlanEnded member={planMember} target={target} realm={realm} computer={host.computer} model={planName} turn={turn} onFill={(text) => { takeBackToDraft(attempts, text); }} onward={<ContinueOnHoody use={forkMenus.hoody} reading={null} />} />
            : undefined}
          capability={chatOnly ? { tag: t('conv.cap.chatTag'), text: t('conv.cap.chatText', { computer: host.computer }) } : null}
          actions={<ConvMenu full={place?.full} {...(place?.from?.menu ? { startOpen: true } : {})} source={source} target={here ? target : null} computerName={host.computer} forkWhole={forkMenus.menu} ask={menuAsk} onAskDone={askDone} faqItem={byId.settle} faqLabel={tp('settle.link')} onRenamed={(_name, chat) => reload(chat)} onClosed={reload} onDeleted={(chat, how) => { reload(chat); if (how === 'deleted' && stillHere(chat)) go(links.tab); }} />}
        />
        </ReviewDoorsProvider>
        </CardComputerProvider>
        </AllowAllProvider>
      </StepPictureHost>
      </ChatLinkHost>
      {/* Allow everything's confirm: asked by the composer's chip or the approval card, drawn here, outside both. */}
      <AllowEverythingConfirm data={ap} askFor={allAsk} setAskFor={setAllAsk} onSent={apNote.sent} {...allOpts} />
      {/* /clear's confirm: asked by the composer, drawn here, outside the composer slot. */}
      <ConfirmDialog
        overlayId="ai-chat-clear"
        isOpen={clearRun !== null}
        onOpenChange={(o) => { if (!o) setClearRun(null); }}
        tone="danger"
        title={t('slash.clear.title')}
        body={t('slash.clear.body')}
        confirmLabel={t('slash.clear.confirm')}
        onConfirm={() => { const run = clearRun; setClearRun(null); run?.(); }}
      />
      {/* A typed /fork or /trim: the reply menu's own item runs here, and what it opened stays up after the send. */}
      <SlashTurns ask={turnAsk} providers={turnItems} />
      <AttachDialogs show={attachShown} />
      <SkillPanel shown={skills.shown} />
    </div>
  );
}

/** In a browser an agent's chat stands on the same desk as a Bot's (bots/one); the terminal keeps the kit's own view. */
type SideParts = Pick<ComponentProps<typeof AgentTalk>, 'sideHost' | 'sideAsked' | 'tabAsks' | 'showRef' | 'onRemark' | 'restarts'>;
function View({ computer, restarts, member, slim, onStart, stopSaid, sideHost, sideAsked, tabAsks, showRef, onRemark, ...p }: ConversationViewProps & SideParts & { slim: SlimParts; computer: HomeComputer | undefined; member: plan.PlanMember | null; onStart?: ((words: string) => void) | undefined; stopSaid: boolean }) {
  // The terminal has no panel: what the page asks to see there opens its Details.
  const asks = useRef(tabAsks), web = hostEnv().browserPage === true, { onDetails } = p;
  useEffect(() => { if (asks.current === tabAsks) return; asks.current = tabAsks; if (!web) onDetails(true); }, [tabAsks, web, onDetails]);
  return web ? <AgentTalk {...p} slim={slim} computer={computer} restarts={restarts} member={member} onStart={onStart} stopSaid={stopSaid} sideHost={sideHost} sideAsked={sideAsked} tabAsks={tabAsks} showRef={showRef} onRemark={onRemark} /> : <TermTalk {...p} computer={computer} restarts={restarts} />;
}

/** The working bar's Stop, as ConversationView takes it. */
type WorkStop = NonNullable<ComponentProps<typeof ConversationView>['stop']>;

/** Why the attached files cannot go with `typed` now: the dock's own rules (images wait for a turn; the message with its text files
 *  must fit 28 KB, the body with its images 7.5 MiB). Text files go as their own parts (Draft.files, ask/active.ts attachParts), so
 *  only the typed text counts against MAX. The engine checks the same rule again (AskEngine.send attBlock), so Send is never offered
 *  for a message sure to be refused. */
const attBlock = (typed: string, list: readonly A.Att[], via: 'turn' | 'command'): string | null => A.sendBlock(typed, list, via);

/** How hard the chat's model thinks, in its message box. */
function BoxModel({ source, ...p }: Omit<ComponentProps<typeof ChatModelBox>, 'reading'> & { source: ActiveSource }) {
  const read = useCallback(() => source.rateLimit?.() ?? null, [source]);
  return <ChatModelBox {...p} reading={useSyncExternalStore(source.subscribe, read)} />;
}

function Thinking(p: ChatThinking) {
  const { levels, value, runs, onPick, why, busy, failed, refused } = useChatThinking(p);
  return <ThinkLevel always levels={levels} value={value} runs={runs} onPick={onPick} why={why} busy={busy} failed={failed} refused={refused} />;
}

/** The chat's composer. Its send and Stop are the kit's (useConvComposer, kit/agent/convComposer.ts); its
 *  draft and its attempts live there too, bound to the chat (`target`) captured at the
 *  press: one send and one Stop at a time per chat (a second press, or the same chat opened again, while one is on its way does
 *  nothing), and an answer lands on the chat it was sent to. `done` clears the draft; a refusal keeps it and offers Send it now
 *  (a new send) while the box holds that text and its files; an unknown or a throw clears the box and holds Send for that chat until the person dismisses it, having
 *  checked the chat: nothing sends that text a second time, and dismissing records nothing as failed.
 *  Check is not offered: the source answers it only for decisions, and send() gives no key to read by.
 *  Files are read and checked by the dock's own rules (@ask/io attach, readFiles) and go with the send as Draft.images and
 *  Draft.files (each text file its own part); the source attaches them under that send's key. They live in this composer's memory only,
 *  never in the attempts, and every thumbnail URL is let go. The send's outcome decides them: done, they leave; refused,
 *  they stay and Send it now sends the same bytes; unknown, they leave and are never put on another send (the row's key holds
 *  them). Leaving the chat lets them go.
 *  While a turn runs or an approval waits, nothing stops the person preparing the next message: files are added as at any time, and
 *  a message with an image (which cannot join a running turn: a follow-up carries text) is queued by Send instead of refused
 *  (kit/agent/queuedSend.ts). The queued message is the draft itself; it goes once, by this composer's own send, when the turn is over. */
function LiveComposer({ openingOver, over, hoodyOn, source, target, computer, computerId, blind, onTop, memoryHref, skillDoors, banded, approval, review, model, think, approvalNote, why, askClear, askHost, askTurn, showAttach, onStop, slashAt, mentionAt }: { /** The chat whose opening is over (useChatOpeningFocus). */ openingOver: MutableRefObject<string>; /** Said over the box (in a browser) in place of why the chat itself stands still: its computer cannot serve it. */ over?: ReactNode; /** The server whose Hoody AI this chat uses (ChatStop); '' on another model. */ hoodyOn: string; source: ActiveSource; target: string; computer: string; computerId: string; blind: boolean; onTop: boolean; memoryHref: string; skillDoors: SkillDoors; banded: boolean; approval: ((quiet: boolean) => ReactNode) | null; review: ReactNode; model: ((list: ComponentProps<typeof ChatModelBox>['list']) => ReactNode) | null; think: ReactNode; approvalNote: ComposerNote | null; why: ReturnType<typeof useWhy>; askClear: (run: () => void) => void; askHost: (what: HostAsk, seed?: string) => void; askTurn: (a: TurnAskOf) => void; showAttach: (dialog: AttachDialogsShown | null) => void; onStop: (s: WorkStop | null) => void; slashAt: SlashAt | null; mentionAt: (MentionAt & { realm: string }) | null }) {
  const t = useStrings(strings);
  // The usage-limit chip after the add button: only a chat whose agent reported a reading shows it.
  const readLimit = useCallback(() => source.rateLimit?.() ?? null, [source]);
  const limit = useSyncExternalStore(source.subscribe, readLimit);
  const limitOut = useLimitOut(limit);
  // The chat whose list of models stands open: its field opens it, and so does "Use another model".
  const [models, setModels] = useState<string | null>(null);
  const modelBox = model?.({ isOpen: models === target, onOpenChange: (open) => setModels(open ? target : null) }) ?? null;
  const readFailed = useCallback(() => failedAsk(source.snapshot()), [source]);
  const failedText = useSyncExternalStore(source.subscribe, readFailed, readFailed);
  const place = useContext(ChatPlaceContext);
  const web = hostEnv().browserPage === true;
  const Box = (web ? MessageBox : Composer) as typeof MessageBox & typeof Composer;
  const ts = useStrings(slimStrings);
  // The files the host already holds for this chat's next message (a Not sent message taken back brings its files there): drawn as chips
  // the person can remove, so none goes with a send unseen. The same list until the host's draft changes.
  const readDraft = useCallback(() => source.draftFiles?.() ?? NO_DRAFT, [source]);
  const draftFiles = useSyncExternalStore(source.subscribe, readDraft, readDraft);
  const [files, setFiles] = useState('');
  // The attached files of THIS chat (cleared with it, below); attsRef is the list as it stands now, for reads that end later.
  const [atts, setAttsState] = useState<readonly A.Att[]>([]);
  const attsRef = useRef<readonly A.Att[]>(atts);
  const setAtts = useCallback((next: readonly A.Att[]) => { attsRef.current = next; setAttsState(next); }, []);
  const [attNotes, setAttNotes] = useState<readonly A.Refusal[]>([]);
  const [reading, setReading] = useState(0);
  // Reads in flight, counted as they start (not after a render): send() itself waits on it, whichever button called it.
  const readsRef = useRef(0);
  // Bumped when this chat's files are let go (another chat, or the composer leaving): a read that ends after that keeps nothing.
  const genRef = useRef(0);
  // The files the last send took: one added since is in no message (lostFiles).
  const sentRef = useRef<ReadonlySet<string>>(new Set());
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  // This send's files, asked at the press (the kit's send reads none): held while a read is on or the files cannot go with the text.
  const packs = useRef((text: string): string => text);
  const sendFiles = useMemo<ComposerFiles>(() => ({
    take(text, via) {
      const sent = attsRef.current;
      if (readsRef.current > 0 || attBlock(packs.current(text), sent, via)) return null;
      const texts = sent.filter((x): x is A.TextFile => x.kind === 'text');
      const imgs = sent.filter((x): x is A.Img => x.kind === 'image');
      sentRef.current = new Set(sent.map((x) => x.id));
      sentWith.set(target, fileIds(source, sent));
      const gen = genRef.current;
      return {
        // Every file of this send still lies in this chat's box. Once the chat was left its files are gone, and the list is another chat's.
        held: () => sent.length === 0 || (genRef.current === gen && sent.every((x) => attsRef.current.some((y) => y.id === x.id))),
        parts: {
          ...(imgs.length ? { images: imgs.map((i) => ({ name: i.name, mime: i.media, data: i.data })) } : {}),
          ...(texts.length ? { files: texts.map((f) => { const from = origins.current.get(f.id); return { name: f.name, text: f.text, ...(from ? { from } : {}) }; }) } : {}),
        },
        // Taken, or no proof either way: this send's files leave the composer (their thumbnails let go) and nothing puts them on another
        // send; a refusal keeps them for Send it now. Only this send's files: anything added since stays.
        drop: () => {
          const ids = new Set(sent.map((x) => x.id));
          const cur = attsRef.current;
          for (const x of cur) if (ids.has(x.id) && x.kind === 'image') revoke(x.url);
          if (cur.some((x) => ids.has(x.id))) setAtts(cur.filter((x) => !ids.has(x.id)));
        },
      };
    },
  }), [setAtts, source, target]);
  // "@": files, notes and more of the computers of the chat's realm. What it names goes with the message.
  const mentionOwn = mentionAt?.target;
  const mentions = useMentionHost(mentionAt && mentionOwn ? {
    realm: mentionAt.realm, draft: target,
    own: { id: mentionOwn.container.id, name: computer, project: mentionOwn.project.id, server: mentionOwn.container.server_name ?? '', folder: mentionAt.folder },
  } : null);
  packs.current = (text) => withMentions(text, mentions);
  const { attempts: a, facts: f, action, cap, stopCap, plain, sending, held, canSendText, notSentInBox, away, shownDraft, stopHeld, stopShown, setDraft, send, stop, dismiss } = useConvComposer(useMentionSource(usePageSource(source, place?.page, target), mentions), target, sendFiles);
  const via = action === 'followUp' ? 'command' as const : 'turn' as const;
  // The working bar draws this same Stop: the page holds it while the chat can stop its turn, nothing otherwise (no Stop while the
  // agent is only being caught up with: can('stopTurn') refuses then). `unknown`: a Stop whose answer never came.
  const stopRef = useRef(stop);
  stopRef.current = stop;
  const stopOk = stopCap.ok;
  const stopUnknown = a.stop?.k === 'unknown';
  useEffect(() => { onStop(stopOk ? { busy: stopHeld, unknown: stopUnknown, onPress: () => stopRef.current() } : null); }, [onStop, stopOk, stopHeld, stopUnknown]);
  useEffect(() => () => onStop(null), [onStop]);
  // Why Send cannot take the attached files with this text now (images wait for the turn; the whole must fit; a read is still on).
  // A message with an image goes as a turn of its own, so while a turn runs or an approval waits it is judged as that turn and Send
  // queues it (below) instead of sending. Text files ride a follow-up, so a message without images goes at once as before.
  const queued = useQueuedSend(target);
  const waits = action === 'followUp' && (atts.some((x) => x.kind === 'image') || draftFiles.some((x) => x.kind === 'image'));
  const packed = withMentions(plain, mentions);
  const attWhy = reading > 0 ? 'ask.attReading' : attBlock(packed, atts, waits ? 'turn' : via);
  const tooLong = composerCount(packed) > MAX;
  const canGo = canSendText && !attWhy && !tooLong;
  // Already queued and still waiting: a second press has nothing to add (the queued message is this draft).
  const canSend = canGo && !(waits && queued === 'on');
  // Adding a file is local, so a running turn never refuses it; only a chat that takes no message at all (closed, unreachable) does.
  const attach = source.can('attachImages');
  const attachNo = attach.ok || attach.reason === 'images_wait' ? '' : why(attach);
  // The question a send would skip: one that arrived while the person was writing holds the first send back (a queued message skips none).
  const heldQ = useHeldQuestion(target, waits ? null : skippedQuestion(source.snapshot()));
  const [goAgain, setGoAgain] = useState(false);
  const press = (pick?: typeof AUTO, only?: string) => {
    if (waits) { if (canGo) setQueued(target, 'on'); return; }
    setQueued(target, null);
    heldQ.sent();
    send(pick, only);
  };
  // The clock: this chat's own messages. One that is repeated goes by the box, as any other: it is written there, and sent once the box
  // knows what it mentions; when it can't go it stays there.
  const [repeated, setRepeated] = useState<string | null>(null);
  const before = useSentHere(() => sentIn(source.snapshot()), {
    isEmpty: plain.trim() === '' && atts.length === 0 && draftFiles.length === 0 && reading === 0,
    isFree: action === 'send' && cap.ok && !held && !sending && f.gate === 'none' && !f.queued,
    put: (raw, standing) => setDraft(beside(standing, mentionsKept.takenBack(target, raw, ownWords(raw), standing))),
    send: (raw) => {
      const words = mentionsKept.takenBack(target, raw, ownWords(raw), '');
      setDraft(words);
      setRepeated(words);
    },
  });
  useEffect(() => {
    if (repeated === null) return;
    setRepeated(null);
    if (a.draft === repeated && canSend && action === 'send' && !waits) press();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each Repeat, on the facts of that moment
  }, [repeated]);
  // The queued message goes once, when nothing runs and no approval waits any more, on facts that can tell: reachable, read, and
  // agreeing with the agent's own state read since this source opened (the rule that settles Stop; a reopened chat first shows its
  // stored record). A draft that became a command is never sent by itself: it stays, for the person's own press. The mark
  // is cleared before the send, so no later change of the facts sends it again; what became of the send is the send's own record
  //. A read or an earlier send still on its way is waited for. When Send cannot take it, it stays in the box with the reason.
  const sendRef = useRef(send);
  sendRef.current = send;
  const readConfirmed = useCallback(() => source.snapshot().turnConfirmed === true, [source]);
  const confirmed = useSyncExternalStore(source.subscribe, readConfirmed, readConfirmed);
  useChatOpeningFocus(inputRef, place === null ? target : null, openingOver, f.reach === 'ok' && f.state !== 'loading', confirmed, f.gate !== 'none');
  const isCommand = queuedIsCommand(plain);
  const noWhy = isCommand ? t('conv.queued.no.command') : !cap.ok ? why(cap) : held ? t('conv.send.held') : plain.trim() === '' ? t('conv.queued.no.empty') : !canSendText || tooLong ? t('conv.queued.no.long') : attWhy ? t('conv.att.tooLong') : '';
  const nothing = plain.trim() === '' && atts.length === 0 && draftFiles.length === 0;
  useEffect(() => {
    // The agent's own queue goes first: a message it holds starts the next turn right after this one, so a send now would meet
    // that turn (refused while it runs, read as "may have gone through"). Wait until its queue is empty too.
    if (queued !== 'on' || action !== 'send' || f.queued || f.reach !== 'ok' || f.state === 'loading' || !confirmed || sending || reading > 0) return;
    if (queuedOf(target) !== 'on') return;
    if (canGo && !isCommand) { setQueued(target, null); sendRef.current(); }
    else setQueued(target, nothing ? null : { no: noWhy });
  }, [queued, action, f.queued, f.reach, f.state, confirmed, sending, reading, canGo, isCommand, nothing, noWhy, target]);

  const aat = useAutoApproveTurn(f, canSend, action !== 'send', () => send(AUTO));
  // The "/" menu: the chat's skills as its folder sees them, and /compact while this chat can compact (ConvMenu's rule).
  const canCompact = source.can('compact').ok;
  const compactDesc = t('slash.compact');
  const builtins = useMemo<readonly SlashCommand[]>(() => (canCompact ? [{ name: 'compact', description: compactDesc }] : []), [canCompact, compactDesc]);
  // A built-in that does not run in a chat, picked or sent here: said in a note, nothing sent.
  const [termOnly, setTermOnly] = useState<string | null>(null);
  // /clear cannot be undone: it asks first, then sends "/clear" (exact, no files) through the active door, only
  // while nothing runs or waits (between turns) and no earlier message is unsettled. /memory consolidate and /memory wipe are
  // the Memory page's (the agent refuses them here): never sent, a note points there. Anything else goes to the agent as typed.
  const go = useChatGo();
  const [slashNote, setSlashNote] = useState<{ text: string; memory?: true } | null>(null);
  const clearing = useRef(false);
  const clearWhy = (): string => {
    const now = attemptsOf(target).send;
    if (now?.k === 'sending' || now?.k === 'unknown') return t('conv.send.held');
    const fs = source.snapshot().facts;
    if (fs.turn || fs.gate !== 'none' || fs.queued) return t('slash.clear.wait');
    // The source sends the files the chat's draft holds (a taken-back message's) with any text: /clear would not be "/clear" any
    // more, and the files would leave the draft. It waits until they are removed.
    if ((source.draftFiles?.() ?? []).length > 0) return t('slash.clear.files');
    const c = source.can('send');
    return c.ok ? '' : why(c);
  };
  const doClear = () => {
    const no = clearWhy();
    if (no) { setSlashNote({ text: no }); return; }
    if (clearing.current) return;
    clearing.current = true;
    setSlashNote(null);
    void source.send({ text: '/clear' }).then((o) => {
      if (o.k === 'refused') setSlashNote({ text: t('slash.clear.refused') });
      else if (o.k === 'unknown') setSlashNote({ text: t('slash.clear.unknown') });
    }, () => setSlashNote({ text: t('slash.clear.unknown') })).finally(() => { clearing.current = false; });
  };
  // The confirm calls the latest doClear (it reads the chat's state when Clear is pressed).
  const doClearRef = useRef(doClear);
  doClearRef.current = doClear;
  // /fork and /trim: an ask the page runs with the reply menu's own items (SlashTurns). A turn number the chat has
  // not finished is said here; a count not reported yet proves nothing, so the item decides. Its refusal comes back as a note.
  const turnRefused = useCallback((why: string) => setSlashNote({ text: why ? t('slash.turn.refused', { why }) : t('slash.turn.unavailable') }), [t]);
  const onTurn = useCallback((usage: 'slash.fork.usage' | 'slash.trim.usage', what: 'fork' | 'trim', args: string) => {
    setSlashNote(null);
    const n = turnArg(args);
    if (n === null) { setSlashNote({ text: t(usage) }); return; }
    const done = source.snapshot().facts.completedTurns;
    if (done !== undefined && n > done) { setSlashNote({ text: t('slash.turn.none', { n: String(n) }) }); return; }
    askTurn({ what, turn: n - 1, refused: turnRefused });
  }, [t, source, askTurn, turnRefused]);
  const runs = useMemo<HostRuns>(() => ({
    clear: (args) => {
      // Only the agent's own /clear: "/clear" alone on one line (spaces after are trimmed when sent, convComposer EXACT), or a pick
      // from the menu (the draft is still the "/cl" being typed). Words, or a line break, go to the agent as typed.
      if (args || /[\r\n]/u.test(composerPlain(attemptsOf(target).draft))) return false;
      setSlashNote(null);
      askClear(() => doClearRef.current());
    },
    memory: (args) => {
      const m = /^(consolidate|wipe)(?:\s|$)/iu.exec(args);
      if (!m) return false;
      const what = (m[1] as string).toLowerCase();
      // The Memory page works on the top bar's computer: a chat on another one says so, and how to reach this one's.
      setSlashNote({ text: onTop ? t('slash.memoryNote', { what }) : t('slash.memoryNoteOn', { what, computer }), memory: true });
    },
    // The chat's own commands. Words after /exit or /usage are not the command: they go to the agent as typed.
    exit: (args) => { if (args) return false; setSlashNote(null); askHost('close'); },
    rename: (args) => { setSlashNote(null); askHost('rename', args === '--auto' ? '' : args || undefined); },
    usage: (args) => { if (args) return false; setSlashNote(null); askHost('usage'); },
    effort: () => { setSlashNote(null); askHost('session'); },
    verbosity: () => { setSlashNote(null); askHost('session'); },
    // /fork alone forks the whole chat (Fork this chat); /fork N and /trim N act on finished turn N's reply.
    fork: (args) => { if (!args) { setSlashNote(null); askTurn({ what: 'forkWhole', refused: turnRefused }); return; } onTurn('slash.fork.usage', 'fork', args); },
    trim: (args) => onTurn('slash.trim.usage', 'trim', args),
    // /copy [N]: a finished reply's text, as its own Copy copies it (the terminal app's command); nothing goes to the agent.
    copy: (args) => {
      setSlashNote(null);
      void copyReply(source.snapshot().blocks, args).then((o) => setSlashNote({ text:
        o.k === 'usage' ? t('slash.copy.usage') : o.k === 'none' ? t('slash.copy.none', { n: String(o.n) }) : o.k === 'empty' ? t('slash.copy.empty')
          : o.k === 'failed' ? t('slash.copy.failed') : o.n ? t('slash.copy.done', { n: String(o.n) }) : t('slash.copy.doneLast') }));
    },
  }), [t, askClear, askHost, target, askTurn, onTurn, turnRefused, source, onTop, computer]);
  const slash = useSlashCommands(slashAt, builtins, setTermOnly, runs, skillDoors);
  // The terminal's "@" picker: files under the chat's folder.
  const mention = useMentionFiles(mentionAt);

  useEffect(() => { setFiles(''); }, [source]);
  // Keyed on the chat, never the source: the source is made again when the chat's row arrives (its title or folder), and a note
  // a /memory or /clear just gave (or the terminal-only note) must stay until the person closes it or leaves the chat.
  useEffect(() => { setSlashNote(null); setTermOnly(null); }, [target]);
  // Leaving the chat (or the page) lets every attached file go: thumbnails revoked, nothing carried to another chat.
  useEffect(() => () => {
    // A message still queued goes with its files: nothing is sent later. (Leaving the chat says so in its own words, at the page.)
    // Other files, one still being read included, are said to be gone once the box is back (lostFiles).
    // ('left' and 'gone' say it themselves; "still here", the note of a queued message Send could not take, is true no more.)
    const q = queuedOf(target);
    if (q === 'on') setQueued(target, 'gone');
    else if (q !== 'left' && q !== 'gone' && (attsRef.current.length > 0 || readsRef.current > 0)) {
      if (q) setQueued(target, null);
      lostFiles.add(target, readsRef.current > 0 || attsRef.current.some((x) => !sentRef.current.has(x.id)));
    }
    genRef.current += 1;
    readsRef.current = 0;
    for (const x of attsRef.current) if (x.kind === 'image') revoke(x.url);
    attsRef.current = [];
    setAttsState([]);
    setAttNotes([]);
    setReading(0);
  }, [target]);
  // This chat's files that went away with the box before (lostFiles): said until read, a message goes without them, or files are added.
  // Files added before it is said (the message that had them is still on its way) do not end it: they are other files.
  const readLost = useCallback(() => lostFiles.shown(target), [target]);
  const lost = useSyncExternalStore(lostFiles.subscribe, readLost, readLost);
  const foundAgain = useCallback(() => { lostFiles.drop(target); }, [target]);
  const attCount = useRef(0);
  useEffect(() => {
    if (atts.length > attCount.current) foundAgain();
    attCount.current = atts.length;
  }, [atts.length, foundAgain]);
  useEffect(() => { lostFiles.stand(target, atts.length > 0 || reading > 0); return () => lostFiles.stand(target, false); }, [target, atts.length, reading]);
  const notes: ComposerNote[] = [];
  // Send it now is for the message that was not sent: its text with exactly its files. Anything else in the box goes by Send only, so
  // neither another message nor "Auto-approve this reply", given for this one, goes by a press on this line.
  const sameMessage = notSentInBox && (sentWith.get(target) ?? '') === fileIds(source, atts);
  const sa = a.send, st = a.stop;
  if (sa?.k === 'notSent' && queued !== 'on') notes.push({ key: 'send', text: sa.why ?? t('conv.send.notSent'), warn: true, status: true, ...(sa.pick ? { pick: computerId } : {}), ...(sameMessage ? { sends: { label: t('conv.send.again'), onPress: () => (sa.auto ? press(AUTO, sa.text) : press()) } } : {}) });
  if (sa?.k === 'unresolved') notes.push({ key: 'send', text: t('conv.send.unresolved'), warn: true, status: true });
  if (sa?.k === 'unknown') notes.push({ key: 'send', text: t('conv.send.unknown'), warn: true, status: true, end: <TextButton onPress={dismiss}>{t('conv.send.dismiss')}</TextButton> });
  if (sa?.k === 'dismissed') notes.push({ key: 'send', text: t('conv.send.dismissed'), status: true });
  // Said once: not when the transcript already says the Stop's answer never came (its line offers Check again).
  if (st?.k === 'unknown' && !stopShown) notes.push({ key: 'stop', text: t('conv.stop.unknown'), warn: true, status: true });
  if (st?.k === 'refused') notes.push({ key: 'stop', text: t('conv.stop.refused'), warn: true, status: true });
  if (lost) notes.push({ key: 'attGone', text: t('conv.att.gone'), warn: true, status: true, end: <IconButton icon="x" size="sm" label={t('conv.att.dismiss')} onPress={foundAgain} /> });
  if (files) notes.push({ key: 'files', text: files, status: true });
  if (termOnly) notes.push({ key: 'slash', text: t(notHereKey(termOnly), { name: termOnly }), status: true, end: <TextButton onPress={() => setTermOnly(null)}>{t('slash.noteDismiss')}</TextButton> });
  if (slashNote) {
    notes.push({
      key: 'slashRun', text: slashNote.text, status: true,
      // The Memory page reads the TOP BAR's computer in the page's realm (or Global): offered only where that is this chat's.
      end: slashNote.memory && memoryHref
        ? <TextButton onPress={() => { setSlashNote(null); go(memoryHref); }}>{t('slash.memoryOpen')}</TextButton>
        : <TextButton onPress={() => setSlashNote(null)}>{t('slash.noteDismiss')}</TextButton>,
    });
  }
  const attLine = (r: A.Refusal) => t(`conv.att.${r.key.slice(7, 8).toLowerCase()}${r.key.slice(8)}` as 'conv.att.notText', { name: r.name, size: r.size === undefined ? '' : formatBytes(r.size) });
  if (attNotes.length > 0) notes.push({ key: 'attNotes', text: attNotes.map(attLine), warn: true, status: true, end: <IconButton icon="x" size="sm" label={t('conv.att.dismiss')} onPress={() => setAttNotes([])} /> });
  if (approvalNote) notes.push(approvalNote);
  // The queued note's own action is a row action at the kit's button size (it takes back a message, not a passing note's dismiss).
  const unqueue = <Button size="sm" {...(web && queued === 'on' ? { variant: 'secondary' as const, chip: false as const } : { variant: 'ghost' as const })} onPress={() => setQueued(target, null)}>{t(queued === 'on' || queued === 'stopped' ? 'conv.queued.cancel' : 'slash.noteDismiss')}</Button>;
  // What a typed message does while a card waits is about the main agent's own card: a helper's never holds one back.
  const onCard = mainWaits(f);
  if (queued === 'on') notes.push({ key: 'queued', ...(web ? { mark: 'clock' as const } : {}), text: t(onCard ? 'conv.queued.onGate' : web ? 'conv.deck.queued' : 'conv.queued.on'), status: true, describes: true, end: unqueue });
  // Stop was pressed while it waited: it is still in the box, and goes only on the person's own press. "Send now" waits for the Stop to
  // be through, as a queued message does, so it never joins the reply that is being stopped.
  else if (queued === 'stopped') { if (!nothing) notes.push({ key: 'queued', ...(web ? { mark: 'clock' as const } : {}), text: t('conv.queued.stopped'), status: true, describes: true, end: <><Button size="sm" {...(web ? { variant: 'secondary' as const, chip: false as const } : { variant: 'ghost' as const })} onPress={() => setQueued(target, 'on')}>{t('conv.deck.now')}</Button>{unqueue}</> }); }
  else if (queued === 'left' || queued === 'gone') notes.push({ key: 'queued', text: t(queued === 'left' ? 'conv.queued.left' : 'conv.queued.gone'), warn: true, status: true, end: unqueue });
  else if (queued) notes.push({ key: 'queued', text: [t('conv.queued.kept'), queued.no], warn: true, status: true, end: unqueue });
  else if (waits && canGo) notes.push({ key: 'queueHint', text: t(onCard ? 'conv.queued.hintGate' : 'conv.queued.hint'), describes: true });
  else if (heldQ.note) notes.push(heldQ.note);
  else if (f.skipQuestion && onCard && f.gate === 'question' && cap.ok && !held && !waits && !attWhy && source.snapshot().gates.length === 1 && source.can('answer').ok) notes.push({ key: 'skipQuestion', text: t(f.skipQuestion === 'turn_end' ? 'conv.gate.skipTurnEnd' : 'conv.gate.skipQuestion'), describes: true, consequence: true });
  // A message the agent holds while an approval waits: said in the composer too (a status line tied to the box), since the queued
  // row itself sits after the card and can be out of view.
  else if (onCard && f.queued) notes.push({ key: 'gateQueued', text: t(f.gate === 'question' ? 'conv.gate.queuedQuestion' : 'conv.gate.queued'), status: true, describes: true });
  // Words that stand in the box as the request comes: the note comes with it, not once its approvals are read, which would push it up.
  else if (onCard && (canSend || (plain.trim() !== '' && !held && !attWhy && !tooLong))) notes.push({ key: 'gateWaits', text: t(f.gate === 'question' ? 'conv.gate.waitsQuestion' : 'conv.gate.waits'), describes: true });
  if (queued && heldQ.note) notes.push(heldQ.note);
  const openModel = () => setModels(target);
  const otherModel = modelBox ? <TextButton onPress={openModel}>{ts('limit.switch')}</TextButton> : undefined;
  // In a browser the note over the box says both of these (ChatStop, below). Again goes through this box's own send.
  // The words are put back without the list of what they mention, and sent once the box knows their mentions again.
  const again = (words: string, go: boolean) => { if (!nothing) return; takeBackToDraft(target, words); if (go) setGoAgain(true); else inputRef.current?.focus(); };
  useEffect(() => { if (goAgain) { setGoAgain(false); press(); } });
  if (web) { /* said over the box */ }
  // The plan's limit is used up: until when, and the way on.
  else if (limitOut !== null) notes.push({ key: 'limit', text: limitOut ? ts('limit.out', { at: limitOut }) : ts('limit.outNoTime'), warn: true, end: otherModel });
  // Its words go back into the box, so they can be changed first; the person sends them.
  else if (failedText !== null && nothing && cap.ok && !onCard) notes.push({ key: 'failed', text: ts('failed.says'), end: <><TextButton onPress={() => { takeBackToDraft(target, failedText); inputRef.current?.focus(); }}>{ts('failed.again')}</TextButton>{otherModel}</> });
  if (blind && atts.some((x) => x.kind === 'image')) notes.push({ key: 'attBlind', text: t('conv.att.blind'), warn: true, status: true, end: otherModel });
  if (attWhy) notes.push({ key: 'attWhy', text: t(`conv.att.${attWhy.slice(7, 8).toLowerCase()}${attWhy.slice(8)}` as 'conv.att.tooLong'), warn: attWhy !== 'ask.attReading', status: true });
  // Read off the event, one pick after another; a read that ends after the chat changed (or the composer left) lets its files go
  // and adds nothing.
  const chain = useRef<Promise<void>>(Promise.resolve());
  // Where an attached file was read from (a computer and a path), by its id: shown on its chip.
  const origins = useRef(new Map<string, string>());
  // Answers the files of `given` the composer kept (a source that remembers what it handed over keeps only those). A promise is a
  // file given by its path (the terminal): it counts as being read from the press on, so a queued message waits for it too.
  const onAddFiles = useCallback((given: readonly File[] | Promise<readonly File[]>): Promise<readonly File[]> => {
    if (attachNo) { setFiles(attachNo); return Promise.resolve([]); }
    setFiles('');
    if ('length' in given && !given.length) return Promise.resolve([]);
    let took: readonly File[] = [];
    const at = target;
    const gen = genRef.current;
    readsRef.current += 1;
    setReading((n) => n + 1);
    chain.current = chain.current.then(async () => {
      const list = await given;
      let read: A.Prepared[] = [];
      try {
        const have = attsRef.current;
        read = await readFiles(list, { imgs: A.IMG_MAX - have.filter((x) => x.kind === 'image').length, texts: A.TXT_MAX - have.filter((x) => x.kind === 'text').length });
        // A file read from a computer keeps where it came from, for its chip (readFiles answers one row per file, in order).
        read.forEach((p, i) => { const from = list[i] ? fromOf(list[i]) : undefined; if (p.ok && from) origins.current.set(p.att.id, from); });
      } catch { read = list.map((f) => ({ ok: false as const, why: { key: 'ask.attReadFail', name: A.safeName(f.name, 'file') } })); }
      const add = read.flatMap((p) => (p.ok ? [p.att] : []));
      if (genRef.current !== gen) { for (const x of add) if (x.kind === 'image') revoke(x.url); return; }
      const r = A.admit(attsRef.current, add, composerPlain(attemptsOf(at).draft));
      const kept = new Set(r.list.map((x) => x.id));
      for (const x of add) if (!kept.has(x.id) && x.kind === 'image') revoke(x.url);
      setAtts(r.list);
      setAttNotes([...read.flatMap((p) => (p.ok ? [] : [p.why])), ...r.refused]);
      took = list.filter((_, i) => { const p = read[i]; return p?.ok === true && kept.has(p.att.id); });
    }).finally(() => {
      if (genRef.current !== gen) return;
      readsRef.current = Math.max(0, readsRef.current - 1);
      setReading((n) => Math.max(0, n - 1));
    });
    return chain.current.then(() => took, () => []);
  }, [attachNo, target, setAtts]);
  const onRemoveAttachment = useCallback((id: string) => {
    // A file the host holds goes through the host (its draft); this composer's own through its own list.
    if (source.draftFiles?.().some((x) => x.id === id)) { source.dropDraftFile?.(id); return; }
    const cur = attsRef.current;
    for (const x of cur) if (x.id === id && x.kind === 'image') revoke(x.url);
    setAtts(cur.filter((x) => x.id !== id));
  }, [setAtts, source]);
  // The add menu's other sources (a file on a computer, a note's text): each hands its File to onAddFiles, so the rules above apply.
  const slashTarget = slashAt?.target, slashCwd = slashAt?.cwd;
  const sourcesAt = useMemo(() => (slashTarget ? { target: slashTarget, cwd: slashCwd ?? '' } : null), [slashTarget, slashCwd]);
  // Mention a file… writes at the end of the draft as it stands when the file is chosen.
  const draftNow = useRef(shownDraft);
  draftNow.current = shownDraft;
  const onInsert = useCallback((text: string) => {
    const d = draftNow.current;
    setDraft(`${d}${d === '' || /\s$/u.test(d) ? '' : ' '}${text} `);
  }, [setDraft]);
  // The message box in a browser brings its own item for "@"; the terminal's menu has none, so there a file is still picked in a window.
  const sources = useAttachSources({ chat: target, refused: attachNo, at: sourcesAt, textRoom: A.TXT_MAX - atts.filter((x) => x.kind === 'text').length, imageRoom: A.IMG_MAX - atts.filter((x) => x.kind === 'image').length, onAddFiles, ...(web && mentions ? {} : { onInsert }), show: showAttach });
  return (
    <>
    {web && (over ?? <ChatStop source={source} writing={!nothing} no={!cap.ok ? why(cap) : held ? t('conv.send.held') : ''} onAgain={again} onModel={modelBox ? openModel : undefined} hoodyOn={hoodyOn} />)}
    {place?.line?.(onInsert)}
    <Box
      // In a browser the Hub's one message box, as a Bot's chat has it. In the terminal its one row: how hard the model thinks, then
      // the two modes of this chat together as one part of the row. There a waiting card (a helper's too) needs the room of the buttons.
      {...(web ? {
        // The limit is a ring beside the model; one that is used up is said over the box, and not a second time in it.
        model: modelBox, limit, think, permissions: approval,
        more: review,
        // While a turn runs Send joins it; the other time is after it (queuedSend.ts: this box's own later send, one per chat).
        ...(action === 'followUp' && !onCard && !waits ? { sendLabel: t('conv.deck.steer'), sendWord: t('conv.deck.now') } : {}),
        later: action === 'followUp' && !onCard && !waits && queued !== 'on' && !isCommand ? { label: t('conv.deck.later'), isDisabled: !canGo, onPress: () => { if (canGo) setQueued(target, 'on'); } } : null,
      } : {
        resting: f.gate !== 'none',
        tools: limit || modelBox || think || approval || review ? <>{modelBox}{think}{limit ? <SlimLimit reading={limit} /> : null}{approval || review ? <span className={s.modes}>{approval?.(false)}{review}</span> : null}</> : undefined,
      })}
      keepPlace={`${computer} ${target}`}
      draft={shownDraft}
      setDraft={setDraft}
      inputRef={inputRef}
      // The chat's own computer, named where the person types: a message goes there, whatever the top bar shows.
      placeholder={computer ? t('conv.placeholderOn', { computer }) : t('conv.placeholder')}
      // For a chat on another computer than the top bar's, its name says the same (a placeholder is gone once something is
      // typed, and is no name); on the top bar's own computer the kit's name is already true where it is said.
      {...(computer && !onTop ? { label: t('conv.composerOn', { computer }) } : {})}
      max={MAX}
      canSend={canSend}
      onSend={() => press()}
      gateId={heldQ.gateId}
      onGateHeld={heldQ.onGateHeld}
      sendMenu={aat ? [aat] : null}
      // While the computer band shows, it already says why nothing can be sent, naming the chat's computer: the kit's own reason
      // ("the agent on this computer…") would read as the top bar's computer, and the terminal prints it under the band.
      sendWhy={!cap.ok ? (banded ? '' : why(cap)) : held ? t('conv.send.held') : waits && queued === 'on' ? t('conv.queued.sendWhy') : away || plain.trim() === '' ? t('conv.send.empty') : ''}
      sendQuiet={!cap.ok || held || onCard || (web && queued === 'on')}
      notes={notes}
      attachments={away ? [] : [...draftFiles, ...atts.map((x): DraftFile => ({ id: x.id, kind: x.kind, name: x.name, url: x.kind === 'image' ? x.url : null, bytes: x.bytes, lines: x.kind === 'text' ? x.lines : 0, ...(x.kind === 'image' && x.resized ? { resized: x.resized } : {}) }))].map((x) => ({
        id: x.id,
        kind: x.kind,
        name: x.name,
        url: x.url,
        meta: [
          x.kind === 'text'
            ? t('conv.att.lines', { count: x.lines, n: formatNumber(x.lines) })
            : x.resized ? t('conv.att.resized', { from: formatBytes(x.resized.from), to: formatBytes(x.resized.to) }) : formatBytes(x.bytes),
          ...(origins.current.has(x.id) ? [t('conv.att.from', { from: origins.current.get(x.id) ?? '' })] : []),
        ].join(' · '),
      }))}
      onAddFiles={onAddFiles}
      addMenu={sources.menu}
      // A screenshot comes from the chat's own computer (whatever the top bar shows), known here once it is found (as its "/" commands are).
      screenshot={{ chat: target, target: slashTarget ?? null, computer, room: A.IMG_MAX - atts.filter((x) => x.kind === 'image').length, max: A.IMG_MAX, refused: attachNo }}
      show={{ chat: target, room: A.IMG_MAX - atts.filter((x) => x.kind === 'image').length, refused: attachNo, blind }}
      onRemoveAttachment={onRemoveAttachment}
      // Stop is drawn once, at the end of the working bar (or the Needs-you bar) under the transcript, from onStop above.
      stop={null}
      flash={false}
      onTyping={() => {}}
      slash={slash}
      mention={mention}
      mentions={mentions}
      before={before}
    />
    </>
  );
}

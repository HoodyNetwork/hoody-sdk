// An agent's open chat, on the same desk as a Bot's: one low head (its provider's mark, name, state, model), the talk, and at
// the right what it works on, which gives way to Details. It takes what the kit's ConversationView takes and keeps its rules:
// a gate that arrives closes a phone's Details, focus returns to where it came from, and nothing here sends anything.
import { computerSel, type plan, type Target } from '@core';
import { ChatHead, type HeadChat } from '@kit/chat/ChatHead';
import { EmptyChat } from '@kit/chat/EmptyChat';
import { agentState, agentTalk, failedWhy } from '@kit/chat/agent';
import { providerOf } from '@kit/chat/bot';
import { MAY } from '@kit/chat/shape';
import { ChatEdges } from '@kit/chat/width/ChatWidth';
import type { SideChat, SideView } from '@kit/chat/side/read.pure';
import { SideEdge, SidePanel, type SideHost } from '@kit/chat/side/SidePanel';
import { useSidePanel, type Side } from '@kit/chat/side/useSidePanel';
import { Face } from '@kit/chat/Face';
import { Button, CHAT_GROUND, ConversationView, convKey, useElementWidth, usePageLink, useShellData, useStrings, type ConversationViewProps, type GateEntry } from '@kit';
import { bringCard } from '@kit/agent/cardPlace';
import { clean, scrubSecrets } from '@kit/agent/code';
import { DetailsPanel, type DetailsTab } from '@kit/agent/DetailsPanel';
import { focusCard } from '@kit/agent/focusCard';
import { headName } from '@kit/agent/headName';
import { Held } from '@kit/agent/Held';
import { SessionView } from '@kit/agent/SessionView';
import { Crew } from '@kit/agent/slim/Crew';
import { useLimitOut } from '@kit/agent/slim/SlimLimit';
import type { SlimParts } from '@kit/agent/slim/SlimHead';
import slim from '@kit/agent/slim/slim.module.css';
import { gateIdOf, reachSaidByChip, type ActiveSource } from '@kit/agent/source';
import { useEditing } from '@kit/agent/takesText';
import { TalkPartsContext, type TalkParts } from '@kit/agent/talkParts';
import { isSmall, useSizeClass } from '@kit/agent/useSizeClass';
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type RefObject } from 'react';
import look from '../../ai/chatlook/chatlook.module.css';
import { saidByStop } from '../../ai/parts/ChatStop';
import { useHoodyOut } from '../../ai/parts/HoodyOut';
import { folderLink } from '../../ai/links';
import { links as computerLinks } from '../../computers/links';
import type { HomeComputer } from '../parts/place/BotSide';
import { UpdateRow, UpdateSide, useUpdate } from '../parts/place/UpdateSide';
import { AgentSide } from './AgentSide';
import strings from './one.strings.en.json';
import s from './one.module.css';

/** From this width of the frame the side column stands beside the talk (as on a Bot's page). */
const SIDE_FROM = 1080;
/** The page's own edges at both sides of the frame (one.module.css). */
const FRAME = 48;

const waitingIds = (gates: readonly GateEntry[]): Set<string> => new Set(gates.filter((g) => g.decision === null).map(gateIdOf));

function bring(root: HTMLElement, id: string | null): void {
  const wrap = id ? Array.from(root.querySelectorAll<HTMLElement>('[data-gate-key]')).find((el) => el.getAttribute('data-gate-key') === id) : undefined;
  if (!wrap) return;
  bringCard(wrap.closest<HTMLElement>('[role="log"]'), wrap);
  focusCard(wrap);
}

export type AgentTalkProps = Omit<ConversationViewProps, 'pane'> & {
  /** The chat's own computer, once it is found. */
  computer: HomeComputer | undefined;
  /** Its address, for the restart that updates it; null while it does not answer here. */
  restarts?: Target | null;
  /** What the one head line of a narrow chat (a phone, the AI panel beside a page) gets from its host. */
  slim?: SlimParts;
  /** The person's own plan the chat runs on; null for a Hoody agent. */
  member: plan.PlanMember | null;
  /** Puts a first request into the message box; absent: there is no box. */
  onStart?: ((words: string) => void) | undefined;
  /** The message box says why the chat stands still (ai/parts/ChatStop), so the talk does not say it too. */
  stopSaid?: boolean;
  /** The programs, files and doors of the chat's computer, for the panel beside the talk; null while it does not answer here. */
  sideHost: SideHost | null;
  /** A tab of that panel the address asks for. */
  sideAsked?: string | undefined;
  /** Counts the page's own asks for one of the details (`tab`). */
  tabAsks?: number;
  /** Puts a remark on a line, a file or a page into the message box. */
  onRemark?: ((text: string) => void) | undefined;
  /** Filled with the panel's way to open a path or an address named in the talk. */
  showRef?: RefObject<Side['show'] | null>;
};

export function AgentTalk(p: AgentTalkProps) {
  const { source, detailsOpen, onDetails, onTab } = p;
  const t = useStrings(strings);
  const limitOut = useLimitOut(useSyncExternalStore(source.subscribe, useCallback(() => (source as Partial<ActiveSource>).rateLimit?.() ?? null, [source])));
  const [sizeRef, size] = useSizeClass<HTMLDivElement>('l');
  const update = useUpdate(p.computer, p.restarts ?? null);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const el = sizeRef.current;
    if (!el) return;
    const measure = () => setWide(el.clientWidth >= SIDE_FROM);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [sizeRef]);
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  const small = isSmall(size);
  // The same face its row in the menu has.
  const face = p.member === 'claude' ? 'claude' : p.member === 'antigravity' ? 'google' : providerOf(p.model?.spec ?? '');
  // Over its answers: that face, and the name of the program or of the role it was started in. (The head names its computer.)
  const role = snap.meta?.agent;
  const answerer = p.member === 'claude' ? t('who.claude') : p.member === 'antigravity' ? t('who.google') : role && role !== 'general' ? role : t('who.plain');
  const parts = useMemo<TalkParts>(() => ({ answerer: { name: answerer, face } }), [answerer, face]);
  const computersPage = usePageLink('computers');
  const empty = p.empty ?? (p.emptyReady && snap.facts.state === 'idle' && snap.facts.reach === 'ok' && !snap.facts.turn
    ? <EmptyChat face={<Face kind="agent" provider={face} size={32} />} title={t('empty.title')} starts={[t('empty.start.explain'), t('empty.start.bug'), t('empty.start.new')]} onPick={p.onStart} /> : undefined);
  const { editing, onFocus, onBlur } = useEditing(sizeRef);
  const width = useElementWidth(sizeRef, true);
  const computers = useShellData().computers;
  const key = 'bot' in source.ref ? source.ref.bot : convKey(source.ref), working = snap.facts.turn, folder = snap.meta?.folder ?? '', computerName = snap.meta?.computer ?? '';
  const chat = useMemo<SideChat>(() => ({
    kind: 'agent', key, place: { computer: computerName, folder }, talk: agentTalk(snap.blocks).talk, edits: snap.edits ?? [], more: snap.editsMore ?? 0, working,
    can: { changes: MAY, files: MAY },
  }), [key, computerName, folder, snap.blocks, snap.edits, snap.editsMore, working]);
  const panel = useSidePanel({ chat, room: width === undefined ? undefined : width - (small ? 0 : FRAME), open: detailsOpen, onOpen: onDetails, asked: p.sideAsked });
  const { fills, show, pick } = panel;
  const { showRef, tabAsks } = p;
  useEffect(() => { if (showRef) showRef.current = show; }, [showRef, show]);
  const asks = useRef(tabAsks);
  useEffect(() => { if (asks.current === tabAsks) return; asks.current = tabAsks; pick('about'); }, [tabAsks, pick]);
  const goes = useRef<'panel' | 'toggle' | 'card' | 'gate' | null>(null);
  const shown = useRef<string | null>(null);
  const seen = useRef(waitingIds(snap.gates));

  useEffect(() => {
    const now = waitingIds(snap.gates);
    const arrived = [...now].some((k) => !seen.current.has(k));
    seen.current = now;
    if (arrived && fills) { goes.current = 'card'; onDetails(false); }
  }, [snap, fills, onDetails]);

  const was = useRef(detailsOpen);
  useEffect(() => {
    if (was.current === detailsOpen) return;
    was.current = detailsOpen;
    const why = goes.current;
    goes.current = null;
    const root = sizeRef.current;
    if (!root || !why) return;
    if (why === 'panel') root.querySelector<HTMLElement>('[data-details-panel] [role="tab"][aria-selected="true"]')?.focus({ preventScroll: true });
    else if (why === 'gate') bring(root, shown.current);
    else if (why === 'toggle') root.querySelector<HTMLElement>('[data-details-toggle]')?.focus({ preventScroll: true });
    else {
      const wrap = root.querySelector<HTMLElement>('[data-gate-wrap]');
      if (wrap) focusCard(wrap, 'card');
    }
  }, [detailsOpen, sizeRef]);

  const [askGate, setAskGate] = useState<{ readonly id: string } | null>(null);
  const showGate = useCallback((g: GateEntry) => {
    const id = gateIdOf(g);
    // One card stands for all requests: this one takes the place first, then it is brought into view.
    setAskGate({ id });
    if (fills) { shown.current = id; goes.current = 'gate'; onDetails(false); }
  }, [fills, onDetails]);
  useEffect(() => { if (askGate && goes.current !== 'gate' && sizeRef.current) bring(sizeRef.current, askGate.id); }, [askGate, sizeRef]);
  const toggle = () => { goes.current = detailsOpen ? 'toggle' : 'panel'; onDetails(!detailsOpen); };
  const close = () => { goes.current = 'toggle'; onDetails(false); };
  const [tabHere, setTabHere] = useState<DetailsTab | undefined>(undefined);
  const pickTab = useCallback((v: DetailsTab) => { setTabHere(v); onTab?.(v); }, [onTab]);
  const openPart = useCallback((part: DetailsTab) => {
    if (part !== 'edits') pickTab(part);
    goes.current = 'panel';
    pick(part === 'edits' ? 'changes' : 'about');
  }, [pickTab, pick]);
  const review = useCallback(() => openPart('edits'), [openPart]);
  // Where the talk has the whole width the computer's doors open in its place, with the way back; without the computer they stay links.
  const views: Readonly<Record<string, SideView>> = { terminal: 'terminal', desktop: 'desktop', files: 'files', folder: 'changes' };
  const doors = p.slim?.doors?.map((d) => { const v = views[d.id]; return v && (p.sideHost || v === 'changes') ? { ...d, onPress: () => { goes.current = 'panel'; pick(v); } } : d; });

  // Keys hidden first, then cleaned and bounded, as the kit's own head does.
  const text = (x: string, max: number): string => clean(scrubSecrets(x), max).text;
  // While its title is still read it has none, rather than the words of a new chat.
  const title = snap.title?.trim() ? text(snap.title, 140) : p.slim?.naming ? '' : t('untitled');
  const model = p.model ? text(headName(p.model, t('unnamed')), 80) : '';
  // Why it stands so is said once: over the message box where that says it (`stopSaid`), else in the head. A computer that does not
  // run says so itself (its band, its own sign), never the chat too.
  const own = agentState(snap);
  // The same reading as the note at the message box, so head and note never disagree.
  const hoodyOut = useHoodyOut(p.computer?.id ?? '', p.stopSaid === true && own !== 'working' && own !== 'needs' && face === 'hoody' && Boolean(p.model?.spec) && failedWhy(snap.blocks) !== undefined);
  // A used-up limit is no failure: the person can go on with another model (the message box says how, and when it is free again).
  const spent = (limitOut !== null && (own === 'failed' || own === 'idle')) || hoodyOut !== null;
  const stands = spent ? 'needs' : own;
  const why = !spent && stands === 'failed' && !p.stopSaid ? failedWhy(snap.blocks) : undefined;
  const at = p.computer && computersPage?.kind === 'hub' ? computerLinks.item(computerSel(p.computer)) : undefined;
  // The folder's name leads to the folder's own page: its chats, repository and memory.
  const folderAt = folder && 'sid' in source.ref ? folderLink({ computer: source.ref.computer, realm: source.ref.realm, path: folder }) : '';
  const head: HeadChat = {
    kind: 'agent', key, title, state: stands === 'unreachable' && snap.meta && reachSaidByChip(snap.meta) ? 'idle' : stands, ...(why ? { stateWhy: text(why, 400) } : {}), ...(spent ? { stateWord: t('atLimit') } : {}),
    who: { name: title, provider: face }, model: { label: model, provider: face },
    place: { computer: text(computerName, 80), ...(folder ? { folder: text(folder, 300) } : {}), ...(at ? { computerHref: at } : {}), ...(snap.meta?.computerState ? { computerState: snap.meta.computerState } : {}), ...(snap.meta?.realm ? { realm: snap.meta.realm } : {}) },
    can: { folder: MAY, changes: MAY, switchModel: MAY }, edits: snap.edits ?? [], ...(snap.editsMore ? { editsMore: snap.editsMore } : {}),
  };
  const side = wide && !detailsOpen;
  // A question is joined to the message box: nothing comes between them, so the row stands over the messages then. On a phone the two
  // leave the messages hardly any room, so the row is one line.
  const asksNow = snap.gates.length > 0;
  const updateRow = update && !detailsOpen && !side ? <div className={s.updateRow}><UpdateRow update={update} short={small && asksNow} /></div> : null;
  return (
    <div
      data-file-zone="" ref={sizeRef} data-chat-room="" className={`${s.desk} ${look.chat} ${CHAT_GROUND} ${small ? slim.chat : ''}`} data-size={size} data-narrow={small || undefined} data-side={small ? undefined : detailsOpen ? (fills ? 'full' : 'details') : side ? 'about' : undefined} style={{ '--side-w': `${panel.width}px` } as CSSProperties}
      onFocus={onFocus} onBlur={onBlur}
    >
      {!(small && detailsOpen) && (
        <ChatHead
          chat={head} size={size} onChats={p.slim?.onChats} waiting={p.slim?.waiting ?? 0} naming={p.slim?.naming} {...(doors ? { doors } : {})} card={p.slim?.card} end={p.slim?.end} menu={p.actions} capability={p.capability}
          onPanel={detailsOpen ? toggle : openPart} panelOpen={detailsOpen} onModel={p.onModel} {...(folderAt ? { folderHref: folderAt } : {})}
          // The message box names the model; the wide head does only where there is no box.
          owner={!small && model && p.onModel && !p.composer
            ? <>{p.owner}<Button variant="ghost" size="sm" literal shrink iconEnd="chevron-down" className={s.model} onPress={p.onModel} aria-label={t('model', { name: model })}>{model}</Button></>
            : p.owner}
        />
      )}
      <div className={s.talk} hidden={fills}>
        <TalkPartsContext.Provider value={parts}><SessionView
          key={key} // another chat: nothing of how the last one was read (its place, its card) holds for it
          source={source} size={size} typing={p.typing || editing} empty={empty} top={p.top || (updateRow && asksNow) ? <>{asksNow && updateRow}{p.top}</> : undefined} turnMenu={p.turnMenu} onTakeBack={p.onTakeBack} takeBackFiles={p.takeBackFiles}
          onReview={review} stop={p.stop} onSwitchModel={p.onSwitchModel} upgradeHref={p.upgradeHref} limitOffer={p.limitOffer} signIn={p.signIn}
          saidBelow={p.stopSaid ? saidByStop(source) : null} outline={!p.slim?.end} oneCard askGate={askGate}
          // At the message box a question stands whole from its first drawing, and text that is still written moves over it, not it.
          // Only while one is there: the working line keeps its own place and look.
          atBox={p.composer != null && p.composer !== false && snap.gates.length > 0}
        /></TalkPartsContext.Provider>
        {small && <Crew snapshot={snap} />}
        {!asksNow && updateRow}
        {p.composer != null && p.composer !== false && <div className={s.lane} data-composer-lane="">{p.composer}</div>}
        <ChatEdges className={s.edges} />
      </div>
      {side && <AgentSide update={update} edits={snap.edits ?? []} more={snap.editsMore ?? 0} meta={snap.meta} computer={p.computer} onReview={review} />}
      <div className={s.details} data-details-panel="" hidden={!detailsOpen}>
        <SideEdge side={panel} />
        {update && detailsOpen && !fills && <UpdateSide inPanel update={update} />}
        <Held shown={detailsOpen} of={key}>
          <SidePanel
            chat={chat} side={{ ...panel, close }} host={p.sideHost} computers={computers} onRemark={p.onRemark}
            about={<DetailsPanel inside snapshot={snap} onClose={close} activityExtra={p.activityExtra} session={p.session} usage={p.usage} reviews={p.reviews} tab={p.tab ?? tabHere} onTab={pickTab} onShowGate={showGate} />}
          />
        </Held>
      </div>
    </div>
  );
}

/** In a terminal the restart that updates its computer is said over the message box too. The box keeps its place in the tree when that
 *  comes or goes: with it its focus and its files. */
export function TermTalk({ computer, restarts, ...p }: ConversationViewProps & { computer: HomeComputer | undefined; restarts: Target | null | undefined }) {
  const update = useUpdate(computer, restarts ?? null);
  return <ConversationView {...p} composer={p.composer ? <>{update && <UpdateRow update={update} />}{p.composer}</> : p.composer} />;
}

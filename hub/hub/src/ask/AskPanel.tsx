import { CHAT_GROUND, FreePlanAvailability } from '@kit';
// The dock panel connects the header, conversation and composer to one engine per
// account, project, computer and realm. Closing suspends its stream. Drafts stay
// in memory per computer and clear on account changes and sign-out.
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode, type RefObject } from 'react';
import {
  ActionMenu, Band, Button, Row, Toolbar, ComputerLetter, useComputerStateWord, CountBadge, ContextLine, CutFrame, EmptyState, ErrorState, Icon, IconButton, ItemList, Meter, Spinner, StatusPill, MenuFooter, Popover, ReasonButton, Skeleton, TextButton,
  ChatLinkHost, usePageLink, type LinkTarget, cx, formatRelative, menuFooterClass, type ItemProps, type IconName, useAskDock, useGo, useNow, usePathname, queuedOf, setQueued, useQueuedSend, useShellData, useStrings, type RealmColor, type Tone,
} from '@kit';
import { askOwnWords, chatTitle, dropThisDraft, setAskFocus, type AskDraft, type AskStartOutcome } from '@kit/ask';
import { computerHandle, computerSel, hostEnv, realmLabel, useCore, useCurrentComputer, useRealms, type Target } from '@core';
import { links as aiLinks } from '../pages/ai/links';
import { links as computersLinks } from '../pages/computers/links';
import { links as guideLinks } from '../pages/guide/links';
import { ToPageButton, useLeaveSheet, useOpenChat, usePageTarget, useToPage } from './links';
import { clean, scrubSecrets } from './code';
import { Column, NewConversation, duration } from './Column';
import { DockSession, type DockSessionProps } from './DockSession';
import { ForkBand } from './forkBand';
import { useAskContinue, useAskTurnMenu } from './turnMenu';
import { mentionsKept } from '@kit/mention/mention.kept';
import { useMentionHost } from '../pages/mention/links';
import { Composer, heldKey, mentionFor, type ComposerProps } from './Composer';
import { DockPictures } from './pictures';
import * as C from './conv';
import * as L from './logic';
import { newAsk } from './logic';
import { suggestionsFor, type SKey } from './suggest';
import { claimDraft, draftFresh, draftGet, draftSet, draftWithTaken, dropUntouchedPrefill, dropUntouchedPrefills, keepWaiting, markDraftFresh, notePrefill, oweFreshForDraft, purgeDrafts, startTellFor, subscribeDrafts } from './drafts';
import { PanelModel, PanelBrain, PanelModelDrawer, PanelThink } from './ModelChoice';
import type { ConnectAt } from '@kit/agent/ChatModelDrawer';
import { hideWelcome, useWelcomeHidden } from './welcome';
import type { AskEngine, Snapshot } from './engine';
import { startCarry } from './active';
import type { ClearOutcome, ClearPlan } from './recentClear';
import { activitySource, anyWaiting, engineFor, enginesVersion, pokeActivity, slotKey, subscribeAll, useOwedMoves, useSnapshot, type ConvRef } from './registry';
import { orderRecent, recentState, shownPhase, type Activity } from './activity';
import strings from './strings.en.json';
import s from './Ask.module.css';
import { termHead, useTermSheet } from './dockHead';
import slim from '@kit/agent/slim/slim.module.css';
import { PanelEmpty, PanelFace, PanelHead } from './PanelParts';
import { REALM_BLOCKS } from './PanelRealm';
import { useRealmWay, wordsArrive } from './realmWay';
import { aboutTaken, useAboutWanted, useOpenAbout } from '@kit/askAbout';
import { aboutOf, holdPage, holdsPage, releasePage, standsOn } from './pageContext';
import { usePageSees } from './pageSees';
import { setPanelView, usePanelView } from './panelView';
import { activityLabel, focusAsk, holdAskComposer, holdAskPanel, holdDockChat, useAskActivityWith, useAskPhasesWith, type AskRegistryReads } from './dockState';

type T = ReturnType<typeof useStrings<typeof strings>>;

// ---- module state: panels mounted now, a close being the last one going (drafts: ./drafts; the root and composer
// focusAsk reads: ./dockState) ----
let openPanels = 0;
/** Starts that have waited in the dock for the one before them. */
const waited = new WeakSet<object>();

// The shell's reads of the dock (dot, running count, Ctrl/⌘J) live in dockState.ts, which the boot chunk loads without
// this panel; re-exported here for the panel's own tests and parts.
export { focusAsk, askHasFocus, useAskWaiting, activityLabel, useAskActivityLabel } from './dockState';
export { freshFaces } from './PanelParts';

// The panel's own reads go through its import of the registry (the module it draws engines from).
const reads: AskRegistryReads = { anyWaiting, activitySource, slotKey, subscribeAll, version: enginesVersion };
/** Count running conversations on the selected computer. */
export function useAskActivity(): Activity | null { return useAskActivityWith(reads); }
/** Read the latest phase of each conversation in Recent. */
export function useAskPhases(): Readonly<Record<string, string>> | null { return useAskPhasesWith(reads); }

/** After the draft's new words are in the box: a web page's next frame. A terminal has no frames (asking for one is a
 *  TERM_GLOBAL trap, in a press or in an effect): a timer of its own, which runs after the commit all the same. */
const nextFrame = (run: () => void): void => {
  if (hostEnv().browserPage === true) requestAnimationFrame(run);
  else setTimeout(run, 0);
};

const PHONE = '(width < 768px)';
// Module-level, so the store keeps one subscription across renders.
const phoneSubscribe = (l: () => void): (() => void) => { if (hostEnv().browserPage !== true) return () => {}; const m = window.matchMedia(PHONE); m.addEventListener('change', l); return () => m.removeEventListener('change', l); };
const phoneNow = (): boolean => hostEnv().browserPage === true && window.matchMedia(PHONE).matches;
const phoneServer = (): boolean => false;
function usePhone(): boolean {
  return useSyncExternalStore(phoneSubscribe, phoneNow, phoneServer);
}

const STATE_TONE: Record<string, Tone> = { running: 'ok', stopped: 'neutral', starting: 'warn', attention: 'danger' };

// ---- the panel ----
export interface AskPanelProps {
  /** The Board's Add link for one of the dock chat's marked links (pages/board/links linkBoardAddPath). The router
   *  (app/router.tsx) passes it, so Ask imports nothing from the Board: the kit's own module graph reaches Ask through
   *  the shell (kit/index → shell → TopBar → ask), and the Board's links.ts brings BoardAddButton, which imports '@kit'
   *  Without it the dock's links offer no Put on Board. */
  boardAdd?: (chat: { readonly id: string; readonly project: string; readonly server?: string | undefined }, at: LinkTarget) => string;
}

/** Connect the dock to the current computer's conversation engine. */
export function AskPanel({ boardAdd: boardAddOf }: AskPanelProps = {}) {
  const t = useStrings(strings);
  const core = useCore();
  const shell = useShellData();
  const target = useCurrentComputer();
  const dock = useAskDock();
  const phone = usePhone();
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => { const off = holdAskPanel(root.current); setAskFocus(focusAsk); return () => { off(); setAskFocus(null); }; }, []);
  useEffect(() => { purgeDrafts(core.loggingOut ? null : core.account); }, [core.account, core.loggingOut]);
  // The panel closed: a page's prefill the person never touched goes; typed or edited text stays. Checked a
  // tick later so a remount at once (StrictMode, a route change under an open dock) is not a close.
  useEffect(() => {
    openPanels++;
    return () => { openPanels--; setTimeout(() => { if (!openPanels) { dropUntouchedPrefills(); aboutTaken(); } }, 0); };
  }, []);
  const realm = shell.realms.find((r) => r.id === shell.realmId);
  const comp = shell.computers.find((c) => c.id === (target?.container.id ?? shell.computerId));
  const name = comp?.name ?? '';
  const account = core.account;
  const slot = account && target ? { account, project: target.project.id, computer: target.container.id, realm: core.realm, name, server: target.container.server_name } : null;
  const key = slot ? slotKey(slot) : '';
  // The server is part of the engine's identity (the slot key does not name it): an engine made before it was known reaches no agent.
  const server = slot?.server;
  // An engine that was busy when the server changed keeps its server until it is quiet; the registry then tells the dock (owed moves)
  // and the engine is chosen again, so the move is not left to the dock's next open.
  const owed = useOwedMoves();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the slot key, the server and an owed move name the engine
  const eng = useMemo(() => (slot && target ? engineFor(slot, target) : null), [key, server, owed]);
  // The reply's links read against the dock's computer and its realm's list.
  const go = useGo();
  const linkChat = useMemo(() => (eng ? { id: eng.slot.computer, project: eng.slot.project, name: eng.slot.name, server: eng.slot.server } : null), [eng]);
  const servesBoard = !!usePageLink('board');
  const boardAdd = useMemo(() => (servesBoard && linkChat && boardAddOf ? (tg: LinkTarget) => boardAddOf(linkChat, tg) : undefined), [servesBoard, linkChat, boardAddOf]);
  // Ask the agent to fix it puts words in the shown conversation's composer, which that conversation owns.
  const askRef = useRef<((text: string) => void) | null>(null);
  const ask = useCallback((text: string) => askRef.current?.(text), []);
  // No computer to ask: a page's start cannot be sent; it hears so (and keeps its text).
  useEffect(() => {
    if (eng || !account || !dock.draft?.start) return;
    const d = dock.takeDraft();
    d?.onStart?.('notSent');
  }, [eng, account, dock]);
  // The list of chats and an open chat are the AI page's own parts, in the panel (the web, where that page is served).
  const view = usePanelView();
  const aiServed = usePageLink('ai')?.kind === 'hub';
  // A page's own words or start belong to a new chat: the panel shows it.
  const asked = dock.draft !== undefined;
  useEffect(() => { if (asked && view.k !== 'new') setPanelView({ k: 'new' }); }, [asked, view.k]);
  // Asked to open on the one thing open on the page (kit askAbout): a chat already about it stays, else the new chat comes (the
  // conversation below then decides whether the one it holds may stay).
  const wanted = useAboutWanted();
  useEffect(() => {
    if (wanted === null || view.k === 'new') return;
    if (view.k !== 'chat' || standsOn() !== wanted) { setPanelView({ k: 'new' }); return; }
    aboutTaken();
    nextFrame(() => root.current?.querySelector('textarea')?.focus());
  }, [wanted, view]);
  // Opening a thing that lies on another computer makes that one the current one. The chat standing here keeps its place, drawn by the
  // AI page's part, with the words not sent yet; one that still sends or decides is lent there by the registry (openRef). Ask AI is a
  // press of its own and starts a new chat (above), and a computer chosen by hand brings that computer's own chat.
  const open = useOpenAbout();
  const before = useRef<{ eng: AskEngine; name: string } | null>(null);
  useEffect(() => {
    const old = before.current;
    before.current = eng ? { eng, name } : null;
    if (termHead || !aiServed || !old || !eng || !open || asked || wanted !== null || view.k !== 'new') return;
    const was = old.eng.slot, is = eng.slot;
    if (was.computer === is.computer || was.account !== is.account || was.realm !== is.realm || open.computer.id !== is.computer) return;
    const chat = dockConvRef(old.eng, old.name);
    if (!chat) return;
    // What the words mention goes with them to the chat's own box.
    const words = mentionsKept.leaving(slotKey(was), draftGet(slotKey(was)) ?? '');
    setPanelView({ k: 'chat', chat: { ...chat, id: was.computer }, ...(words ? { from: { words } } : {}) });
    if (words) draftSet(slotKey(was), '');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a change of the engine alone moves the chat
  }, [eng, name]);
  // The card behind the title leads to pages (Terminal, Desktop, Files, the computer): on a phone the panel covers the page it opened.
  const { follow } = useLeaveSheet();
  const leave = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || !(e.target instanceof Element)) return;
    const link = e.target.closest<HTMLAnchorElement>('[data-slim-card] a[href]');
    const to = link && link.target !== '_blank' ? link.getAttribute('href')!.replace(/^#/, '') : '';
    if (to.startsWith('/')) follow(to);
  };
  if (!termHead && aiServed && account && target && view.k !== 'new' && !asked) return <div ref={root} className={`${s.panel} ${slim.chat} ${CHAT_GROUND}`} onClickCapture={leave}><PanelFace view={view} onClose={dock.close} /></div>;
  return (
    <div ref={root} data-file-zone="" className={termHead ? s.panel : `${s.panel} ${slim.chat} ${CHAT_GROUND}`} {...(termHead ? {} : { onClickCapture: leave })}>
      {eng ? (
        <ChatLinkHost value={{ chat: linkChat, realm: eng.slot.realm, openHub: go, boardAdd, ask }}>
          <Conversation key={`${key}|${eng.slot.server ?? ""}`} askRef={askRef} eng={eng} target={target as Target} computer={name} computerHref={comp ? computersLinks.item(computerSel(comp)) : ''} realmName={realm?.name ?? t('ask.thisRealm')} realmColor={realm?.color} server={comp?.location} serverEnded={comp?.lifecycle === 'expired'} phone={phone} onClose={dock.close} t={t} />
        </ChatLinkHost>
      ) : (
        <>
          <Header t={t} phone={phone} onClose={dock.close} realmName={realm?.name ?? t('ask.thisRealm')} realmColor={realm?.color} computer={name} computerHref="" eng={null} snap={null} />
          <div className={s.columnWrap}>
            <div className={s.column}>
              {!account ? <Skeleton variant="text" rows={3} /> : <NoComputer realmName={realm?.name ?? t('ask.thisRealm')} />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/** No computer chosen. "None in this realm" is said only from the shell's whole read of the realm's computers that
 *  succeeded: while it loads the panel shows loading, and a failed read says so, with the shell's Try again. */
export function NoComputer({ realmName }: { realmName: string }) {
  const t = useStrings(strings);
  const shell = useShellData();
  // A hidden Computers page gives no action at all, so the state draws no empty action row.
  const computersOn = usePageTarget('computers', computersLinks.list) !== null;
  // The panel stands beside a page with a main action of its own, so the way to a server is a quiet button here.
  const { follow } = useLeaveSheet();
  if (shell.computers.length || (shell.realmId === 'all' && shell.computersRead !== 'loading')) return <FreePlanAvailability size="sm" accent={false} onFollow={follow}><EmptyState icon="computer" size="sm" title={t('ask.noComputer')} action={<PickComputer />} /></FreePlanAvailability>;
  const retry = shell.retryComputers;
  if (shell.computersRead === 'loading') return <Skeleton variant="text" rows={3} />;
  if (shell.computersRead === 'unknown') return <ErrorState size="sm" title={t('ask.computersNotLoaded', { realm: realmName })} body={t('ask.computersNotLoadedBody')} {...(retry ? { onRetry: () => void retry() } : {})} />;
  return <FreePlanAvailability size="sm" accent={false} onFollow={follow}><EmptyState icon="computer" size="sm" title={t('ask.noComputers', { realm: realmName })} body={t('ask.computerNeeded')} action={computersOn ? <ToPageButton page="computers" path={computersLinks.list} label={t('ask.getComputer')} /> : undefined} /></FreePlanAvailability>;
}

/** Offer computers from the shell's current realm. */
export function PickComputer() {
  const t = useStrings(strings);
  // The same list and the same choice as the top bar's computer switch (which phones hide while the dock is open).
  const shell = useShellData();
  const word = useComputerStateWord();
  const set = shell.setComputer;
  if (!set || !shell.computers.length) return <ToPageButton page="computers" path={computersLinks.list} label={t('ask.openComputers')} />;
  const items = shell.computers.map((c) => ({ id: c.id, label: c.location ? t('ask.pickRow', { computer: c.name, server: c.location }) : c.name, picture: <ComputerLetter name={c.name} color={c.color} />, ...(c.state ? { description: word(c.state) } : {}), onAction: () => set(c.id) }));
  return <ActionMenu items={items} label={t('ask.pickComputer')} placement="bottom start" trigger={<Button variant="secondary" iconEnd="chevron-down">{t('ask.pickComputer')}</Button>} />;
}

interface ConvProps {
  eng: AskEngine; target: Target; computer: string; computerHref: string; realmName: string; realmColor?: RealmColor; server?: string;
  /** The computer list says that its server ended: it may know so before Ask has read the computer again. */
  serverEnded: boolean;
  phone: boolean; onClose: () => void; t: T;
  /** Where the panel's Ask the agent to fix it reaches this conversation's composer. */
  askRef: RefObject<((text: string) => void) | null>;
}

function Conversation({ eng, target, computer, computerHref, realmName, realmColor, server, serverEnded, phone, onClose, t, askRef }: ConvProps) {
  const snap = useSnapshot(eng);
  const turnMenu = useAskTurnMenu(eng, snap);
  const onLimit = useAskContinue(eng, snap);
  const dock = useAskDock();
  const path = usePathname();
  const k = slotKey(eng.slot);
  // The draft lives in the draft store; only the composer reads it (DraftComposer), so typing never redraws this conversation.
  const setDraft = (v: string) => draftSet(k, v);
  // A Not sent message with files comes back to be fixed: its files join the draft's, its text the
  // composer's (after what is typed there, on a new line). The text is the person's own.
  // Read from the draft store, never this render's `draft`: several rows restored in one pass (the effect below) each add to what
  // the one before left.
  // It comes with the page it was sent with, or with none, as the line over the box; a draft that has words already keeps its own.
  // A draft held for later waits for the person then: words that come back never go out by themselves.
  const later = heldKey(eng, snap?.conv.sid);
  const takeBackText = (text: string, focus = true) => {
    if (queuedOf(later) === 'on') setQueued(later, null);
    const words = askOwnWords(text);
    if (!draftGet(k)?.trim() && words.trim()) holdPage(k, text, sees);
    claimDraft(k);
    setDraft(draftWithTaken(k, mentionsKept.takenBack(k, text, words, draftGet(k) ?? '')));
    if (focus) input.current?.focus();
  };
  const onEdit = (uid: string) => {
    const text = eng.takeBack(uid);
    if (text !== null) takeBackText(text);
  };
  // A handed-off first message (the chat was opened by another tab or a Check) is never sent by the page: its text comes
  // back to the composer as a draft, and the person presses Send.
  useEffect(() => { for (const uid of eng.restorable()) onEdit(uid); });
  // A message the agent turned away stands nowhere else: it comes back to the box while that is empty, never beside what is typed there
  // (its row then keeps Edit, and a reload finds it behind those words), and never while the box holds a message for later, which would
  // send it. The focus stays where the person is; nothing is sent.
  const held = useQueuedSend(later);
  useEffect(() => {
    if (!draftGet(k)?.trim() && held !== 'on') for (const m of eng.turnedAway()) {
      const text = m.fits ? eng.takeBack(m.id) : null;
      if (text !== null) takeBackText(text, false);
    }
    keepWaiting(k, eng.turnedAway().map((m) => m.text));
  });
  // Once the dock's conversation has a session it is drawn by the kit's SessionView (DockSession), over this same engine; before, by the
  // column the dock always had. A Not sent message taken back there brings its text to the composer, as above.
  // Read from the store when the text arrives (Edit on a queued message answers after a wait): never this render's `draft`.
  useEffect(() => {
    askRef.current = takeBackText;
    return () => { if (askRef.current === takeBackText) askRef.current = null; };
  });
  const [note, setNote] = useState<string | null>(null);
  const [flash, setFlash] = useState(false);
  const [typing, setTyping] = useState(false);
  const input = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => holdAskComposer(input.current));
  // Any edit in the composer (a keystroke, paste or cut, also one that leaves the same text, which React's onChange
  // never reports) makes the draft the person's. A page's prefill writes the value, firing no input event.
  useEffect(() => {
    const el = input.current;
    // The web textarea's input event, or the terminal composer's handle, which tells its listeners on every edit the person makes.
    if (!el || typeof el.addEventListener !== 'function') return;
    const own = () => claimDraft(k);
    el.addEventListener('input', own);
    return () => el.removeEventListener('input', own);
  });
  // The dock open: the stream resumes by replay; closed or switched away: no stream stays open.
  useEffect(() => { eng.resume(); return () => eng.suspend(); }, [eng]);
  // A send, a turn ending or a card opening here: the running count is read again at once.
  useEffect(() => { pokeActivity(eng.slot); }, [eng, snap.status]);
  // Back from a hidden tab, offline, or another tab's change to the conversations: the session is read again.
  useEffect(() => {
    const env = hostEnv();
    const wake = () => { if (env.visible()) eng.wake(); };
    const offs = [env.onVisibilityChange(wake), env.onLifecycle('online', wake), env.onExternalChange(wake)];
    return () => { for (const off of offs) off(); };
  }, [eng]);
  // A page's text always opens a NEW conversation: the one open before stays in Recent, untouched, and is never
  // appended to. The engine (it outlives the panel and a StrictMode replay) waits for the stored conversation and for
  // anything of it still in flight. A start (Home's quick ask) is then sent as the new conversation's first message,
  // and its page hears how it went; a prefill fills the composer (appended to any draft on a new line, caret at the
  // beginning of the page's text, a short flash, a note) and is never sent.
  const [startsTold, setStartsTold] = useState(0);
  // First of all, the words that came along with a switch of realm made here: a page's text goes after them.
  const canAsk = snap.phase === 'ready';
  useEffect(() => { if (wordsArrive(k, canAsk)) nextFrame(() => input.current?.focus()); }, [k, canAsk]);
  useEffect(() => {
    // One start at a time: the next one waits in the dock until the page of the one before has heard how it went.
    const held = dock.draft?.start ? dock.draft : undefined;
    // It waited, and then another computer was chosen: its page hears that it was not sent.
    if (held && waited.has(held) && held.computer && held.computer !== target.container.id) { dropThisDraft(held); return; }
    if (held && eng.startOut()) { if (held.computer === target.container.id) waited.add(held); return eng.afterStart(() => setStartsTold((n) => n + 1)); }
    const raw = dock.takeDraft(target.container.id) as unknown;
    if (raw === undefined || raw === null) return;
    const text = typeof raw === 'string' ? raw : typeof (raw as { text?: unknown }).text === 'string' ? (raw as { text: string }).text : '';
    const source = typeof raw === 'object' && typeof (raw as { source?: unknown }).source === 'string' ? (raw as { source: string }).source : '';
    if (typeof raw === 'object' && (raw as { start?: unknown }).start === true) {
      const fn = (raw as { onStart?: unknown }).onStart;
      const told = typeof fn === 'function' ? (o: AskStartOutcome) => (fn as (o: AskStartOutcome) => void)(o) : () => {};
      // A later start takes out a prefill the person never touched, before its mark is read.
      dropUntouchedPrefill(k);
      const tell = startTellFor(k, told);
      if (!text.trim()) { tell('notSent'); return; }
      // The AI chosen on the asking page, for this conversation only.
      const { model, level, realm } = raw as { model?: unknown; level?: unknown; realm?: unknown };
      // Its own files go with it, or nothing goes.
      const { images, files } = raw as AskDraft;
      const carry = images?.length || files?.length ? startCarry(text.trim(), { ...(images ? { images } : {}), ...(files ? { files } : {}) }) : undefined;
      if (carry === null) { tell('notSent'); return; }
      eng.queueStart(text, tell, undefined, undefined, typeof model === 'string' && model ? { spec: model, level: typeof level === 'string' ? level : '' } : undefined,
        carry, typeof realm === 'string' && realm ? realm : undefined);
      return;
    }
    if (!text) return;
    // A later prefill replaces an earlier one the person never touched; an edited one stays and this one follows it.
    dropUntouchedPrefill(k);
    const owedBefore = draftFresh(k);
    const engOwed = eng.owesFresh();
    eng.wantFresh();
    const cur = draftGet(k) ?? '';
    const next = cur.trim() ? cur.replace(/\s+$/, '') + '\n' + text : text;
    draftSet(k, next);
    markDraftFresh(k, true);
    notePrefill(k, cur, next, owedBefore, engOwed ? null : () => eng.releaseFresh());
    setNote(source ? t('ask.prefillFrom', { source }) : t('ask.prefillPlain'));
    setFlash(true);
    // Read from its beginning: the request stands first, long lines (a log) after it. Own words typed before stay above.
    // A terminal's box shows no bar for what is out of view: there the end is in sight, with the rules a page's text closes on.
    const start = termHead ? next.length : next.length - text.length;
    nextFrame(() => { const el = input.current; if (el) { el.setSelectionRange(start, start); el.focus(); if (!start) el.scrollTop = 0; } });
  }, [dock.draft, k, dock, t, eng, target.container.id, startsTold]);
  // The panel was opened on the one thing open on the page: a chat with messages that is not about it stays in Recent, and a new one takes
  // its place, by the prefill's rule. Judged once the engine has picked up its stored conversation, and on the thing's own computer, where
  // the shell lists it (one of another realm it does not: the agent here is told its id). Nothing is sent.
  const openAbout = useOpenAbout();
  const wanted = useAboutWanted();
  const { computers: listed } = useShellData();
  const comes = !!openAbout && openAbout.computer.id !== target.container.id && listed.some((c) => c.id === openAbout.computer.id);
  useEffect(() => {
    if (wanted === null || comes || snap.phase === 'checking') return;
    if (eng.hasConversation() && aboutOf(snap.conv.users)?.id !== wanted) eng.wantFresh();
    aboutTaken();
    nextFrame(() => input.current?.focus());
  }, [wanted, comes, snap.phase, snap.conv.users, eng]);
  // The flash ends on its own timer: taking the draft re-runs the effect above (dock is a new object each render), so a timer
  // there would be cleared before it fires.
  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(false), 600);
    return () => clearTimeout(id);
  }, [flash]);
  // A prefilled draft kept from an earlier engine of this slot (a realm switch and back) still goes to a new one.
  useEffect(() => { oweFreshForDraft(k, eng); }, [eng, k]);
  useEffect(() => eng.showChat(), [eng]);
  // A switched computer whose task still runs: a note row for 10 s with the way back.
  // A suggestion goes after what is typed, on a new line; the next one pressed takes the place of the one before.
  const filled = useRef<{ before: string; whole: string } | null>(null);
  const fill = (text: string) => {
    const cur = draftGet(k) ?? '';
    const before = filled.current?.whole === cur ? filled.current.before : cur;
    const next = before.trim() ? before.replace(/\s+$/, '') + '\n' + text : text;
    filled.current = { before, whole: next };
    // An idea is about what is open now. Only under the words of a message taken back with something of its own it goes with that.
    if (!before.trim() || !holdsPage(k)) releasePage(k);
    setDraft(next);
    nextFrame(() => { const el = input.current; if (el) { el.focus(); el.setSelectionRange(next.length, next.length); } });
  };
  // What the composer's switch shows (Composer.tsx `auto`), so the greeting never says another thing than the switch below it.
  const sees = usePageSees(computer);
  const allowsAll = snap.auto.cap ? eng.autoShown() : null;
  const empty = termHead ? <FirstUse computer={computer} path={path} allowsAll={allowsAll} onPick={fill} t={t} /> : <PanelEmpty computer={computer} sees={sees} allowsAll={allowsAll} prepared={note !== null} onPick={fill} />;
  const band = snap.band;
  // The engine was made for a server the computer's latest row no longer names (withheld, or moved while this engine is busy):
  // core sends none of its requests until a row names it again, and this conversation, its draft and its outcomes stay.
  const withheld = !!eng.slot.server && eng.slot.server !== target.container.server_name;
  const top = withheld
    ? <Band tone="warn" icon="warn">{t('ask.withheld')}</Band>
    : band?.k === 'unreachable'
    ? <Band tone="warn" icon="warn" actions={<Button size="sm" variant="secondary" onPress={() => eng.open()}>{t('ask.tryAgain')}</Button>}>{band.chat ? t('ask.goneOrUnreachable') : t('ask.unreachable', { computer })}</Band>
    : snap.status === 'lost'
      ? <Band tone="warn" icon="warn" actions={<Button size="sm" variant="secondary" onPress={() => eng.checkNow()}>{t('ask.checkStatus')}</Button>}>{t('ask.lost')}</Band>
      : undefined;
  const expired = band?.k === 'stopped' && (!!band.expired || serverEnded);
  const startFailed = band?.k === 'stopped' && !expired && !!band.refused && !snap.starting;
  const topAll = <>{top}<ForkBand eng={eng} /></>;
  const conv = dockConvRef(eng, computer);
  const openInAi = useOpenInAi(eng, conv, snap, onClose);
  // Under All realms the chat standing here is in one of them, which is the one named.
  const realms = useRealms().rows;
  const at = eng.slot.realm === 'all' && snap.phase === 'ready' && eng.realmUsed && eng.realmUsed !== 'all' ? eng.realmUsed : null;
  const inRealm = at === null ? realmName : realmWords(at, t);
  const color = at === null ? realmColor : realms?.find((r) => r.id === at)?.tint || undefined;
  // The realm is still to be chosen, or could not be read: the line above the message box says so (PanelRealm), and the box takes text.
  const blocked = snap.phase === 'blocked' && !(!termHead && snap.blocked && REALM_BLOCKS.has(snap.blocked.key));
  // The shell knows by this which chat is being read here (shell/news.ts).
  const reads = conv && !blocked && snap.band?.k !== 'provisioning' ? `${eng.slot.computer}|${conv.realm}/${conv.sid}` : null;
  useEffect(() => holdDockChat(reads), [reads]);
  return (
    <>
      <Header t={t} phone={phone} onClose={onClose} realmName={inRealm} realmColor={color} computer={computer} computerHref={computerHref} server={server} eng={eng} snap={snap} openInAi={openInAi} />
      {blocked && snap.blocked ? (
        <div className={s.columnWrap}><div className={s.column}><Blocked b={snap.blocked} eng={eng} computer={computer} t={t} /></div></div>
      ) : snap.band?.k === 'provisioning' ? (
        <div className={s.columnWrap}><div className={s.column}><Provisioning computer={computer} t={t} /></div></div>
      ) : (
        <ConvBody
          snap={snap} eng={eng} conv={conv} host={{ computer, realm: inRealm }} typing={typing} empty={empty} top={topAll} turnMenu={turnMenu} {...(onLimit ? { onLimit } : {})} onTakeBack={takeBackText}
          column={<Column eng={eng} snap={snap} typing={typing} empty={empty} top={topAll} onEdit={onEdit} turnMenu={turnMenu} />}
        />
      )}
      {/* Once the talk is drawn over its session, its own bar says what goes on, with Stop. */}
      {snap.phase !== 'blocked' && !conv && <StatusLine snap={snap} t={t} />}
      {snap.recentFull && <p className={s.recentNote} role="note">{t('ask.recentFull')}</p>}
      {/* The head's own list of chats is the AI page's in a browser, so the way to empty this one stands with the notice. */}
      {snap.recentFull && openInAi !== undefined && hostEnv().browserPage === true && <RecentClear eng={eng} snap={snap} computer={computer} t={t} />}
      {(band?.k === 'stopped' || band?.k === 'starting' || band?.k === 'busy') && (
        <Band
          className={s.band}
          tone={band.k === 'busy' || startFailed ? 'warn' : 'neutral'}
          icon={startFailed ? 'warn' : band.k === 'busy' ? 'info' : band.k === 'starting' ? 'clock' : 'pause'}
          actions={band.k === 'stopped' && !expired ? (
            <Button size="sm" variant="secondary" busy={snap.starting} onPress={() => eng.startComputer()} aria-label={t('ask.start', { computer })}>
              {t('ask.startShort')}
            </Button>
          ) : undefined}
        >
          {band.k === 'stopped' ? t(startFailed ? 'ask.startFailed' : expired ? 'ask.expired' : 'ask.stopped', { computer }) : t(band.k === 'starting' ? 'ask.starting' : band.waits ? 'ask.busyWaits' : 'ask.busy')}
        </Band>
      )}
      {!blocked && (
        <div className={s.dockComposer}><DraftComposer k={k} eng={eng} snap={snap} computer={computer} ended={expired} note={note} onDismissNote={() => setNote(null)} flash={flash} inputRef={input} onTyping={setTyping} {...(termHead ? {} : { sees })} think={termHead ? <PanelThink eng={eng} snap={snap} /> : <PanelBrain eng={eng} snap={snap} />} /></div>
      )}
    </>
  );
}

/** The reference of the conversation the dock's engine holds, or null before it has a session (or a named computer to name it by).
 *  `name`: the computer's display name as its row says now, the name every other reference of the computer is built from (Open in AI,
 *  the registry's hand-off, the AI page's lists); never the server it runs on. */
export function dockConvRef(eng: AskEngine, name: string): ConvRef | null {
  const sid = eng.session(), realm = eng.record?.r;
  return sid && realm && name ? { computer: computerHandle({ id: eng.slot.computer, name }), realm, sid } : null;
}

/** Open in AI: the same conversation on the AI page, by its reference, and the dock closes. The registry makes the move
 *  (openRef): at a quiet point the conversation goes to the page's engine; while a send, a decision or an unknown outcome is
 *  still this engine's to finish, the page is lent this engine (nothing is sent again, a pending row stays pending), and the
 *  dock stays open until that is settled, since this engine streams only while the dock shows it. The dock closes only once
 *  the page shows that conversation by this press: a navigation held by a leave confirmation closes nothing, a cancelled one
 *  leaves the dock as it was, and reaching the conversation later some other way is not this press. Returns the action; null when there is no conversation to open yet; undefined when this load serves no
 *  AI page. `conv`: the dock's reference (dockConvRef), opened as it is: it names the computer by its name as its row says now
 *  (the engine keeps the name it was made with across a rename; the AI page finds the computer by its current one). `snap`: the
 *  engine's snapshot, so the wait is judged again at each change. */
export function useOpenInAi(eng: AskEngine, conv: ConvRef | null, snap: Snapshot, onClose: () => void): (() => void) | null | undefined {
  const openChat = useOpenChat();
  const aiServed = usePageLink('ai')?.kind === 'hub';
  const path = usePathname();
  // The session on its way to the page: `from` the path it was asked on, `passed.yes` once the press's own navigation got past
  // every leave confirmation (useOpenChat's onPassed), `arrived` once the page shows it.
  const [moving, setMoving] = useState<{ sid: string; from: string; passed: { yes: boolean }; arrived: boolean } | null>(null);
  useEffect(() => {
    if (moving === null) return;
    const atChat = path === `/ai/c/${moving.sid}` || path === `/ai/c/${encodeURIComponent(moving.sid)}`;
    if (!moving.arrived) {
      // At the chat by this press: arrived. At it some other way (this press was cancelled): this press is over, nothing closes.
      if (atChat) setMoving(moving.passed.yes ? { ...moving, arrived: true } : null);
      // Still where it was asked (a leave confirmation is open, or it was cancelled): nothing closes. Gone elsewhere: done.
      else if (path !== moving.from) setMoving(null);
      return;
    }
    // Left the chat's page before it settled: the dock stays, as the person now wants it.
    if (!atChat) { setMoving(null); return; }
    if (eng.session() !== moving.sid || eng.quiet(true)) { setMoving(null); onClose(); }
  }, [moving, snap, path, eng, onClose]);
  if (!aiServed) return undefined;
  const chat = conv;
  if (!chat) return null;
  return () => {
    const passed = { yes: false };
    if (!openChat({ ...chat, id: eng.slot.computer }, () => { passed.yes = true; })) return;
    setMoving({ sid: chat.sid, from: path, passed, arrived: false });
  };
}

/** The dock's transcript: the kit's SessionView over the dock's own engine once its conversation has a session, the dock's column before.
 *  Both draw inside the dock's picture reader (DockPictures), so a message's stored pictures and a step's pictures read in either. */
export function ConvBody({ column, snap, ...rest }: Omit<DockSessionProps, 'fallback'> & { column: ReactNode; snap?: Snapshot }) {
  if (snap?.phase === 'checking' && !snap.conv.turns.length && !snap.conv.saved && !snap.conv.loose.length && !snap.band)
    return <div className={s.columnWrap}><div className={s.column}><Skeleton variant="text" rows={4} /></div></div>;
  return <DockPictures eng={rest.eng}><DockSession {...rest} fallback={column} /></DockPictures>;
}

// ---- header ----
export interface HeaderProps {
  t: T; phone: boolean; onClose: () => void; realmName: string; realmColor?: RealmColor; computer: string; computerHref: string; server?: string;
  eng: AskEngine | null; snap: Snapshot | null;
  /** Open in AI: shows this conversation on the AI page and closes the dock. null: nothing to open yet (no conversation, or
   *  its first message is still on its way), so the button says why. Absent: this load serves no AI page, so no button. */
  openInAi?: (() => void) | null;
}
/** Show the conversation target and actions for the available width. */
export function Header({ t, phone, onClose, realmName, realmColor, computer, computerHref, server, eng, snap, openInAi }: HeaderProps) {
  const [confirm, setConfirm] = useState(false);
  const [recentOpen, setRecentOpen] = useState(false);
  // The target popover's links lead to a page: following one closes the popover (it would stay over the page it
  // opened), and a dock drawn as a full-screen sheet (a phone; a narrow terminal) closes too once the page changed, or the
  // new page would stay hidden under it. A side pane stays open beside the page.
  const [targetOpen, setTargetOpen] = useState(false);
  // The model list, once it was asked for (null: not yet).
  const [modelOpen, setModelOpen] = useState<{ at: ConnectAt | null; open: boolean } | null>(null);
  const showModel = (open: boolean) => setModelOpen((was) => (was ? { ...was, open } : null));
  const termSheet = useTermSheet();
  const away = { variant: 'nav' as const, onFollow: () => setTargetOpen(false), ...(phone || termSheet ? { onArrived: onClose } : {}) };
  const toPage = useToPage();
  const running = !!snap && C.running(C.current(snap.conv));
  // A first message that may have gone through (its Check lives only in this conversation) is asked about like a running task: the person's own
  // New conversation may still take it away, never silently.
  const unsure = !!eng && !!snap && typeof eng.holdsUnknownCreate === 'function' && eng.holdsUnknownCreate();
  // A first message that was not sent: no session keeps it, so its text stands only in this row (a later one's session stays in Recent).
  const unsent = !!snap && !snap.conv.sid && Object.values(snap.conv.users).some((u) => u.state === 'notSent' && !!u.text);
  // A chat that is gone or not reachable keeps nothing for later either: what was not sent there, or may not have arrived, is asked about too.
  const lost = (snap?.band?.k === 'unreachable' && !!snap.band.chat) || snap?.blocked?.key === 'ask.goneOrUnreachable';
  const left = (state: 'notSent' | 'unknown') => lost && Object.values(snap?.conv.users ?? {}).some((u) => u.state === state && !!u.text);
  const newWords = newAsk(running, unsure || left('unknown'), unsent || left('notSent'));
  // A first message still on its way: New waits for it, saying why (a reset would drop it).
  const inFlight = !!snap && !!eng && eng.newWaits();
  // The words of a first message that may not have arrived, or was not sent, stand only here: a pick in Recent would drop them (New asks first).
  const lastWords = unsent || (unsure && Object.values(snap.conv.users).some((u) => u.state === 'unknown' && !!u.text));
  const onNew = () => { if (!eng) return; if (newWords) setConfirm(true); else eng.newConversation(); };
  // New chat asked from the panel's list: the same press as the head's own. Before the question below, which returns early.
  const view = usePanelView();
  const fresh = view.k === 'new' ? view.fresh : undefined;
  const press = useRef(onNew);
  press.current = onNew;
  useEffect(() => {
    if (fresh === undefined) return;
    setPanelView({ k: 'new' });
    press.current();
  }, [fresh]);
  const act = useAskActivity();
  const phases = useAskPhases();
  const actLabel = activityLabel(act, t);
  // The person opened Recent: its running count is read now, even while the computer's background reads are held.
  const openRecent = (v: boolean) => { setRecentOpen(v); if (v && eng) { eng.loadRecent(); pokeActivity(eng.slot, true); } };
  // The engine knows the popover is open (a kept dock retry then refreshes the list on screen); an unmount or a replaced engine clears it.
  useEffect(() => {
    if (!eng) return;
    eng.setRecentShown(recentOpen);
    return () => eng.setRecentShown(false);
  }, [eng, recentOpen]);
  // The terminal draws the header with its own parts (dockHead.term.tsx); the web's markup stays here (H is null there).
  const H = termHead;
  const bar = (label: string, start: ReactNode, end?: ReactNode) => (
    <Toolbar className={s.dockBar} label={label} start={start} end={end} />
  );
  if (confirm && eng) {
    const yes = <Button size="sm" variant="secondary" icon="plus" onPress={() => { setConfirm(false); eng.newConversation(); }}>{t('ask.newYes')}</Button>;
    const no = <Button size="sm" variant="ghost" onPress={() => setConfirm(false)}>{t('ask.cancel')}</Button>;
    return H ? (
      <H.HeadRow confirm><H.HeadText>{t(newWords ?? 'ask.newConfirm')}</H.HeadText>{yes}{no}</H.HeadRow>
    ) : bar(t('ask.new'), <span className={s.confirmText}>{t(newWords ?? 'ask.newConfirm')}</span>, <>{yes}{no}</>);
  }
  const state = snap?.band?.k === 'stopped' ? 'stopped' : snap?.band?.k === 'starting' || snap?.band?.k === 'provisioning' ? 'starting' : snap?.blocked?.key === 'ask.computerFailed' ? 'attention' : 'running';
  const chip = (
    <Popover
      label={t('ask.targetPop')}
      title={t('ask.targetPop')}
      width="md"
      isOpen={targetOpen}
      onOpenChange={setTargetOpen}
      trigger={
        <Button literal shrink variant="ghost" size="sm" iconEnd="chevron-down">
          <ContextLine realm={{ name: realmName, color: realmColor }} computer={computer ? { name: computer, tone: STATE_TONE[state], state: t(`ask.state.${state as 'running'}`) } : undefined} />
        </Button>
      }
    >
      <dl className={s.targetFacts}>
        <dt>{t('ask.tRealm')}</dt><dd>{realmName}<span className={s.muted}>{t('ask.tRealmNote')}</span></dd>
        {computer && <><dt>{t('ask.tComputer')}</dt><dd>{computer} · {t(`ask.state.${state as 'running'}`)}{server && <span className={s.muted}>{server}</span>}{computerHref && toPage('computers', computerHref, t('ask.openComputer'), away)}</dd></>}
        <dt>{t('ask.tAgent')}</dt><dd>{t('ask.tAgentValue')}{toPage('ai', aiLinks.agents, t('ask.openAgents'), away)}</dd>
        <dt>{t('ask.tModel')}</dt>
        <dd>{eng
          ? <><PanelModel eng={eng} snap={snap} onConnect={(at) => { setTargetOpen(false); setModelOpen({ at, open: true }); }} />{snap?.conv.sid && <span className={s.muted}>{t('ask.modelNote')}</span>}</>
          : <>{t('ask.tModelValue')}{toPage('ai', aiLinks.list, t('ask.openModels'), away)}</>}</dd>
        <dt>{t('ask.tOwn')}</dt><dd>{t('ask.tOwnValue')}{toPage('guide', guideLinks.section('connect'), t('ask.welcomeLink'), away)}</dd>
      </dl>
    </Popover>
  );
  const recentButton = <IconButton icon="clock" label={actLabel ? t('ask.recentWith', { label: actLabel }) : t('ask.recent')} />;
  const recent = eng && (
    <Popover label={t('ask.recent')} title={t('ask.recent')} width="md" flush isOpen={recentOpen} onOpenChange={openRecent} placement="bottom end"
      trigger={
        H ? (
          <H.CountWrap count={actLabel ? act?.running : null}>{recentButton}</H.CountWrap>
        ) : (
          <span className={s.countWrap}>
            {recentButton}
            {/* The button's name already carries the count (recentWith): the badge is hidden from assistive tech. */}
            {actLabel ? <span className={s.countPin}><CountBadge count={act?.running ?? 0} tone="accent" hidden /></span> : null}
          </span>
        )
      }>
      {snap?.recentUnread && <RecentUnread realms={snap.recentUnread} onRetry={() => eng.loadRecent()} t={t} />}
      <Recent rows={snap?.recent ?? null} act={act} ph={phases} t={t} unsent={unsent && !inFlight && !unsure} onPick={inFlight || lastWords ? null : (k1) => { openRecent(false); markDraftFresh(slotKey(eng.slot), false); eng.openConversation(k1); }} />
      <RecentClear eng={eng} snap={snap} computer={computer} t={t} />
    </Popover>
  );
  const back = phone && <IconButton icon="chevron-left" label={t('ask.back')} onPress={onClose} />;
  const newChat = eng && <IconButton icon="pen" label={t('ask.new')} isDisabled={inFlight} description={inFlight ? t('ask.newWait') : undefined} onPress={onNew} />;
  const openAi = eng && openInAi !== undefined && <IconButton icon="maximize" label={t('ask.openInAi')} isDisabled={openInAi === null} description={openInAi === null ? t(inFlight ? 'ask.newWait' : 'ask.openInAiNone') : t('ask.openInAiTip')} onPress={() => openInAi?.()} />;
  const closeDock = !phone && <IconButton icon="x" label={t('ask.close')} onPress={onClose} />;
  const head = H ? (
    <H.HeadRow>{back}{chip}<H.HeadEnd>{recent}{openAi}{newChat}{closeDock}</H.HeadEnd></H.HeadRow>
  ) : bar(
    t('ask.label'),
    <Row gap={1} justify="between" className={s.dockControls}>
      <Row gap={1}>{back}{chip}</Row>
      <Row gap={0} className={s.dockActions}>{recent}{openAi}{newChat}{closeDock}</Row>
    </Row>,
  );
  if (!H) {
    const cur = snap?.recent?.find((r) => r.current);
    const first = snap ? Object.values(snap.conv.users)[0]?.text ?? '' : '';
    return (
      <>
        <PanelHead
          title={cur?.title || chatTitle('', first)}
          computer={computer && eng ? { id: eng.slot.computer, name: computer } : null}
          realm={realmName}
          state={state}
          status={snap?.status === 'waiting' ? 'needs' : running ? 'running' : 'idle'}
          {...(openInAi !== undefined ? { onChats: () => setPanelView({ k: 'list' }) } : { recent })}
          // A first message is no turn yet: while it is on its way New chat waits and says why, and once it was refused or got no answer
          // it is the way out. A chat that is gone or not reachable shows nothing of itself, and New chat is the way out of that one, too.
          {...(eng && snap && (snap.conv.turns.length || snap.conv.loose.length || inFlight || lost) ? { onNew, newWait: inFlight ? t('ask.newWait') : undefined } : {})}
          {...(eng && openInAi !== undefined ? { onFull: openInAi } : {})}
          {...(eng && snap && openInAi && !inFlight && !snap.att.items.length ? { onMenu: () => { const chat = dockConvRef(eng, computer); if (chat) { const k = slotKey(eng.slot); setPanelView({ k: 'chat', chat: { ...chat, id: eng.slot.computer }, from: { words: mentionsKept.leaving(k, draftGet(k) ?? ''), menu: true } }); draftSet(k, ''); } } } : {})}
          fullWhy={t(inFlight ? 'ask.newWait' : 'ask.openInAiNone')}
          onClose={onClose}
          card={(
            <dl className={s.targetFacts}>
              <dt>{t('ask.tModel')}</dt>
              <dd>{eng
                ? <><PanelModel eng={eng} snap={snap} onConnect={(at) => setModelOpen({ at, open: true })} />{snap?.conv.sid && <span className={s.muted}>{t('ask.modelNote')}</span>}</>
                : <>{t('ask.tModelValue')}{toPage('ai', aiLinks.list, t('ask.openModels'), away)}</>}</dd>
              <dt>{t('ask.tRealm')}</dt><dd>{realmName}</dd>
              <dt>{t('ask.tAgent')}</dt><dd>{t('ask.tAgentValue')}{toPage('ai', aiLinks.agents, t('ask.openAgents'), away)}</dd>
              {computer && <><dt>{t('ask.tComputer')}</dt><dd>{server && <span className={s.muted}>{server}</span>}{computerHref && toPage('computers', computerHref, t('ask.openComputer'), away)}</dd></>}
              <dt>{t('ask.tOwn')}</dt><dd>{toPage('guide', guideLinks.section('connect'), t('ask.welcomeLink'), away)}</dd>
            </dl>
          )}
        />
        {eng && modelOpen !== null && <PanelModelDrawer eng={eng} snap={snap} at={modelOpen.at} open={modelOpen.open} onOpenChange={showModel} />}
      </>
    );
  }
  // The list stays when the popover that named the model closes.
  return <>{head}{eng && modelOpen !== null && <PanelModelDrawer eng={eng} snap={snap} at={modelOpen.at} open={modelOpen.open} onOpenChange={showModel} />}</>;
}

const ROW_TONE: Record<string, Tone> = { Running: 'ok', Waiting: 'accent', Failed: 'danger', Unknown: 'warn' };

/** A realm by its name, Global by its word. */
function realmWords(id: string, t: T): string {
  const n = realmLabel(id);
  return 'text' in n ? n.text : t('ask.realmGlobal');
}

/** The realms whose chats could not be read, each with the read again: their rows stand below without a title. */
export function RecentUnread({ realms, onRetry, t }: { realms: readonly string[]; onRetry: () => void; t: T }) {
  return <>{realms.map((id) => (
    <Band key={id} tone="warn" icon="warn" actions={<Button size="sm" variant="secondary" onPress={onRetry}>{t('ask.tryAgain')}</Button>}>
      {t('ask.recentRealmUnread', { realm: realmWords(id, t) })}
    </Band>
  ))}</>;
}

/** Show recent conversations with their latest activity. `onPick` null: none can be opened now (a first message is on its way, nobody knows whether it arrived, or, with `unsent`, it was not sent). */
export function Recent({ rows, act, ph, onPick, unsent, t }: { rows: Snapshot['recent']; act: Activity | null; ph: Readonly<Record<string, string>> | null; onPick: ((k1: string) => void) | null; unsent?: boolean; t: T }) {
  if (!rows) return <Skeleton variant="rows" rows={3} />;
  const note = (!rows.length || !onPick) && <p className={s.recentEmpty}>{t(!rows.length ? 'ask.recentEmpty' : unsent ? 'ask.recentUnsent' : 'ask.newWait')}</p>;
  if (!rows.length) return note;
  const now = Date.now();
  // The agent's own word on each conversation (activity.ts recentState), waiting and running ones first.
  const shown = orderRecent(rows, act);
  const items: ItemProps[] = shown.map((r) => {
    const st = recentState(shownPhase(r.ph, ph?.[r.k1]), act?.by[r.k1]);
    const time = r.at ? formatRelative(r.at, now) : '';
    const meta = [time, r.current ? t('ask.recentHere') : ''].filter(Boolean) as string[];
    return {
      id: r.k1,
      title: r.title || t('ask.recentUntitled'),
      ...(onPick ? { onOpen: () => onPick(r.k1) } : {}),
      status: { tone: ROW_TONE[st] ?? 'neutral', label: t(`ask.row${st}`) },
      ...(meta.length ? { meta: meta as [string] | [string, string] } : {}),
      // Only where the list holds chats of several realms (engine loadRecent).
      ...(r.realm ? { tag: { label: realmWords(r.realm, t) } } : {}),
    };
  });
  return <>{note}<ItemList label={t('ask.recent')} items={items} /></>;
}

/** What Clear list says after it ran: a strings key (and its count). Rows stay as the list shows them unless the outcome republished. */
function clearWords(o: ClearOutcome): { key: string; count?: number; again?: boolean } {
  switch (o.t) {
    case 'done': return { key: 'ask.clearDone', count: o.removed };
    case 'some': return { key: 'ask.clearSome' };
    case 'none': return { key: 'ask.clearNothing' };
    case 'same': return { key: 'ask.clearSame' };
    case 'unreadable': return { key: 'ask.clearUnreadable' };
    case 'full': return { key: 'ask.clearFull' };
    case 'account': return { key: 'ask.clearAccount' };
    case 'refused': return { key: 'ask.clearNoLocks' };
    case 'stale': return { key: 'ask.clearStale' };
    case 'unconfirmed': return { key: 'ask.clearUnconfirmed', again: true };
  }
}
// A 'none' result holds for the rows it was read for: once Recent shows other rows, the cheap checks decide again.
// The rows are compared by what Clear's checks read (which conversations, their phase, which is open), never by the array: the engine
// publishes a new array for the same rows (the titles' lookup, a reload that kept them, a record moved to the front), and that
// must not end the result: the key is the sorted rows, so their order does not count.
// The checks also read state no row shows (a session going idle on its computer, another engine letting go of one), so a held entry,
// a 'none' result or the cheap checks' zero, never outlives CLEAR_RECHECK_MS: then the result ends and the cheap checks are read again
// (no server read), and Clear is offered again if they pass.
export const CLEAR_RECHECK_MS = 15_000;
type ClearView = { k: 'idle'; said?: ClearOutcome } | { k: 'checking' } | { k: 'none'; rows: string } | { k: 'confirm'; plan: ClearPlan } | { k: 'working' } | { k: 'unsure'; plan: ClearPlan };

/** Clear list, in the Recent popover's footer: it hides references and never deletes. The plan (a fresh read of each finished
 *  conversation's own state) is dropped when the popover closes (this unmounts) or the engine's account, slot or generation moves. */
export function RecentClear({ eng, snap, computer, t }: { eng: AskEngine; snap: Snapshot | null; computer: string; t: T }) {
  const [view, setView] = useState<ClearView>({ k: 'idle' });
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const support = eng.clearSupport();
  // The cheap checks (no server read) decide whether Clear is offered at all; they are read again whenever the rows change.
  const recent = snap?.recent;
  const rowsKey = useMemo(() => JSON.stringify(recent?.map((r) => JSON.stringify([r.k1, r.ph, r.current])).sort() ?? null), [recent]);
  const [near, setNear] = useState(-1);
  const [tick, setTick] = useState(0);
  useEffect(() => { setNear(support === 'ok' ? eng.clearCandidatesNow() : -1); }, [eng, support, recent, view.k, tick]);
  useEffect(() => { if (view.k === 'confirm' && !eng.planLive(view.plan)) setView({ k: 'idle' }); }, [eng, snap, view]);
  useEffect(() => { if (view.k === 'none' && view.rows !== rowsKey) setView({ k: 'idle' }); }, [rowsKey, view]);
  const noneNow = view.k === 'none' && view.rows === rowsKey;
  const held = support === 'ok' && (noneNow || (near === 0 && view.k === 'idle'));
  useEffect(() => {
    if (!held) return;
    const id = setTimeout(() => {
      setView((v) => (v.k === 'none' ? { k: 'idle' } : v));
      setTick((n) => n + 1);
    }, CLEAR_RECHECK_MS);
    return () => clearTimeout(id);
  }, [held, view, tick]);
  if (support === 'no') return null;
  const group = t('ask.recentActions');
  const plan = async () => {
    const rows = rowsKey;
    setView({ k: 'checking' });
    const p = await eng.planClear();
    if (!mounted.current) return;
    if (!p) return setView({ k: 'idle', said: { t: 'stale' } });
    setView(p.keys.length ? { k: 'confirm', plan: p } : { k: 'none', rows });
  };
  const run = async (p: ClearPlan) => {
    setView({ k: 'working' });
    // The popover closing drops the plan: `mounted` is read again inside the write, under the dock lock.
    const o = await eng.clearRecent(p, () => mounted.current);
    if (!mounted.current) return;
    setView(o.t === 'unconfirmed' ? { k: 'unsure', plan: { ...p, keys: o.keys } } : { k: 'idle', said: o });
  };
  const again = (p: ClearPlan) => { const o = eng.verifyClear(p); setView(o.t === 'unconfirmed' ? { k: 'unsure', plan: { ...p, keys: o.keys } } : { k: 'idle', said: o }); };
  const words = view.k === 'idle' && view.said ? clearWords(view.said) : view.k === 'unsure' ? clearWords({ t: 'unconfirmed', keys: [] }) : null;
  let footer: ReactNode;
  if (support === 'noLocks') footer = <div className={cx(menuFooterClass)} role="group" aria-label={group}><ReasonButton reason={t('ask.clearNoLocks')} size="sm">{t('ask.clearList')}</ReasonButton></div>;
  else if (view.k === 'checking') footer = <p className={s.clearNote} role="status">{t('ask.clearChecking')}</p>;
  else if (view.k === 'working') footer = <p className={s.clearNote} role="status">{t('ask.clearWorking')}</p>;
  else if (view.k === 'confirm') {
    const p = view.plan;
    footer = (
      <>
        <p className={s.clearNote} role="status">{t('ask.clearConfirm', { count: p.keys.length, computer })}</p>
        <MenuFooter label={group} actions={[{ id: 'clear-yes', label: t('ask.clearYes'), onPress: () => { void run(p); } }, { id: 'clear-no', label: t('ask.cancel'), onPress: () => setView({ k: 'idle' }) }]} />
      </>
    );
  } else if (view.k === 'unsure') footer = null;
  else if (noneNow || near === 0) footer = <div className={cx(menuFooterClass)} role="group" aria-label={group}><ReasonButton reason={t('ask.clearNone')} size="sm">{t('ask.clearList')}</ReasonButton></div>;
  else footer = <MenuFooter label={group} actions={[{ id: 'clear-list', label: t('ask.clearList'), onPress: () => { void plan(); } }]} />;
  return (
    <>
      {words && <p className={s.clearNote} role="status">{t(words.key as 'ask.clearSame', { count: words.count ?? 0 })}</p>}
      {view.k === 'unsure' && <p className={s.clearAgain}><TextButton onPress={() => again(view.plan)}>{t('ask.clearCheckAgain')}</TextButton></p>}
      {footer}
    </>
  );
}

// ---- states ----
/** A blocked view (exported for the New-while-sending test). */
export function Blocked({ b, eng, computer, t }: { b: NonNullable<Snapshot['blocked']>; eng: AskEngine; computer: string; t: T }) {
  const title = t(b.key as 'ask.unsupported', { computer });
  // A hidden page gives no control at all, so the state draws no empty action row.
  const computersOn = usePageTarget('computers', computersLinks.list) !== null;
  const guideOn = usePageTarget('guide', guideLinks.section('ask')) !== null;
  const guide = guideOn ? <ToPageButton page="guide" path={guideLinks.section('ask')} label={t('ask.guideLink')} /> : undefined;
  const topicsOn = usePageTarget('guide', guideLinks.section('topics')) !== null;
  const other = b.other ? otherAccount(b.other, eng, computer, t) : null;
  const way = useRealmWay(eng, b.key);
  // ErrorState's own body speaks of a network failure: each blocked view passes the body that fits its title.
  if (!other && b.key === 'ask.computerFailed') return <ErrorState size="sm" title={title} body={t('ask.blockedBody.failed')} secondary={computersOn ? <ToPageButton page="computers" path={computersLinks.list} label={t('ask.openComputers')} /> : undefined} />;
  if (!other && b.key === 'ask.gone') return <EmptyState icon="info" size="sm" title={title} action={<NewConversation eng={eng} t={t} />} />;
  if (!other && b.act === 'retry') return <ErrorState size="sm" title={title} body={t(b.key === 'ask.accessRefused' ? 'ask.blockedBody.refused' : 'ask.blockedBody.retry')} onRetry={() => eng.open()} secondary={guide} />;
  // Another account's sign-in: its own words and action, and the Guide's entry about it.
  const act = other ? other.act : null;
  const action = act ? <Button busy={act.busy} onPress={act.press}>{act.kind === 'check' ? t('ask.other.check') : act.kind === 'replacing' ? t('ask.other.replacing') : act.kind === 'again' ? t('ask.other.again') : t('ask.other.replace')}</Button>
    : way ? <Button busy={way.busy} onPress={way.press}>{t(way.all ? 'ask.realmAll' : 'ask.realmSwitch')}</Button> : undefined;
  // Chats of the other account are still open: the way on is a restart, which the Computers page offers.
  const topics = other && b.other?.view === 'workRunning' && computersOn ? <ToPageButton page="computers" path={computersLinks.list} label={t('ask.openComputers')} />
    : topicsOn ? <ToPageButton page="guide" path={guideLinks.section('topics')} label={t('ask.guideLink')} /> : undefined;
  return <EmptyState icon={other ? other.icon : b.tone === 'bad' ? 'error' : 'info'} size="sm" title={other ? other.title : title} body={other ? other.body : undefined} action={action} secondary={other ? topics : guide} />;
}

/** The agent is signed in to another account: what is stored, whose computer this is, and the one action (logic OtherView).
 *  Never the other account's name or address. Returns what the blocked view's one EmptyState draws. */
function otherAccount(o: NonNullable<NonNullable<Snapshot['blocked']>['other']>, eng: AskEngine, computer: string, t: T) {
  const title = t(`ask.other.${o.view}.title` as 'ask.other.old.title', { computer });
  const words = t(`ask.other.${o.view}.body` as 'ask.other.old.body', { computer });
  const whose = o.mine && (o.view === 'dead' || o.view === 'maybe' || o.view === 'notChecked' || o.view === 'live') ? `${t('ask.other.yours', { computer })} ` : '';
  const why = o.view === 'failed' && o.why ? `${t(o.why as 'ask.other.why.key')} ` : '';
  const body = `${whose}${why}${words}`;
  const icon: 'info' | 'error' = o.view === 'dead' || o.view === 'maybe' || o.view === 'unsure' ? 'info' : 'error';
  // An unknown outcome: only a status read is offered, never a second sign-in.
  // Whose computer this is was not read: the same read again, and nothing is sent without it.
  if (o.view === 'unsure' || o.view === 'ownerUnread') return { icon, title, body, act: { kind: 'check' as const, busy: false, press: () => eng.open() } };
  const offered = L.offersReplace(o.view) || (o.view === 'failed' && o.again === true);
  const kind = o.busy ? 'replacing' as const : o.view === 'failed' || o.view === 'notChecked' || o.view === 'workRunning' ? 'again' as const : 'replace' as const;
  return { icon, title, body, act: offered ? { kind, busy: o.busy, press: () => eng.replaceLogin() } : null };
}

function Provisioning({ computer, t }: { computer: string; t: T }) {
  return (
    <div className={s.prov}>
      <p>{t('ask.provisioning', { computer })}</p>
      <Meter indeterminate size="fill" label={t('ask.provisioning', { computer })} />
    </div>
  );
}

/** The status line under the column (exported for the clock test). */
/** The dock's composer over slot `k`'s draft in the draft store: a keystroke redraws this alone. */
function DraftComposer({ k, ...p }: Omit<ComposerProps, 'draft' | 'setDraft'> & { k: string }) {
  const read = () => draftGet(k) ?? '';
  const draft = useSyncExternalStore(subscribeDrafts, read, read);
  const mentions = useMentionHost(mentionFor(p.eng, p.snap, p.computer));
  return <Composer {...p} draft={draft} setDraft={(v) => draftSet(k, v)} mentions={mentions} />;
}

export function StatusLine({ snap, t }: { snap: Snapshot; t: T }) {
  const tb = C.current(snap.conv);
  const live = snap.status === 'working';
  const now = useNow(live);
  // A send whose outcome is unknown has no turn to report on yet (its own line says so).
  const unsure = !!tb && !tb.s.turnId && tb.users.some((id) => snap.conv.users[id]?.state === 'unknown');
  if (!snap.status || snap.status === 'lost' || unsure) return <div className={s.status} aria-live="polite" />;
  const since = tb?.startedAt ?? null;
  const time = since ? duration(now - since) : '';
  const step = tb ? [...tb.s.steps].reverse().find((x) => x.ok === null) : undefined;
  // The step's words as its trail row shows them: keys hidden, then cleaned and cut.
  const doing = step ? clean(scrubSecrets(step.summary || step.name), 200).text : '';
  const text = snap.status === 'working'
    ? (doing ? t('ask.status.workingStep', { step: doing, time }) : t('ask.status.working', { time }))
    : t(`ask.status.${snap.status}`);
  return (
    <div className={s.status} aria-live="polite">
      {snap.status === 'waiting'
        ? <StatusPill tone="accent" dot>{text}</StatusPill>
        : <><Spinner /><span className={s.statusText}>{text}</span></>}
    </div>
  );
}

const quickIcons: Partial<Record<SKey, IconName>> = { running: 'computer', space: 'database', update: 'reload', site: 'globe' };

/** Offer starter prompts for the selected computer. `allowsAll`: whether Allow everything is on for this chat; null while that
 *  is not known (or this agent has no such switch), and then the greeting says nothing about asking. */
export function FirstUse({ computer, path, allowsAll, onPick, t }: { computer: string; path: string; allowsAll: boolean | null; onPick: (text: string) => void; t: T }) {
  const sg = suggestionsFor(path);
  const hidden = useWelcomeHidden();
  return (
    <div className={s.first}>
      <span className={s.emblem}><Icon name="hoody-ai" size="lg" /></span>
      <h2 className={s.firstTitle}>{t('ask.firstTitle', { computer })}</h2>
      <p className={s.firstBody}>{allowsAll === null ? t('ask.firstBodyPlain') : allowsAll ? t('ask.firstBodyAllowed') : t('ask.firstBody')}</p>
      <CutFrame className={s.promptFrame} innerClassName={s.prompts}>
        <ItemList label={t('ask.suggestions')} items={sg.list.map((k) => ({
          id: k,
          title: t(`ask.s.${k}.l`),
          leading: quickIcons[k] ?? sg.icon,
          onOpen: () => onPick(t(`ask.s.${k}.p`)),
        }))} />
      </CutFrame>
      {/* The welcome note: once dismissed it stays hidden on this browser; the same link stays in the target popover. */}
      {!hidden && (
        <aside className={s.tip} aria-label={t('ask.welcomeLabel')}>
          <Band live="off" actions={
            <>
              <ToPageButton quiet page="guide" path={guideLinks.section('connect')} label={t('ask.welcomeLink')} />
              <TextButton onPress={hideWelcome}>{t('ask.welcomeHide')}</TextButton>
            </>
          }>
            {t('ask.welcome')}
          </Band>
        </aside>
      )}
    </div>
  );
}

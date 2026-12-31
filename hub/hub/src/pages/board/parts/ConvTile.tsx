// A conversation tile's body: the conversation drawn natively on the Board, never the Hub in a frame
// of itself. The tile acts. Its source is the ACTIVE source of the seam (kit
// useActiveConversation, the AI tab's own), so gates are decided in the tile's cards and the dense composer sends and stops
// through the kit's composer machine (useConvComposer), the same per-chat record as the AI tab's composer: a send whose outcome
// is unknown holds Send here and there alike, and Stop is held per captured turn in both.
//
// Contract, in plain words:
//   - The source is the tile's own reference on the computer the tile's row names (tileInfo: by handle), never the top
//     bar's computer. No source (the computer is not named, no provider, no account): a card that says so, with Open in AI.
//     While the source is still opening (first mount, shown again after hidden), a loader, never that card.
//   - One hold per shown body; it is released when the tile goes, while the tile is hidden (another tile maximised), and
//     when the Board is kept hidden (a kept page's effects stop), so a hidden tile or Board reads nothing. While the hold is
//     on, the attachment lease is pinned by the source itself (ask/active), so a running or waiting chat keeps it.
//   - The body owns its keys: its root carries data-hub-keys="frame" (shell keygate), so an arrow or a letter typed anywhere
//     in it never reaches the Board's or the shell's keys. It is the tile's FrameHandle: element() is the root (the Board's
//     focus lock enters the tile when focus is anywhere inside it), focus() puts focus on the transcript unless focus is
//     already inside the body.
//   - Escape in the composer is the composer's: it collapses a selection, stays while there is text, and on an empty composer
//     moves focus to the transcript. Only an Escape the composer did not take (focus elsewhere in the tile) leaves the tile
//     (Tile.tsx's group, which honours defaultPrevented).
//   - Y and N decide only inside a gate card (GateCard's own keys); text typed in the composer never decides.
//   - A gate that arrives never takes focus unless this tile is the entered one (`inside`) and focus is not in a field of it
//     that takes text (its composer, even empty: the AI tab's takesText rule) and the person is not typing: a passive tile
//     shows its pill.
//   - The status row: Needs you (a gate waits), Running (a turn runs).
//   - Liveness: the shown tile asks for the stream at rank `focused` while it is the entered one, else `visible`, so
//     a full stream budget cuts a tile in view before the dock and the focused tile; a cut tile reads the state every 5 s. The
//     engine follows the strongest of its holders, so a passive tile never downgrades the AI tab's open chat.
//   - The tile takes text only: no files (the AI tab adds them; a file dropped on it is refused, never opened by the browser), no model chip and no Options (those stay in AI).
//   - A turn that stopped on the plan the chat runs on (its sign-in, its switch, a program too old) has "Open in AI" under it: the
//     sign-in or the update stands there, in the same chat. "Send again" stays beside it, for once that is done.
//   - A typed /clear asks first, in the AI page's words, and is sent only between turns; no other "/" command is the tile's own.
import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactNode } from 'react';
import { useCore } from '@core';
import {
  CHAT_GROUND, CONV_MAX, ChatLinkHost, ConfirmDialog, composerCount, composerPlain, usePageLink, type LinkTarget, LinkButton, Row, SessionView, type SignInTurn, Spinner, StatusPill, TextButton, attemptTarget, attemptsOf, mainWaits, skippedQuestion, takeBackToDraft, useActiveConversationHold, useConvComposer, useEditing, useGo, useHeldQuestion,
  useRefuseStrayFiles, useSizeClass, useStrings, useWhy, type ActiveSource, type ComposerNote, type ConvRef, type ShownComputer, type Translate,
} from '@kit';
import { MessageBox } from '@kit/chat';
import { mentionsKept } from '@kit/mention/mention.kept';
import { beside } from '@kit/chat/before/before.pure';
import { sentIn, useSentHere } from '@kit/chat/before/useSentHere';
import { chatLink } from '../../ai/links';
import { ownWords, useMentionHost, useMentionSource, withMentions } from '../../mention/links';
import { linkBoardAddPath } from '../links';
import type { BoardComputer } from '../computers';
import boardStrings from '../strings.en.json';
import type { FrameHandle } from './Frame';
import strings from './ConvTile.strings.en.json';
import s from './ConvTile.module.css';

export interface ConvTileProps {
  conv: ConvRef;
  /** The tile's computer (tileInfo found it by the reference's handle). */
  computer: BoardComputer;
  /** This tile holds the keys (the Board's lock): only then may an arriving gate take focus. */
  inside: boolean;
  /** Kept mounted but out of sight (another tile maximised): the hold is released and nothing is read or drawn. */
  hidden: boolean;
  /** No source: the tile's own card (Tile.tsx, with Open in AI), as the Bot tile's fallback. */
  fallback: ReactNode;
}

export const ConvTile = forwardRef<FrameHandle, ConvTileProps>(function ConvTile({ conv, computer, inside, hidden, fallback }, ref) {
  const t = useStrings(strings);
  const root = useRef<HTMLDivElement>(null);
  // The server goes with it when the row names one: the active registry places the engine by it (it is not the hold's identity).
  const server = computer.server_name || undefined;
  const at = useMemo<ShownComputer>(() => ({ project: computer.project_id, id: computer.id, name: computer.name, ...(server ? { server } : {}) }), [computer.project_id, computer.id, computer.name, server]);
  // Hidden (another tile maximised, one tile at a time): no reference, so the hold is released and nothing is read.
  const { source, opening } = useActiveConversationHold(hidden ? null : conv, at);
  // Text only: while the body shows (live, opening, or the can't-be-read card), a file dragged anywhere nothing takes it is
  // refused with no drop effect, so the browser never opens it in place of the Hub; nothing claims it (the Hub's stray-file guard,
  // as the Files page uses; reference-counted, iframe tiles' own documents never reach it).
  useRefuseStrayFiles(!hidden);
  // The reply's links read against the tile's computer and its realm's list; Put on Board adds to this Board.
  const servesBoard = !!usePageLink('board');
  const boardAdd = useMemo(() => (servesBoard && at ? (tg: LinkTarget, runs: ShownComputer = at) => linkBoardAddPath(runs, tg) : undefined), [servesBoard, at]);
  // Ask the agent to fix it: into this chat's draft, the record the tile's composer and the AI tab share.
  const account = useCore().account ?? '';
  const ask = useCallback((text: string) => takeBackToDraft(attemptTarget(account, computer.id, conv.realm, conv.sid), text), [account, computer.id, conv.realm, conv.sid]);
  const go = useGo();
  useImperativeHandle(ref, () => ({
    // Focus already inside (a press on the transcript, a gate card) stays where the person put it.
    focus: () => {
      const r = root.current;
      if (!r || r.contains(document.activeElement)) return;
      (r.querySelector<HTMLElement>('[role="log"]') ?? r).focus({ preventScroll: true });
    },
    element: () => root.current,
  }), []);
  return (
    <ChatTileRoot ref={root} kind="conv">
      {hidden ? null : source ? <ChatLinkHost value={{ chat: at, sid: conv.sid, realm: conv.realm, openHub: go, boardAdd, ask }}><Live source={source} conv={conv} at={at} computerId={computer.id} inside={inside} t={t} /></ChatLinkHost> : opening ? <div className={s.opening}><Spinner size="lg" label={t('conv.opening')} /></div> : fallback}
    </ChatTileRoot>
  );
});

/** A chat tile's root, a conversation tile's and a new conversation tile's (NewConvTile) alike: the tile's own key owner, so
 *  the shell's and the Board's keys stand aside for anything typed in here (data-hub-keys="frame", shell keygate). */
export const ChatTileRoot = forwardRef<HTMLDivElement, { kind: 'conv' | 'new'; children: ReactNode }>(function ChatTileRoot({ kind, children }, ref) {
  return (
    <div ref={ref} className={`${s.root} ${CHAT_GROUND}`} data-file-zone="" data-hub-keys="frame" data-conv-tile={kind === 'conv' ? '' : undefined} data-new-conv-tile={kind === 'new' ? '' : undefined} tabIndex={-1}>
      {children}
    </div>
  );
});

function Live({ source, conv, at, computerId, inside, t }: { source: ActiveSource; conv: ConvRef; at: ShownComputer; computerId: string; inside: boolean; t: Translate<typeof strings> }) {
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  const [sizeRef, size] = useSizeClass<HTMLDivElement>('s');
  const status = snap.meta?.status;
  const [typing, setTyping] = useState(false);
  useEffect(() => { source.watch('stream', inside ? 'focused' : 'visible'); }, [source, inside]);
  useEffect(() => inside ? source.showChat?.() : undefined, [source, inside]);
  // Focus on a field that takes text (the composer, empty or not, or a gate's reason field) counts as typing too: the AI tab's
  // rule (useEditing, ConversationView), so a gate that arrives never pulls focus from it and turns the next key into a decision,
  // not even one that arrives while the window is in the background.
  const wrap = useRef<HTMLDivElement>(null);
  const { editing, onFocus, onBlur } = useEditing(wrap);
  // The one Stop is at the end of the line that says what runs, as on the AI page; the composer's machine stops the turn.
  const [stop, setStop] = useState<TileStop | null>(null);
  const tt = useStrings(boardStrings);
  const servesAi = !!usePageLink('ai');
  const inAi = servesAi ? chatLink({ ...conv, id: computerId }) : '';
  return (
    // Focus events only note whether the person is typing; the wrapper draws nothing (display: contents) and takes no input.
    <div ref={wrap} className={s.live} onFocus={onFocus} onBlur={onBlur}>
      <div className={s.status}>
        {status === 'needs' && <StatusPill tone="warn" dot>{t('conv.needs')}</StatusPill>}
        {status === 'running' && <StatusPill tone="info" dot>{t('conv.running')}</StatusPill>}
      </div>
      <div ref={sizeRef} className={s.view}>
        {/* typing: a passive tile's arriving gate never takes focus from wherever the person is (another tile, a field), nor
            does one arriving while focus is in a field of this tile (its composer, even empty) or the person writes in it. */}
        <SessionView source={source} size={size} typing={!inside || typing || editing} stop={stop}
          {...(inAi === '' ? {} : { signIn: ({ again }: SignInTurn) => <Row gap={2} wrap><LinkButton href={inAi} size="sm">{tt('tile.openInAi')}</LinkButton>{again}</Row> })} />
      </div>
      <TileComposer source={source} conv={conv} at={at} computerId={computerId} t={t} onTyping={setTyping} onStop={setStop} toLog={() => sizeRef.current?.querySelector<HTMLElement>('[role="log"]')?.focus({ preventScroll: true })} />
    </div>
  );
}

type TileStop = NonNullable<ComponentProps<typeof SessionView>['stop']>;

/** The dense composer: text only, Send and Stop from the source's own capability state, the kit's per-chat record. Stop is drawn
 *  by the transcript's working line (`onStop`), never in the message box. */
function TileComposer({ source, conv, at, computerId, t, onTyping, onStop, toLog }: { source: ActiveSource; conv: ConvRef; at: ShownComputer; computerId: string; t: Translate<typeof strings>; onTyping: (v: boolean) => void; onStop: (s: TileStop | null) => void; toLog: () => void }) {
  const why = useWhy();
  const tt = useStrings(boardStrings);
  const account = useCore().account ?? '';
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  // The same record as the AI tab's composer for this chat (attemptTarget): one send machine, wherever the chat is shown.
  const target = attemptTarget(account, computerId, conv.realm, conv.sid);
  // "@" too: words written on the AI tab with a mention in them leave from here with what it means.
  const mentions = useMentionHost({ realm: conv.realm, draft: target, own: { id: at.id, name: at.name, project: at.project, server: at.server ?? '', folder: '' } });
  const c = useConvComposer(useMentionSource(source, mentions), target);
  const { attempts: a, facts: f, cap, stopCap, stopHeld, held } = c;
  // What "@" names is sent too, so it counts.
  const tooLong = composerCount(withMentions(c.plain, mentions)) > CONV_MAX;
  const canSendText = c.canSendText && !tooLong;
  const stopRef = useRef(c.stop);
  stopRef.current = c.stop;
  const stopOk = stopCap.ok;
  const stopUnknown = a.stop?.k === 'unknown';
  useEffect(() => { onStop(stopOk ? { busy: stopHeld, unknown: stopUnknown, onPress: () => stopRef.current() } : null); }, [onStop, stopOk, stopHeld, stopUnknown]);
  useEffect(() => () => onStop(null), [onStop]);
  // A question that arrived while the person was writing holds the first send back, as on the AI page.
  const heldQ = useHeldQuestion(target, skippedQuestion(source.snapshot()));
  // /clear cannot be undone: a typed one asks first, as on the AI page, whichever way it is sent (Send, Enter, Send it now). `at`: the
  // chat it was asked for, so a tile that turns to another chat drops the question and its note. The note goes once the box says other words.
  const [clear, setClear] = useState<{ at: string; k: 'ask' | 'wait' | 'files' } | null>(null);
  const clearing = clear?.at === target && (clear.k === 'ask' || isClear(a.draft)) ? clear.k : null;
  const post = () => { heldQ.sent(); c.send(); };
  const send = () => {
    if (isClear(a.draft)) { setClear({ at: target, k: 'ask' }); return; }
    setClear(null);
    post();
  };
  // The clock: this chat's own messages. Not taken, a repeated one stays in the box with the reason, as any other.
  const before = useSentHere(() => sentIn(source.snapshot()), {
    isEmpty: c.plain.trim() === '' && (source.draftFiles?.() ?? []).length === 0,
    isFree: c.action === 'send' && cap.ok && !held && !c.sending && f.gate === 'none' && !f.queued,
    put: (raw, standing) => c.setDraft(beside(standing, mentionsKept.takenBack(target, raw, ownWords(raw), standing))),
    send: (raw) => {
      const words = mentionsKept.takenBack(target, raw, ownWords(raw), '');
      setClear(null);
      c.setDraft(words);
      setRepeated(words);
    },
  });
  // Sent once the box knows what it mentions.
  const [repeated, setRepeated] = useState<string | null>(null);
  useEffect(() => {
    if (repeated === null) return;
    setRepeated(null);
    if (a.draft === repeated && canSendText && c.action === 'send') post();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each Repeat, on the facts of that moment
  }, [repeated]);
  // Clear pressed: the chat as it is now decides, not as it was when the question opened. Only between turns, and never with the files
  // the chat's draft holds (the source would send them with it). The draft stays until the send takes it, so Cancel loses nothing.
  const doClear = () => {
    setClear(null);
    if (!isClear(attemptsOf(target).draft)) return;
    const now = source.snapshot().facts;
    if (now.turn || now.gate !== 'none' || now.queued) { setClear({ at: target, k: 'wait' }); return; }
    if ((source.draftFiles?.() ?? []).length > 0) { setClear({ at: target, k: 'files' }); return; }
    post();
  };
  const notes: ComposerNote[] = heldQ.note ? [heldQ.note] : [];
  if (clearing === 'wait') notes.push({ key: 'clear', text: t('conv.clear.wait'), warn: true, status: true });
  if (clearing === 'files') notes.push({ key: 'clear', text: t('conv.clear.files'), warn: true, status: true });
  // A chat that sleeps while its approval waits, and could not be opened: the way to try once more stands with the reason.
  const reopen = !cap.ok && f.asleep && source.snapshot().computer?.chat ? source.reopen : undefined;
  if (reopen) notes.push({ key: 'reopen', text: why(cap), status: true, end: <TextButton onPress={() => reopen()}>{tt('tile.tryAgain')}</TextButton> });
  const sa = a.send, st = a.stop;
  if (sa?.k === 'notSent') notes.push({ key: 'send', text: sa.why ?? t('conv.send.notSent'), warn: true, status: true, ...(sa.pick ? { pick: computerId } : {}), ...(c.notSentInBox ? { sends: { label: t('conv.send.again'), onPress: send, isDisabled: tooLong } } : {}) });
  if (sa?.k === 'unresolved') notes.push({ key: 'send', text: t('conv.send.unresolved'), warn: true, status: true });
  if (sa?.k === 'unknown') notes.push({ key: 'send', text: t('conv.send.unknown'), warn: true, status: true, end: <TextButton onPress={c.dismiss}>{t('conv.send.dismiss')}</TextButton> });
  if (sa?.k === 'dismissed') notes.push({ key: 'send', text: t('conv.send.dismissed'), status: true });
  // Said once: not when the transcript already says the Stop's answer never came (its line offers Check again).
  if (st?.k === 'unknown' && !c.stopShown) notes.push({ key: 'stop', text: t('conv.stop.unknown'), warn: true, status: true });
  if (st?.k === 'refused') notes.push({ key: 'stop', text: t('conv.stop.refused'), warn: true, status: true });
  return (
    <div className={s.composer}>
      <MessageBox
        flush
        draft={a.draft}
        setDraft={c.setDraft}
        inputRef={inputRef}
        placeholder={t('conv.placeholder')}
        max={CONV_MAX}
        mentions={mentions}
        canSend={canSendText}
        onSend={send}
        gateId={heldQ.gateId}
        onGateHeld={heldQ.onGateHeld}
        sendWhy={reopen ? '' : !cap.ok ? why(cap) : held ? t('conv.send.held') : c.plain.trim() === '' ? tt('newConv.empty') : ''}
        sendQuiet={!cap.ok || held || mainWaits(f)}
        notes={notes}
        attachments={NO_ATT}
        onRemoveAttachment={noop}
        stop={null}
        flash={false}
        onTyping={onTyping}
        // Escape is the composer's while it is editing: a selection collapses, text keeps the tile, an empty composer
        // hands focus to the transcript; the key stops there, so Tile.tsx's own Escape (leave the tile) never hears it.
        onEmptyEscape={toLog}
        before={before}
      />
      <ConfirmDialog
        overlayId="board-conv-clear" sign="chat"
        isOpen={clearing === 'ask'}
        // Closes the question only: a note Clear itself just left (wait, files) stays.
        onOpenChange={(o) => { if (!o) setClear((x) => (x?.k === 'ask' ? null : x)); }}
        tone="danger"
        title={t('conv.clear.title')}
        body={t('conv.clear.body')}
        confirmLabel={t('conv.clear.confirm')}
        onConfirm={doClear}
      />
    </div>
  );
}

/** The agent's own /clear: "/clear" alone on one line (spaces after it are trimmed when it is sent, convComposer EXACT). Words or a
 *  line break after it are not the command: they go to the agent as typed. */
const isClear = (draft: string): boolean => /^\/clear[ \t]*$/u.test(composerPlain(draft));
const NO_ATT: readonly never[] = [];
const noop = () => {};

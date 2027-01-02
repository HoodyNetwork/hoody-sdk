// convComposer.ts: a chat
// composer's send and Stop, one implementation for every surface that sends to an open chat (the AI tab's chat, the Board's
// conversation tile). Only files stay with the page (the kit may not read them: @ask/io),
// handed in through `ComposerFiles`.
//
// Attempts bind to their target: the open chat's send and Stop attempts, and its
// draft, kept OUTSIDE the render and bound to the chat they were made for. The target is captured when the person presses
// (account, the computer's id, realm, session id); an answer lands on that target, never on whichever chat is shown when it
// arrives, and leaving the chat and coming back shows the attempt again. Nothing here is ever sent
// again. A reload keeps the draft alone, in this tab (below); the transcript's own rows say what became of a message.
//
// The send: one send and one Stop at a time per chat (a second press, or the same chat opened again, while one is on its way does
// nothing), and an answer lands on the chat it was sent to. `done` clears the draft; a refusal keeps it and offers Send it now
// (a new send); an unknown or a throw clears the box and holds Send for that chat until the person dismisses it, having
// checked the chat: nothing sends that text a second time, and dismissing records nothing as failed.
import { capture, words } from '@core';
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { askOwnWords } from '../ask.pure';
import { composerCount, composerPlain } from './Composer';
import { mainWaits, type CapFacts } from './capability';
import { mentionsKept } from '../mention/mention.kept';
import { queuedOf, setQueued, stopHolding, useQueuedSend } from './queuedSend';
import type { ActiveSource, ConvSnapshot, Draft, SendOutcome } from './source';

/** The commands the agent runs only as the exact text (the agent's own input handling: /clear, /skills, /hooks, /hooks reload);
 *  a draft that is one of them on one line, with nothing but whitespace after, is sent without that whitespace. */
const EXACT = /^\/(?:clear|skills|hooks(?: reload)?)[ \t]*$/u;
/** The text a draft sends. A pick from the "/" menu leaves "/name " in the draft, and the agent runs its exact-match
 *  commands only without it: such a draft goes trimmed. Any other text goes as typed, byte for byte: other "/" text (the agent
 *  passes it to the model, or parses its words itself), anything with a line break (a trailing blank line included), /exit. */
const sendText = (typed: string): string => (EXACT.test(typed) ? typed.trimEnd() : typed);

/** What became of the last message sent from this chat's composer. `sending`: on its way (Send is held). `notSent`: proven
 *  not admitted, the text kept for Send it now (`why`: the source's own sentence for it, which the page shows in place of its own). `auto`: sent with "Auto-approve this reply"; Send it now asks for it again. `unknown`: no proof either way; the text left the box and nothing resends it. */
export type SendAttempt =
  /** `edited`: something was typed since: the box holds the next message, whatever its words. */
  | { k: 'sending'; text: string; auto?: true; edited?: true }
  /** `pick`: `why` asks for the chat's computer to be picked in the top bar (ComposerNote.pick). */
  | { k: 'notSent'; text: string; why?: string; pick?: true; auto?: true }
  | { k: 'unresolved' }
  | { k: 'unknown' }
  | { k: 'dismissed' };
/** A Stop and the turn it was pressed for (`turn`: the running turn's agent id when pressed, null when the agent had not named
 *  it yet). `stopping` and `unknown` are unresolved: Stop stays held for that turn until certain facts show it no longer runs. */
export type StopAttempt = { k: 'stopping'; turn: string | null } | { k: 'unknown'; turn: string | null } | { k: 'refused'; turn: string | null };
export interface ChatAttempts { readonly draft: string; readonly send: SendAttempt | null; readonly stop: StopAttempt | null }

const EMPTY: ChatAttempts = Object.freeze({ draft: '', send: null, stop: null });
const byTarget = new Map<string, ChatAttempts>();
const subs = new Set<() => void>();

/** The chat's identity for its attempts: the account, its computer's id (every surface that shows the chat names it the same, also
 *  after a rename), its realm and session id. */
export const attemptTarget = (account: string, computer: string, realm: string, sid: string): string => `${account}|${computer}|${realm}|${sid}`;

// ── Over a reload of the tab ───────────────────────────────────────────────
// The draft is there again (core/words.ts), with what it mentions, and is never sent by itself. Words that were on their way when the page
// went may stand in the chat: they come back with Send held, as after any send of which nobody knows whether it arrived.

/** The chats looked up since the page opened: once each, for from then on the record above counts. */
const looked = new Set<string>();
/** Where files stood at the box. */
const withFiles = new Set<string>();
/** Where files stood when the tab was reloaded. */
const filesGone = new Set<string>();
const ownerOf = (target: string): string => target.slice(0, target.indexOf('|'));
const placeOf = (target: string): string => target.slice(target.indexOf('|') + 1);

function keepDraft(target: string): void {
  const who = ownerOf(target);
  // An answer that comes after the sign-out writes nothing.
  if (!who || capture().account !== who) return;
  const a = byTarget.get(target);
  words.keepWords(who, placeOf(target), mentionsKept.leavingWith(target, a?.draft ?? '', waiting.get(target) ?? [], words.WORDS_MAX), { files: withFiles.has(target), sending: a?.send?.k === 'sending' || a?.send?.k === 'unknown' });
}
mentionsKept.subscribe(() => { for (const [target, a] of byTarget) if (a.draft.includes('@')) keepDraft(target); });

/** Messages the agent turned away whose words wait beside others in the box: after a reload nothing else has them, so they stand behind
 *  those words. */
const waiting = new Map<string, readonly string[]>();
function keepWaiting(target: string, sent: readonly string[]): void {
  const was = waiting.get(target) ?? [];
  if (was.length === sent.length && was.every((x, i) => x === sent[i])) return;
  if (sent.length) waiting.set(target, sent); else waiting.delete(target);
  keepDraft(target);
}

/** What the agent turned away stands nowhere else: it goes back into the chat's box while that is empty and no send is out (whose answer
 *  empties it), never beside words typed there and never on its way again: not while the box holds a message for later (`later`), which
 *  would send it. Until then its row offers Edit. `files`: this box shows a message's files. */
function bringBack(source: ActiveSource, target: string, blocks: ConvSnapshot['blocks'], files: boolean, later: boolean): void {
  const a = attemptsOf(target);
  const rows = blocks.flatMap((b) => (b.k === 'user' && b.turnedAway && b.text ? [b] : []));
  // Words that waited and have no row any more (the chat was opened anew since) are only here.
  const left = (waiting.get(target) ?? []).filter((x) => !rows.some((b) => b.text === x));
  const free = a.draft.trim() === '' && a.send?.k !== 'sending' && !later;
  if (free) for (const x of left.splice(0)) takeBackToDraft(target, x);
  for (const b of rows) {
    if (!b.req || !b.actions?.includes('takeBack')) continue;
    const r = free && (files || !b.files?.length) ? source.takeBack?.(b.req) : undefined;
    if (r?.k === 'text') takeBackToDraft(target, r.text); else left.push(b.text);
  }
  // (one that stands in the box already, as a part of its own, is kept with the box)
  const stands = `\n\n${attemptsOf(target).draft}\n\n`;
  keepWaiting(target, left.filter((x) => !stands.includes(`\n\n${askOwnWords(x)}\n\n`)));
}

/** Whether files stand at a chat's box: they cannot be kept, only that there were some. */
export function filesStand(target: string, on: boolean): void {
  if (withFiles.has(target) === on) return;
  if (on) withFiles.add(target); else withFiles.delete(target);
  keepDraft(target);
}

/** Whether files stood at this chat's box when the tab was reloaded: true once, for the box to say that they are gone. */
export function filesWereHere(target: string): boolean {
  attemptsOf(target);
  return filesGone.delete(target);
}

/** Read the send attempts associated with a conversation. */
export function attemptsOf(target: string): ChatAttempts {
  const here = byTarget.get(target);
  if (here || looked.has(target)) return here ?? EMPTY;
  looked.add(target);
  const who = ownerOf(target);
  const back = words.wordsKept(who, placeOf(target));
  if (back?.files) filesGone.add(target);
  if (!back || back.words === '') return EMPTY;
  const found: ChatAttempts = { draft: askOwnWords(back.words), send: back.sending ? { k: 'unknown' } : null, stop: null };
  byTarget.set(target, found);
  // This is read while a page is drawn: what the words mention is told to its listeners right after.
  queueMicrotask(() => { mentionsKept.signIn(who); mentionsKept.takenBack(target, back.words, found.draft, ''); });
  return found;
}

/** Changes one chat's record; every holder repaints. */
export function setAttempts(target: string, f: (a: ChatAttempts) => ChatAttempts): void {
  const before = attemptsOf(target);
  const after = f(before);
  if (after === before) return;
  if (!after.draft && !after.send && !after.stop) byTarget.delete(target); else byTarget.set(target, after);
  if (after.draft !== before.draft || after.send?.k !== before.send?.k) keepDraft(target);
  for (const fn of [...subs]) fn();
}

/** Puts a message taken back (Edit under a message the agent did not take) into the chat's draft: into an empty draft as is, after
 *  other text with a blank line, never twice. The draft only: the send and Stop records are the composer's alone. A draft held for later
 *  waits for the person then: words that come back never go out by themselves. */
export function takeBackToDraft(target: string, sent: string): void {
  if (queuedOf(target) === 'on') setQueued(target, null);
  const own = askOwnWords(sent);
  const standing = attemptsOf(target).draft;
  // The same words already there are not added again, whatever they mention.
  const text = standing === own ? own : mentionsKept.takenBack(target, sent, own, standing);
  setAttempts(target, (x) => (x.draft.trim() === '' ? { ...x, draft: text } : x.draft === text ? x : { ...x, draft: x.draft + '\n\n' + text }));
}

/** Notify a listener when the set of send attempts changes. */
export function subscribeAttempts(fn: () => void): () => void {
  subs.add(fn);
  return () => { subs.delete(fn); };
}

/** Tests only (imported from this module, never through the kit's index): the raw writer above and this reset could wipe an
 *  unknown send's hold, so no surface may reach them. */
export function resetAttemptsForTests(): void {
  for (const target of new Set([...looked, ...byTarget.keys()])) words.dropWords(ownerOf(target), placeOf(target));
  byTarget.clear();
  looked.clear();
  withFiles.clear();
  filesGone.clear();
  waiting.clear();
}
/** Tests only: what a reload of the tab leaves. */
export function reloadForTests(): void { waiting.clear(); byTarget.clear(); looked.clear(); withFiles.clear(); filesGone.clear(); }

/** The longest message a chat composer takes, in characters of the typed text. */
export const CONV_MAX = 4000;
/** "Auto-approve this reply" for one send (the Send menu). */
export const CONV_AUTO = { autoApproveTurn: true } as const;
/** Could the turn a Stop was pressed for be the one running now? Only two different agent ids on certain facts say no: facts not
 *  yet agreeing with the agent's state (a reopened chat's stored turn) may show another id for the very turn pressed. */
const sameTurn = (pressed: string | null, now: string | null, certain: boolean): boolean => !certain || pressed === null || now === null || pressed === now;

/** The page's files for a send (the kit reads none). `take` is asked at the press, after the text and the capability passed:
 *  null holds the send (a read is still on, or the files cannot go with this text); otherwise the parts that go with it, and
 *  `drop`, called when the outcome took them or left no proof either way (done, unknown, a throw), or when the refused message stands in
 *  the chat with them (inChat), never on another refusal. `held`: does the box still have every file this send took? (Draft.inBox: one
 *  taken out meanwhile stands nowhere but in the message, so that stays in the chat.) Absent: the text alone says it. */
export interface ComposerFiles {
  take(text: string, via: 'turn' | 'command'): { parts: Pick<Draft, 'images' | 'files'>; drop(): void; held?(): boolean } | null;
}

export interface ConvComposer {
  attempts: ChatAttempts;
  /** The source's facts as this hook read them (one subscription: the page reads them here, not again). */
  facts: CapFacts;
  /** Send or follow up (a turn runs or a gate waits). */
  action: 'send' | 'followUp';
  /** The source's own answer for `action` and for Stop. */
  cap: ReturnType<ActiveSource['can']>;
  stopCap: ReturnType<ActiveSource['can']>;
  /** The draft as plain text. */
  plain: string;
  /** What was sent already stands in the chat while its answer is out: the box shows empty (`shownDraft`, and no files), ready for the next
   *  message. The draft itself is kept until the answer, so a refusal finds it in the box. */
  away: boolean;
  shownDraft: string;
  /** A send of this chat is on its way. */
  sending: boolean;
  /** An earlier message of this chat may have gone through: Send waits until the person has checked and dismissed it. */
  held: boolean;
  /** Send could take the typed text now (files aside: the page ANDs its own reasons). */
  canSendText: boolean;
  /** The last message was not sent and the box still holds its text: only then may the page offer Send it now (its files are the
   *  page's to compare). Another text goes by Send alone. */
  notSentInBox: boolean;
  /** A Stop of the running turn is unresolved: Stop is held for that turn. */
  stopHeld: boolean;
  /** The transcript itself says a Stop's answer never came (a `stop` line): the page adds no Stop note of its own beside it. */
  stopShown: boolean;
  setDraft(d: string): void;
  send(pick?: typeof CONV_AUTO, only?: string): void;
  stop(): void;
  /** The unknown send: the person checked the chat (Stop tracking). */
  dismiss(): void;
}

/** The sends whose message was seen in its chat. */
const inChatNow = new WeakSet<SendAttempt>();

/** The composer's send and Stop for `source`, bound to `target` (attemptTarget). */
export function useConvComposer(source: ActiveSource, target: string, files?: ComposerFiles): ConvComposer {
  const snap = useSyncExternalStore(source.subscribe, source.snapshot);
  const read = useCallback(() => attemptsOf(target), [target]);
  const a: ChatAttempts = useSyncExternalStore(subscribeAttempts, read, read);
  const f = snap.facts;
  const action = f.turn || mainWaits(f) ? 'followUp' : 'send';
  const cap = source.can(action);
  const plain = composerPlain(a.draft);
  const sending = a.send?.k === 'sending';
  // (Once it stood in the chat it stands there, whatever is said of it until the answer.)
  if (a.send?.k === 'sending' && snap.blocks.some((b) => b.k === 'user' && b.sending === true)) inChatNow.add(a.send);
  const away = a.send?.k === 'sending' && !a.send.edited && sendText(plain) === a.send.text && inChatNow.has(a.send);
  // An earlier message of this chat may have gone through: Send waits until the person has checked and dismissed it.
  const held = a.send?.k === 'unknown';
  const canSendText = cap.ok && !sending && !held && plain.trim() !== '' && composerCount(plain) <= CONV_MAX;
  const notSentInBox = a.send?.k === 'notSent' && sendText(plain) === a.send.text;
  const stopCap = source.can('stopTurn');
  // The running turn as the agent named it (the source's turn id; a transcript row's key is no turn identity).
  const turnNow = snap.turnId ?? null;
  // A Stop whose answer is still out, or never came, holds Stop for the turn it was pressed for: a second press,
  // a reopened chat or a recreated engine never sends another cancellation while the first is unresolved.
  const st0 = a.stop;
  // Certain facts that the turn is over settle the earlier Stop, its answer still out or not (a late answer then finds another
  // record and is dropped): nothing runs, or another NAMED turn runs; a missing id proves nothing. Certain means reachable, not
  // loading, and agreeing with the agent's own state read since this source opened (a reopened chat first shows its stored record).
  // A Stop pressed before the agent named its turn settles only when nothing runs (which turn it reached cannot be told).
  // The captured turn shown ended, by its own id, settles it too (that end is the agent's own evidence).
  const certain = f.reach === 'ok' && f.state !== 'loading' && !!snap.turnConfirmed;
  // An unnamed running turn may still be the captured one (a provisional send can hide it), so it is held too; so is any turn
  // while the facts are not certain (the same gate as the settling below).
  const stopHeld = !!st0 && (st0.k === 'stopping' || st0.k === 'unknown') && f.turn && sameTurn(st0.turn, turnNow, certain);
  const stopShown = snap.blocks.some((b) => b.k === 'line' && b.stop === true);
  useEffect(() => {
    if (!st0) return;
    const ended = st0.turn !== null && snap.endedTurnId === st0.turn;
    if (ended || (certain && (!f.turn || (st0.turn !== null && turnNow !== null && st0.turn !== turnNow)))) setAttempts(target, (x) => (x.stop === st0 ? { ...x, stop: null } : x));
  }, [st0, certain, f.turn, turnNow, snap.endedTurnId, target]);
  // (`a`: the box was emptied, or a send was answered)
  const later = useQueuedSend(target) === 'on';
  useEffect(() => bringBack(source, target, snap.blocks, !!files, later), [source, target, snap.blocks, a, files, later]);
  const setDraft = useCallback((d: string) => { setAttempts(target, (x) => (x.draft === d && x.send?.k !== 'sending' ? x : { ...x, draft: d, ...(x.send?.k === 'sending' ? { send: { ...x.send, edited: true as const } } : {}) })); }, [target]);

  // `pick`: "Auto-approve this reply" for this one send (the Send menu); kept on the attempt, so Send it now asks for it again.
  // `only`: the retry's own text. The policy rides only while the draft still is that text, never on text written after.
  const send = useCallback((pick?: typeof CONV_AUTO, only?: string) => {
    // The target is captured here; everything after answers to it, whatever chat is shown by then.
    const at = target;
    const now = attemptsOf(at);
    if (now.send?.k === 'sending' || now.send?.k === 'unknown') return;
    const typed = composerPlain(now.draft);
    const text = sendText(typed);
    // The limits are the typed draft's, as Send's own rule (canSendText) and the page's attachment check read it.
    if (!source.can(action).ok || !text.trim() || composerCount(typed) > CONV_MAX) return;
    const took: ReturnType<ComposerFiles['take']> = files ? files.take(typed, action === 'followUp' ? 'command' : 'turn') : { parts: {}, drop: () => {} };
    if (!took) return;
    const d: Draft = { text, ...took.parts, inBox: () => composerPlain(attemptsOf(at).draft) === typed && (took.held?.() ?? true) };
    const o = pick && (only === undefined || only === text) ? pick : undefined;
    const auto = o ? { auto: true as const } : {};
    setAttempts(at, (x) => ({ ...x, send: { k: 'sending', text, ...auto } }));
    const settle = (o: SendOutcome) => {
      let next: SendAttempt | null;
      // Not sent, and the message stands in the chat with its own Send again, its files with it (the box holds something else by now, or
      // the chat was left while the message waited): the box lets go of it, and a line above the box would speak of the wrong text.
      const inChat = o.k === 'refused' && o.inChat === true;
      if (o.k === 'done' || inChat) next = null;
      else if (o.k === 'refused') next = o.code === 'duplicate_held' ? { k: 'unresolved' } : { k: 'notSent', text, ...(o.why ? { why: o.why } : {}), ...(o.pick ? { pick: true as const } : {}), ...auto };
      else next = { k: 'unknown' };
      // Taken, in the chat, or no proof either way: the text leaves the box (unless the person already wrote something else there).
      const clear = o.k !== 'refused' || inChat;
      setAttempts(at, (x) => ({ ...x, send: next, draft: clear && !(x.send?.k === 'sending' && x.send.edited) && composerPlain(x.draft) === typed ? '' : x.draft }));
      if (clear) took.drop();
    };
    let p: Promise<SendOutcome>;
    try { p = o ? source.send(d, o) : source.send(d); } catch { p = Promise.resolve({ k: 'unknown' }); }
    void p.then(settle, () => settle({ k: 'unknown' }));
  }, [target, source, action, files]);

  const stop = useCallback(() => {
    const at = target;
    const turn = turnNow;
    const prev = attemptsOf(at).stop;
    if (prev && (prev.k === 'stopping' || prev.k === 'unknown') && sameTurn(prev.turn, turn, certain)) return;
    if (!source.can('stopTurn').ok) return;
    const mine: StopAttempt = { k: 'stopping', turn };
    setAttempts(at, (x) => ({ ...x, stop: mine }));
    const settle = (o: SendOutcome) => {
      // An answer that names nothing new (stop_pending: one is already on its way; no_turn: nothing runs) leaves the record as
      // the transcript will settle it, never as failed; only a definite refusal says the turn was not stopped.
      const next: StopAttempt | null = o.k === 'unknown' ? { k: 'unknown', turn }
        : o.k === 'refused' && (o.code === 'stop_pending' || o.code === 'no_turn') ? { k: 'unknown', turn }
          : o.k === 'refused' ? { k: 'refused', turn } : null;
      // Only this press's record: a later turn's Stop pressed meanwhile (or a settled record) is never overwritten by a late answer.
      setAttempts(at, (x) => (x.stop === mine ? { ...x, stop: next } : x));
    };
    const waiting = source.withdraw && source.can('withdraw').ok
      ? source.snapshot().blocks.flatMap((b) => (b.k === 'user' && b.req && b.actions?.includes('editQueued') ? [b.req] : [])) : [];
    const asks = waiting.map((req) => async () => { const r = await source.withdraw!(req, 'edit'); return r.k === 'withdrawn' ? r.text ?? '' : ''; });
    stopHolding(at, asks, (text) => takeBackToDraft(at, text), () => {
      // While the waiting messages came back the turn may have ended: a Stop is only ever for the turn it was pressed for.
      const running = source.snapshot().turnId ?? null;
      if (asks.length && turn !== null && running !== turn) { setAttempts(at, (x) => (x.stop === mine ? { ...x, stop: null } : x)); return; }
      let p: Promise<SendOutcome>;
      try { p = source.stop('turn'); } catch { p = Promise.resolve({ k: 'unknown' }); }
      void p.then(settle, () => settle({ k: 'unknown' }));
    });
  }, [target, source, turnNow, certain]);

  const dismiss = useCallback(() => { setAttempts(target, (x) => ({ ...x, send: { k: 'dismissed' } })); }, [target]);
  return { attempts: a, facts: f, action, cap, stopCap, plain, sending, held, canSendText, notSentInBox, away, shownDraft: away ? '' : a.draft, stopHeld: !!stopHeld, stopShown, setDraft, send, stop, dismiss };
}

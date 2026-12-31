// Composer.tsx: the dock's composer. The box, its keys, the chips and the counter are the kit's (kit/agent/Composer);
// this file is the adapter that reads the engine's snapshot and says, in the dock's words, what the kit draws:
// when Send works (ready, room, no gate-blocked follow-up, files that fit), the notes above the box, the files' lines,
// the Approve automatically switch. Text that arrives from elsewhere (prefill, suggestions) only fills the draft;
// nothing sends itself. Files are registered with the engine at once (Send waits for them) and read after the one
// before, so they keep their order and each read knows how much room the draft has left.
// A message with an image cannot join a running turn (a follow-up carries text): Send queues it instead of refusing it
// (kit/agent/queuedSend.ts). The queued message is the draft and its chips, still editable; it goes once, by the engine's own
// send, when the turn is over and nothing waits, and never from a composer that was closed meanwhile.
//
// The switch writes the conversation's yolo setting, which Details → Session changes too. Both keep their change in one
// store (kit useApproval's attempts, by computer|realm|conversation): the switch takes the conversation's attempt before
// it sends and settles it from the engine's answer; while either surface holds one, the switch sends nothing and says
// why, and a change that may have gone through offers Check again (one read, nothing resent).
import { isValidElement, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Button, Composer as KitComposer, ConfirmDialog, IconButton, TextButton, composerPlain, formatBinaryBytes, formatBytes, formatNumber, mentionsKept, queuedIsCommand, queuedOf, setQueued, stopHolding, unfinishedStart, useHeldQuestion, useQueuedSend, useStrings, type ComposerNote, type MentionHost } from '@kit';
import { checkApprovalAttempt, takeApprovalAttempt, useApprovalAttempt } from '@kit/agent/useApproval';
import type { Target } from '@core';
import { askOwnWords } from '@kit/ask';
import { aboutHolds, aboutTime, aboutWaits, useAboutTime } from '@kit/askAboutEnded';
import { MessageBox } from '@kit/chat/MessageBox';
import * as A from './attach';
import { readFiles } from './attachio';
import * as C from './conv';
import { targetOf, type AskEngine, type Snapshot } from './engine';
import { beside } from '@kit/chat/before/before.pure';
import { useSentHere } from '@kit/chat/before/useSentHere';
import { ownWords, withMentions, type MentionFor } from '../pages/mention/links';
import { MAX_TEXT } from './logic';
import { PageLine, PanelMode } from './PanelParts';
import { PanelRealm, REALM_BLOCKS, type RealmAsk } from './PanelRealm';
import { aboutOf, NO_PAGE, releasePage, useHeldPage, usePageContext } from './pageContext';
import type { PageSees } from './pageSees';
import { slotKey } from './registry';
import { canWithdraw } from './rowActions';
import { OPEN_SUGGESTIONS } from './suggest';
import strings from './strings.en.json';

/** The dock's Stop for the running turn, drawn by the working bar only (the composer draws none, as on the AI page): only for a turn
 *  the agent named. `bar`: also none while the chat is catching up (nothing is proven running then). */
export function stopFor(snap: Snapshot, onPress: () => void, bar = false): { busy: boolean; unknown?: boolean; onPress: () => void } | null {
  const t0 = C.current(snap.conv);
  if (!t0 || !C.running(t0) || !t0.s.turnId || (bar && snap.catchingUp)) return null;
  // A Stop whose answer was lost stays held (never sent again), and the bar does not say the turn is stopping.
  return t0.s.stopUnsure ? { busy: true, unknown: true, onPress } : { busy: !!t0.s.stopping, onPress };
}

export interface ComposerProps {
  eng: AskEngine;
  snap: Snapshot;
  computer: string;
  /** The computer's server ended: it never gets ready. The band above says so, so the box promises nothing and repeats nothing. */
  ended?: boolean;
  draft: string;
  setDraft: (v: string) => void;
  /** The prefill note ("From Logs · edit it, then press Enter"), or null. */
  note: string | null;
  onDismissNote: () => void;
  flash: boolean;
  inputRef: RefObject<HTMLTextAreaElement | null>;
  onTyping: (v: boolean) => void;
  /** How hard the model thinks (ModelChoice PanelThink), beside the switch. */
  think?: ReactNode;
  /** What the page beside the panel shows: it goes with the message (pageContext.ts). */
  sees?: PageSees;
  /** "@": the files, notes and more of the computers of the chat's realm (mentionFor); none: no such list. */
  mentions?: MentionHost | null;
}

/** Where the "@" of this chat's box looks: the chat's realm and its computer; null while its server is not known. */
export function mentionFor(eng: AskEngine, snap: Snapshot, computer: string): MentionFor | null {
  const at = eng.slot;
  // Under All realms the slot names none: the engine's is the chat's, once one is chosen.
  const realm = REALM_BLOCKS.has(snap.blocked?.key ?? '') ? 'all' : eng.realmUsed || 'all';
  return at?.server ? { realm, draft: slotKey(at), own: { id: at.computer, name: computer, project: at.project, server: at.server, folder: '' } } : null;
}

/** The conversation the switch writes, as Details → Session names it: null until its session exists. */
function approvalOwner(eng: AskEngine): { target: Target; realm: string; session: string } | null {
  const rec = eng.record ?? null;
  const slot = eng.slot;
  return rec?.s && slot ? { target: targetOf(slot.project, slot.computer, slot.server), realm: rec.r, session: rec.s } : null;
}

/**
 * The switch's change, sent through the engine under the conversation's shared attempt. False when it held back: another
 * change is unsettled, or the engine sent nothing (then the unsent attempt is dropped). The attempt ends with THIS write's
 * own end as the engine tells it, exactly once (engine setAuto: its answer, or a reset of the conversation under it), never
 * with another write's (the send path writes too): answered drops it, anything else leaves it "may have gone through".
 */
function setAutoShared(eng: AskEngine, want: boolean): boolean {
  const own = approvalOwner(eng);
  if (!own) {
    eng.setAuto(want);
    return true;
  }
  const h = takeApprovalAttempt(own.target, own.realm, own.session, { field: 'yolo', value: want });
  if (!h) return false;
  const sent = eng.setAuto(want, (o) => (o === 'answered' ? h.settle() : h.unknown()));
  if (!sent) h.settle();
  return sent;
}

/** The engine's own number, for the key its queued message is kept under (an engine is one account, computer and realm). */
const dockIds = new WeakMap<AskEngine, number>();
let dockSeq = 0;
function dockId(eng: AskEngine): number {
  let id = dockIds.get(eng);
  if (id === undefined) { id = ++dockSeq; dockIds.set(eng, id); }
  return id;
}
/** The key of what this chat's box holds back (kit queuedSend). */
export const heldKey = (eng: AskEngine, sid: string | null | undefined): string => `dock|${dockId(eng)}|${sid ?? ''}`;

/** Stop, as on the AI page: what waits for the end of the reply stays in the box (kit stopHolding). `put`: the box's own draft. */
export function stopChat(eng: AskEngine, put?: (text: string) => void): void {
  const { conv } = eng.getSnapshot(), turn = C.current(conv)?.s.turnId;
  const waiting = put ? Object.values(conv.users).filter((u) => canWithdraw(u) && !!u.text && !u.files?.length && !u.imgs?.length) : [];
  const asks = waiting.map((u) => async () => { const r = await eng.withdraw(u.id, 'edit'); return r.k === 'withdrawn' ? r.text ?? '' : ''; });
  // (a Stop is only ever for the turn it was pressed for)
  stopHolding(heldKey(eng, conv.sid), asks, (text) => put?.(text), () => { if (C.current(eng.getSnapshot().conv)?.s.turnId === turn) eng.stop(); });
}


/** Bind the dock's draft, attachments and turn controls to the kit composer. */
export function Composer({ eng, snap, computer, ended = false, draft, setDraft, note, onDismissNote, flash, inputRef, onTyping, think, sees, mentions = null }: ComposerProps) {
  const t = useStrings(strings);
  // A new conversation starts with Approve automatically On; Off is one press, and On again (by hand) names its effect first.
  const [askOn, setAskOn] = useState(false);
  const own = approvalOwner(eng);
  const held = useApprovalAttempt(own?.target ?? null, own?.realm ?? null, own?.session ?? null);
  const setAuto = (want: boolean) => { setAutoShared(eng, want); };
  const checkHeld = () => {
    if (!own || held?.kind !== 'pending') return;
    void checkApprovalAttempt(own.target, own.realm, own.session).then(() => eng.checkMode());
  };
  const plain = composerPlain(draft);
  // What the draft's "@" name goes with the message, and counts.
  const packed = withMentions(plain, mentions);
  const over = [...packed].length > MAX_TEXT;
  const t0 = C.current(snap.conv);
  const running = C.running(t0);
  const route = snap.gate && snap.followUps ? 'command' : C.routeFor(snap.conv);
  const followBlocked = route === 'command' && !snap.followUps;
  const more = C.canSendMore(snap.conv);
  // Why Send cannot take the attached files with this text now (images wait for a turn; the whole must fit).
  // Images wait for a turn of their own: that one reason queues the message (below), judged as the turn it will be.
  const attNow = eng.attBlock(packed);
  const waits = attNow === 'ask.attImgLater';
  const attWhy = waits ? A.sendBlock(packed, snap.att.items, 'turn') : attNow;
  const qKey = heldKey(eng, snap.conv.sid);
  const queued = useQueuedSend(qKey);
  // A page's text owes a new conversation, but a first message that may exist still stands: nothing goes over it (its Check lives here).
  const freshHeld = snap.freshHeld === true;
  // An open idea ("Write me a small script that ") nobody finished yet: no way to send takes it, the queue included.
  const unfinished = unfinishedStart(plain, OPEN_SUGGESTIONS.map((id) => t(`ask.s.${id}.p`)));
  const asksRealm = useRef<RealmAsk | null>(null);
  const fresh = !snap.conv.sid && Object.keys(snap.conv.users).length === 0;
  // Files are read off the event; the draft they are measured against is the one standing when the read ends.
  const plainNow = useRef(plain);
  plainNow.current = plain;
  const chain = useRef<Promise<void>>(Promise.resolve());
  // A promise is a file given by its path (the terminal): the draft waits for it from the press on, also with this panel closed
  // meanwhile, and a draft that went takes nothing.
  const addFiles = (files: readonly File[] | Promise<readonly File[]>) => {
    if ('length' in files && !files.length) return;
    const token = eng.beginRead();
    chain.current = chain.current
      .then(() => files)
      .then((list) => readFiles(list, eng.attRoom()))
      .then((list) => eng.attach(list, plainNow.current, token), () => eng.attach([], plainNow.current, token));
  };
  const att = snap.att;
  // The computer this chat runs on (the engine's own slot), for a screenshot of one of its displays; none while its server is not known.
  const slot = eng.slot;
  const shotProject = slot ? slot.project : '', shotComputer = slot ? slot.computer : '', shotServer = slot ? slot.server : undefined;
  // A screenshot asked for in a conversation that is only now being created (its first message is on its way) stays with
  // the conversation it becomes; any other change of conversation ends it.
  const sidNow = snap.conv.sid ?? '';
  const [shotChat, setShotChat] = useState({ sid: sidNow, n: 0 });
  if (shotChat.sid !== sidNow) setShotChat({ sid: sidNow, n: shotChat.sid === '' ? shotChat.n : shotChat.n + 1 });
  // The page beside the panel goes along once per chat; the chat a first message makes is the same one.
  // A queued message keeps the page it was queued with, and says so in the line over the box.
  // By chat, from the moment its message is queued, or given back by Stop, and only as long as it is: the next one goes with what is open then.
  const [goes, setGoes] = useState<Readonly<Record<string, { sees: PageSees; taken: number } | null>>>({});
  const isQueued = queued === 'on' || queued === 'stopped';
  // One taken back into the box goes with what it was sent with, until the box is empty again.
  const boxKey = slot ? slotKey(slot) : '';
  const heldSees = useHeldPage(boxKey);
  const seesNow = heldSees ?? sees;
  const empty = !plain.trim();
  useEffect(() => { if (empty) releasePage(boxKey); }, [empty, boxKey]);
  if (isQueued !== qKey in goes) {
    const { [qKey]: _was, ...others } = goes;
    setGoes(isQueued ? { ...goes, [qKey]: sees && seesNow ? { sees: seesNow, taken: aboutTime() } : null } : others);
  }
  const itsPage = isQueued ? goes[qKey] ?? null : null;
  const page = usePageContext(`dock|${dockId(eng)}|${shotChat.n}`, itsPage?.sees ?? seesNow ?? NO_PAGE, aboutOf(snap.conv.users));
  const out = sees ? page.wrap(packed) : packed;
  // Too long for its page: it does not go without it unsaid. A shorter text goes, and so does one whose page the person takes off.
  const noRoom = sees && !over ? page.noRoom(packed) : null;
  const canGo = !!plain.trim() && !over && !noRoom && !unfinished && snap.sendable && more && (waits || !followBlocked) && !attWhy && !freshHeld;
  // No realm chosen yet for a new chat (PanelRealm): Send is on and opens the choice; nothing goes before there is one.
  const noRealm = !!sees && REALM_BLOCKS.has(snap.blocked?.key ?? '');
  const toChoose = noRealm && snap.blocked?.key === 'ask.pickRealmTop' && !!plain.trim() && !over && !noRoom && !unfinished && !attWhy;
  // Already queued and still waiting: a second press has nothing to add (the queued message is this draft).
  const canSend = (canGo && !(waits && queued === 'on')) || toChoose;
  // Drawn again when a thing ends: a message waiting with it is held back at once.
  useAboutTime();
  const pageEnded = !!itsPage && out !== packed && !aboutHolds(out, itsPage.taken);
  const pageWaits = !!itsPage && out !== packed && aboutWaits(out, itsPage.taken);
  const shotTarget = useMemo(() => (shotServer ? targetOf(shotProject, shotComputer, shotServer) : null), [shotProject, shotComputer, shotServer]);
  // The question a send would skip: one that arrived while the person was writing holds the first send back (a queued message skips none).
  const heldQ = useHeldQuestion(qKey, !waits && snap.skipQuestion && snap.gate?.kind === 'question' ? `${snap.gate.id}~${snap.gate.generation}` : null);
  // The agent's own /clear, alone in the box, empties the chat for good: asked first, as on the AI page. The question is this chat's.
  const isClear = /^\s*\/clear\s*$/u.test(plain);
  const [clearAsk, setClearAsk] = useState<{ chat: string; anyway: boolean } | null>(null);
  const send = (anyway = false, cleared = false) => {
    if (!canSend) return;
    if (asksRealm.current?.ask() || toChoose) return;
    if (pageEnded) { setQueued(qKey, { no: t('ask.queuedNext.pageEnded'), early: true }); return; }
    if (waits) { setQueued(qKey, 'on'); return; }
    if (isClear && !cleared) { setClearAsk({ chat: qKey, anyway }); return; }
    setQueued(qKey, null);
    heldQ.sent();
    if (eng.send(out, anyway)) { asksRealm.current?.used(); setDraft(''); page.went(); }
  };
  // The clock: this chat's own messages. One that is repeated goes with the page beside the panel, as any other; not taken, it stands in
  // the box, where the reason is said.
  const putBack = (raw: string, standing: string) => setDraft(beside(standing, mentionsKept.takenBack(boxKey,raw, ownWords(raw), standing)));
  const before = useSentHere(() => Object.values(snap.conv.users).sort((a, b) => a.at - b.at).flatMap((u) => (u.state === 'notSent' || u.state === 'refused' ? [] : [{
    id: u.id, text: u.text, at: u.at, files: [...(u.pics ?? []), ...(u.imgs ?? []), ...(u.files ?? [])].flatMap((x) => x.name || []),
  }])), {
    isEmpty: !plain.trim() && att.items.length === 0,
    isFree: snap.sendable && more && route === 'turn' && !running && !snap.gate && !freshHeld && !noRealm,
    put: putBack,
    send: (raw) => {
      setQueued(qKey, null);
      if (!(sees && page.noRoom(raw)) && eng.send(sees ? page.wrap(raw) : raw)) page.went(); else putBack(raw, '');
    },
  });
  // The words alone: what is open or selected beside them may have changed since.
  const dup = snap.dup && (snap.dup.text === plain || askOwnWords(snap.dup.text) === askOwnWords(out)) ? snap.dup : null;
  // (the line above the box says what is missing)
  const why = noRealm ? '' : !snap.sendable ? t(ended ? 'ask.expired' : 'ask.sendsWhenReady', { computer }) : followBlocked && !waits ? t('ask.followUnsupported') : freshHeld ? t('ask.freshWaitsCheck') : more ? (unfinished ? t('ask.unfinished') : '') : t(C.sendHeldBy(snap.conv) === 'unknown' ? 'ask.checkLastFirst' : 'ask.waitEarlier');
  // A refused file's size stands beside its limit, which is set in 1024s (attach.ts), so it is counted the same way.
  const attNotes = att.refused.map((r) => t(r.key as 'ask.attNotText', { name: r.name, size: r.size === undefined ? '' : formatBinaryBytes(r.size) }));
  if (att.dropped) attNotes.push(t(att.dropped as 'ask.attDropped'));
  const autoMsg = snap.auto.err;
  const shown = eng.autoShown();
  const notes: ComposerNote[] = [];
  if (note) notes.push({ key: 'note', text: note, end: <IconButton icon="x" size="sm" label={t('ask.dismiss')} onPress={onDismissNote} /> });
  if (dup) notes.push({ key: 'dup', text: t(dup.earlier ? 'ask.dupEarlier' : 'ask.dupSame'), warn: true, status: true, sends: { label: t('ask.sendAnyway'), onPress: () => send(true) } });
  if (snap.needLogin) notes.push({ key: 'login', text: t('ask.signInNote') });
  // An unsettled change (from here or Details) speaks for the switch: its own "may not have changed" is the same fact.
  if (held?.kind === 'pending') notes.push({ key: 'autoHeld', text: t('ask.autoMaybe'), warn: true, status: true, end: <TextButton onPress={checkHeld}>{t('ask.checkAgain')}</TextButton> });
  else if (held && !snap.auto.busy) notes.push({ key: 'autoHeld', text: t('ask.autoHeld'), status: true });
  // A switch whose state is not known reads it again here, gate or not (the dock's Check again shows only beside a parked gate).
  else if (autoMsg) notes.push({ key: 'autoErr', text: t(autoMsg as 'ask.autoOnDone'), warn: true, error: snap.auto.errE, ...(autoMsg === 'ask.autoUnknown' && !snap.auto.busy ? { end: <TextButton onPress={() => eng.checkMode()}>{t('ask.checkAgain')}</TextButton> } : {}) });
  if (attNotes.length > 0) {
    notes.push({ key: 'attNotes', text: attNotes, warn: true, status: true, end: <IconButton icon="x" size="sm" label={t('ask.dismiss')} onPress={() => eng.clearAttNotes()} /> });
  }
  // The queued message goes once, when the turn is over and no request waits; the mark is cleared before the send, so nothing sends
  // it again, and what became of the send is the row's own state. A read still on is waited for. When Send cannot take it, it stays.
  // "Over" is the agent's own word: its last state read (since this engine opened) names no running turn. A conversation that only
  // LOOKS idle (a lost stream, a reopened page not yet read) sends nothing by itself; the message stays queued until that read.
  const turnOver = route === 'turn' && !running && !snap.gate && snap.stateTurn === null;
  const nothing = !plain.trim() && att.items.length === 0;
  // The words Stop gave back were taken out of the box, or were out of it already (a file may stay): the next message is a new one, and
  // goes with what is open then. Words the agent gives back stand in the box before the mark does (kit stopHolding).
  useEffect(() => { if (empty && queued === 'stopped' && queuedOf(qKey) === 'stopped') setQueued(qKey, null); }, [empty, queued, qKey]);
  const isCommand = queuedIsCommand(plain);
  const noWhy = isCommand ? t('ask.queuedNext.command') : why || (!plain.trim() ? t('ask.queuedNext.empty') : over ? t('ask.queuedNext.long') : noRoom ? noRoom : attWhy ? t(attWhy as 'ask.attTooLong') : t('ask.queuedNext.press'));
  useEffect(() => {
    if (queued !== 'on' || queuedOf(qKey) !== 'on') return;
    if (pageEnded) { setQueued(qKey, { no: t('ask.queuedNext.pageEnded'), early: true }); return; }
    // Whether its page was taken back is not known yet.
    if (pageWaits || !turnOver || attNow === 'ask.attReading') return;
    setQueued(qKey, null);
    if (canGo && !isCommand && eng.send(out)) { setDraft(''); page.went(); }
    else if (!nothing) setQueued(qKey, { no: noWhy });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `out` and `page` follow `plain` and the page shown
  }, [queued, turnOver, attNow, qKey, canGo, isCommand, eng, plain, setDraft, nothing, noWhy, pageEnded, pageWaits]);
  // A composer that goes (the dock closed, another conversation) sends nothing later: said when it is back.
  useEffect(() => () => { if (queuedOf(qKey) === 'on') setQueued(qKey, 'left'); }, [qKey]);
  // The queued note's own action is a row action at the kit's button size, as on the AI page.
  const unqueue = <Button size="sm" variant="ghost" onPress={() => setQueued(qKey, null)}>{t(queued === 'on' || queued === 'stopped' ? 'ask.queuedNext.cancel' : 'ask.dismiss')}</Button>;
  if (queued === 'stopped') { if (!nothing) notes.push({ key: 'queued', mark: 'clock', text: t('ask.queuedNext.stopped'), status: true, describes: true, end: <><Button size="sm" variant="secondary" chip={false} onPress={() => setQueued(qKey, 'on')}>{t('ask.queuedNext.now')}</Button>{unqueue}</> }); }
  else if (queued === 'on') notes.push({ key: 'queued', text: t(snap.gate ? 'ask.queuedNext.onGate' : 'ask.queuedNext.on'), status: true, describes: true, end: unqueue });
  else if (queued === 'left' || queued === 'gone') notes.push({ key: 'queued', text: t('ask.queuedNext.left'), warn: true, status: true, end: unqueue });
  else if (queued) notes.push({ key: 'queued', text: queued.early ? queued.no : [t('ask.queuedNext.kept'), queued.no], warn: true, status: true, end: unqueue });
  else if (waits && canGo) notes.push({ key: 'queueHint', text: t(snap.gate ? 'ask.queuedNext.hintGate' : 'ask.queuedNext.hint'), describes: true });
  else if (heldQ.note) notes.push(heldQ.note);
  else if (!waits && !followBlocked && snap.skipQuestion && snap.gate?.kind === 'question' && snap.sendable && more && !freshHeld && !attWhy) {
    notes.push({ key: 'skipQuestion', text: t(snap.skipQuestion === 'turn_end' ? 'ask.skipTurnEnd' : 'ask.skipQuestion'), describes: true, consequence: true });
  } else if ((running || snap.gate) && plain.trim() && !followBlocked && !waits && (snap.gate || more)) {
    const key = snap.gate ? (snap.gate.kind === 'question' ? 'ask.afterQuestionNote' : 'ask.afterGateNote') : 'ask.followUp';
    notes.push({ key, text: t(key), describes: true });
  }
  if (queued && heldQ.note) notes.push(heldQ.note);
  // (a queued one that stayed says it itself)
  if (noRoom && !(typeof queued === 'object' && queued !== null)) notes.push({ key: 'pageLong', text: noRoom, warn: true, status: true });
  if (attWhy) notes.push({ key: 'attWhy', text: t(attWhy as 'ask.attImgLater'), warn: attWhy !== 'ask.attReading', status: true });
  // The Hub's one message box; the terminal keeps its own row.
  const Box = (sees ? MessageBox : KitComposer) as typeof MessageBox & typeof KitComposer;
  return (
    <>
    {sees && slot?.realm === 'all' && fresh && snap.band?.k !== 'stopped' && <PanelRealm eng={eng} snap={snap} computer={computer} asks={asksRealm} />}
    {sees && <PageLine page={page} />}
    <Box
      {...(sees ? { model: isValidElement(think) ? think : null, permissions: snap.auto.cap ? () => <PanelMode shown={shown} busy={snap.auto.busy || !!held} onAll={() => setAskOn(true)} onAsk={() => setAuto(false)} /> : null } : { tools: think })}
      draft={draft}
      setDraft={setDraft}
      inputRef={inputRef}
      placeholder={t('ask.placeholder', { computer })}
      max={MAX_TEXT}
      canSend={canSend}
      onSend={() => send(false)}
      gateId={heldQ.gateId}
      onGateHeld={heldQ.onGateHeld}
      sendWhy={ended && !snap.sendable ? '' : why || (waits && queued === 'on' ? t('ask.queuedNext.sendWhy') : '')}
      sendQuiet={!!snap.gate || !canSend}
      notes={notes}
      attachments={att.items.map((a) => ({
        id: a.id,
        kind: a.kind,
        name: a.name,
        url: a.kind === 'image' ? a.url : null,
        meta: a.kind === 'text'
          ? t('ask.attLines', { count: a.lines, n: formatNumber(a.lines) })
          : a.resized
            ? t('ask.attResized', { from: formatBytes(a.resized.from), to: formatBytes(a.resized.to) })
            : formatBytes(a.bytes),
      }))}
      onAddFiles={addFiles}
      // The dock's chat runs on the engine's own computer: a screenshot comes from there, whatever the page beside it shows.
      screenshot={{ chat: `dock|${dockId(eng)}|${shotChat.n}`, target: shotTarget, computer, room: A.IMG_MAX - att.items.filter((x) => x.kind === 'image').length, max: A.IMG_MAX, noTarget: t('ask.shotNoServer', { computer }) }}
      onRemoveAttachment={(id) => eng.unattach(id)}
      // Stop is drawn once, at the end of the working bar (or the Needs-you bar) under the transcript (DockSession), as the AI page
      // draws it: never a second one in the box.
      stop={null}
      auto={snap.auto.cap && !sees ? { shown, busy: snap.auto.busy || !!held, onChange: (v) => (v ? setAskOn(true) : setAuto(false)) } : null}
      flash={flash}
      onTyping={onTyping}
      mentions={mentions}
      before={before}
    />
    <ConfirmDialog
      overlayId="ask-auto-confirm"
      isOpen={askOn}
      onOpenChange={setAskOn}
      title={t('ask.autoConfirmTitle')}
      body={t('ask.autoConfirmBody')}
      confirmLabel={t('ask.autoConfirmGo')}
      onConfirm={() => { setAskOn(false); setAuto(true); }}
    />
    <ConfirmDialog
      overlayId="ask-clear-chat"
      isOpen={clearAsk !== null && clearAsk.chat === qKey && isClear}
      onOpenChange={(o) => { if (!o) setClearAsk(null); }}
      tone="danger"
      title={t('ask.clearChatTitle')}
      body={t('ask.clearChatBody')}
      confirmLabel={t('ask.clearChatGo')}
      onConfirm={() => { setClearAsk(null); if (isClear) send(clearAsk?.anyway, true); }}
    />
    </>
  );
}

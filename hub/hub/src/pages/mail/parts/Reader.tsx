// The reader: one conversation (or one message), each message with its sender facts, checks, warnings, quick-copy codes
// and links, the body (text, or the formatted view in the sandboxed MailFrame with pictures blocked until Show pictures),
// attachments and, for sent mail, its delivery. Opening a message marks it read only when the caller may (a mailbox
// whose access is not known yet is never marked). Every write it makes shows its own band while its answer is unknown.
// A report never blocks anyone by itself: blocking the sender is the person's own choice in the report dialog.
import { downloadApi, hostEnv, isStandalone, useMailSummary } from '@core';
import {
  Band, Button, Checkbox, CodeBlock, ConfirmDialog, CopyField, DetailPage, Disclosure, Facts, Icon, IconButton, InfoTip, ItemList, MailFrame, Notice, RadioGroup, RowNote, SrOnly, StatusPill, SubSection, TextButton, When,
  Row, Stack, TextField, formatBytes, formatDateTime, formatNumber, showErrorToast, showToast, useContainerNarrow, useDetailPane, useDrawerParam, useSearchParam, useShellData, useStrings, type Fact, type ItemProps, type MenuEntry, type SectionState, type Translate,
} from '@kit';
import { Fragment, createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { InvalidMailViewLink, batchesOf, source, useAllPages, useThread, useWrite, viewLink, type MsgRef, type MsgSet, type ReportVars } from '../data';
import {
  REPORT_KINDS, REPORT_NOTE_MAX, SENDER_FLAGS, arrivalOf, arrivalShown, attachmentMark, blockedKey, catchAllArrival, dataOf, domainOfAddress, isSafeLink, openedMessage, recipientParts, replyAllAdds, savedFileName, sendMoving, sendTone, sendUnknown, senderWarnings, sendingMode, unreadInFolder, heldFor,
  type Address, type AuthResult, type BatchAction, type Domain, type BatchItemResult, type Folder, type MessageDetail, type MessageRow, type ReportKind, type Send,
} from '../logic';
import { routes } from '../routes';
import strings from '../strings.en.json';
import { manageOff, sendOff } from './access.pure';
import { HeldWrites, receiveOnlyText, roleAllows, tell, useFreeServerWay, useMailCtx, when } from './common';
import { InlineReply, answeredKey, useComposeWrites, useInlineAnswer, type SentReply } from './Compose';
import { SendPill } from './MailList';
import s from './Reader.module.css';
import { MailIdentity } from './MailIdentity';

/** Direction controls (bidi embeddings, overrides, isolates and marks). */
const BIDI = /[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;
/** The SPF, DKIM and DMARC results the page has words for; any other reads as not checked. */
const AUTH_RESULTS = ['pass', 'fail', 'softfail', 'neutral', 'none', 'temperror', 'permerror'] as const satisfies readonly AuthResult[];
const authResult = (v: string): AuthResult | 'other' => (AUTH_RESULTS as readonly string[]).includes(v) ? (v as AuthResult) : 'other';
/** A failed check is danger; a result that leans towards failing (softfail) or a check the sender's setup broke is warn. */
function checkTone(v: string): 'ok' | 'danger' | 'warn' | 'neutral' {
  const r = authResult(v);
  return r === 'pass' ? 'ok' : r === 'fail' ? 'danger' : r === 'softfail' || r === 'temperror' || r === 'permerror' ? 'warn' : 'neutral';
}
/** The AI filter's own words from a reason (`ai: "…"`), without the quotes and direction controls; null for any other reason. */
function aiNote(reason: string): string | null {
  if (!reason.startsWith('ai:')) return null;
  const words = reason.slice(3).trim();
  return (words.length >= 2 && words.startsWith('"') && words.endsWith('"') ? words.slice(1, -1) : words).replace(BIDI, '').trim();
}

/** `folder`: the folder the list shows; a conversation opens on its newest email there and marks that folder's unread
 *  emails read. */
export function Reader({ id, row, threads, folder, onClose }: { id: string; row: MessageRow | undefined; threads: boolean; folder?: Folder; onClose: () => void }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const summary = useMailSummary();
  const [mb, rest] = [id.slice(0, id.indexOf('/')), id.slice(id.indexOf('/') + 1)];
  // Every page of the conversation: the email it opens on (the newest in the folder the list shows) may be on the last.
  const thread = useThread(mb, rest, { enabled: threads });
  const list: readonly MessageRow[] | undefined = threads ? thread.data : row ? [row] : [{ key: id, mailboxId: mb, messageId: rest } as MessageRow];
  const gone = threads && (thread.error as { status?: number } | null)?.status === 404;
  const state: SectionState = !threads || thread.data
    ? { kind: 'ready' }
    : thread.error
      ? { kind: 'failed', error: thread.error, onRetry: () => void thread.refetch() }
      : { kind: 'loading', rows: 6 };
  const msgs = list ?? [];
  // One message is open at a time (the one in ?m=, else the newest in the folder the list shows, else the newest); the
  // conversation's other messages are rows that open it.
  const [pickedP, setPicked] = useSearchParam('m');
  const picked = typeof pickedP === 'string' ? pickedP : undefined;
  // An answer written under the open email keeps that email open while it is written: a newer email the read brings
  // in the meantime does not take its place (the form, its words and its files would go with it, unasked). Once the
  // form has closed it stays open too (the answers come back under the email just answered, and the newer one stands
  // after it), until the person opens another email of the conversation (another conversation is another Reader).
  // Only an answer begun on the open email pins it; a link to another email's answer opens as before.
  const [replyP] = useDrawerParam('reply');
  const [fwdP] = useDrawerParam('fwd');
  const answering = answeredKey(replyP ?? fwdP);
  const natural = openedMessage(msgs, folder, picked);
  const [pin, setPin] = useState<string | null>(null);
  const pinNow = picked !== undefined ? null
    : answering === null ? pin
      : pin === answering ? pin : natural && keyOf(natural) === answering ? answering : null;
  if (pinNow !== pin) setPin(pinNow);
  const pinned = pinNow !== null ? msgs.find((m) => keyOf(m) === pinNow) : undefined;
  const open = pinned ?? natural;
  // Opening a conversation reads it: its other unread emails in this folder are marked read too (the open one marks
  // itself), once, where the person may mark them (the read right and edit rights on the mailbox, on an account that
  // takes changes), in batches the API takes.
  const markAll = useWrite<{ items: readonly MsgRef[]; action: BatchAction }, readonly BatchItemResult[]>('batch');
  const markedAll = useRef(false);
  const role = ctx.mailboxes?.find((x) => x.id === mb)?.role;
  const toMark = threads && thread.complete && thread.data ? unreadInFolder(thread.data, folder, open?.messageId) : [];
  // The once is spent on the first full read of the conversation where marking is allowed, even with nothing to mark: a
  // later Mark unread from the list then stays unread while the conversation is open.
  const threadKnown = threads && thread.complete;
  useEffect(() => {
    if (markedAll.current || !threadKnown || role === undefined || !ctx.canRead || ctx.stopped !== undefined || !roleAllows(role, 'edit')) return;
    markedAll.current = true;
    if (toMark.length === 0) return;
    void (async () => {
      let marked = false;
      for (const part of batchesOf(toMark.map((m) => ({ mb: m.mailboxId, mid: m.messageId })))) {
        if ((await markAll.run({ items: part, action: 'read' })).outcome !== 'done') break;
        marked = true;
      }
      if (marked) summary.refetch();
    })();
  }, [threadKnown, toMark.length, role, ctx.canRead, ctx.stopped]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opened conversation
  // The conversation and its open email, told to the page's compose host: a reply to the open email is written here,
  // under the conversation; once another email is open, a form written here for an earlier one is closed.
  const cw = useComposeWrites();
  const setConvo = cw?.setConvo;
  const keysSig = msgs.map(keyOf).join(' ');
  const activeKey = open ? keyOf(open) : '';
  useEffect(() => {
    if (setConvo && activeKey) setConvo({ keys: new Set(keysSig.split(' ')), active: activeKey });
  }, [setConvo, keysSig, activeKey]);
  useEffect(() => () => setConvo?.(null), [setConvo]);
  // A reply sent from here shows at once as the conversation's last email, until the conversation's read has it (the
  // same send id). Still missing after the read its send made, it is read once more 3 s later; then the row says it waits.
  const inConvo = new Set(keysSig.split(' '));
  const pending = threads ? (cw?.sent ?? []).filter((x) => inConvo.has(answeredKey(x.target) ?? '') && !(x.sendId !== null && msgs.some((m) => m.sendId === x.sendId))) : [];
  const pendingSig = pending.map((x) => x.sendId ?? String(x.at)).join(' ');
  const [waited, setWaited] = useState('');
  useEffect(() => {
    if (!pendingSig) return;
    const timer = setTimeout(() => void thread.refetch().finally(() => setWaited(pendingSig)), 3000);
    return () => clearTimeout(timer);
  }, [pendingSig]); // eslint-disable-line react-hooks/exhaustive-deps -- once per new reply
  const ours = threads ? (cw?.sent ?? []).filter((x) => inConvo.has(answeredKey(x.target) ?? '')) : [];
  const latest = ours[ours.length - 1];
  const fresh = latest && Date.now() - latest.at < REVEAL_MS ? latest : undefined;
  const title = row?.subject || openedMessage(msgs, folder, undefined)?.subject || t('reader.noSubject');
  const head: Head = {
    title, messages: msgs, select: setPicked, picked, threaded: threads, pending,
    waiting: pendingSig !== '' && waited === pendingSig, refresh: () => void thread.refetch(),
    fresh, revealed: cw?.revealed ?? NO_REVEALED, wentSeen: cw?.wentSeen ?? NO_WENT_SEEN, sends: ours,
  };
  if (gone) return <Gone head={head} onClose={onClose} />;
  if (!open || state.kind !== 'ready') return <DetailPage header={{ title }} state={state} />;
  // With the email the conversation opens on (none older picked), a move takes every email of the conversation in this
  // folder, as the list's bulk moves do; an older email that was picked moves alone. A conversation read only in part
  // may have newer emails the read left out: there, the open email moves alone too, and a notice says so.
  const whole = threads && thread.complete && openedMessage(msgs, folder, undefined)?.messageId === open.messageId && (folder === undefined || open.folder === folder);
  const here = whole ? msgs.filter((m) => m.folder === open.folder).map((m) => ({ mb: m.mailboxId, mid: m.messageId })) : [];
  return (
    <Message
      key={open.key}
      ref_={{ mb: open.mailboxId, mid: open.messageId }}
      head={head}
      onClose={onClose}
      marks={markAll}
      convo={here.length > 1 ? here : []}
      sentLink={!threads && folder === 'sent'}
      partial={threads && thread.partial}
    />
  );
}

/** An old link to a Sent conversation (Sent now lists emails, so its id names no email): the conversation's newest Sent
 *  email opens in its place, the link replaced. A conversation with no Sent email, or none at all, is gone; a read that
 *  failed otherwise (offline, the server, the limit) can be tried again. A conversation read only in part opens its
 *  newest Sent email read, with the notice that only part could be loaded (the link kept, so the notice stays); with
 *  no Sent email in that part, it says where the email still is. */
function SentThread({ mb, tid, head, onClose }: { mb: string; tid: string; head: Head; onClose: () => void }) {
  const t = useStrings(strings);
  const [, setSel] = useSearchParam('sel');
  const q = useThread(mb, tid);
  const sent = q.data?.filter((m) => m.folder === 'sent') ?? [];
  const newest = sent[sent.length - 1];
  useEffect(() => {
    if (newest) setSel(`${newest.mailboxId}/${newest.messageId}`, { replace: true });
  }, [newest?.mailboxId, newest?.messageId]); // eslint-disable-line react-hooks/exhaustive-deps -- once the conversation is read
  if (q.partial && !newest) {
    return <DetailPage header={{ title: head.title }} state={{ kind: 'notHere', icon: 'inbox', title: t('reader.partialNone'), body: t('reader.partialNoneBody'), action: { id: 'back', label: t('reader.back'), onPress: onClose, dismiss: true } }} />;
  }
  if ((q.error as { status?: number } | null)?.status === 404 || (q.data && !newest)) return <Gone head={head} onClose={onClose} />;
  if (q.error) return <DetailPage header={{ title: head.title }} state={{ kind: 'failed', error: q.error, onRetry: () => void q.refetch() }} />;
  return <DetailPage header={{ title: head.title }} state={{ kind: 'loading', rows: 6 }} />;
}

function Gone({ head, onClose }: { head: Head; onClose: () => void }) {
  const t = useStrings(strings);
  return <DetailPage header={{ title: head.title }} state={{ kind: 'notHere', icon: 'inbox', title: t('reader.gone'), body: t('reader.goneBody'), action: { id: 'back', label: t('reader.back'), onPress: onClose, dismiss: true } }} />;
}

/** The decisions an AI filter or a webhook answers (keep, spam, quarantine, delete, wake). `wake` keeps the email in
 *  the Inbox and records the word: nobody is notified and nothing is started. */
// `timeout`: a strict AI filter that did not answer in time (the mailbox's timeout setting applied); `unavailable`: a
// strict AI filter that applies but could not run. Neither is a decision.
const VERDICT_ACTIONS = ['keep', 'spam', 'quarantine', 'delete', 'wake', 'timeout', 'unavailable'] as const;

/** `threaded`: a conversation (not one email alone). `pending`: replies sent from here that its read has not yet, shown
 *  last; `waiting`: they are still missing after a second read; `refresh` reads the conversation again. `fresh`: the
 *  reply sent from here a moment ago, brought into view once (`revealed`: the page's sends already brought into view).
 *  `sends`: every reply sent from here to this conversation (their state stays said once the read has them).
 *  `wentSeen`: when the page first saw each of them as sent (its "Sent" is said for a moment from then). */
type Head = {
  title: string; messages: readonly MessageRow[]; select: (mid: string) => void; picked: string | undefined;
  threaded: boolean; pending: readonly SentReply[]; waiting: boolean; refresh: () => void;
  fresh: SentReply | undefined; revealed: Set<string>; wentSeen: Map<string, number>; sends: readonly SentReply[];
};

const keyOf = (m: { mailboxId: string; messageId: string }): string => `${m.mailboxId}/${m.messageId}`;
/** A sent reply's mark on its card (`data-send`): its send id, else when it was sent. */
const sendMark = (sendId: string | null, at: number): string => sendId ?? `at:${at}`;
/** How long after its send a reply is still brought into view when its card first shows. */
const REVEAL_MS = 30_000;
/** How long after an answer form under the conversation closes its moves take no press (longer than a double press). */
const MOVE_SETTLE_MS = 600;
/** Outside the page's compose scope nothing was sent from here. */
const NO_REVEALED = new Set<string>();
/** Outside a ComposeScope there are no sends from here (SentCard writes only for its own), so this stays empty. */
const NO_WENT_SEEN = new Map<string, number>();
/** The plain view of a sent reply never makes a link (MailFrame `plain`). */
const noMint = (): Promise<string> => Promise.reject(new Error('plain view'));

/** Whether the reading column is under 480 px (Reader.module.css's `conversation` container): every mark is small. */
const NarrowColumn = createContext(false);
// A provider by name: the page's static checks follow its children as the page's own.
const NarrowColumnProvider = NarrowColumn.Provider;

/** A sender's mark in the column kept for it (its width: Reader.module.css): a received email's large mark, a sent reply's small
 *  one centred in the same width; small in a narrow column. */
function Lane({ address, name = null, small = false }: { address: string; name?: string | null; small?: boolean }) {
  const narrow = useContext(NarrowColumn);
  return <span className={s.lane}><MailIdentity address={address} name={name} small={small || narrow} /></span>;
}

/** Show the people who wrote, in conversation order. Never combine two different senders with the same display name. */
function Participants({ messages }: { messages: readonly MessageRow[] }) {
  const t = useStrings(strings);
  const writers = new Map<string, string>();
  for (const m of messages) {
    if (m.from) writers.set(m.from.toLowerCase(), m.fromName || m.from);
  }
  const names = [...writers.values()];
  return (
    <span className={s.participants}>
      <bdi className={s.names}>{names.slice(0, 3).map((name) => `\u2068${name}\u2069`).join(', ')}</bdi>
      {names.length > 3 && <bdi>{t('list.others', { others: formatNumber(names.length - 3) })}</bdi>}
      {/* A conversation counts its emails; one email alone has nothing to count. */}
      {messages.length > 1 && <SrOnly>{t('reader.thread')}</SrOnly>}
      {messages.length > 1 && <bdi className={s.count}>{t('reader.count', { count: messages.length })}</bdi>}
    </span>
  );
}

/** Who a sent email went to, as its rows say it: "me to …" (the first address, "+N" for the others, Bcc marked). */
function meTo(t: Translate<typeof strings>, m: Pick<MessageRow, 'recipients'>): string {
  const sent = recipientParts(m);
  if (!sent) return t('reader.meTo', { who: t('list.toUnknown') });
  const first = sent.bcc ? t('list.bccFirst', { first: sent.first }) : sent.first;
  return t('reader.meTo', { who: sent.others ? t('list.fromMore', { first, others: formatNumber(sent.others) }) : first });
}

function Summary({ m, onOpen, focusRef }: { m: MessageRow; onOpen: () => void; focusRef?: React.Ref<HTMLButtonElement> }) {
  const t = useStrings(strings);
  const who = m.folder === 'sent' ? meTo(t, m) : m.fromName || m.from || t('reader.noSender');
  return (
    // The spaces between the parts are for the terminal, which draws the row as one line of text (the web's flex row
    // drops white space and keeps its gap). The files mark is a labelled icon, as on the list's rows: the terminal
    // draws an unlabelled word icon as nothing, which left the files unsaid and two spaces in their place.
    <TextButton literal look="row" className={s.summary} onPress={onOpen} aria-expanded={false} ref={focusRef}>
      <MailIdentity address={m.from} name={m.fromName} small />{' '}
      <bdi className={s.writer}>{who}</bdi>{' '}
      {m.unread && <><Icon name="mail" size="sm" /><SrOnly>{t('col.unreadMark')}</SrOnly>{' '}</>}
      {m.attachments && <><Icon name="paperclip" size="sm" label={t('col.attMark')} />{' '}</>}
      {m.folder === 'trash' && <><bdi>{t('reader.inTrash')}</bdi>{' '}</>}
      <bdi className={s.snippet}>{m.snippet}</bdi>{' '}
      <When at={m.at} />
      <SrOnly>{formatDateTime(m.at)}</SrOnly>
      <Icon name="chevron-down" size="sm" />
    </TextButton>
  );
}

const SUMMARY_BATCH = 20;

/** A sent reply drawn whole under the open email, read only: the conversation's newest email when it is the person's
 *  own and comes after the open one (`row`, its words read once; its snippet until then), or a reply just sent from here
 *  that the conversation's read has not yet (`pending`: its words as typed and the state its send was accepted in). A
 *  press on its "me to …" opens it (a row only). Neither mounts the open email's controls or marks anything read.
 *  A reply sent from here (`pending`, or `known` once the read has it) keeps its send's state beside its date, read
 *  again while it moves: queued, held or retrying stay said (held and the troubled ones with their words); a send that
 *  went is said only for a moment after it was sent. Its typed words stand in until the email's own are read, and a
 *  reply of files alone says so. */
function SentCard({ row, pending, known, onOpen, waiting = false, refresh, wentSeen }: {
  row?: MessageRow; pending?: SentReply; known?: SentReply; onOpen?: () => void; waiting?: boolean; refresh?: () => void;
  wentSeen: Map<string, number>;
}) {
  const t = useStrings(strings);
  const narrow = useContext(NarrowColumn);
  const detail = source.useQuery<MessageDetail, MsgRef & { headers?: boolean }>('message', { mb: row?.mailboxId ?? '', mid: row?.messageId ?? '', headers: false }, { enabled: row !== undefined });
  const mine = pending ?? known;
  const [moving, setMoving] = useState(false);
  const live = source.useQuery<Send, string>('sendOne', mine?.sendId ?? '', { enabled: Boolean(mine?.sendId), refetchInterval: moving ? 30_000 : false });
  const sendState = live.data?.state ?? mine?.state ?? null;
  useEffect(() => setMoving(sendState !== null && sendMoving(sendState)), [sendState]);
  // A send that went is said for REVEAL_MS from when the reader first saw it go, then no more (a past reply needs no
  // mark; one still queued at the first read still shows Sent when it goes). That moment is the page's (`wentSeen`), so
  // a card mounted again (the conversation reopened, another of its emails picked) does not say it again.
  const mark = mine ? sendMark(mine.sendId, mine.at) : '';
  const [wentAt, setWentAt] = useState<number | null>(() => (mark ? wentSeen.get(mark) ?? null : null));
  useEffect(() => {
    if (sendState !== 'sent' || !mark || wentAt !== null) return;
    const first = wentSeen.get(mark) ?? Date.now();
    wentSeen.set(mark, first);
    setWentAt(first);
  }, [sendState, mark, wentAt, wentSeen]);
  const [, setAged] = useState(0);
  useEffect(() => {
    if (wentAt === null) return;
    const left = wentAt + REVEAL_MS - Date.now();
    if (left <= 0) return;
    const timer = setTimeout(() => setAged((x) => x + 1), left + 50);
    return () => clearTimeout(timer);
  }, [wentAt]);
  const said = sendState !== null && !(wentAt !== null && Date.now() - wentAt >= REVEAL_MS);
  const who = row ? meTo(t, row) : t('reader.meTo', { who: (pending?.to ?? []).join(', ') || t('list.toUnknown') });
  const at = row?.at ?? pending?.at ?? 0;
  const words = detail.data?.text?.trim() ? detail.data.text : mine?.text.trim() ? mine.text : (row?.snippet ?? '');
  const files = detail.data?.attachmentList.length ?? mine?.files ?? 0;
  const from = row?.from ?? '';
  const name = <bdi className={s.name}>{who}</bdi>;
  return (
    <>
      <div className={s.byline}>
        {/* Its name is the press that opens it: an action that reads as text, named by what it shows. */}
        <Row gap={narrow ? 2 : 3}>
          <Lane address={from} small />
          {row && onOpen ? <TextButton literal onPress={onOpen}>{name}</TextButton> : name}
        </Row>
        <Row gap={2} wrap>
          {said && (live.data ? <SendPill send={live.data} /> : <StatusPill tone={sendTone(sendState)} dot>{t(`send.state.${sendState}` as never)}</StatusPill>)}
          <span className={s.date}><When at={at} text={formatDateTime(at)} /></span>
        </Row>
      </div>
      <div className={s.sentBody}>
        {said && sendState === 'held' && <Notice level="calm">{t('compose.sentHeld')}</Notice>}
        {/* Partly delivered: the card lists no recipients, so its sentence says where to see them. */}
        {said && sendState === 'partially_failed' && <Notice level="calm">{t('reader.sentPartly')}</Notice>}
        {said && (sendState === 'deferred' || sendState === 'bounced' || sendState === 'failed') && <Notice level="calm">{t(live.data && sendUnknown(live.data) ? 'delivery.what.unconfirmed' : `delivery.what.${sendState}`)}</Notice>}
        {!words.trim() && files > 0
          ? <Notice level="calm">{t('attach.title', { count: files })}</Notice>
          : <MailFrame plain mint={noMint} title={who} text={words} />}
        {pending && waiting && (
          <Row wrap gap={2}>
            <Notice level="calm">{t('reader.waitingForCopy')}</Notice>
            {refresh && <Button size="sm" variant="ghost" icon="reload" onPress={refresh}>{t('reader.refreshThread')}</Button>}
          </Row>
        )}
      </div>
    </>
  );
}

/** Only the selected message mounts its read and write controls. Keeping that card in time order also keeps ?m=,
 * Back, permission checks, read receipts and the scope of moves attached to exactly the email being read. The newest
 * email, when it is the person's own and comes after the open one, is drawn whole (read only: SentCard), as is a reply
 * just sent from here. `answers` close the conversation's card, after its last email; `after` (the reply being written
 * in their place) follows the card. */
function Conversation({ head, current, children, answers, after }: { head: Head; current: string; children: ReactNode; answers?: ReactNode; after?: ReactNode }) {
  const t = useStrings(strings);
  const active = useRef<HTMLDivElement>(null);
  const column = useRef<HTMLDivElement>(null);
  const narrow = useContainerNarrow(480, column);
  const index = head.messages.findIndex((m) => m.messageId === current);
  // Bound the cost of opening very long threads. This only limits the folded rows drawn, never the
  // conversation used for marking, moving or resolving a direct link. Focus the first newly exposed row.
  const [range, setRange] = useState({ before: SUMMARY_BATCH, after: SUMMARY_BATCH, focus: -1 });
  const firstRevealed = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (range.focus >= 0) firstRevealed.current?.focus();
  }, [range]);
  const lastAt = head.messages.length - 1;
  const newest = head.messages[lastAt];
  // The newest email stays in sight below the open one: a later-emails reveal stands before it when others are hidden.
  const start = Math.max(0, index - range.before);
  const end = Math.min(head.messages.length, index + 1 + range.after);
  const keepNewest = end < head.messages.length && newest !== undefined;
  const hiddenLater = keepNewest ? head.messages.slice(end, lastAt) : [];
  // A reply just sent from here (head.fresh) shows once, focused and brought into view with what follows it (the
  // answers), never again: its card is found by its send id, whether it is still the just-sent one or the read has it.
  const listRef = useRef<HTMLDivElement>(null);
  const toReveal = useRef<HTMLElement | null>(null);
  const freshKey = head.fresh ? sendMark(head.fresh.sendId, head.fresh.at) : '';
  useLayoutEffect(() => {
    if (!freshKey || head.revealed.has(freshKey)) return;
    const el = [...(listRef.current?.querySelectorAll<HTMLElement>('[data-send]') ?? [])].find((x) => x.dataset.send === freshKey);
    if (!el) return;
    head.revealed.add(freshKey);
    el.focus({ preventScroll: true });
    toReveal.current = el;
  });
  // Once the form has closed and the answers stand in its place: the reply and the answers under it come into view (a
  // reply taller than most of the view shows from its byline). The card keeps its node when the read brings the reply.
  const hasAnswers = answers !== undefined && answers !== null;
  useEffect(() => {
    const el = toReveal.current;
    if (!el || !hasAnswers) return;
    toReveal.current = null;
    requestAnimationFrame(() => {
      if (!el.isConnected) return;
      const tall = el.getBoundingClientRect().height > window.innerHeight * 0.6;
      const end = el.closest(`.${s.thread}`)?.querySelector<HTMLElement>('[data-answers]') ?? el;
      (tall ? el : end).scrollIntoView?.({ block: tall ? 'start' : 'end' });
    });
  }, [hasAnswers, freshKey]);
  const more = (earlier: boolean) => {
    // With the newest kept in sight, only the emails between hide (none: no reveal).
    const hidden = earlier ? head.messages.slice(0, start) : keepNewest ? hiddenLater : head.messages.slice(end);
    if (!hidden.length) return null;
    const reveal = () => setRange(earlier
      ? { ...range, before: range.before + SUMMARY_BATCH, focus: Math.max(0, start - SUMMARY_BATCH) }
      : { ...range, after: range.after + SUMMARY_BATCH, focus: end });
    return (
      <div role="listitem" className={s.quiet}>
        <TextButton literal look="row" className={`${s.summary} ${s.reveal}`} onPress={reveal}>
          <Icon name={earlier ? 'chevron-up' : 'chevron-down'} size="sm" />
          {t(earlier ? 'reader.earlier' : 'reader.later')}
          <bdi>{t('reader.count', { count: hidden.length })}</bdi>
          {hidden.some((m) => m.attachments) && <><Icon name="paperclip" size="sm" /><SrOnly>{t('col.attMark')}</SrOnly></>}
        </TextButton>
      </div>
    );
  };
  useEffect(() => {
    if (head.picked === current) active.current?.focus({ preventScroll: true });
    if (index > 2 || head.picked === current) active.current?.scrollIntoView?.({ block: 'start' });
  }, [index, head.picked, current]);
  const drawn = [...head.messages.slice(start, end).map((m, offset) => ({ m, at: start + offset })), ...(keepNewest ? [{ m: newest, at: lastAt }] : [])];
  // A sent email's card keeps one key from the moment it was sent to its arrival in the read, so it never redraws.
  const cardKey = (sendId: string | null, fallback: string) => (sendId ? `sent:${sendId}` : fallback);
  // One list of children, so a sent reply's card moves from "just sent" to the read's own row without redrawing.
  const rows: ReactNode[] = drawn.map(({ m, at }) => m.messageId === current ? (
    <div key={m.key} className={s.message} ref={active} tabIndex={-1} role="listitem" aria-current="true">
      {children}
    </div>
  ) : at === lastAt && at > index && m.folder === 'sent' && head.threaded ? (
    <div key={cardKey(m.sendId, m.key)} className={s.sent} role="listitem" tabIndex={-1} data-send={m.sendId ?? undefined}>
      <SentCard row={m} known={head.sends.find((x) => x.sendId !== null && x.sendId === m.sendId)} onOpen={() => head.select(m.messageId)} wentSeen={head.wentSeen} />
    </div>
  ) : (
    <div key={m.key} role="listitem" className={s.quiet}>
      <Summary m={m} onOpen={() => head.select(m.messageId)} focusRef={at === range.focus ? firstRevealed : undefined} />
    </div>
  ));
  // Later emails hidden: their reveal stands just before the newest, which stays drawn.
  if (keepNewest) rows.splice(rows.length - 1, 0, <Fragment key="later">{more(false)}</Fragment>);
  for (const x of head.pending) {
    rows.push(
      <div key={cardKey(x.sendId, `sent:${x.at}`)} className={s.sent} role="listitem" tabIndex={-1} data-send={sendMark(x.sendId, x.at)}>
        <SentCard pending={x} waiting={head.waiting} refresh={head.refresh} wentSeen={head.wentSeen} />
      </div>,
    );
  }
  return (
    <div className={s.thread} ref={column}>
      <NarrowColumnProvider value={narrow}>
        <Stack gap={3}>
          <div className={s.card}>
            <div ref={listRef} className={s.conversation} role="list" aria-label={t('reader.thread')}>
              {more(true)}
              {rows}
            </div>
            {answers}
          </div>
          {after}
        </Stack>
      </NarrowColumnProvider>
    </div>
  );
}

type Marks = ReturnType<typeof useWrite<{ items: readonly MsgRef[]; action: BatchAction }, readonly BatchItemResult[]>>;

/** `convo`: every email of the open conversation in this folder (two or more), which a move takes together; empty, a
 *  move takes the open email alone. `sentLink`: Sent's reader, where an id that names no email may be an old link to a
 *  conversation. `partial`: the email's conversation could be read only in part (a notice says so). */
function Message({ ref_, head, onClose, marks, convo, sentLink, partial = false }: { ref_: MsgRef; head: Head; onClose: () => void; marks: Marks; convo: readonly MsgRef[]; sentLink: boolean; partial?: boolean }) {
  const t = useStrings(strings);
  const q = source.useQuery<MessageDetail, MsgRef & { headers?: boolean }>('message', { ...ref_, headers: false });
  const m = q.data;
  if (m) return <MessageBody m={m} head={head} onClose={onClose} marks={marks} convo={convo} partial={partial} />;
  if ((q.error as { status?: number } | null)?.status === 404) {
    return sentLink ? <SentThread mb={ref_.mb} tid={ref_.mid} head={head} onClose={onClose} /> : <Gone head={head} onClose={onClose} />;
  }
  const state: SectionState = q.error ? { kind: 'failed', error: q.error, onRetry: () => void q.refetch() } : { kind: 'loading', rows: 4 };
  return (
    <DetailPage className={s.reader} titleWraps header={{ title: head.title, subtitle: head.messages.length > 1 ? <Participants messages={head.messages} /> : undefined }}>
      <Conversation head={head} current={ref_.mid}>
        <SubSection title={t('reader.message')} state={state} />
      </Conversation>
    </DetailPage>
  );
}

type SenderRuleVars = { mailbox?: string; list: 'block' | 'allow'; match: 'address' | 'domain'; value: string };

/** Where a move took the email, as its toast says it. */
type Moved = 'inbox' | 'archive' | 'spam' | 'trash' | 'purged' | 'restored';
/** A move out of this folder: a batch action, or `inbox` (the batch call has none; each email's own folder change). */
type MoveOut = 'archive' | 'inbox' | 'spam' | 'not_spam' | 'trash' | 'restore';
const MOVED: Record<MoveOut, Exclude<Moved, 'purged'>> = { archive: 'archive', inbox: 'inbox', spam: 'spam', not_spam: 'inbox', trash: 'trash', restore: 'restored' };

/** A blocked send's reason (`<by>:<reason_code>`, or a bare code) in the page's words: the API's code is never shown. */
function blockedWords(t: Translate<typeof strings>, reason: string): string {
  if (blockedKey(reason) === 'send.blocked.ai_filter_quota') return t('delivery.quotaUsed');
  const by = reason.includes(':') ? reason.slice(0, reason.indexOf(':')) : '';
  return t(by === 'ai_filter' ? 'delivery.blockedBy.ai_filter' : by === 'presend_hook' ? 'delivery.blockedBy.presend_hook' : 'delivery.blockedBy.policy');
}

function MessageBody({ m, head, onClose, marks, convo, partial }: { m: MessageDetail; head: Head; onClose: () => void; marks: Marks; convo: readonly MsgRef[]; partial: boolean }) {
  const t = useStrings(strings);
  const ctx = useMailCtx();
  const pane = useDetailPane();
  const summary = useMailSummary();
  const role = ctx.mailboxes?.find((x) => x.id === m.mailboxId)?.role;
  const known = role !== undefined;
  const ref = { mb: m.mailboxId, mid: m.messageId };
  const set = useWrite<MsgSet>('messageSet');
  const trash = useWrite<MsgRef & { permanent?: boolean }>('messageTrash');
  const restore = useWrite<MsgRef>('messageRestore');
  const report = useWrite<ReportVars>('report');
  const rule = useWrite<SenderRuleVars>('senderRuleAdd');
  const moves = useWrite<{ items: readonly MsgRef[]; action: BatchAction }, readonly BatchItemResult[]>('batch');
  const [pictures, setPictures] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  const [frameError, setFrameError] = useState<unknown>(null);
  const details = useRef<HTMLButtonElement>(null);
  const [expanded, setExpanded] = useState(Boolean(m.sendId || m.headers));
  const [showHeaders, setShowHeaders] = useState(false);
  // Read headers independently. Loading or retrying them must not tear down the body, reset picture consent,
  // or mark a message read a second time.
  const headersQuery = source.useQuery<MessageDetail, MsgRef & { headers: boolean }>('message', { ...ref, headers: true }, { enabled: showHeaders && !m.headers });
  const headers = m.headers ?? headersQuery.data?.headers;
  const headerState: SectionState = headers || headersQuery.data ? { kind: 'ready' } : headersQuery.error
    ? { kind: 'failed', error: headersQuery.error, onRetry: () => void headersQuery.refetch() }
    : { kind: 'loading', rows: 2 };
  const revealHeaders = () => {
    setExpanded(true);
    setShowHeaders(true);
    // Let the menu restore its trigger and the disclosure lay out its contents before moving focus.
    if (hostEnv().browserPage !== true) return details.current?.focus();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      details.current?.focus({ preventScroll: true });
      details.current?.scrollIntoView?.({ block: 'start' });
    }));
  };
  // The server refused pictures (no image proxy there): the view is asked again without them, and the band says so.
  const [proxyOff, setProxyOff] = useState(false);
  const [purge, setPurge] = useState(false);
  const [blockDomain, setBlockDomain] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [, openReply] = useDrawerParam('reply');
  const [, openFwd] = useDrawerParam('fwd');
  const reply = `${m.mailboxId}/${m.messageId}`;
  const marked = useRef(false);
  // A mailbox whose access is not known yet (not read yet) allows nothing here.
  const mayEdit = known && ctx.canManage && roleAllows(role, 'edit');
  const maySend = known && ctx.canSend && roleAllows(role, 'edit');
  const mayDelete = known && ctx.canManage && roleAllows(role, 'delete');
  const mayAllow = known && ctx.canManage && role === 'owner';
  // The person's own sending mode and holds count on every mailbox, one shared with them included (the API checks the
  // sender's own plan as well as the owner's; the owner's own restrictions are the API's to say).
  const smode = sendingMode(ctx.usage);
  const replyOnly = smode === 'reply_only';
  const freeGo = useFreeServerWay();
  // Sending off for the person (receive only, not in the plan, or paused): Reply, Reply all and Forward say so, as
  // Compose would.
  // A hold counts as heldFor says: on a shared mailbox the person's own low-pool pause does not stop a reply.
  const sendingWhy = smode === 'none' ? receiveOnlyText(t, ctx.usage, freeGo) : heldFor(ctx.usage, role) ? t('compose.offHeld') : undefined;
  const mayReply = maySend && sendingWhy === undefined;
  // Marking read or unread needs the read permission and edit rights on the mailbox (a read-level member's view never
  // marks), on an account that takes changes.
  const mayMark = known && ctx.canRead && ctx.stopped === undefined && roleAllows(role, 'edit');
  // The once is spent on the first load where marking is allowed, read or not: a later Mark unread from the list then
  // stays unread while the email is open.
  useEffect(() => {
    if (marked.current || !mayMark) return;
    marked.current = true;
    if (!m.unread) return;
    void set.run({ ...ref, read: true }).then((r) => { if (r.outcome === 'done') summary.refetch(); });
  }, [m.unread, mayMark]); // eslint-disable-line react-hooks/exhaustive-deps -- once per opened message

  const formattedLink = async (): Promise<string> => {
    try {
      return await viewLink(ref, pictures);
    } catch (e) {
      if (!pictures || (e as { code?: unknown } | null)?.code !== 'MAIL_IMAGE_PROXY_NOT_AVAILABLE') throw e;
      setProxyOff(true);
      return viewLink(ref, false);
    }
  };
  // The initial frame and a new tab need separate one-use links. A failed new-tab request keeps the
  // working document. Only replace a frame that is still asking for its first link.
  const mint = async () => {
    const frame = paper.current?.querySelector('[data-mail-frame="minting"]');
    try {
      return await formattedLink();
    } catch (error) {
      if (frame?.isConnected && frame.getAttribute('data-mail-frame') === 'minting') setFrameError(error);
      throw error;
    }
  };
  // Pictures load in the browser's frame only: the terminal draws the text, so it never offers them.
  const picturesHere = !isStandalone() && hostEnv().browserPage === true;
  const canShowPictures = ctx.usage?.imageProxy === true && !proxyOff && picturesHere;
  // A file is saved by the browser: the terminal says where to get it instead of failing quietly.
  const save = async (route: typeof routes.raw | typeof routes.attachment, params: Record<string, string>, name: string) => {
    if (hostEnv().browserPage !== true) {
      showToast({ id: 'mail-download-browser', tone: 'info', title: t('reader.downloadBrowser') /* noDetails: a terminal has no file saving; nothing failed */ });
      return;
    }
    try {
      const f = await downloadApi(route, { params });
      const r = await f.save(name);
      if ('refused' in r) showToast({ id: 'mail-download-refused', tone: 'warn', title: t('reader.downloadFailed'), ...(r.refused === 'TOO_LARGE' ? { body: t('reader.downloadTooBig') } : {}) /* noDetails: the save step refused locally; its code picks the words */ });
    } catch (e) {
      showErrorToast(t('reader.downloadFailed'), e, { retry: { label: t('list.moreAgain'), onAction: () => void save(route, params, name) }, change: false });
    }
  };
  const after = (ok: boolean) => {
    if (ok) summary.refetch();
    return ok;
  };
  // An email that moved out of sight (another folder, deleted): the reader says where it went and closes, so the
  // list (on a phone, the whole screen) shows what is left.
  const left = (where: Moved) => {
    showToast({ id: 'mail-reader-moved', tone: 'ok', title: t(`reader.moved.${where}`) /* noDetails: the move was done as asked; nothing failed */ });
    onClose();
  };
  const gone = (ok: boolean, where: Moved) => {
    if (!after(ok)) return false;
    left(where);
    return true;
  };
  const move = async (folder: 'inbox' | 'archive' | 'spam') => gone(tell(t, t('reader.moveFailed'), await set.run({ ...ref, folder }), () => set.check()), folder);
  // The whole conversation in this folder: in batches, or (to the Inbox, which the batch call has not) one email at a
  // time. The toast counts what moved; emails that did not move are counted too, and the reader stays on an open email
  // that did not. The account's write limit (429) stops the Inbox move: every further write would be refused too, so
  // the rest counts as not moved and the toast says to try again in a minute. An answer that never came, a refused
  // batch or a closed prompt stops it as well: its own toast (or the held band) says so, and no count is toasted.
  const moveAll = async (out: MoveOut) => {
    const movedIds = new Set<string>();
    let notMoved = 0;
    let limited = false;
    let unsure = false;
    if (out === 'inbox') {
      for (const [i, it] of convo.entries()) {
        const r = await set.run({ ...it, folder: 'inbox' });
        if (r.outcome === 'done') movedIds.add(it.mid);
        else if (r.outcome === 'failed' && !r.cancelled && r.status === 429) {
          limited = true;
          notMoved += convo.length - i;
          break;
        } else if (r.outcome === 'failed' && !r.cancelled) notMoved += 1;
        else {
          tell(t, t('reader.moveFailed'), r, () => set.check());
          unsure = true;
          break;
        }
      }
    } else {
      for (const part of batchesOf(convo)) {
        const r = await moves.run({ items: part, action: out });
        if (!tell(t, t('reader.moveFailed'), r)) {
          unsure = true;
          break;
        }
        for (const x of r.data ?? []) if (x.result === 'ok') movedIds.add(x.messageId); else notMoved += 1;
      }
    }
    if (movedIds.size + notMoved === 0) return;
    summary.refetch();
    // Stopped unsure: its own toast (or the held band) said so; a count beside it would contradict it.
    if (!unsure && notMoved > 0) {
      showToast({
        id: 'mail-reader-moved-some', tone: 'warn', title: t('bulk.partial', { count: notMoved, total: movedIds.size + notMoved }),
        ...(limited ? { body: t('bulk.partialLater', { list: m.subject || t('reader.noSubject') }) } : {}),
        /* noDetails: each email the API did not move is counted; they stay in this conversation */
      });
    } else if (!unsure) showToast({ id: 'mail-reader-moved', tone: 'ok', title: t(`reader.movedMany.${MOVED[out]}`, { count: movedIds.size }) /* noDetails: the move was done as asked; nothing failed */ });
    if (movedIds.has(m.messageId)) onClose();
  };
  // A move out of this folder: the conversation's emails here together, else the open email alone.
  const moveOut = async (out: MoveOut) => {
    if (convo.length > 1) return moveAll(out);
    if (out === 'trash') return void gone(tell(t, t('reader.moveFailed'), await trash.run(ref), () => trash.check()), 'trash');
    if (out === 'restore') return void gone(tell(t, t('reader.moveFailed'), await restore.run(ref), () => restore.check()), 'restored');
    if (out === 'not_spam') return notSpam();
    return void (await move(out));
  };
  // Mark unread: the email goes back to unread and the reader closes (left open, it would read as read again).
  const markUnread = async () => {
    if (!after(tell(t, t('reader.markFailed'), await set.run({ ...ref, read: false }), () => set.check()))) return;
    showToast({ id: 'mail-reader-unread', tone: 'ok', title: t('reader.markedUnread') /* noDetails: the change was done as asked; nothing failed */ });
    onClose();
  };
  // Block and allow are this mailbox's own list (its mailbox_id), never the account-wide one.
  const addRule = async (list: 'block' | 'allow', match: 'address' | 'domain') => {
    const value = match === 'address' ? m.from : domainOfAddress(m.from);
    return tell(t, t(list === 'block' ? 'reader.blockFailed' : 'reader.allowFailed'), await rule.run({ mailbox: m.mailboxId, list, match, value }), () => rule.check());
  };
  const blockFrom = async (match: 'address' | 'domain') => {
    if (!(await addRule('block', match))) return;
    // A block moves the email to Spam, except from Trash or Sent (the store never moves those to Spam) and from Spam
    // itself: there, the toast says the block is made, as nothing on screen changes.
    if (m.folder !== 'trash' && m.folder !== 'sent' && m.folder !== 'spam') await move('spam');
    else showToast({ id: 'mail-reader-blocked', tone: 'ok', title: t('reader.blocked', { who: match === 'address' ? m.from : domainOfAddress(m.from) }) /* noDetails: the block was made as asked; nothing failed */ });
  };
  const allowFrom = async () => {
    if ((await addRule('allow', 'address')) && m.folder !== 'inbox') await move('inbox');
  };
  // Not spam: from Spam, the not_spam report (it moves the message back and teaches the filter); from Held, a move.
  const notSpam = async () => {
    if (m.folder === 'spam') gone(tell(t, t('reader.moveFailed'), await report.run({ ...ref, kind: 'not_spam', from: m.folder }), () => report.check()), 'inbox');
    else await move('inbox');
  };
  const inTrash = m.folder === 'trash';
  const why = m.folder === 'held' || m.folder === 'spam';
  // The person's own mail (sent, or from one of their own addresses: a mailbox's, an alias or a throwaway): never theirs
  // to block. Block waits for the account's addresses, read whole: the address list covers every mailbox of the account
  // only in the All realms view (a realm view lists that realm's alone; there is no account-wide read of it), so Block
  // is offered only there, on a key not limited to one realm, after that read answered in full. A failed or capped read
  // offers no Block (Report stays). Read only where Block could be offered.
  const shownRealm = useShellData().realmId;
  const accountWide = !ctx.realmLimited && shownRealm === 'all';
  const addrs = useAllPages<Address, undefined>('addresses', undefined, { enabled: mayDelete && accountWide });
  const from = m.from.toLowerCase();
  const own = m.folder === 'sent' || Boolean(m.sendId) || (ctx.mailboxes ?? []).some((x) => (x.address ?? '').toLowerCase() === from) || (addrs.data ?? []).some((a) => a.address.toLowerCase() === from);
  // An email with no sender address has nobody to block.
  const mayBlock = mayDelete && m.from !== '' && !own && accountWide && addrs.data !== undefined && !addrs.capped;
  // A reply goes to the Reply-To, else the sender (under reply-only sending, the sender): on the person's own email
  // (Sent, or their own message in a conversation) that is themselves, and the server keeps it so. Reply and Reply all
  // are not offered there; Forward is the way to send it on.
  const mine = (a: string): boolean => {
    const x = a.trim().toLowerCase();
    return (ctx.mailboxes ?? []).some((b) => (b.address ?? '').toLowerCase() === x) || (addrs.data ?? []).some((d) => d.address.toLowerCase() === x);
  };
  const target = replyOnly || !m.replyTo ? m.from : m.replyTo;
  const toSelf = target !== '' && (target.toLowerCase() === from ? own : mine(target));
  // Reply all only when it reaches someone Reply does not: another To or Cc address than the mailbox's own (an own alias
  // not read yet counts as another, so Reply all stays until the read says otherwise).
  // The address the email arrived at counts as the mailbox's own only when it is a name on the account's own subdomain
  // or on one of its catch-all custom domains (a catch-all name has no stored address; the API names it), as Compose
  // leaves it out of the Reply all. Any other stays, as before.
  const arrivalDomains = useAllPages<Domain, undefined>('domains', undefined, { enabled: Boolean(m.deliveredTo) });
  const arrival = catchAllArrival(m.deliveredTo, { subdomains: [ctx.account?.subdomain?.domainName, (ctx.mailboxes ?? []).find((b) => b.id === m.mailboxId)?.subdomain?.domainName], domains: arrivalDomains.data });
  const boxOwn = new Set([
    ...(ctx.mailboxes ?? []).filter((b) => b.id === m.mailboxId).map((b) => b.address ?? ''),
    ...(addrs.data ?? []).filter((d) => d.mailboxId === m.mailboxId).map((d) => d.address),
    ...(arrival ? [arrival] : []),
  ].filter(Boolean).map((a) => a.toLowerCase()));
  // Received mail: where it reached the person, said under the From ("to …") as the list's To column says it: the
  // address it was delivered to, else its first own To or Cc address; one of the mailbox's own addresses, or a made-up
  // name on a catch-all domain. Said only for a catch-all name or an address that is not the mailbox's main one.
  const received = m.folder !== 'sent';
  const arrivalAddrs = useAllPages<Address, undefined>('addresses', undefined, { enabled: received });
  const arrivalDoms = useAllPages<Domain, undefined>('domains', undefined, { enabled: received });
  const arrivalBox = (ctx.mailboxes ?? []).find((b) => b.id === m.mailboxId);
  const arrivalOwn = {
    stored: new Set([arrivalBox?.address ?? '', ...(arrivalAddrs.data ?? []).filter((d) => d.mailboxId === m.mailboxId).map((d) => d.address)].filter(Boolean).map((a) => a.toLowerCase())),
    catchAllDomains: [
      ...(ctx.account?.catchAll ? [ctx.account.subdomain?.domainName] : []),
      ...(arrivalDoms.data ?? []).filter((d) => d.catchAll === true).map((d) => d.name),
    ],
  };
  const arrivedAt = received ? (m.deliveredTo ? arrivalOf([m.deliveredTo], arrivalOwn) : null) ?? arrivalOf([...m.to, ...m.cc], arrivalOwn) : null;
  // A mailbox not known yet says nothing (its main address could be the one).
  const arrivalSaid = arrivalBox !== undefined && arrivalShown(arrivedAt, arrivalBox.address) ? arrivedAt : null;
  // On received mail whose Reply-To is the person's own address, Reply all still reaches the other people in To and Cc:
  // it is hidden only on their own mail (Sent, or sent from one of their addresses).
  const replyAllShown = !(toSelf && own) && replyAllAdds(m, boxOwn);
  // Outside the All realms view (a realm view, or a key limited to one realm) the person's own addresses are not all
  // known, so Block is off there: shown with the reason, never gone without a word.
  // A key for one realm cannot switch to All realms, so it is told what the key allows instead. In All realms, Block
  // waits for the whole address list: while it is read, after a failed read or past the read's cap it is off, with why.
  const blockElsewhere = mayDelete && m.from !== '' && !own && !accountWide;
  const blockWaits = mayDelete && m.from !== '' && !own && accountWide && !mayBlock;
  const blockOff = blockElsewhere ? t(ctx.realmLimited ? 'tok.realm' : 'reader.blockAllRealms')
    : blockWaits ? t(addrs.error ? 'reader.blockReadFailed' : addrs.capped ? 'reader.blockCapped' : 'reader.blockChecking') : undefined;
  const blockShown = mayBlock || blockElsewhere || blockWaits;
  // Why a move is off: the account and the key first, then the person's role on the mailbox.
  const editWhy = !known ? t('role.unknown') : (manageOff(t, ctx) ?? t('role.needEdit'));
  const deleteWhy = !known ? t('role.unknown') : (manageOff(t, ctx) ?? t('role.needDelete'));
  // Why the Report dialog's "Also block" box is off: the role or the account first, then the realm view.
  const blockWhy = mayBlock ? undefined : !mayDelete ? deleteWhy : blockOff;
  // Why an answer is off: the access first (the role unknown, the account stopped or the key, then the role on the
  // mailbox: no plan or free server would give those), then sending for the account (receive only, held); Reply all
  // and Forward also wait out reply-only sending.
  const noSend = !known ? t('role.unknown') : (sendOff(t, ctx) ?? (!roleAllows(role, 'edit') ? t('role.needEdit') : (sendingWhy ?? t('role.needEdit'))));
  // Under reply-only sending the person is replying already: the reason says to whom a reply may go.
  const noAnswerAll = !mayReply ? noSend : replyOnly ? t('compose.replyOnlyOne') : undefined;
  // The folder's way out, under the email: Archive from the Inbox, back to the Inbox from Archive and Held (a check's
  // hold, not a spam verdict), Not spam from Spam, Restore from Trash. Sent has none.
  const wayOut: { out: MoveOut; off: string | undefined } | null =
    m.folder === 'inbox' ? { out: 'archive', off: mayEdit ? undefined : editWhy }
      : m.folder === 'archive' || m.folder === 'held' ? { out: 'inbox', off: mayEdit ? undefined : editWhy }
        : m.folder === 'spam' ? { out: 'not_spam', off: mayEdit ? undefined : editWhy }
          : inTrash ? { out: 'restore', off: mayDelete ? undefined : deleteWhy }
            : null;
  // The answers stand after the conversation's last email (Conversation `answers`), for the open one, with the folder's
  // way out and Trash at their end (one entry point each, never also in More actions; Archive beside the list stands in
  // the header instead, archiveOnTop). When the open email is not the
  // last, the line above them says which email they answer.
  const isLast = head.messages[head.messages.length - 1]?.messageId === m.messageId && head.pending.length === 0;
  // What a move takes, said on its button: the conversation's emails in this folder (counted: `many`), an earlier email
  // alone (`selected`: the line above names it), or the last email alone (the plain word).
  const n = convo.length;
  const scope: 'many' | 'selected' | 'one' = n > 1 ? 'many' : isLast ? 'one' : 'selected';
  const wayOutLabel = !wayOut ? ''
    : wayOut.out === 'archive' ? (scope === 'many' ? t('reader.archiveMany', { count: n }) : scope === 'selected' ? t('reader.archiveSelected') : t('reader.archive'))
      : wayOut.out === 'inbox' ? (scope === 'many' ? t('reader.toInboxMany', { count: n }) : scope === 'selected' ? t('reader.toInboxSelected') : t('reader.toInbox'))
        : wayOut.out === 'not_spam' ? (scope === 'many' ? t('reader.notSpamMany', { count: n }) : scope === 'selected' ? t('reader.notSpamSelected') : t('reader.notSpam'))
          : scope === 'many' ? t('reader.restoreMany', { count: n }) : scope === 'selected' ? t('reader.restoreSelected') : t('reader.restore');
  const trashLabel = scope === 'many' ? t('reader.trashMany', { count: n }) : scope === 'selected' ? t('reader.trashSelected') : t('reader.trash');
  // A reply that goes elsewhere than the sender (a Reply-To) says where, in sight.
  const replyElsewhere = !toSelf && target !== '' && target.toLowerCase() !== from;
  // Consistent action hierarchy: Reply is the one accent of the conversation; on the person's own email (no Reply),
  // Forward is. Every other action is quiet ghost.
  const composing = useInlineAnswer(reply);
  // The answers come back where the form's Send stood: for a moment after the form closes the moves take no press, so a
  // quick second press on Send never archives or trashes the conversation.
  const settleUntil = useRef(0);
  const wasComposing = useRef(false);
  useLayoutEffect(() => {
    if (wasComposing.current && !composing) settleUntil.current = Date.now() + MOVE_SETTLE_MS;
    wasComposing.current = composing;
  }, [composing]);
  const moveNow = (to: MoveOut) => {
    if (Date.now() < settleUntil.current) return;
    void moveOut(to);
  };
  // The form closed (Cancel, Discard, a forward that went): focus goes back to the answers, whose Reply or Forward
  // opened it (that button left with the form). A reply drawn as the last email takes focus there instead.
  const backToAnswers = () => (hostEnv().browserPage === true ? document.querySelector<HTMLElement>('[data-answers] button') ?? undefined : undefined);
  // Beside the list, Archive stands in the header, in sight whatever the email's length (one entry point: then not under
  // it too). In one pane (a phone) and in a terminal it stays with the answers, where the reading ends.
  const archiveOnTop = wayOut?.out === 'archive' && hostEnv().browserPage === true && pane !== null && !pane.onePane;
  const moveButton = wayOut && (
    <Button literal variant="ghost" onPress={() => moveNow(wayOut.out)} isDisabled={wayOut.off !== undefined} disabledReason={wayOut.off}>
      {wayOutLabel}
    </Button>
  );
  const answers = (
    <div className={s.answers} data-answers="">
      {/* An email that is not the last: the line says which one the answers (and moves, when they take it alone) are
          for; moves that take the conversation say their count. A Reply-To: where a reply goes. Sending off: the first
          reason, in sight. */}
      {!isLast && <RowNote>{t(scope === 'many' ? 'reader.answering' : 'reader.selected', { who: m.folder === 'sent' ? meTo(t, m) : m.fromName || m.from || t('reader.noSender'), date: formatDateTime(m.at) })}</RowNote>}
      {replyElsewhere && <RowNote>{t('reader.replyTo', { who: target })}</RowNote>}
      {!mayReply && <RowNote>{noSend}</RowNote>}
      <div className={s.answerRow}>
        <Row gap={2} wrap>
          {!toSelf && (
            <Button variant="primary" icon="reply" onPress={() => openReply(reply)} isDisabled={!mayReply} disabledReason={noSend}
              aria-label={t('reader.replyTo', { who: target || t('reader.noSender') })}>
              {t('reader.reply')}
            </Button>
          )}
          {replyAllShown && (
            <Button variant="ghost" icon="reply-all" onPress={() => openReply(`${reply}/all`)} isDisabled={noAnswerAll !== undefined} disabledReason={noAnswerAll}>
              {t('reader.replyAll')}
            </Button>
          )}
          <Button variant={toSelf && noAnswerAll === undefined ? 'primary' : 'ghost'} icon="forward" onPress={() => openFwd(reply)} isDisabled={noAnswerAll !== undefined} disabledReason={noAnswerAll}>
            {t('reader.forward')}
          </Button>
        </Row>
        {(wayOut || !inTrash) && (
          <Row gap={2} wrap>
            {!archiveOnTop && moveButton}
            {!inTrash && (
              <Button literal variant="ghost" icon="trash" onPress={() => moveNow('trash')} isDisabled={!mayDelete} disabledReason={mayDelete ? undefined : deleteWhy}>
                {trashLabel}
              </Button>
            )}
          </Row>
        )}
      </div>
    </div>
  );
  const spamOk = !why && m.folder !== 'sent' && !inTrash && mayEdit;
  // The quiet Reply beside the email it answers (its byline); not while its reply is being written under it.
  const compactReply = toSelf || composing ? undefined : (
    <IconButton icon="reply" label={t('reader.reply')} onPress={() => openReply(reply)} isDisabled={!mayReply} disabledReason={noSend} />
  );
  // While its reply or forward is written under it, the email's other answers wait (as its byline Reply does).
  const menu: MenuEntry[] = [
    ...(replyAllShown && !composing ? [{ id: 'replyAll', label: t('reader.replyAll'), icon: 'reply-all' as const, isDisabled: noAnswerAll !== undefined, disabledReason: noAnswerAll, onAction: () => openReply(`${reply}/all`) }] : []),
    ...(composing ? [] : [{ id: 'forward', label: t('reader.forward'), icon: 'forward' as const, isDisabled: noAnswerAll !== undefined, disabledReason: noAnswerAll, onAction: () => openFwd(reply) }, '-' as const]),
    ...(why && mayAllow ? [{ id: 'allow', label: t('reader.allowSender'), onAction: () => void allowFrom() }] : []),
    ...(mayMark ? [{ id: 'unread', label: t('reader.markUnread'), onAction: () => void markUnread() }] : []),
    ...(spamOk ? [{ id: 'spam', label: t('reader.spam'), onAction: () => void moveOut('spam') }] : []),
    ...((why && mayAllow) || mayMark || spamOk ? ['-' as const] : []),
    { id: 'eml', label: t('reader.eml'), icon: 'download', onAction: () => void save(routes.raw, { id: m.mailboxId, mid: m.messageId }, savedFileName(m.subject, 'message', '.eml')) },
    { id: 'headers', label: t('reader.headers'), icon: 'info', onAction: revealHeaders },
    // Blocking a whole domain asks first (one press could block every sender of a big provider).
    ...(blockShown ? [{ id: 'blockSender', label: t('reader.blockSender'), icon: 'x' as const, isDisabled: !mayBlock, disabledReason: blockOff, onAction: () => void blockFrom('address') }] : []),
    ...(blockShown ? [{ id: 'blockDomain', label: t('reader.blockDomain'), icon: 'x' as const, isDisabled: !mayBlock, disabledReason: blockOff, onAction: () => setBlockDomain(true) }] : []),
    // Report is about mail that came in: never on the person's own sent mail, nor in Trash (a report moves the email to
    // Spam, which the store never does from Trash).
    ...(m.folder !== 'sent' && !m.sendId && !inTrash && mayEdit ? [{ id: 'report', label: t('reader.report'), icon: 'flag' as const, onAction: () => setReporting(true) }] : []),
    ...(inTrash && mayDelete ? [{ id: 'purge', label: t('reader.purge'), icon: 'trash' as const, tone: 'danger' as const, onAction: () => setPurge(true) }] : []),
  ];
  const facts: Fact[] = [
    // The name and the address are rows of their own (each value its own block): a right-to-left name never reorders the address.
    { label: t('reader.from'), value: m.fromName || m.from },
    ...(m.fromName ? [{ label: t('reader.fromAddress'), value: m.from, mono: true }] : []),
    { label: t('reader.to'), value: m.to.join(', '), mono: true },
    ...(m.cc.length ? [{ label: t('reader.cc'), value: m.cc.join(', '), mono: true }] : []),
    { label: t('reader.date'), value: formatDateTime(m.at) },
    ...(m.tag ? [{ label: t('reader.tag'), value: t('reader.tagAddress', { tag: t('tag', { tag: m.tag }) }) }] : []),
  ];
  // Why it is in Held or Spam, and how long Trash keeps it: in sight above the email, not folded.
  // The AI filter's own words (`ai: "…"`) are written from the email, so the sender can steer them: they sit under their
  // own label that says so, in Held and Spam only, with no direction controls. Other reasons read as before.
  const aiNotes = why ? m.reasons.map(aiNote).filter((r): r is string => r !== null && r !== '') : [];
  const reasons = m.reasons.filter((r) => aiNote(r) === null);
  const said: Fact[] = [
    ...(why || reasons.length > 0
      ? [{ label: t('reader.whyTitle'), value: reasons.length ? reasons.map((r) => `“${r}”`).join(' ') : t(m.folder === 'held' ? 'reader.why.held' : 'reader.why.spam'), wide: true }]
      : []),
    ...(aiNotes.length > 0 ? [{ label: t('reader.aiNote'), value: aiNotes.map((r) => `“${r}”`).join(' '), wide: true }] : []),
    ...(inTrash && m.purgeAt !== null ? [{ label: t('reader.trashUntil'), value: when(m.purgeAt) }] : []),
  ];
  // Every sender warning it earned, most serious first.
  const warnings = senderWarnings(m.senderFlags);
  // A flag this page does not know yet is still said, in neutral words.
  const otherFlag = m.senderFlags.some((f) => !(SENDER_FLAGS as readonly string[]).includes(f));
  // Codes and links, each with its Copy button in sight; a link shows its host with any 24-hex id masked.
  const quick = [
    ...m.codes.map((c) => ({ label: t('reader.codeLabel'), value: c })),
    ...m.links.filter(isSafeLink).map((l) => ({ label: t('reader.linkLabel'), value: l })),
  ];
  // SPF, DKIM and DMARC: a failed check is shown with the email; every result sits under Details.
  // What the AI filter or a webhook decided, in words (the API's own word is never shown).
  const actionWords = (v: string): string => t(`verdict.action.${(VERDICT_ACTIONS as readonly string[]).includes(v) ? v : 'other'}` as never);
  const CHECKS = ['spf', 'dkim', 'dmarc'] as const;
  const checkPill = (k: (typeof CHECKS)[number]) => (
    <StatusPill key={k} wrap tone={checkTone(m.verdicts[k])} dot>
      {t(`verdict.${k}`, { result: t(`verdict.result.${authResult(m.verdicts[k])}` as never) })}
    </StatusPill>
  );
  // A DMARC failure the sender checks flag already says it in plain words: its technical pill stays under Details.
  const failed = CHECKS.filter((k) => m.verdicts[k] === 'fail' && !(k === 'dmarc' && warnings.includes('dmarc_fail')));
  // Every serious warning is shown, most serious first: a brand claim, then a failed check (danger, as under Details),
  // then the softer sender flags. A green check never sits beside a serious warning.
  const warningPills: { key: string; tone: 'danger' | 'warn' | 'info' | 'neutral' | 'ok'; icon?: 'warn'; text: string }[] = [
    ...(warnings.includes('brand_non_hoody') ? [{ key: 'brand', tone: 'danger' as const, icon: 'warn' as const, text: t('flag.brand_non_hoody') }] : []),
    ...failed.map((k) => ({ key: `fail-${k}`, tone: checkTone(m.verdicts[k]), text: t(`verdict.${k}`, { result: t(`verdict.result.${authResult(m.verdicts[k])}` as never) }) })),
    ...(warnings.includes('display_name_mismatch') ? [{ key: 'name', tone: 'warn' as const, icon: 'warn' as const, text: t('flag.display_name_mismatch') }] : []),
    ...(warnings.includes('dmarc_fail') ? [{ key: 'dmarc', tone: 'warn' as const, icon: 'warn' as const, text: t('flag.dmarc_fail') }] : []),
    ...(warnings.includes('first_contact') ? [{ key: 'first', tone: 'info' as const, text: t('flag.first_contact') }] : []),
    ...(otherFlag ? [{ key: 'other', tone: 'neutral' as const, text: t('flag.other') }] : []),
  ];
  const hasSeriousWarning = warnings.includes('brand_non_hoody') || warnings.includes('display_name_mismatch') || warnings.includes('dmarc_fail') || failed.length > 0;
  const loud = warningPills.length > 0 || m.verifiedByApi || (m.verdicts.ai !== 'not_run' && m.verdicts.ai !== 'none') || (m.verdicts.hook !== 'none' && m.verdicts.hook !== 'not_run');
  const files: ItemProps[] = m.attachmentList.map((a) => {
    // One cleaned name decides the warning and the file that is saved; when it differs from the sender's, it is shown.
    const { name, risk } = attachmentMark(a.filename, a.risk);
    return {
      id: a.id,
      // The sender's name with its direction controls removed, so it reads in its real order; the saved name is still
      // compared with the name as sent.
      title: a.filename.replace(BIDI, ''),
      meta: name !== a.filename ? [formatBytes(a.size), t('attach.savedAs', { name })] : [formatBytes(a.size)],
      ...(risk ? { status: { tone: 'warn' as const, label: t(risk === 'warning' ? 'attach.risk.high' : 'attach.risk.low') } } : {}),
      actions: { inline: [{ id: `dl-${a.id}`, label: t('attach.download'), icon: 'download' as const, onPress: () => void save(routes.attachment, { id: m.mailboxId, mid: m.messageId, aid: a.id }, name) }] },
    };
  });
  // Where it reached the person, under who sent it: "to …", and for a catch-all name the word Catch-all, which itself
  // opens its explanation (no separate button that could wrap away from it on a narrow pane). The address is wrapped in
  // first-strong isolate marks (U+2068 … U+2069), so a right-to-left text around it never reorders it.
  const iso = (text: string): string => `⁨${text}⁩`;
  const arrivedPiece = arrivalSaid ? (
    <span className={s.address}>
      {t('arrival.to', { address: iso(arrivalSaid.address) })}
      {arrivalSaid.catchAll ? <>{' '}<InfoTip text={t('arrival.catchAllTip')} subject={t('arrival.catchAll')} name={t('arrival.catchAllAbout')}>{t('arrival.catchAll')}</InfoTip></> : null}
    </span>
  ) : null;
  return (
    <DetailPage
      className={s.reader}
      header={{
        title: m.subject && head.messages.length === 1 ? m.subject : head.title,
        subtitle: <Participants messages={head.messages.length === 1 ? [m] : head.messages} />,
        ...(archiveOnTop && !composing ? { actions: moveButton } : {}),
      }}
      titleWraps
      menu={menu}
    >
      <Conversation head={head} current={m.messageId} {...(composing ? { after: <InlineReply email={reply} shows={head.threaded} returnFocus={backToAnswers} /> } : { answers })}>
        {/* [identity, sender and address] then [date, quiet Reply]; on a narrow card the second part takes its own line. */}
        <div className={s.byline}>
          <div className={s.who}>
            <Lane address={m.from} name={m.fromName} />
            <div className={s.author}>
              {/* The person's own email says who it went to; its sending address stays under it. */}
              <bdi className={s.name}>{m.folder === 'sent' ? meTo(t, m) : m.fromName || m.from || t('reader.noSender')}</bdi>
              {m.folder === 'sent' ? m.from && <bdi className={s.address}>{m.from}</bdi> : m.fromName && m.from && <bdi className={s.address}>{m.from}</bdi>}
              {arrivedPiece}
            </div>
          </div>
          <Row gap={2}>
            <span className={s.date}><When at={m.at} text={formatDateTime(m.at)} /></span>
            {compactReply}
          </Row>
        </div>
        {/* The email itself starts where its sender's text does (the identity lane before it). */}
        <div className={s.body}>
        <Stack gap={3}>
          <HeldWrites write={set as never} text={t('held.message')} />
          <HeldWrites write={marks as never} text={t('held.batch')} dismissOnly />
          <HeldWrites write={moves as never} text={t('held.batch')} dismissOnly />
          <HeldWrites write={trash as never} text={t('held.message')} dismissOnly={(trash.held[0]?.identity as { permanent?: boolean } | null | undefined)?.permanent === true} />
          <HeldWrites write={restore as never} text={t('held.message')} />
          <HeldWrites write={report as never} text={t('held.report')} />
          <HeldWrites write={rule as never} text={t('held.setting')} />
          {partial && <Band tone="neutral" icon="info" /* noDetails: the conversation is longer than one read holds */>{t('reader.partial')}</Band>}
          {said.length > 0 ? <Facts layout="spec" columns={1} items={said} /> : null}
          {loud ? (
            <Row wrap gap={2}>
              {warningPills.map((w) => (
                <StatusPill key={w.key} wrap tone={w.tone} {...(w.icon ? { icon: w.icon } : { dot: true })}>
                  {w.text}
                </StatusPill>
              ))}
              {/* Another Hoody Email user's verified address: shown cleanly when no serious sender warning overrides it. */}
              {m.verifiedByApi && !hasSeriousWarning && (
                <StatusPill wrap tone="ok" icon="check">
                  <InfoTip text={t('verdict.hoodyTip')} subject={t('verdict.hoody')}>{t('verdict.hoody')}</InfoTip>
                </StatusPill>
              )}
              {m.verdicts.ai !== 'not_run' && m.verdicts.ai !== 'none' && <StatusPill wrap tone="info" dot>{t('verdict.ai', { result: actionWords(m.verdicts.ai) })}</StatusPill>}
              {m.verdicts.hook !== 'none' && m.verdicts.hook !== 'not_run' && <StatusPill wrap tone="info" dot>{t('verdict.hook', { result: actionWords(m.verdicts.hook) })}</StatusPill>}
            </Row>
          ) : null}
          <div className={m.hasHtml ? s.paper : s.letter} ref={paper}>
            {frameError != null ? (
              <>
                <Band tone="warn" error={frameError} actions={<Button size="sm" onPress={() => setFrameError(null)}>{t('reader.tryAgain')}</Button>}>
                  {frameError instanceof InvalidMailViewLink ? t('reader.unsafeView') : undefined}
                </Band>
                {m.text.trim() && (
                  <Stack gap={2}>
                    <Notice level="calm">{t('reader.textPart')}</Notice>
                    {m.textClipped && <Band tone="neutral" icon="info" /* noDetails: shortened by design */>{t('reader.clipped')}</Band>}
                    <MailFrame plain mint={mint} title={t('reader.frameTitle', { subject: m.subject })} text={m.text} />
                  </Stack>
                )}
              </>
            ) : (
              <>
                {m.remote > 0 && !pictures && m.hasHtml && canShowPictures && (
                  <div className={s.pictureNotice}>
                    <Band tone="neutral" icon="file-image" actions={<Button size="sm" onPress={() => setPictures(true)}>{t('images.show')}</Button>}>
                      {t('images.hidden', { count: m.remote })}
                    </Band>
                  </div>
                )}
                {(proxyOff || (ctx.usage?.imageProxy === false && picturesHere)) && m.remote > 0 && m.hasHtml && (
                  <div className={s.pictureNotice}>
                    <Band tone="neutral" icon="file-image" /* noDetails: no image proxy is available */>{t('images.proxyOff')}</Band>
                  </div>
                )}
                {/* The view shown here is the formatted one where the page frames it (HTML in a browser page, not the
                    one-file Hub), else the plain text. */}
                {(m.hasHtml && picturesHere ? m.htmlClipped : m.textClipped) && (
                  <Band tone="neutral" icon="info" /* noDetails: shortened by design */>{t('reader.clipped')}</Band>
                )}
                <MailFrame key={pictures ? 'p' : 'n'} mint={mint} title={t('reader.frameTitle', { subject: m.subject })} text={m.text} plain={!m.hasHtml}
                  fit={{ remote: m.remote > 0, clipped: m.htmlClipped }} />
              </>
            )}
          </div>
          {quick.length > 0 && (
            <div className={s.quick} role="group" aria-label={t('reader.quick')}>
              {quick.map((q, i) => (
                <CopyField key={`${i}:${q.value}`} value={q.value} copyName={`${t('reader.quick')}: ${q.label}`} showHost />
              ))}
            </div>
          )}
          {files.length > 0 && (
            <SubSection title={t('attach.title', { count: files.length })} state={{ kind: 'ready' }}>
              <ItemList label={t('attach.list')} items={files} />
            </SubSection>
          )}
          <Disclosure title={t(frameError != null ? 'reader.senderDelivery' : 'reader.details')} isExpanded={expanded} triggerRef={details}
            onExpandedChange={(value) => {
              setExpanded(value);
              if (value && hostEnv().browserPage === true) {
                requestAnimationFrame(() => details.current?.scrollIntoView?.({ block: 'start' }));
              }
            }}>
            <Stack gap={3}>
              <Facts layout="spec" columns={2} items={[...facts, { label: t('verdict.label'), value: <Row wrap gap={2}>{CHECKS.map(checkPill)}</Row>, wide: true }]} />
              {showHeaders || m.headers ? (
                <SubSection title={t('reader.headersTitle')} state={headerState}>
                  {headers?.length ? <CodeBlock code={headers.map(([k, v]) => `${k}: ${v}`).join('\n')} lang="http" /> : <Notice level="calm">{t('reader.noHeaders')}</Notice>}
                </SubSection>
              ) : (
                <Row><Button variant="ghost" size="sm" onPress={revealHeaders}>{t('reader.headers')}</Button></Row>
              )}
              {m.sendId && <Delivery sendId={m.sendId} mayCancel={maySend} />}
            </Stack>
          </Disclosure>
        </Stack>
        </div>
      </Conversation>
      <ConfirmDialog
        overlayId="mail-reader-purge"
        confirmIcon="trash"
        isOpen={purge}
        onOpenChange={setPurge}
        tone="danger"
        title={t('reader.purgeTitle')}
        body={t('reader.purgeBody')}
        confirmLabel={t('reader.purge')}
        onConfirm={() => {
          setPurge(false);
          void trash.run({ ...ref, permanent: true }).then((r) => gone(tell(t, t('reader.moveFailed'), r, () => trash.check()), 'purged'));
        }}
      />
      <ConfirmDialog
        overlayId="mail-reader-block-domain"
        isOpen={blockDomain}
        onOpenChange={setBlockDomain}
        tone="danger"
        title={t('reader.blockDomainTitle', { domain: domainOfAddress(m.from) })}
        body={t('reader.blockDomainBody', { domain: domainOfAddress(m.from) })}
        confirmLabel={t('reader.blockDomainGo')}
        onConfirm={() => {
          setBlockDomain(false);
          void blockFrom('domain');
        }}
      />
      {reporting && (
        <ReportDialog
          m={m}
          mayBlock={mayBlock}
          blockWhy={blockWhy}
          onDone={() => setReporting(false)}
          send={async (kind, note, alsoBlock) => {
            const r = await report.run({ ...ref, kind, from: m.folder, ...(note ? { note } : {}) });
            if (!after(tell(t, t('report.failed'), r, () => report.check()))) {
              // Refused, not sent, or the code prompt closed: the dialog stays with what was chosen and typed. A report
              // whose answer never came is the held band's to check, so the dialog closes then.
              return r.outcome === 'pending';
            }
            // A block that failed says so in its own toast; one that was made is said with the report.
            const blocked = alsoBlock && (await addRule('block', 'address'));
            // The report moved the email to Spam: the reader says so and closes, as after any move. A report the API did
            // not record (only mail from a Hoody sender is counted) is said as the move it was.
            if ((dataOf(r.data) as { reported?: unknown } | null | undefined)?.reported !== true) {
              if (!blocked) {
                left('spam');
                return true;
              }
              showToast({ id: 'mail-reader-reported', tone: 'ok', title: t('report.movedBlocked') /* noDetails: the block was made and the email moved as asked; nothing failed */ });
              onClose();
              return true;
            }
            if (blocked) showToast({ id: 'mail-reader-reported', tone: 'ok', title: t('report.doneBlocked') /* noDetails: the report was sent and the block made as asked; nothing failed */ });
            else showToast({ id: 'mail-reader-reported', tone: 'ok', title: t('report.done') /* noDetails: the report was sent as asked; nothing failed */ });
            onClose();
            return true;
          }}
        />
      )}
    </DetailPage>
  );
}

/** Report: what the email is (spam, phishing, malware, other) and an optional note. Blocking the sender is its own,
 *  unticked choice: a report alone never blocks anyone. */
function ReportDialog({ m, mayBlock, blockWhy, onDone, send }: { m: MessageDetail; mayBlock: boolean; blockWhy: string | undefined; onDone: () => void; send: (kind: ReportKind, note: string, alsoBlock: boolean) => Promise<boolean> }) {
  const t = useStrings(strings);
  const [kind, setKind] = useState<(typeof REPORT_KINDS)[number]>('spam');
  const [note, setNote] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <ConfirmDialog
      overlayId="mail-reader-report"
      confirmIcon="send"
      isOpen
      onOpenChange={(o) => (o ? undefined : onDone())}
      title={t('report.title')}
      body={t('report.body')}
      confirmLabel={t('report.send')}
      busy={busy}
      dirty={note.trim() !== ''}
      // Not while it is sent: a report that went closes the reader itself.
      {...(busy ? {} : { guardParams: ['sel', 'm'] })}
      onConfirm={() => {
        setBusy(true);
        // The dialog closes once the report went (or is the held band's to check); a refused one keeps it open.
        void send(kind, note.trim(), alsoBlock && mayBlock).then((close) => {
          setBusy(false);
          if (close) onDone();
        }, () => setBusy(false));
      }}
    >
      <RadioGroup variant="cards" columns={2} label={t('report.kind')} value={kind} onChange={setKind} options={REPORT_KINDS.map((k) => ({ value: k, label: t(`report.kinds.${k}`) }))} />
      <TextField label={t('report.note')} value={note} onChange={setNote} multiline rows={3} maxLength={REPORT_NOTE_MAX} description={t('report.noteMax', { max: String(REPORT_NOTE_MAX) })} />
      {/* An email with no sender address has nobody to block: no box at all. A box that is off says why under it. */}
      {m.from !== '' && <Checkbox isSelected={alsoBlock} onChange={setAlsoBlock} isDisabled={!mayBlock} label={t('report.alsoBlock', { address: m.from })} description={mayBlock ? undefined : blockWhy} />}
    </ConfirmDialog>
  );
}

/** A sent message's delivery: the roll-up, each recipient, the reply code as data; re-read while anything moves. Cancel
 *  is offered only while the send waits (queued or retrying), and asks first. */
export function Delivery({ sendId, mayCancel = true }: { sendId: string; mayCancel?: boolean }) {
  const t = useStrings(strings);
  const [moving, setMoving] = useState(false);
  const [asking, setAsking] = useState(false);
  const q = source.useQuery<Send, string>('sendOne', sendId, { refetchInterval: moving ? 30_000 : false });
  const s = q.data;
  const st = s?.state;
  useEffect(() => setMoving(st !== undefined && sendMoving(st)), [st]);
  const cancel = useWrite<string>('sendCancel');
  const cancellable = mayCancel && (st === 'queued' || st === 'deferred');
  const state: SectionState = s ? { kind: 'ready' } : q.error ? { kind: 'failed', error: q.error, onRetry: () => void q.refetch() } : { kind: 'loading', rows: 2 };
  const toneOf = (r: string) => (r === 'sent' ? 'ok' : r === 'deferred' ? 'warn' : r === 'bounced' || r === 'blocked' ? 'danger' : 'neutral') as 'ok' | 'warn' | 'danger' | 'neutral';
  const rows: ItemProps[] = (s?.recipients ?? []).map((r) => ({
    id: String(r.idx),
    title: r.address ?? r.domain,
    mono: true,
    status: { tone: toneOf(r.status), label: t(r.internal && r.status === 'sent' ? 'delivery.r.delivered' : (`delivery.r.${r.status}` as never)) },
    ...(r.nextAttemptAt ? { meta: [t('delivery.next', { when: when(r.nextAttemptAt) })] as [string] } : {}),
    ...(r.code ? { details: [{ label: t('delivery.details'), value: r.code, mono: true }] } : {}),
  }));
  return (
    <SubSection
      title={t('delivery.title')}
      state={state}
      {...(cancellable && s ? { actions: { secondary: [{ id: 'cancel', label: t('delivery.cancel'), tone: 'danger', onPress: () => setAsking(true) }] as const } } : {})}
    >
      <HeldWrites write={cancel as never} text={t('held.cancel')} dismissOnly />
      {s && <SendPill send={s} />}
      {/* Failed because the mail servers' answer was lost: it may have gone, so it is never called unsent. */}
      {s && sendUnknown(s) ? <Notice level="calm">{t('delivery.what.unconfirmed')}</Notice>
        : st === 'deferred' || st === 'bounced' || st === 'partially_failed' || st === 'failed' ? <Notice level="calm">{t(`delivery.what.${st}`)}</Notice> : null}
      {/* Why it was blocked, in words: the AI filter's daily allowance says what to do; any other says what stopped it. */}
      {s?.blockReason && <Notice level="warn">{blockedWords(t, s.blockReason)}</Notice>}
      {rows.length > 0 && <ItemList label={t('delivery.title')} items={rows} />}
      <ConfirmDialog
        overlayId="mail-delivery-cancel"
        isOpen={asking && s !== undefined}
        onOpenChange={setAsking}
        tone="danger"
        title={t('delivery.cancelTitle')}
        body={t('delivery.cancelBody')}
        confirmLabel={t('delivery.cancel')}
        onConfirm={() => {
          setAsking(false);
          if (s) void cancel.run(s.id).then((r) => tell(t, t('delivery.cancelFailed'), r));
        }}
      />
    </SubSection>
  );
}

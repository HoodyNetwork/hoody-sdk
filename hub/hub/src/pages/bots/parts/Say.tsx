// Say: the Activity tab's composer. One message goes to the Bot itself, once, with an Idempotency-Key (useSay). A lost
// answer is "may have been sent": it is never sent again from here; Check again reads it by its key (the box does so by itself when the thread goes on), and only a found message
// (or one the Bot says it dropped undelivered) frees it. A message the Bot dropped with its delivery unknown stays held: the
// banner asks the person to look at the conversation first, and offers only Stop tracking.
// Files: offered only when the agent lists bot_files, the owner accepts files, and the Bot's current conversation was not
// started before its lead had file tools (`leadFiles` 'off', BotPane's useLeadFiles: the composer says a restart turns them on).
// "+" is there all the same. It and everything about the files is a part of its own (add/useFiles.tsx): this box puts it in, sends what
// stands there and says what became of the send.
// With the owner switch off, the composer names it. The agent's own 503 is a definite "not sent" that keeps the draft words
// and files (the route's refuses); only a lost answer or another 5xx is held.
// A message the Bot took is not said here: the box only tells the page (`onSent`), and the conversation's one line says that the
// Bot works (ActivityTab), or the message itself that it waits ("Waits, the Bot is still busy."). That stands only while it is
// true. It goes on the first of: a read of the Bot made after the send answered that shows the message's turn over (no turn
// running, or another turn, and nothing queued; a read missing those facts shows nothing), or, for one that waits, nothing
// queued any more; or a thread row that names the message as answered (message_ids). What was not sent is said right above the
// box, where its words still are, with Try again.
// While the Bot's own approval waits, a message declines it (the agent does so when a person writes): the composer says so before Send.
// Offline (the browser says so), Send waits and says why; the words stay editable.
import { Band, Button, Composer, OutcomeBanner, RowNote, SR_ONLY, TextButton, formatBytes, mentionsKept, mentionStrings, useStrings, type ComposerNote } from '@kit';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { capture, hostEnv, keepsChanges, onBump } from '@core';
import { MessageBox } from '@kit/chat/MessageBox';
import type { ModelControlProps } from '@kit/chat/ModelControl';
import { AttachDialogs } from '../../attach/links';
import { ownWords, useMentionHost, withMentions } from '../../mention/links';
import type { FilesComputer } from '../../files/links';
import { outOfReach } from '../add/reach';
import { AddBands, useFiles, type AddPage, type FileCap } from '../add/useFiles';
import { botReach, restartTarget, useSay, type BotView, type LogRow, type SayAnswer, type SayCheck, type SayDropped } from '../data';
import { firstWordsAgain, firstWordsDone, firstWordsKey, firstWordsOut, firstWordsTaken, useFirstWords } from '../firstWords';
import { fileRefusalOf, type FilePolicy, type LeadFiles } from '../files.logic';
import { beside } from '@kit/chat/before/before.pure';
import { useSentHere } from '@kit/chat/before/useSentHere';
import { HIDDEN, isOwnerRow, messageText, parseBotKey, TASK_MESSAGE_MAX } from '../logic';
import { keepNotGone, notGoneOf } from './notGone';
import { useDraftKey, useJoinDraft, useSayDraft, type SayRefusal, type Unsent } from '../sayDrafts';
import addStrings from '../add/Add.strings.en.json';
import strings from '../strings.en.json';
import { useTalkSlots } from '../voice/TalkHost';
import { voiceWords } from '../voice/voiceWords';
import { useChatBoxSlot } from './chatBox';
import { HeldFiles } from './FileCards';
import { useOpeningFocus } from './openingFocus';
import { useOnline } from './useBotActivity';
import s from './pane.module.css';

/** After a reload the Bot is asked for the message that was on its way at once, and again 2, 5, 10 and 20 seconds later: it may reach
 *  the Bot a moment after the page that sent it is gone. */
const ASK_AGAIN_MS = [2000, 3000, 5000, 10_000];
/** Asks until `ask` says it is known, or the times above are over; returns what ends it. */
function askAFewTimes(ask: () => Promise<boolean>): () => void {
  let over = false, timer: ReturnType<typeof setTimeout> | undefined;
  const go = async (n: number): Promise<void> => {
    if ((await ask()) || over || n >= ASK_AGAIN_MS.length) return;
    timer = setTimeout(() => void go(n + 1), ASK_AGAIN_MS[n]);
  };
  void go(0);
  return () => { over = true; clearTimeout(timer); };
}

interface Props {
  bot: BotView;
  botKey: string;
  fileCap?: FileCap;
  /** What only the page knows for "+" (useAdd). */
  adds?: AddPage;
  /** Whether the Bot's current conversation takes files (useLeadFiles): 'off' hides attachments; null or absent: not known. */
  leadFiles?: LeadFiles | null;
  /** The thread's rows as read now; absent while the thread is unread. */
  rows?: readonly LogRow[];
  /** When the Bot (`bot`) was last read, in epoch ms; absent when not known. */
  viewAt?: number;
  /** Reads the Bot (`bot`) again (Talk: a gate of the Bot's own was announced). */
  onReadView?: () => void;
  /** Talk's "Open voice settings" (TalkBar, voice not ready). */
  onOpenVoiceSettings?: () => void;
  /** The last refresh of the Bot failed: a request it waits on now may not be shown, and any message ends it. Send waits, said so,
   *  and Talk ends and waits; the draft and its files stay. */
  stale?: boolean;
  /** The key of the Bot whose opening is over (useOpeningFocus): any other Bot was just opened, and its box takes the keyboard. */
  openingOver?: MutableRefObject<string>;
  /** Puts the keyboard on the card that waits; absent while none does. In a terminal the opening of a Bot does so. */
  onAskCard?: () => void;
  /** The message the Bot has taken, while no read says its turn is over; null for none. */
  onSent?: (sent: SentNow | null) => void;
  /** The message on its way, from the press until the thread has its row; the box is then empty for the next one. Without it the words
   *  stand in the box until the Bot has them. */
  onLeaving?: (all: readonly Leaving[]) => void;
  /** The model the Bot answers with, in the message box; a press opens its setting. */
  model?: ModelControlProps;
  /** The model it answers with cannot be shown pictures (models.logic blindModel): said while one stands in the box. */
  blind?: { name: string; other?: string } | null;
  /** How hard the Bot thinks (BotThink), in the row beside Talk; absent: nothing to choose. */
  think?: ReactNode;
  /** Whether its tasks ask first (BotAllow), in the Hub's message box; the terminal says it in the Bot's header. */
  allow?: ReactNode;
  /** Another model was chosen and counts from the next conversation: said under the box, as the box names the one that answers now. */
  next?: string | null;
}

/** A message the Bot has taken: `posted` (it works on it) or `queued` (it waits for the current turn to end). */
export interface SentNow {
  state: 'posted' | 'queued';
  /** Its words as the thread will show them (logic messageText); '' for files alone, or one found again by its key. */
  text: string;
  /** Found by its key after its answer was lost: the thread may have gone on since, and the person with it. */
  found: boolean;
  /** The thread's newest row as it was sent: the message's own row comes after it. */
  after: number;
  /** When the Bot answered that it has it (epoch ms): a read of the Bot made after this knows its turn. */
  at: number;
}

/** A file of a message on its way: what is known of it before the Bot gives it an id. */
export interface SentFile { name: string; size: number; image?: true }
/** A message from the press on: the thread draws it at once, where the Bot's log will have it, and it stays that row (ActivityTab). */
export interface Leaving {
  id: number;
  /** Its words as the thread will show them; '' for files alone. */
  text: string;
  /** The files that go with it, as the box held them: they stand at the message from the press on. */
  files?: readonly SentFile[];
  /** The thread's newest row as it was sent. */
  after: number;
  at: string;
  /** `out`: no answer yet. `in`: the Bot has it. `failed`: it did not go; it says so, and offers these two. */
  state: 'out' | 'in' | 'failed';
  /** The Bot has it and works on something else first: its row in the log comes when its turn does. */
  queued?: boolean;
  again?: () => void;
  /** Why it cannot be sent again just now. */
  why?: string;
  edit?: () => void;
}
/** What was put under a message's words (sayDrafts joinDraft); null: the draft is not that. */
const restUnder = (draft: string, words: string): string | null => (words !== '' && draft.startsWith(`${words}\n\n`) ? draft.slice(words.length + 2) : null);
let leavingId = 0;
/** The boxes on screen, by the draft they show: each takes a message whose own box is closed. */
const openBoxes = new Map<string, (m: Leaving) => void>();
/** Per draft: the message nobody knows of whose words left the box while it was on its way. They come back unless the Bot has it. */
const lostWords = new Map<string, { words: string; wire: string }>();
onBump((reason) => { if (!keepsChanges(reason)) lostWords.clear(); });
const LEFT_MS = 20_000;

/** What this box says of the last message; why one did not go stands beside the draft (sayDrafts), as it can come while no box is open. */
type Told = { t: 'answer'; answer: SayAnswer | null; text: string; found: boolean; after: number } | { t: 'check'; check: Exclude<SayCheck, { t: 'found' }> };
type Shown = Told | SayRefusal | null;

const noop = () => undefined;
const FILE_FAILURES: ReadonlyMap<string, 'files.server.disabled' | 'files.server.type' | 'files.server.large' | 'files.server.full' | 'files.server.invalid' | 'files.server.busy'> = new Map([
  ['files_not_accepted', 'files.server.disabled'], ['file_type_refused', 'files.server.type'],
  ['file_too_large', 'files.server.large'], ['bot_files_full', 'files.server.full'], ['file_invalid', 'files.server.invalid'],
  ['file_busy', 'files.server.busy'],
] as const);
type T = ReturnType<typeof useStrings<typeof strings>>;

/** A refused message with files, in words that name the Files setting that lifts it (details.switch) and the size limit it
 *  went over (details.max_bytes). Not accepted names both ways in: the owner switch, and a restart of a conversation that
 *  started before files (while the owner switch reads on). A too-large refusal without a limit is the pictures' budget
 *  together, which no setting lifts. undefined for any other refusal. */
export function fileFailureWords(t: T, f: { code?: string; status?: number; details?: unknown }, policy: FilePolicy | undefined): string | undefined {
  const r = fileRefusalOf(f.code, f.status, f.details);
  if (!r) {
    const key = FILE_FAILURES.get(f.code ?? '');
    return key ? t(key) : undefined;
  }
  switch (r.code) {
    case 'files_not_accepted':
      return t(policy?.accept_owner === false ? 'files.server.disabled' : 'files.server.notAccepted');
    case 'file_type_refused':
      return t(r.switch === 'any_type_owner' ? 'files.server.typeAny' : r.switch === 'allowed_kinds' ? 'files.server.typeKind' : 'files.server.type');
    case 'file_too_large':
      if (r.maxBytes === undefined) return t('files.server.largePictures');
      return t(r.switch === 'max_file_bytes' ? 'files.server.largeSwitch' : r.switch === 'any_type_owner' ? 'files.server.largeAny' : 'files.server.largeFixed',
        { max: formatBytes(r.maxBytes) });
    case 'bot_files_full':
      return t('files.server.full');
    case 'file_invalid':
      return t('files.server.invalid');
    case 'file_busy':
      return t('files.server.busy');
  }
}

/** Whether a thread row names message `id` as answered. The agent writes message_ids only on the rows that end the turn that
 *  answered them (its reply, its [error], [provider] or [limit] row), so older answers, other turns and helpers' rows
 *  ([stop], [gone]) never count, whenever they reach the page. */
export const answeredIn = (rows: readonly LogRow[] | undefined, id: string): boolean => rows?.some((r) => r.messageIds?.includes(id) === true) ?? false;

const newestOf = (rows: readonly LogRow[] | undefined): number => rows?.reduce((m, r) => Math.max(m, r.seq), -1) ?? -1;

export function Say({ bot, botKey, fileCap, adds, leadFiles, rows, viewAt, onReadView, onOpenVoiceSettings, stale = false, openingOver, onAskCard, onSent, onLeaving, model, think, allow, next, blind }: Props) {
  const t = useStrings(strings);
  const tm = useStrings(mentionStrings);
  const to = useStrings(addStrings);
  // In a browser the Hub's one message box, as an agent's chat has it; the terminal keeps its one row.
  const web = hostEnv().browserPage === true;
  const Box = (web ? MessageBox : Composer) as typeof MessageBox & typeof Composer;
  const say = useSay(botKey, bot.uid);
  const online = useOnline();
  const talk = useTalkSlots(bot, botKey, rows, onReadView ?? noop, onOpenVoiceSettings ?? noop, stale);
  const { text, setText, now, unsure, stillThose, arrived, refusal, setRefusal } = useSayDraft(botKey, bot.uid);
  const join = useJoinDraft(botKey, bot.uid);
  const clean = text.trim();
  /** What the person wrote in New Bot: this box sends it, once the Bot is there (firstWords.ts). */
  const first = useFirstWords(botKey);
  const isFirst = (words: string): boolean => first !== null && (words.trim() === first.words || words.trim() === ownWords(first.words).trim());
  // The files of this box, from "+" to the send (add/useFiles.tsx). Those of a message whose answer was lost are kept under its send, and
  // stand in the box again when it is to be written again (giveBack). A change in whether files can be sent now (a capability or session
  // read) never drops them: they stay, Send says why it waits, and the person removes them or waits.
  const files = useFiles({ bot, botKey, cap: fileCap ?? null, lead: leadFiles ?? null, held: say.held, page: adds, words: clean });
  const sendingNow = useRef(false);
  // The messages the thread draws while they are on their way (`onLeaving`), with the box's own words for them. Those stay the draft until
  // the Bot has them (nothing is lost if they do not go), but the box shows itself empty, and what is typed then is the next message.
  // `edited`: something was typed since, so the draft is that next message, also where it comes to the same words.
  // `withFiles`: its files went back beside the box, so it is not sent again from the thread without them.
  type Row = Leaving & { words: string; wire: string; own: boolean; edited?: true; takenAt?: number; withFiles?: boolean };
  const rowsKey = useDraftKey(botKey, bot.uid);
  // The terminal's thread draws none of them: there the words stay in the box, to be seen, until the Bot has them.
  const draws = web && onLeaving !== undefined;
  const [leaving, setLeaving] = useState<readonly Row[]>(() => (draws ? notGoneOf<Row>(rowsKey) : []));
  // Another account: its own rows, never those of the one before.
  const [rowsOf, setRowsOf] = useState(rowsKey);
  if (rowsOf !== rowsKey) { setRowsOf(rowsKey); setLeaving(draws ? notGoneOf<Row>(rowsKey) : []); }
  const drawnBox = useRef(true);
  useLayoutEffect(() => { drawnBox.current = true; return () => { drawnBox.current = false; }; }, []);
  // One sent from this Bot's box before it was closed and opened again, and refused only now.
  useLayoutEffect(() => {
    const take = (m: Leaving) => setLeaving((cur) => [...cur, m as Row]);
    openBoxes.set(rowsKey, take);
    return () => { if (openBoxes.get(rowsKey) === take) openBoxes.delete(rowsKey); };
  }, [rowsKey]);
  // (A Bot without a uid cannot be told from a later one of its name: nothing of it is kept.)
  useLayoutEffect(() => { if (draws && bot.uid) keepNotGone(rowsKey, leaving.filter((m) => m.state === 'failed')); }, [leaving, rowsKey, bot.uid, draws]);
  const away = leaving.some((m) => m.own && !m.edited && m.state !== 'in' && m.words === clean);
  const retyped = useRef(new Set<number>());
  const write = (v: string) => {
    const under = leaving.filter((m) => m.own && !m.edited && m.state !== 'in').map((m) => m.id);
    if (under.length > 0) {
      under.forEach((id) => retyped.current.add(id));
      setLeaving((cur) => cur.map((m) => (under.includes(m.id) ? { ...m, edited: true } : m)));
    }
    setText(v);
  };
  // Words put into the box from elsewhere (another page, a card, a link of an answer) come under the draft, which is that message still:
  // they are the next message by themselves, or it would stand in the thread and in the box, and go twice.
  useLayoutEffect(() => {
    const under = leaving.find((m) => m.own && !m.edited && m.state !== 'in' && m.words !== clean);
    if (under) write(restUnder(clean, under.words) ?? text);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `write` is new on each render and reads these same two
  }, [leaving, clean]);
  const tellLeaving = useRef(onLeaving);
  useLayoutEffect(() => { tellLeaving.current = onLeaving; });
  // While a request waits, one that did not go cannot be sent again from the thread: it would decline it. Else it says why not now.
  const waitsNow = !!bot.gate, whyRow = say.held || say.sending ? t('say.whyHeld') : !online ? t('say.whyOffline') : stale ? t('bot.stale') : undefined;
  useLayoutEffect(() => {
    tellLeaving.current?.(leaving.map((m) => (m.state !== 'failed' ? m : { ...m, ...(whyRow ? { why: whyRow } : {}),
      ...(waitsNow || m.withFiles ? {} : { again: () => void sendAgain.current(m.wire, true) }), edit: () => editRow.current(m) })));
  }, [leaving, waitsNow, whyRow]);
  // A file put beside words that did not go: they stand in the box again, and both go together.
  const filesNow = files.count > 0;
  useEffect(() => {
    if (filesNow) setLeaving((cur) => (cur.some((m) => m.state === 'failed' && m.own && !m.edited) ? cur.filter((m) => !(m.state === 'failed' && m.own && !m.edited)) : cur));
  }, [filesNow, leaving]);
  useLayoutEffect(() => () => tellLeaving.current?.([]), []);
  // One the Bot has is the thread's own row by then: nothing is drawn beside the log for longer. One that waits its turn stays meanwhile.
  // Only a read of the Bot begun after its answer knows how many still wait: as many of the newest do, and those before them have their turn.
  // `viewAt` says when a read ended, so the first that ends after the answer may have begun before it: the second counts.
  const [reads, setReads] = useState<{ last?: number; before?: number }>({ last: viewAt });
  if (viewAt !== reads.last) setReads({ last: viewAt, before: reads.last });
  const readFrom = viewAt === reads.last ? reads.before : reads.last;
  const waited = bot.turnUnread || readFrom === undefined ? [] : leaving.filter((m) => m.queued && m.takenAt !== undefined && readFrom > m.takenAt);
  const begun = waited.slice(0, Math.max(0, waited.length - bot.queued)).map((m) => m.id).join(' ');
  useEffect(() => {
    if (!begun) return;
    const now = new Set(begun.split(' '));
    setLeaving((cur) => cur.map((m) => (now.has(String(m.id)) ? { ...m, queued: false } : m)));
  }, [begun]);
  const taken = leaving.filter((m) => m.state === 'in' && !m.queued).map((m) => m.id).join(' ');
  useEffect(() => {
    if (!taken) return undefined;
    const over = new Set(taken.split(' '));
    const id = setTimeout(() => setLeaving((cur) => cur.filter((m) => !over.has(String(m.id)))), LEFT_MS);
    return () => clearTimeout(id);
  }, [taken]);
  // "@": files, notes and more of the computers this Bot can use. A computer that is not on its list stays in sight, gray.
  const at = botReach(botKey);
  const allowed = bot.allowedComputers?.join('\n') ?? null;
  const toList = adds?.onSettings;
  const reach = useCallback((c: FilesComputer) => (outOfReach(c, { realm: at.realm, allowed: allowed === null ? null : allowed.split('\n'), own: at.own }) === 'list'
    ? { why: tm('off.list'), ...(toList ? { way: { label: tm('off.list.way'), onPress: () => toList('guardrails') } } : {}) } : null), [at.realm, at.own, allowed, tm, toList]);
  // Its own computer stands first, also before the list of computers is read.
  const home = restartTarget(at.own);
  const homeId = parseBotKey(botKey)?.computerId;
  const homeName = adds?.computers?.find((c) => c.id === at.own || c.id === homeId)?.name;
  const mentionDraft = `bot|${useDraftKey(botKey, bot.uid)}`;
  const mentions = useMentionHost({
    realm: at.realm, reach, draft: mentionDraft,
    own: home ? { id: home.container.id, name: homeName ?? '', project: home.project.id, server: home.container.server_name ?? '', folder: '' } : null,
  });
  const policy = bot.files;
  // The agent takes files but the owner switch is off: a drop or paste does nothing, so the composer names the switch.
  const ownerOff = fileCap === true && policy?.accept_owner === false;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  /** Puts `words` into the box while nothing stands there; false: something does, and it stays. Asked of the draft, not of this
   *  box: a send answered late may find the box closed, opened again and written in. */
  const intoBox = (words: string): boolean => {
    if (now().trim() !== '') return false;
    // One that was sent before brings what it mentions.
    setText(mentionsKept.takenBack(mentionDraft, words, ownWords(words), ''));
    return true;
  };
  // The tab's Jump to newest puts the keyboard in this box (ActivityTab), under the newest content.
  // The thread's card of a plan that could not answer sends the unanswered message again through this box (PlanCard).
  const sendAgain = useRef<(text: string, row?: boolean) => Promise<boolean>>(async () => false);
  /** Edit on a message that did not go: its words come back to the box, and it leaves the thread. */
  const editRow = useRef<(m: Row) => void>(noop);
  /** The newest row the thread had when a held message was last asked for by itself. */
  const askedAt = useRef(-1);
  const checkNow = useRef<(press: boolean) => Promise<void>>(async () => undefined);
  useChatBoxSlot({
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    send: (words) => sendAgain.current(words),
    fill: (words) => {
      join(mentionsKept.takenBack(mentionDraft, words, ownWords(words), now()));
      inputRef.current?.focus({ preventScroll: true });
    },
  });
  useOpeningFocus(inputRef, botKey, openingOver, !!bot.gate, onAskCard);
  const [told, setTold] = useState<Told | null>(null);
  const shown: Shown = told ?? refusal;
  const setShown = (next: Shown) => {
    const not = next !== null && 'unsent' in next ? next : null;
    setRefusal(not);
    setTold(next !== null && !('unsent' in next) ? next : null);
  };
  // Characters, as the kit's counter and the words count them; the body budget (bytes) is messageFits' own check.
  const tooLong = [...withMentions(text, mentions)].length > TASK_MESSAGE_MAX;
  const locked = say.held || say.sending;
  const fileProblem = files.why;
  // Offline (the browser says so) before out of date, which it causes: the person can write, and Send says why it waits.
  const whyNot = locked ? t('say.whyHeld') : !online ? t('say.whyOffline') : stale ? t('bot.stale') : files.reads ? t('files.reading') : tooLong ? t('say.whyLong') : fileProblem
    ?? (clean === '' && files.count === 0 ? t('say.whyEmpty') : undefined);
  // The draft stays editable while a message is sending or held (kit Composer), so a finished send clears the box only while it
  // still holds the words that were sent: anything typed since is kept (sayDrafts `arrived`, also when the Bot was closed meanwhile).
  // When the send answered (a done send or a found message refreshes the Bot's read first, so any read stamped later was asked
  // for after the Bot had the message).
  const sentAt = useRef<number | null>(null);
  const answered = (answer: SayAnswer | null, words: string, after: number, found = false) => {
    sentAt.current = Date.now();
    setShown({ t: 'answer', answer, text: words, found, after });
  };
  const sentAnswer = shown?.t === 'answer' ? shown.answer : undefined;
  const sentState = sentAnswer === undefined ? null : (sentAnswer?.state ?? 'posted');
  const sentTurn = sentAnswer?.turnId ?? null;
  const sentId = sentAnswer?.messageId ?? null;
  const { turnRunning, turnId, turnUnread } = bot;
  const queued = bot.queued > 0;
  useEffect(() => {
    if (sentState === null) return;
    const at = sentAt.current;
    const readAfter = at !== null && viewAt !== undefined && viewAt > at;
    // A read that did not say whether a turn runs proves nothing (unknown, never finished).
    // One that waited and is queued no more has its turn: the line says so, not the message.
    const turnOver = readAfter && !turnUnread && !queued && (!turnRunning || sentState === 'queued' || (sentTurn !== null && turnId !== null && turnId !== sentTurn));
    // Posted or queued alike: the row that ends its own turn names it.
    const rowEnded = sentId !== null && answeredIn(rows, sentId);
    if (turnOver || rowEnded) setTold(null);
  }, [sentState, sentTurn, sentId, rows, viewAt, turnRunning, turnId, turnUnread, queued]);
  // The page is told, before it is drawn: the line says the Bot works, or the message that it waits.
  const tell = useRef(onSent);
  useLayoutEffect(() => { tell.current = onSent; });
  const sentText = shown?.t === 'answer' ? shown.text : '';
  const sentAfter = shown?.t === 'answer' ? shown.after : -1;
  const sentFound = shown?.t === 'answer' && shown.found;
  useLayoutEffect(() => {
    tell.current?.(sentState === null || say.held ? null : { state: sentState, text: messageText(sentText), found: sentFound, after: sentAfter, at: sentAt.current ?? 0 });
  }, [sentState, sentText, sentFound, sentAfter, say.held]);
  useLayoutEffect(() => () => tell.current?.(null), []);

  /** Sends the box, or `words` alone (a message that was never answered): what stands in the box and its files stay then. When it
   *  cannot go now (another message is held, no connection) or was refused, the words are put into the empty box, never lost.
   *  False: they did not go, and other words stand in the box, so whoever gave them keeps them. `before`: the box's words as they went
   *  the first time, with what they mentioned then. `row`: they stand in the thread as not sent, and do so again if they fail again. */
  const send = async (words?: string, before?: string, row = false): Promise<boolean> => {
    const own = words === undefined;
    // A message answers a waiting request for the person (it declines or skips it): only the box's own Send may, which says so first.
    if (row && bot.gate) return false;
    if (sendingNow.current || files.readsNow() || (own ? whyNot !== undefined : locked || !online || stale)) {
      const back = !own && intoBox(words);
      // In the box now, so no longer in the thread: it could go from both.
      if (back && row) setLeaving((cur) => cur.filter((m) => !(m.state === 'failed' && m.wire === words)));
      return back;
    }
    const clean = own ? text.trim() : words;
    const going = own && files.count > 0 ? files.going() : null;
    // The first words, as they were written and alone, go under their own key each time (a changed text is another message).
    const opening = going === null && isFirst(clean);
    // What people see of it: never the list of what it mentions.
    const plain = ownWords(clean).trim();
    const unsent: Unsent = { words: plain, files: going?.key ?? '' };
    // As the box holds them, wherever they came from: they are looked for there, and taken out once they arrived.
    const inHere = own ? clean : plain;
    sendingNow.current = true;
    // On its way from here on, also for a reload in this moment: it is looked for then, not offered a second time.
    if (own) unsure(clean);
    // What is said of the message before stays while this one is on its way: this send's own outcome replaces it. Taking it away
    // here and saying it again on the answer made the page flicker on every message sent while the Bot worked.
    setRefusal(null);
    setTold((cur) => (cur?.t === 'answer' ? cur : null));
    files.settled();
    sentAt.current = null;
    const after = newestOf(rows);
    askedAt.current = after;
    // What goes: the words with what they mention now. Sent again, it is this same text, whatever was picked since. The first words go as
    // they were written, with what they mentioned then: their key stands for exactly that text.
    const wire = before ?? (opening && first ? first.words : !own ? clean : withMentions(clean, mentions));
    const mine = { id: ++leavingId, text: messageText(plain), ...(going ? { files: going.manifest.map((f): SentFile => ({ name: f.name, size: f.size, ...(f.image ? { image: true } : {}) })) } : {}), after, at: new Date().toISOString(), state: 'out' as const, words: inHere.trim(), wire: wire.trim(), own };
    // (The same message again: it takes the place of the one that did not go.)
    if (draws) setLeaving((cur) => [...cur.filter((m) => !(m.state === 'failed' && m.wire === mine.wire)), mine]);
    // After a sign-out nothing of it is kept, nor for a Bot without a uid.
    const ours = () => !!bot.uid && rowsKey.startsWith(`${capture().account ?? ''}|`);
    const keeps = () => draws && ours();
    // One message is held at a time: what was kept of the one before is told by now.
    lostWords.delete(rowsKey);
    const left = (state: 'in' | 'failed' | null, queued: boolean) => {
      const told = { state: state ?? 'in', ...(queued ? { queued, takenAt: Date.now() } : {}), ...(state === 'failed' && going ? { withFiles: true } : {}) };
      setLeaving((cur) => (state === null ? cur.filter((m) => m.id !== mine.id) : cur.map((m) => (m.id !== mine.id ? m : { ...m, ...told }))));
      // The box was closed meanwhile: the one opened since says so, else the next one.
      if (state !== 'failed' || drawnBox.current || !keeps()) return;
      const late: Row = { ...mine, ...told, ...(retyped.current.has(mine.id) ? { edited: true as const } : {}) };
      const box = openBoxes.get(rowsKey);
      if (box) box(late); else keepNotGone(rowsKey, [...notGoneOf<Row>(rowsKey), late]);
    };
    try {
      const r = await (going ? say.send(wire, going.wires, going.manifest) : say.send(wire, undefined, undefined, opening ? firstWordsKey(first, bot.uid) : undefined));
      const data = r.outcome === 'done' ? (r.data as SayAnswer | SayDropped | null | undefined) ?? null : null;
      // Words alone that did not go keep their place in the thread, marked. Files, the first words, and an outcome that is not known go
      // back to the box, which says what became of them.
      // The first words, sent a second time, may stand in the box from the first time: alone, or with others under them.
      const holdsThem = () => now().trim() === mine.words || restUnder(now().trim(), mine.words) !== null;
      const kept = own || (data?.state !== 'dropped' && (r.outcome === 'done' || r.outcome === 'pending')) || (opening && holdsThem()) || intoBox(clean);
      // One that stood there already, and the first words of a new Bot, stay there when the box has no place for them.
      // Something else was typed in its place: the box does not have its words any more, so the thread keeps them.
      if (own && now().trim() !== mine.words && restUnder(now().trim(), mine.words) === null) retyped.current.add(mine.id);
      const over = retyped.current.has(mine.id);
      const stays = own ? r.outcome !== 'pending' && (over || (going === null && !opening && data?.state !== 'dropped')) : (row || opening) && !kept;
      // Where no thread draws them (a terminal), they go under the words in the box.
      if (stays && !own && !draws) join(ownWords(clean).trim());
      left(r.outcome === 'done' && data?.state !== 'dropped' ? 'in' : stays ? 'failed' : null, data?.state === 'queued');
      // Dropped undelivered: the draft (words and files) stays, for a new send under a new key when the person chooses.
      if (data?.state === 'dropped') {
        // Its key keeps answering that: the same words go as a new message from here.
        if (opening) firstWordsDone(botKey);
        if (own) unsure(null);
        retyped.current.delete(mine.id);
        setShown({ t: 'dropped', dropped: data, unsent });
      } else {
        if (going && (r.outcome === 'done' || r.outcome === 'pending')) files.went(going, r.outcome === 'pending' ? r.hold : undefined);
        // Until the first words are known to have arrived they stand in the box: nothing written in New Bot is lost.
        const written = retyped.current.delete(mine.id);
        if (own && r.outcome !== 'done' && r.outcome !== 'pending') unsure(null);
        if (r.outcome === 'pending') {
          const inBox = own ? !written : opening && (holdsThem() || intoBox(clean));
          // The box does not hold its words (typed over, sent again from the thread, or the first words of a new Bot beside a draft): they
          // are kept for when the message is let go. One of the thread always: what the box holds then may be changed until that moment.
          if (!inBox && mine.words !== '' && ours()) lostWords.set(rowsKey, { words: mine.words, wire: mine.wire });
          unsure(inBox && (own || opening) ? inHere : null);
        }
        if (r.outcome === 'done') {
          // Also when the person wrote something else in their place: a reload does not bring them back then.
          if (opening || (own && first?.state === 'out')) firstWordsDone(botKey);
          const rest = own ? restUnder(now().trim(), mine.words) : null;
          if (written) unsure(null);
          else if (rest !== null) { unsure(null); setText(rest); }
          else if (own || opening) arrived(inHere);
          answered(data, plain, after);
        } else if (r.outcome === 'failed') setShown({ t: 'failed', error: r, code: r.code, status: r.status, details: r.details, unsent });
        else if (r.outcome !== 'pending') setShown({ t: 'notSent', unsent });
      }
      return kept;
    } finally {
      sendingNow.current = false;
    }
  };
  // (Words that still stand in the box go as the box's own: the draft is let go with them.)
  const backInBox = (m: { words: string; wire: string }) => {
    if (now().trim() === m.words) mentionsKept.takenBack(mentionDraft, m.wire, '', '');
    // Other words stand in the box: these go under them.
    else if (!intoBox(m.wire)) join(mentionsKept.takenBack(mentionDraft, m.wire, ownWords(m.wire).trim(), now()));
  };
  editRow.current = (m) => {
    backInBox(m);
    setLeaving((cur) => cur.filter((x) => x.id !== m.id));
  };
  const lostBack = () => {
    const m = lostWords.get(rowsKey);
    lostWords.delete(rowsKey);
    if (m) backInBox(m);
  };
  sendAgain.current = (words, row) => (away && ownWords(words).trim() === clean ? send(undefined, words, row) : send(words, undefined, row));
  // The clock: what the owner wrote to this Bot, as its log holds it. One with a secret in it is not offered: the page never shows that.
  const before = useSentHere(() => (rows ?? []).filter((r) => r.kind === 'user' && !r.peer && isOwnerRow(r) && !messageText(r.text).includes(HIDDEN)).sort((a, b) => a.seq - b.seq)
    .map((r) => ({ id: String(r.seq), text: r.text, at: Date.parse(r.at) || null, files: r.files?.map((x) => x.name) ?? [] })), {
    // A message that did not go stands in the thread, and the box looks empty: it is what holds a new one back.
    isEmpty: (clean === '' || away) && files.count === 0 && !files.reads,
    isFree: !away && !locked && online && !stale && !bot.gate,
    put:(raw, standing) => write(beside(standing, mentionsKept.takenBack(mentionDraft, raw, ownWords(raw), standing))),
    send: (raw) => { setHeldFor(null); void send(raw); },
  });
  const firstWaits = first?.state === 'waits'&& !locked && online && !stale && !bot.gate && !files.reading;
  useEffect(() => {
    if (!firstWaits || first === null || sendingNow.current) return;
    // Marked before it goes, so that a box drawn again never sends it a second time.
    firstWordsOut(botKey);
    void sendAgain.current(first.words);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per wait
  }, [firstWaits]);
  // The page was loaded again while they were on their way: they stand in the box as before, and leave it once the Bot is known to
  // have them. Nothing is sent from here.
  const firstBack = first?.back === true;
  useEffect(() => {
    if (!firstBack || first === null) return;
    if (intoBox(first.words)) unsure(ownWords(first.words).trim());
    firstWordsTaken(botKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per reload
  }, [firstBack]);
  /** The files of a message that is to be written again stand beside its words, as they did before it was sent: never beside other
   *  words (they are named then). Asked while its words are still known (before `unsure`). */
  const giveBack = () => files.back(say.hold, stillThose(), (say.heldFiles ?? []).map((f) => f.name));
  /** `press`: the person asked. Else only an answer that no later one can change is taken; no other is said. */
  const check = async (press = true, read?: SayCheck) => {
    const r = read ?? await say.check();
    // Known now, and only one message is held at a time: the first words are no matter of their own any more.
    if (r.t === 'found' || r.t === 'dropped') firstWordsDone(botKey);
    if (r.t === 'found') {
      lostWords.delete(rowsKey);
      files.settled();
      arrived();
      // Found later: the thread may already hold it, and its answer, which names it.
      answered(r.answer, '', newestOf(rows), true);
    } else if (r.t === 'dropped' && !r.held) {
      giveBack();
      lostBack();
      setShown({ t: 'dropped', dropped: r.dropped, unsent: { words: now().trim(), files: '' } });
    } else if (press || r.t === 'dropped') setShown({ t: 'check', check: r });
  };
  checkNow.current = check;
  /** The first message, asked for again: the Bot is asked for it by its key, and only one it has no record of goes out, under that
   *  same key, so that one which was only slow is still read once. */
  const firstAgain = async () => {
    const r = await say.check();
    if (r.t !== 'missing') return check(true, r);
    if (!(await say.stopTracking())) return;
    setShown(null);
    firstWordsAgain(botKey);
  };
  const firstHeld = say.held && first !== null && firstWordsKey(first, bot.uid) !== undefined;
  const stopTracking = () => void say.stopTracking().then((ok) => {
    if (!ok) return;
    giveBack();
    lostBack();
    unsure(null);
    firstWordsDone(botKey);
    setShown(null);
  });

  const fileFailure = shown?.t === 'failed' ? fileFailureWords(t, shown, policy) : undefined;
  // The Bot dropped the held message with its delivery unknown: no read can tell more, so Check again is not offered.
  const dropUnknown = say.held && shown?.t === 'check' && shown.check.t === 'dropped';
  // The thread went on while the message is held: it may stand there by now, with its answer. A row proves nothing about it, so
  // the Bot is asked by the message's key, once for each newest row, as Check again does. After a reload the first rows ask.
  const newest = newestOf(rows);
  useEffect(() => {
    if (!say.held || say.checking || dropUnknown || newest <= askedAt.current) return;
    askedAt.current = newest;
    void checkNow.current(false);
  }, [say.held, say.checking, dropUnknown, newest]);
  // The first words were on their way when the page was loaded again (or this box closed): the Bot is asked for them at once and with
  // each new row, so that they do not stand in the box beside a thread that has them.
  const firstAway = first?.state === 'out' && say.away && !say.held;
  useEffect(() => {
    const idem = firstWordsKey(first, bot.uid);
    if (!firstAway || idem === undefined) return;
    return askAFewTimes(async () => {
      const answer = sendingNow.current ? null : await say.ask(idem);
      if (answer === null || sendingNow.current) return false;
      firstWordsDone(botKey);
      arrived();
      answered(answer, '', newest, true);
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each newest row
  }, [firstAway, newest]);
  // Any message that was on its way then: while it is not known to have arrived, Send waits. The Bot is asked by its key at once
  // and with each new row, so that Send is free as soon as the Bot has it.
  const goneAway = say.away && !say.held && !firstAway;
  useEffect(() => {
    if (!goneAway) return;
    return askAFewTimes(async () => {
      const answer = sendingNow.current ? null : await say.letGo();
      if (answer === null || sendingNow.current) return false;
      arrived();
      answered(answer, '', newest, true);
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once for each newest row
  }, [goneAway, newest]);
  // Sends what the box holds now, as Send does (never a message whose outcome is not known: Send waits then). Not while a card
  // waits: a message answers it, and only Send says so first. Nor where the box holds other words or files than the ones that did
  // not go (the person wrote on meanwhile, or since): Try again would send those in their place.
  const inBox = shown !== null && 'unsent' in shown && shown.unsent.words === clean && shown.unsent.files === files.going().key;
  const again = bot.gate || !inBox || away ? undefined : <Button size="sm" isDisabled={whyNot !== undefined} disabledReason={whyNot} onPress={() => void send()}>{t(isFirst(clean) ? 'say.first.again' : 'action.tryAgain')}</Button>;
  // Draft-over-limit stays attached to the field; the waiting-gate note sits cleanly as helper text under the composer.
  // noDetails: draft validation is local and no request has been sent.
  const notes: ComposerNote[] = [
    ...(tooLong ? [{ key: 'long', text: t('task.msgTooLong', { max: String(TASK_MESSAGE_MAX) }), warn: true, describes: true, attached: true }] : []),
    ...(firstAway ? [{ key: 'first', text: t('say.whyHeld'), busy: true }] : []),
    ...(files.reading ? [{ key: 'reading',text: t('files.reading'), busy: true }] : []),
    ...(files.leadOff && files.count === 0 ? [{ key: 'lead-files', text: t('files.leadOff'), ...(adds?.onRestart ? { end: <TextButton onPress={adds.onRestart}>{t('conv.reset')}</TextButton> } : {}) }] : []),
    ...(blind && files.pictures ? [{
      key: 'blind',
      text: [t(policy?.vision_fallback === 'say' ? 'files.blind.say' : 'files.blind.helper', { model: blind.name }), ...(blind.other ? [t('files.blind.other', { model: blind.other })] : [])].join(' '),
      ...(model?.onOpen ? { end: <TextButton literal onPress={model.onOpen}>{t('files.blind.choose')}</TextButton> } : {}),
    }] : []),
    ...(ownerOff ? [{ key: 'owner-files', text: t('files.server.disabled'),
      // With a file in the box, the reason under it has this very button.
      ...(adds?.onSettings && files.count === 0 ? { end: <TextButton onPress={() => adds.onSettings?.('files')}>{to('add.way.settings')}</TextButton> } : {}) }] : []),
    ...(fileProblem ? [{ key: 'file-policy', text: fileProblem, warn: true, describes: true, end: files.wayOut }] : []),
    ...talk.notes,
  ];
  // A card that arrived while the person was writing held their first send back (kit gateSend): said in place of the standing note.
  const gateId = bot.gate ? `${bot.gate.id}~${bot.gate.generation}` : null;
  const [heldFor, setHeldFor] = useState<string | null>(null);
  const held = gateId !== null && heldFor === gateId;
  const gateNote = !bot.gate ? null
    : bot.gate.type === 'question' ? t(held ? 'say.heldQuestion' : 'say.skipsQuestion') : t(held ? 'say.heldDeclines' : 'say.declines');
  const gateNoteId = useId();
  // In a browser the request stands on the box itself, one shape with it: nothing is drawn between them. The box says it once there is
  // something to send, or Send was held back; until then a screen reader hears it with the box.
  const noteInBox = web && gateNote !== null && (held || clean !== '' || files.count > 0);
  if (noteInBox) notes.push({ key: 'gate', text: gateNote, describes: true, status: true });
  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof el.getAttribute !== 'function' || !gateNote || noteInBox) return;
    const prev = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== gateNoteId);
    el.setAttribute('aria-describedby', [...prev, gateNoteId].join(' '));
    return () => {
      const cur = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== gateNoteId);
      if (cur.length > 0) el.setAttribute('aria-describedby', cur.join(' '));
      else el.removeAttribute('aria-describedby');
    };
  }, [gateNote, gateNoteId, noteInBox, tooLong, fileProblem]);

  return (
    <div className={s.say}>
      {firstHeld ? (
        <OutcomeBanner
          kind="pending" /* noDetails: a lost answer has no error to show; the banner says what is and is not known */
          title={t(first?.later ? 'say.maybe' : 'say.first.maybe')}
          known={t('say.first.maybeKnown')}
          actions={<Button size="sm" busy={say.checking} onPress={() => void firstAgain()}>{t('say.first.again')}</Button>}
          attempt={say.hold}
          // Only once asking the Bot did not settle it: the way out for a computer that does not answer.
          {...(shown?.t === 'check' ? { onDismiss: stopTracking } : {})}
        />
      ) : say.held && (
        <OutcomeBanner
          kind="pending" /* noDetails: a lost answer has no error to show; the banner says what is and is not known */
          title={t('say.maybe')}
          known={dropUnknown ? t('say.maybeDropped') : t('say.maybeKnown')}
          checkLine={dropUnknown ? undefined : t('say.maybeCheck')}
          stopLine={t('say.maybeStop')}
          onCheck={dropUnknown ? undefined : () => void check()}
          checking={say.checking}
          attempt={say.hold}
          onDismiss={stopTracking}
        />
      )}
      {say.held && !!say.heldFiles?.length && <HeldFiles files={say.heldFiles} />}
      {say.held && shown?.t === 'check' && shown.check.t !== 'dropped' && <Band size="table">{t(`say.check.${shown.check.t}`)}</Band>}
      {/* A refused file is not sent better a second time: its words say what to change. */}
      {shown?.t === 'failed' && <OutcomeBanner kind="failed" title={t(isFirst(shown.unsent.words) && !first?.later ? 'say.first.failed' : 'say.failed')} body={fileFailure} error={shown.error} actions={fileFailure ? undefined : again} />}
      {shown?.t === 'dropped' && <OutcomeBanner kind="failed" /* noDetails: the Bot's answer names its reason, and the words say it */ title={voiceWords('textDropped', shown.dropped.reason)} />}
      {shown?.t === 'notSent' && !away && <Band size="table" actions={again}>{t('say.notSent')}</Band>}
      {talk.band}
      <AddBands of={files.bands} bot={bot} />
      {/* What Send does to the waiting request, or that Send was held back for it. */}
      {gateNote && !noteInBox && <div id={gateNoteId} role="status" className={web ? SR_ONLY : undefined}>{web ? gateNote : <RowNote>{gateNote}</RowNote>}</div>}
      {web && !gateNote && next && <RowNote>{next}</RowNote>}
      <Box
        {...(web ? { model, think, permissions: allow ? () => allow : null } : { tools: think ?? undefined, inline: true, flush: true })}
        draft={away ? '' : text}
        setDraft={write}
        inputRef={inputRef}
        placeholder={t('say.label')}
        label={t('say.label')}
        max={TASK_MESSAGE_MAX}
        canSend={whyNot === undefined && !away}
        onSend={() => { setHeldFor(null); void send(); }}
        gateId={gateId}
        onGateHeld={setHeldFor}
        sendWhy={whyNot ?? (away ? t('say.whyEmpty') : undefined)}
        sendQuiet={!!bot.gate}
        notes={notes}
        mic={talk.mic}
        talk={talk.talk}
        captions={talk.captions}
        attachments={away ? [] : files.chips}
        attachLabel={files.attachLabel}
        onAddFiles={files.take}
        onPathRefused={files.pathRefused}
        pathMax={files.pathMax}
        addOff={files.addOff}
        uploadLabel={files.uploadLabel}
        addMenu={files.addMenu}
        show={files.show}
        onRemoveAttachment={(id) => { if (!sendingNow.current) files.remove(id); }}
        flash={false}
        // A gate arriving never takes focus from this box: BotPane's keyboardHeld (the shell's typing rule) covers it.
        onTyping={noop}
        mentions={mentions}
        before={before}
      />
      <AttachDialogs show={files.shown} />
    </div>
  );
}

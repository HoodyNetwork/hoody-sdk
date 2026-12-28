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
import { Band, Button, Composer, OutcomeBanner, RowNote, formatBytes, useStrings, type ComposerNote } from '@kit';
import { useEffect, useId, useLayoutEffect, useRef, useState, type MutableRefObject, type ReactNode } from 'react';
import { AttachDialogs } from '../../attach/links';
import { AddBands, useFiles, type AddPage, type FileCap } from '../add/useFiles';
import { useSay, type BotView, type LogRow, type SayAnswer, type SayCheck, type SayDropped } from '../data';
import { fileRefusalOf, type FilePolicy, type LeadFiles } from '../files.logic';
import { messageText, TASK_MESSAGE_MAX } from '../logic';
import { useJoinDraft, useSayDraft, type SayRefusal, type Unsent } from '../sayDrafts';
import strings from '../strings.en.json';
import { useTalkSlots } from '../voice/TalkHost';
import { voiceWords } from '../voice/voiceWords';
import { useChatBoxSlot } from './chatBox';
import { HeldFiles } from './FileCards';
import { useOpeningFocus } from './openingFocus';
import { useOnline } from './useBotActivity';
import s from './pane.module.css';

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
  /** The message the Bot has taken, while no read says its turn is over; null for none. */
  onSent?: (sent: SentNow | null) => void;
  /** How hard the Bot thinks (BotThink), in the row beside Talk; absent: nothing to choose. */
  think?: ReactNode;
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

export function Say({ bot, botKey, fileCap, adds, leadFiles, rows, viewAt, onReadView, onOpenVoiceSettings, stale = false, openingOver, onSent, think }: Props) {
  const t = useStrings(strings);
  const say = useSay(botKey, bot.uid);
  const online = useOnline();
  const talk = useTalkSlots(bot, botKey, rows, onReadView ?? noop, onOpenVoiceSettings ?? noop, stale);
  const { text, setText, now, unsure, stillThose, arrived, refusal, setRefusal } = useSayDraft(botKey, bot.uid);
  const join = useJoinDraft(botKey, bot.uid);
  const clean = text.trim();
  // The files of this box, from "+" to the send (add/useFiles.tsx). Those of a message whose answer was lost are kept under its send, and
  // stand in the box again when it is to be written again (giveBack). A change in whether files can be sent now (a capability or session
  // read) never drops them: they stay, Send says why it waits, and the person removes them or waits.
  const files = useFiles({ bot, botKey, cap: fileCap ?? null, lead: leadFiles ?? null, held: say.held, page: adds, words: clean });
  const sendingNow = useRef(false);
  const policy = bot.files;
  // The agent takes files but the owner switch is off: a drop or paste does nothing, so the composer names the switch.
  const ownerOff = fileCap === true && policy?.accept_owner === false;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  /** Puts `words` into the box while nothing stands there; false: something does, and it stays. Asked of the draft, not of this
   *  box: a send answered late may find the box closed, opened again and written in. */
  const intoBox = (words: string): boolean => {
    if (now().trim() !== '') return false;
    setText(words);
    return true;
  };
  // The tab's Jump to newest puts the keyboard in this box (ActivityTab), under the newest content.
  // The thread's card of a plan that could not answer sends the unanswered message again through this box (PlanCard).
  const sendAgain = useRef<(text: string) => Promise<boolean>>(async () => false);
  /** The newest row the thread had when a held message was last asked for by itself. */
  const askedAt = useRef(-1);
  const checkNow = useRef<(press: boolean) => Promise<void>>(async () => undefined);
  useChatBoxSlot({
    focus: () => inputRef.current?.focus({ preventScroll: true }),
    send: (words) => sendAgain.current(words),
    fill: (words) => {
      join(words);
      inputRef.current?.focus({ preventScroll: true });
    },
  });
  useOpeningFocus(inputRef, botKey, openingOver, !!bot.gate);
  const [told, setTold] = useState<Told | null>(null);
  const shown: Shown = told ?? refusal;
  const setShown = (next: Shown) => {
    const not = next !== null && 'unsent' in next ? next : null;
    setRefusal(not);
    setTold(next !== null && !('unsent' in next) ? next : null);
  };
  // Characters, as the kit's counter and the words count them; the body budget (bytes) is messageFits' own check.
  const tooLong = [...text].length > TASK_MESSAGE_MAX;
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
   *  False: they did not go, and other words stand in the box, so whoever gave them keeps them. */
  const send = async (words?: string): Promise<boolean> => {
    const own = words === undefined;
    if (sendingNow.current || files.readsNow() || (own ? whyNot !== undefined : locked || !online || stale)) return !own && intoBox(words);
    const clean = own ? text.trim() : words;
    const going = own && files.count > 0 ? files.going() : null;
    const unsent: Unsent = { words: clean.trim(), files: going?.key ?? '' };
    sendingNow.current = true;
    // What is said of the message before stays while this one is on its way: this send's own outcome replaces it. Taking it away
    // here and saying it again on the answer made the page flicker on every message sent while the Bot worked.
    setRefusal(null);
    setTold((cur) => (cur?.t === 'answer' ? cur : null));
    files.settled();
    sentAt.current = null;
    const after = newestOf(rows);
    askedAt.current = after;
    try {
      const r = await (going ? say.send(clean, going.wires, going.manifest) : say.send(clean));
      const data = r.outcome === 'done' ? (r.data as SayAnswer | SayDropped | null | undefined) ?? null : null;
      const kept = own || (data?.state !== 'dropped' && (r.outcome === 'done' || r.outcome === 'pending')) || intoBox(clean);
      // Dropped undelivered: the draft (words and files) stays, for a new send under a new key when the person chooses.
      if (data?.state === 'dropped') setShown({ t: 'dropped', dropped: data, unsent });
      else {
        if (going && (r.outcome === 'done' || r.outcome === 'pending')) files.went(going, r.outcome === 'pending' ? r.hold : undefined);
        if (r.outcome === 'pending') unsure(own ? clean : null);
        if (r.outcome === 'done') {
          if (own) arrived(clean);
          answered(data, clean, after);
        } else if (r.outcome === 'failed') setShown({ t: 'failed', error: r, code: r.code, status: r.status, details: r.details, unsent });
        else if (r.outcome !== 'pending') setShown({ t: 'notSent', unsent });
      }
      return kept;
    } finally {
      sendingNow.current = false;
    }
  };
  sendAgain.current = send;
  /** The files of a message that is to be written again stand beside its words, as they did before it was sent: never beside other
   *  words (they are named then). Asked while its words are still known (before `unsure`). */
  const giveBack = () => files.back(say.hold, stillThose(), (say.heldFiles ?? []).map((f) => f.name));
  /** `press`: the person asked. Else only an answer that no later one can change is taken; no other is said. */
  const check = async (press = true) => {
    const r = await say.check();
    if (r.t === 'found') {
      files.settled();
      arrived();
      // Found later: the thread may already hold it, and its answer, which names it.
      answered(r.answer, '', newestOf(rows), true);
    } else if (r.t === 'dropped' && !r.held) {
      giveBack();
      setShown({ t: 'dropped', dropped: r.dropped, unsent: { words: now().trim(), files: '' } });
    } else if (press || r.t === 'dropped') setShown({ t: 'check', check: r });
  };
  checkNow.current = check;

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
  // Sends what the box holds now, as Send does (never a message whose outcome is not known: Send waits then). Not while a card
  // waits: a message answers it, and only Send says so first. Nor where the box holds other words or files than the ones that did
  // not go (the person wrote on meanwhile, or since): Try again would send those in their place.
  const inBox = shown !== null && 'unsent' in shown && shown.unsent.words === clean && shown.unsent.files === files.going().key;
  const again = bot.gate || !inBox ? undefined : <Button size="sm" isDisabled={whyNot !== undefined} disabledReason={whyNot} onPress={() => void send()}>{t('action.tryAgain')}</Button>;
  // Draft-over-limit stays attached to the field; the waiting-gate note sits cleanly as helper text under the composer.
  // noDetails: draft validation is local and no request has been sent.
  const notes: ComposerNote[] = [
    ...(tooLong ? [{ key: 'long', text: t('task.msgTooLong', { max: String(TASK_MESSAGE_MAX) }), warn: true, describes: true, attached: true }] : []),
    ...(files.reading ? [{ key: 'reading', text: t('files.reading'), busy: true }] : []),
    ...(files.leadOff && files.count === 0 ? [{ key: 'lead-files', text: t('files.leadOff') }] : []),
    ...(ownerOff ? [{ key: 'owner-files', text: t('files.server.disabled') }] : []),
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
  useEffect(() => {
    const el = inputRef.current;
    if (!el || typeof el.getAttribute !== 'function' || !gateNote) return;
    const prev = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== gateNoteId);
    el.setAttribute('aria-describedby', [...prev, gateNoteId].join(' '));
    return () => {
      const cur = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter((id) => id && id !== gateNoteId);
      if (cur.length > 0) el.setAttribute('aria-describedby', cur.join(' '));
      else el.removeAttribute('aria-describedby');
    };
  }, [gateNote, gateNoteId, tooLong, fileProblem]);

  return (
    <div className={s.say}>
      {say.held && (
        <OutcomeBanner
          kind="pending" /* noDetails: a lost answer has no error to show; the banner says what is and is not known */
          title={t('say.maybe')}
          known={dropUnknown ? t('say.maybeDropped') : t('say.maybeKnown')}
          checkLine={dropUnknown ? undefined : t('say.maybeCheck')}
          stopLine={t('say.maybeStop')}
          onCheck={dropUnknown ? undefined : () => void check()}
          checking={say.checking}
          attempt={say.hold}
          onDismiss={() => void say.stopTracking().then((ok) => {
            if (!ok) return;
            giveBack();
            unsure(null);
            setShown(null);
          })}
        />
      )}
      {say.held && !!say.heldFiles?.length && <HeldFiles files={say.heldFiles} />}
      {say.held && shown?.t === 'check' && shown.check.t !== 'dropped' && <Band size="table">{t(`say.check.${shown.check.t}`)}</Band>}
      {/* A refused file is not sent better a second time: its words say what to change. */}
      {shown?.t === 'failed' && <OutcomeBanner kind="failed" title={t('say.failed')} body={fileFailure} error={shown.error} actions={fileFailure ? undefined : again} />}
      {shown?.t === 'dropped' && <OutcomeBanner kind="failed" /* noDetails: the Bot's answer names its reason, and the words say it */ title={voiceWords('textDropped', shown.dropped.reason)} />}
      {shown?.t === 'notSent' && <Band size="table" actions={again}>{t('say.notSent')}</Band>}
      {talk.band}
      <AddBands of={files.bands} bot={bot} />
      <Composer
        draft={text}
        setDraft={setText}
        inputRef={inputRef}
        placeholder={t('say.label')}
        label={t('say.label')}
        max={TASK_MESSAGE_MAX}
        canSend={whyNot === undefined}
        onSend={() => { setHeldFor(null); void send(); }}
        gateId={gateId}
        onGateHeld={setHeldFor}
        sendWhy={whyNot}
        sendQuiet={!!bot.gate}
        notes={notes}
        tools={think ?? undefined}
        mic={talk.mic}
        talk={talk.talk}
        captions={talk.captions}
        attachments={files.chips}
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
        // One row, as wide as the thread: the draft, Talk and Send side by side.
        inline
        flush
      />
      <AttachDialogs show={files.shown} />
      {gateNote && <div id={gateNoteId} role="status" /* it stands under the box, where the kit's own note has no place; says what Send does to the waiting request, or that Send was held back for it */><RowNote>{gateNote}</RowNote></div>}
    </div>
  );
}

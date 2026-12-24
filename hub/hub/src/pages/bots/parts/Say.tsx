// Say: the Activity tab's composer. One message goes to the Bot itself, once, with an Idempotency-Key (useSay). A lost
// answer is "may have been sent": it is never sent again from here; Check again reads it by its key, and only a found message
// (or one the Bot says it dropped undelivered) frees it. A message the Bot dropped with its delivery unknown stays held: the
// banner asks the person to look at the conversation first, and offers only Stop tracking.
// Files: offered only when the agent lists bot_files, the owner accepts files, and the Bot's current conversation was not
// started before its lead had file tools (`leadFiles` 'off', BotPane's useLeadFiles: the composer says a restart turns them on).
// With the owner switch off, the composer names it. The agent's own 503 is a definite "not sent" that keeps the draft words
// and files (the route's refuses); only a lost answer or another 5xx is held.
// The line under a sent message ("Sent. The Bot is working on it.") stands only while that is true. It goes on the first of:
// a read of the Bot made after the send answered that shows the message's turn over (no turn running, or another turn, and
// nothing queued; a read missing those facts shows nothing); or a thread row that names the message as answered (message_ids).
// While the Bot's own approval waits, a message declines it (the agent does so when a person writes): the composer says so before Send.
// Offline (the browser says so), Send waits and says why; the words stay editable.
import { Band, Composer, OutcomeBanner, RowNote, formatBytes, useStrings, useWipeOn, type ComposerNote } from '@kit';
import { attach } from '@ask/io';
import { useEffect, useId, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useSay, type BotView, type LogRow, type SayAnswer, type SayCheck, type SayDropped } from '../data';
import { FILE_COUNT, allowedFile, attachmentBytes, fileRefusalOf, kindCap, messageFits, messageFitsBytes, type FilePolicy, type LeadFiles } from '../files.logic';
import { prepareFile, type DraftFile, type FileRefusal } from '../files.read';
import { TASK_MESSAGE_MAX } from '../logic';
import { useSayDraft } from '../sayDrafts';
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
  fileCap?: boolean;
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
}

type Shown = { t: 'answer'; answer: SayAnswer | null } | { t: 'failed'; error: unknown; code?: string; status?: number; details?: unknown }
  | { t: 'notSent' } | { t: 'check'; check: Exclude<SayCheck, { t: 'found' }> } | { t: 'dropped'; dropped: SayDropped } | null;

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

export function Say({ bot, botKey, fileCap, leadFiles, rows, viewAt, onReadView, onOpenVoiceSettings, stale = false, openingOver }: Props) {
  const t = useStrings(strings);
  const say = useSay(botKey);
  const online = useOnline();
  const talk = useTalkSlots(bot, botKey, rows, onReadView ?? noop, onOpenVoiceSettings ?? noop, stale);
  const { text, setText, unsure, arrived } = useSayDraft(botKey, bot.uid);
  const [files, setFiles] = useState<DraftFile[]>([]);
  const [refusals, setRefusals] = useState<{ name: string; reason: FileRefusal }[]>([]);
  const [reading, setReading] = useState(false);
  const readId = useRef(0);
  const readingNow = useRef(false);
  const sendingNow = useRef(false);
  const policy = bot.files;
  // A conversation started before the lead had file tools takes no files until it is restarted.
  const leadOff = fileCap === true && policy?.accept_owner === true && leadFiles === 'off';
  // The agent takes files but the owner switch is off: a drop or paste does nothing, so the composer names the switch.
  const ownerOff = fileCap === true && policy?.accept_owner === false;
  const canAttach = fileCap === true && policy?.accept_owner === true && !leadOff;
  // A draft's files belong to this Bot (key and uid). A change in whether files can be sent now (a capability or session
  // read) never drops them: they stay, Send says why it waits, and the person removes them or waits.
  const fileContext = `${botKey}:${bot.uid}`;
  useWipeOn(() => {
    readId.current++;
    readingNow.current = false;
    setReading(false);
    setFiles([]);
    setRefusals([]);
  }, fileContext);
  useEffect(() => () => { readId.current++; }, []);
  const add = async (selected: readonly File[]) => {
    if (!canAttach || !policy || readingNow.current || sendingNow.current || say.held || !selected.length) return;
    const run = ++readId.current;
    readingNow.current = true;
    setReading(true);
    const added = [...files];
    const refused: typeof refusals = [];
    for (const file of selected) {
      if (run !== readId.current) return;
      if (added.length >= Math.min(FILE_COUNT, policy.max_files_per_message)) {
        const name = attach.safeName(file.name, t('files.unnamed'));
        refused.push({ name, reason: 'count' });
        continue;
      }
      const result = await prepareFile(file, policy, t('files.unnamed'));
      if ('reason' in result) refused.push(result);
      else if (!messageFits('', [...added.map((f) => f.wire), result.file.wire])) refused.push({ name: result.file.manifest.name, reason: 'body' });
      else added.push(result.file);
    }
    if (run !== readId.current) return;
    setFiles(added);
    setRefusals(refused);
    readingNow.current = false;
    setReading(false);
  };
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The tab's Jump to newest puts the keyboard in this box (ActivityTab), under the newest content.
  useChatBoxSlot(() => inputRef.current?.focus({ preventScroll: true }));
  useOpeningFocus(inputRef, botKey, openingOver, !!bot.gate);
  const [shown, setShown] = useState<Shown>(null);
  const clean = text.trim();
  // Characters, as the kit's counter and the words count them; the body budget (bytes) is messageFits' own check.
  const tooLong = [...text].length > TASK_MESSAGE_MAX;
  const locked = say.held || say.sending;
  const wires = files.map((f) => f.wire);
  // The files' part of the body is megabytes of base64: measured once per set of files, only the words on each keystroke.
  const filesBytes = useMemo(() => attachmentBytes(files.map((f) => f.wire)), [files]);
  const fileProblem = files.length === 0 ? undefined : leadOff ? t('files.leadOff')
    : fileCap !== true || !policy ? t('files.whyUnavailable')
    : !canAttach ? t('files.whyDisabled')
    : files.length > policy.max_files_per_message ? t('files.whyCount')
    : files.some((f) => !allowedFile(f.kind, policy) || f.manifest.size > kindCap(f.kind, policy)) ? t('files.whyPolicy')
    : !messageFitsBytes(clean, filesBytes) ? t('files.whyBody') : undefined;
  // Offline (the browser says so) before out of date, which it causes: the person can write, and Send says why it waits.
  const whyNot = locked ? t('say.whyHeld') : !online ? t('say.whyOffline') : stale ? t('bot.stale') : reading ? t('files.reading') : tooLong ? t('say.whyLong') : fileProblem
    ?? (clean === '' && files.length === 0 ? t('say.whyEmpty') : undefined);
  // The draft stays editable while a message is sending or held (kit Composer), so a finished send clears the box only while it
  // still holds the words that were sent: anything typed since is kept (sayDrafts `arrived`, also when the Bot was closed meanwhile).
  // When the send answered (a done send or a found message refreshes the Bot's read first, so any read stamped later was asked
  // for after the Bot had the message).
  const sentAt = useRef<number | null>(null);
  const answered = (answer: SayAnswer | null) => {
    sentAt.current = Date.now();
    setShown({ t: 'answer', answer });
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
    const turnOver = readAfter && !turnUnread && !queued && (!turnRunning || (sentTurn !== null && turnId !== null && turnId !== sentTurn));
    // Posted or queued alike: the row that ends its own turn names it.
    const rowEnded = sentId !== null && answeredIn(rows, sentId);
    if (turnOver || rowEnded) setShown(null);
  }, [sentState, sentTurn, sentId, rows, viewAt, turnRunning, turnId, turnUnread, queued]);

  const send = async () => {
    if (whyNot !== undefined || sendingNow.current || readingNow.current) return;
    sendingNow.current = true;
    // The line of the message before stays while this one is on its way: this send's own outcome replaces it. Taking it away here
    // and drawing it again on the answer made the box jump down and up on every message sent while the Bot worked.
    setShown((cur) => (cur?.t === 'answer' ? cur : null));
    sentAt.current = null;
    try {
      const r = await (files.length ? say.send(clean, wires, files.map((f) => f.manifest)) : say.send(clean));
      const data = r.outcome === 'done' ? (r.data as SayAnswer | SayDropped | null | undefined) ?? null : null;
      // Dropped undelivered: the draft (words and files) stays, for a new send under a new key when the person chooses.
      if (data?.state === 'dropped') setShown({ t: 'dropped', dropped: data });
      else {
        if (r.outcome === 'done' || r.outcome === 'pending') {
          setFiles([]);
          setRefusals([]);
        }
        if (r.outcome === 'pending') unsure(clean);
        if (r.outcome === 'done') {
          arrived(clean);
          answered(data);
        } else if (r.outcome === 'failed') setShown({ t: 'failed', error: r, code: r.code, status: r.status, details: r.details });
        else if (r.outcome !== 'pending') setShown({ t: 'notSent' });
      }
    } finally {
      sendingNow.current = false;
    }
  };
  const check = async () => {
    const r = await say.check();
    if (r.t === 'found') {
      arrived();
      // Found later: the thread may already hold its answer, which names it.
      answered(r.answer);
    } else if (r.t === 'dropped' && !r.held) setShown({ t: 'dropped', dropped: r.dropped });
    else setShown({ t: 'check', check: r });
  };

  const fileFailure = shown?.t === 'failed' ? fileFailureWords(t, shown, policy) : undefined;
  // The Bot dropped the held message with its delivery unknown: no read can tell more, so Check again is not offered.
  const dropUnknown = say.held && shown?.t === 'check' && shown.check.t === 'dropped';
  const answerLine = (a: SayAnswer | null): string => (a?.state === 'queued' ? t('say.queued') : t('say.sent'));
  // Draft-over-limit stays attached to the field; the waiting-gate note sits cleanly as helper text under the composer.
  // noDetails: draft validation is local and no request has been sent.
  const notes: ComposerNote[] = [
    ...(tooLong ? [{ key: 'long', text: t('task.msgTooLong', { max: String(TASK_MESSAGE_MAX) }), warn: true, describes: true, attached: true }] : []),
    ...(reading ? [{ key: 'reading', text: t('files.reading'), busy: true }] : []),
    ...(leadOff && files.length === 0 ? [{ key: 'lead-files', text: t('files.leadOff') }] : []),
    ...(ownerOff ? [{ key: 'owner-files', text: t('files.server.disabled') }] : []),
    ...refusals.map(({ name, reason }, i) => ({ key: `file-${i}`, text: t(`files.refuse.${reason}`, { name }), warn: true, describes: true, status: true })),
    ...(fileProblem ? [{ key: 'file-policy', text: fileProblem, warn: true, describes: true }] : []),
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
  }, [gateNote, gateNoteId, tooLong, fileProblem, refusals]);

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
          onDismiss={() => void say.stopTracking().then((ok) => ok && setShown(null))}
        />
      )}
      {say.held && !!say.heldFiles?.length && <HeldFiles files={say.heldFiles} />}
      {say.held && shown?.t === 'check' && shown.check.t !== 'dropped' && <Band size="table">{t(`say.check.${shown.check.t}`)}</Band>}
      {shown?.t === 'failed' && <OutcomeBanner kind="failed" title={t('say.failed')} body={fileFailure} error={shown.error} />}
      {shown?.t === 'dropped' && <OutcomeBanner kind="failed" /* noDetails: the Bot's answer names its reason, and the words say it */ title={voiceWords('textDropped', shown.dropped.reason)} />}
      {shown?.t === 'notSent' && <Band size="table">{t('say.notSent')}</Band>}
      {shown?.t === 'answer' && !say.held && <Band size="table">{answerLine(shown.answer)}</Band>}
      {talk.band}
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
        mic={talk.mic}
        talk={talk.talk}
        captions={talk.captions}
        attachments={files.map((f) => ({
          id: f.id, name: f.manifest.name, kind: f.kind === 'image' ? 'image' : 'text',
          meta: f.resized ? t('files.resized', { size: formatBytes(f.manifest.size) }) : formatBytes(f.manifest.size),
        }))}
        attachLabel={t('files.attach')}
        // Kept while a pick is read (add() ignores a second one), so the focused attach control is not unmounted.
        onAddFiles={canAttach && !locked ? (picked) => void add(picked) : undefined}
        onRemoveAttachment={(id) => { if (!readingNow.current && !sendingNow.current) setFiles((all) => all.filter((f) => f.id !== id)); }}
        flash={false}
        // A gate arriving never takes focus from this box: BotPane's keyboardHeld (the shell's typing rule) covers it.
        onTyping={noop}
        // One row, as wide as the thread: the draft, Talk and Send side by side.
        inline
        flush
      />
      {gateNote && <div id={gateNoteId} role="status" /* it stands under the box, where the kit's own note has no place; says what Send does to the waiting request, or that Send was held back for it */><RowNote>{gateNote}</RowNote></div>}
    </div>
  );
}

// The files of one message box to a Bot, whole: "+" (useAdd.tsx), the reading, what stands in the box, why Send waits for it, and what becomes
// of the files once the message went. The Bot's chat (Say) takes its files from here and from nowhere else. The box knows words and sending;
// it hands over the send's id (the held change's) and is told nothing of where files are kept. The words are only measured here (one
// message holds both), never kept.
import { TextButton, formatBytes, useStrings, type ComposerAttachment, type ComposerNote, type ComposerProps } from '@kit';
import { attach, picture } from '@ask/io';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { fileAtOf } from '../../attach/links';
import type { BotView } from '../data';
import { allowedFile, attachmentBytes, kindCap, messageFits, messageFitsBytes, type FileManifest, type InlineFile, type LeadFiles } from '../files.logic';
import { goingOf, prepareFile, type DraftFile } from '../files.read';
import { useDraftKey } from '../sayDrafts';
import strings from '../strings.en.json';
import { placeKey, useKeptFiles, type BoxFiles } from './boxFiles';
import { filesOf } from './forBox';
import { StartHere } from './StartHere';
import { useAdd, type AddPage, type Settled } from './useAdd';
import { messageRoom, type FileCap } from './whyOff';

export { AddBands, type AddPage } from './useAdd';
export type { FileCap } from './whyOff';

export interface FilesInput {
  bot: BotView;
  botKey: string;
  /** Whether the computer's agent takes files (useFileCap), and the Bot's current conversation (useLeadFiles). */
  cap: FileCap;
  lead: LeadFiles | null;
  /** Nobody knows whether the last message of this box arrived. */
  held: boolean;
  page?: AddPage;
  /** The words that go with them now: one message holds both. */
  words: string;
  /** Which box of the Bot this is: '' its chat, else a name of its own (a task's form). Each has its own files. */
  place?: string;
  /** Each file goes up by itself (data.ts uploadBotFile) and not inside one message: what a message holds is no bound here. */
  apart?: boolean;
}

/** What goes with a message, at the moment of the press. */
export interface Going { files: BoxFiles; wires: readonly InlineFile[]; manifest: readonly FileManifest[]; /** The same files, also when one was taken away and chosen again. */ key: string }

export function useFiles({ bot, botKey, cap, lead, held, page, words, place = '', apart = false }: FilesInput) {
  const t = useStrings(strings);
  const key = placeKey(useDraftKey(botKey, bot.uid), place);
  const box = useKeptFiles(key);
  const { files, filesNow, setFiles, went, takeBack, drop } = box;
  // Without a uid (an older agent) nothing tells this Bot from a later one of its name: its files go when the box closes.
  useEffect(() => (bot.uid ? undefined : drop), [bot.uid, drop]);
  const { opened } = box;
  useLayoutEffect(() => opened(bot.sessionId ?? ''), [opened, bot.sessionId, files]);
  const policy = bot.files;
  // A conversation started before the lead had file tools takes no files until it is restarted.
  const leadOff = cap === true && policy?.accept_owner === true && lead === 'off';
  const canAttach = cap === true && policy?.accept_owner === true && !leadOff;

  const [reading, setReading] = useState(false);
  const readId = useRef(0);
  const readingNow = useRef(false);
  const turns = useRef<Promise<void>>(Promise.resolve());
  /** `given`: a promise is a file given by its path (the terminal), being read from the press on: Send and Try again wait for it.
   *  Files given while others are read wait their turn. */
  const add = (given: Promise<readonly File[]>): Promise<void> | undefined => {
    if (!canAttach || !policy || held) return undefined;
    const first = !readingNow.current;
    const run = first ? ++readId.current : readId.current;
    const before = first ? undefined : turns.current;
    readingNow.current = true;
    setReading(true);
    const mine = read(given, before, run).then(() => {
      if (run !== readId.current || turns.current !== mine) return;
      readingNow.current = false;
      setReading(false);
    });
    turns.current = mine;
    return mine;
  };
  const read = async (given: Promise<readonly File[]>, before: Promise<void> | undefined, run: number): Promise<void> => {
    if (!policy) return;
    const list = await given;
    await before;
    if (run !== readId.current) return;
    const had = filesNow();
    const added = [...had];
    const ended: Settled[] = [];
    for (const file of list) {
      if (run !== readId.current) return;
      if (added.length >= messageRoom(policy)) {
        ended.push({ file, name: attach.safeName(file.name, t('files.unnamed')), reason: 'count' });
        continue;
      }
      const result = await prepareFile(file, policy, t('files.unnamed'), undefined, apart);
      if ('reason' in result) ended.push({ ...result, file });
      else if (!apart && !messageFits('', [...added.map((f) => f.wire), result.file.wire])) ended.push({ file, name: nameOf(result.file), reason: 'body' });
      else {
        added.push({ ...result.file, at: fileAtOf(file) });
        ended.push({ file, name: nameOf(result.file) });
      }
    }
    if (run !== readId.current) return;
    // To the files as they are now: a message that was on its way may have taken its own out meanwhile.
    const session = adding.sessionNow();
    setFiles((cur) => [...cur, ...added.slice(had.length).map((f) => ({ ...f, session }))]);
    adding.settle(ended, policy);
  };
  const adding = useAdd({ bot, botKey, cap, lead, held, box, page, onFiles: (items) => add(items.then(filesOf)) });
  // Another conversation, or the box is closed: what is still being read goes nowhere (useAdd names it). The files that stand here stay
  // to be seen, and Send waits for them (`why`).
  useLayoutEffect(() => () => { readId.current++; readingNow.current = false; setReading(false); }, [adding.conversation]);

  // The files' part of the body is megabytes of base64: measured once per set of files, only the words on each keystroke.
  const bytes = useMemo(() => attachmentBytes(files.map((f) => f.wire)), [files]);
  const nameOf = (f: DraftFile): string => f.drawn?.name ?? f.manifest.name;
  // Which files behind drawn pictures go along, with these words: the chip says it where only the picture does.
  const goes = useMemo(() => (policy && files.some((f) => f.drawn) ? new Set(goingOf(files, words, apart ? 0 : messageRoom(policy)).manifest.map((m) => m.sha256)) : null),
    [files, words, policy, apart]);
  const metaOf = (f: DraftFile): string => {
    const size = formatBytes(f.drawn?.size ?? f.manifest.size);
    if (f.unread) return adding.metaOf(f, t(`files.unread.${f.unread}`, { size }));
    if (f.unseen) return adding.metaOf(f, t('files.unseen', { size }));
    if (f.drawn && !(f.drawn.whole && goes?.has(f.drawn.whole.manifest.sha256))) return adding.metaOf(f, t('files.drawn', { size, kind: f.wire.media_type === 'image/png' ? 'PNG' : 'JPEG' }));
    return adding.metaOf(f, f.resized ? t('files.resized', { size }) : size);
  };
  // Not offered where the owner's settings take no pictures from them: a pasted one is refused there too.
  const show: ComposerProps['show'] = policy !== undefined && allowedFile('image', policy)
    ? { chat: adding.conversation, room: messageRoom(policy) - files.length, busy: reading, refused: adding.addOff?.why, after: 'notes' } : false;
  // Beside each reason, what lifts it: a setting of the Bot, the restart, its list of computers, the start of a computer.
  const stopOf = (): { why?: string; way?: ReturnType<typeof adding.sendWay> } => {
    const chosen = { why: adding.sendWhy(), way: adding.sendWay() };
    if (files.length === 0) return chosen;
    const way = adding.rulesWay();
    if (leadOff) return { why: t('files.leadOff'), way };
    if (cap !== true || !policy) return { why: t('files.whyUnavailable'), way };
    if (!canAttach) return { why: t('files.whyDisabled'), way };
    if (files.length > policy.max_files_per_message) return { why: t('files.whyCount'), way };
    if (files.some((f) => !allowedFile(f.kind, policy) || f.manifest.size > kindCap(f.kind, policy))) return { why: t('files.whyPolicy'), way };
    return apart || messageFitsBytes(words, bytes) ? chosen : { why: t('files.whyBody') };
  };
  const { why, way } = stopOf();
  const wayOut = way && ('start' in way ? <StartHere key={way.start} computerId={way.start} name={page?.computers?.find((c) => c.id === way.start)?.name} /> : <TextButton literal onPress={way.run}>{way.label}</TextButton>);
  return {
    /** For the composer, each under the name of its own. Files that can't be taken now are named with the reason, so the add path is always there. */
    chips: files.map((f): ComposerAttachment => ({ id: f.id, name: nameOf(f), kind: f.kind === 'image' ? 'image' : 'text', meta: metaOf(f) })),
    pathRefused: adding.pathRefused, pathMax: adding.pathMax,
    take: adding.take, addOff: adding.addOff, addMenu: adding.addMenu, uploadLabel: adding.uploadLabel, attachLabel: t('files.attach'),
    show,
    remove: (id: string): void => { if (!readingNow.current) setFiles((all) => all.filter((f) => f.id !== id)); },
    /** For AddBands, above the box, and for the window an item opened (attach AttachDialogs). */
    bands: adding, shown: adding.shown,

    count: files.length,
    /** Pictures stand among them, for a Bot to look at. */
    pictures: files.some((f) => f.kind === 'image'),
    /** The conversation takes no files until it is restarted, and nothing in the box says so. */
    leadOff,
    /** A file chosen for this box is being read; `reads` also for one that is still in a window. */
    reading, reads: reading || adding.reading,
    /** The same, at this moment. */
    readsNow: (): boolean => readingNow.current,
    /** `reads`, at this moment. */
    waitsNow: (): boolean => readingNow.current || adding.readsNow(),
    /** Why Send waits for the files, with `words` beside them; undefined when it does not. */
    why,
    /** The way out of that, as a button for the same line; undefined where there is none. */
    wayOut,
    /** For a composer that has no notes of its own: that a file is being read, and why Send waits for the files. */
    notes: [
      ...(reading ? [{ key: 'reading', text: t('files.reading'), busy: true }] : []),
      ...(why === undefined ? [] : [{ key: 'file-policy', text: why, warn: true, describes: true, end: wayOut }]),
    ] satisfies ComposerNote[],
    /** What the message takes with it now. `apart`: asked for between two draws as well, so the box as it is at this moment. */
    going: (): Going => {
      const all = apart ? filesNow() : files;
      return { files: all, ...goingOf(all, words, apart || !policy ? 0 : messageRoom(policy)) };
    },
    /** The message went, with these and no others: a file added since is the next one's. `send`: its id, while nobody knows whether it
     *  arrived. */
    went: (gone: Going, send?: string): void => went(gone.files, send),
    /** That send is known, or a new one begins: nothing is given back any more. */
    settled: box.settled,
    /** That send is to be written again: its files stand beside its words, as they did before it went. Where other words stand in the box
     *  (`beside` false), or the page was loaded since, they are named instead (`names`: as the send itself says), and Send waits. What was
     *  added since stays. */
    back: (send: string | undefined, beside: boolean, names: readonly string[]): void => {
      const had = send === undefined ? null : takeBack(send);
      if (had === null) adding.missing(names.filter((n) => { const of = picture.drawnFrom(n); return of === null || !names.includes(of); }), 'reload');
      else if (!beside) adding.missing(had.map(nameOf), 'words');
      else setFiles((cur) => [...had, ...cur]);
    },
    /** The box is over (a form that closes): nothing of it is kept. */
    drop,
  };
}
export type Files = ReturnType<typeof useFiles>;

/** For the Bot's page, which is there also while another of its tabs is open: the chat's files learn the session their new conversation got
 *  before a restart takes it away again. */
export function useFilesSession(botKey: string, uid: string, session: string | null | undefined): void {
  const { opened } = useKeptFiles(useDraftKey(botKey, uid));
  useLayoutEffect(() => opened(session ?? ''), [opened, session]);
}

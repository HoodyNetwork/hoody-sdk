// An answer to a Bot that comes with photos or files, in a place of another page (a card of a Feed). The files are chosen, dropped,
// pasted, photographed, checked and taken out exactly as in the Bot's chat (add/useFiles.tsx); only the way they go is another one.
//
//   - On Send each file goes up by itself, then the answer goes out with the ids they got. The answer never leaves before all of them.
//   - A file that is there already does not go up again: Try again goes on with the one that failed, under the key it had.
//   - What goes is what stands in the box when the last file is up: one that was added meanwhile goes too, one that was taken out does not.
//   - The words are the host's: it keeps them. The files are kept as those of the chat are (add/boxFiles.ts).
//   - As long as the answer can come back they are kept (sentAnswers.ts), and stand in the box again when it does. After a reload of the page
//     they are gone from its memory, so the box names them and Send waits.
import { newKey } from '@core';
import { Button, Composer, FileButton, useGo, useStrings, type ComposerNote } from '@kit';
import { useNotKeptWhile } from '@kit/navhold';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { AttachDialogs } from '../../attach/links';
import { AddBands, useFiles } from '../add/useFiles';
import { uploadBotFile, useBotView, useComputers, useFileCap, useSaveSettings, type BotView } from '../data';
import type { DraftFile } from '../files.read';
import { links } from '../links';
import pageStrings from '../strings.en.json';
import strings from './AnswerBox.strings.en.json';
import { fileFailureWords } from './Say';
import { comesBack, forgetSent, keepSent } from './sentAnswers';
import { useOnline } from './useBotActivity';

/** A file that lies ready at the Bot. */
export interface AnswerFile { readonly id: string; readonly name: string }

export interface AnswerBoxHandle {
  /** Sends the files that stand in the box, and then hands them to `go`. false: none stand there, so there is nothing to wait for. */
  sendWith: (go: (files: readonly AnswerFile[]) => boolean) => boolean;
  /** Ends what is on its way: nothing goes out, and the files stay in the box. */
  stop: () => void;
}

export interface AnswerBoxProps {
  botKey: string;
  /** Names the box among those of this Bot: the question it answers. */
  place: string;
  wants: 'photo' | 'file';
  /** The folder the files are for: the windows open there. */
  folder: string;
  /** 'open': it takes an answer. 'sent': the answer went and can be taken back. 'over': it can't any more. Only 'open' shows anything. */
  stage: 'open' | 'sent' | 'over';
  /** The answer that went with files, and their names: while it can be taken back, and when they did not reach the Bot. */
  sent?: { key: string; names: readonly string[] } | undefined;
  label: string;
  /** Who gets to read the words. */
  readers?: string | undefined;
  text: string;
  onText: (v: string) => void;
  max: number;
  /** The answer in one's own words, with the files that are up. false: it was not taken, and everything stays. */
  onSend: (files: readonly AnswerFile[]) => boolean;
  ref?: Ref<AnswerBoxHandle>;
}

const noop = (): void => undefined;
/** What the browser's own window offers. The kinds by name: a phone then hands over a JPEG and not a kind of its own. */
const PHOTOS = 'image/jpeg,image/png,image/gif';
/** How soon it looks again whether a file that was added on the way is read. */
const READ_AGAIN_MS = 60;

/** The key of each file, and its id once it is up. By its bytes in memory: the same file chosen again is another one. */
const ups = new WeakMap<DraftFile['wire'], { key: string; id?: string }>();
const bytesOf = ({ wire }: DraftFile): Uint8Array<ArrayBuffer> => Uint8Array.from(atob(wire.data), (c) => c.charCodeAt(0));

async function upOf(botKey: string, file: DraftFile, signal: AbortSignal): Promise<string> {
  const was = ups.get(file.wire) ?? { key: newKey() };
  ups.set(file.wire, was);
  if (was.id !== undefined) return was.id;
  const send = (key: string): Promise<string | null> => uploadBotFile(botKey, { name: file.manifest.name, bytes: bytesOf(file) }, key, signal);
  let id = await send(was.key);
  if (id === null) {
    // The first try did arrive, and the Bot has let go of the file since.
    was.key = newKey();
    id = await send(was.key);
  }
  if (id === null) throw { kind: 'unavailable', status: 200, code: 'BAD_ANSWER' };
  was.id = id;
  return id;
}

/** The boxes whose sending ended because they left the screen: each says so when it is there again. */
const halted = new Set<string>();

/** `notYet`: the files are up, and the answer did not go with them. */
type Step = { k: 'idle' } | { k: 'halted' } | { k: 'notYet' } | { k: 'up'; n: number; of: number; name: string } | { k: 'failed'; name: string; error: unknown };
const IDLE: Step = { k: 'idle' };

function Box({ bot, takesFocus, ...p }: AnswerBoxProps & { bot: BotView; takesFocus: boolean }) {
  const t = useStrings(strings);
  const tp = useStrings(pageStrings);
  const go = useGo();
  const online = useOnline();
  const { botKey, place, stage, text } = p;
  // The answer belongs to its question and to no conversation: a restart of the Bot's takes nothing out of this box.
  const here = useMemo(() => ({ ...bot, sessionId: '' }), [bot]);
  const save = useSaveSettings({ botKey, uid: bot.uid, revision: bot.guardrailRevision }, 'files');
  const cap = useFileCap(botKey, true);
  const files = useFiles({
    bot: here, botKey, cap, lead: 'on', held: false, words: '', place: `answer:${place}`, apart: true,
    page: { folder: p.folder, save, onSettings: (section) => go(links.settings(botKey, section)) },
  });
  const boxKey = `${botKey}|${place}`;
  const [step, setStep] = useState<Step>(() => (halted.has(boxKey) ? { k: 'halted' } : IDLE));
  const input = useRef<HTMLTextAreaElement>(null);
  // Somebody was writing while the Bot was being read: they go on in the same place.
  useEffect(() => {
    // Not from another field somebody went to meanwhile.
    if (!takesFocus || !input.current || input.current.ownerDocument.activeElement?.matches('input, textarea, button, a, [tabindex], [contenteditable="true"]')) return;
    input.current.focus({ preventScroll: true });
    input.current.setSelectionRange(input.current.value.length, input.current.value.length);
  }, [takesFocus]);
  const now = useRef({ files, text, onSend: p.onSend });
  now.current = { files, text, onSend: p.onSend };

  const going = useRef<AbortController | null>(null);
  const stop = useRef((): void => {
    if (!going.current) return;
    going.current.abort();
    going.current = null;
    setStep(IDLE);
  });
  /** What went last from here, also when it was just taken back and nobody names it any more. */
  const went = useRef(p.sent);
  if (p.sent) went.current = p.sent;
  useEffect(() => {
    if (stage !== 'open') stop.current();
    // Nothing of a box that takes no answer any more is kept: nobody could take a file out of it.
    if (stage === 'over') {
      now.current.files.drop();
      forgetSent(place);
      halted.delete(boxKey);
    }
    if (stage === 'open' && comesBack(place, went.current?.key)) now.current.files.back(place, true, went.current?.names ?? []);
  }, [stage, place, boxKey]);
  useNotKeptWhile(() => going.current !== null);
  // Left on the way: nothing goes out, and the files stand here as they did.
  useEffect(() => () => {
    if (going.current) halted.add(boxKey);
    going.current?.abort();
    going.current = null;
  }, [boxKey]);

  const strangers = p.wants === 'photo' ? files.going().files.filter((f) => f.kind !== 'image') : [];
  const [stranger] = strangers;
  const isUp = step.k === 'up';
  /** Words alone wait for the network as any answer does; files can't. */
  const isCutOff = !online && (files.count > 0 || files.reads);
  const stops = isCutOff ? tp('gate.offline') : files.reads ? tp('files.reading') : files.why ?? (stranger && t('answer.onlyPhotos', { name: stranger.manifest.name }));
  const why = stops ?? (text.trim() === '' && files.count === 0 ? t(p.wants === 'photo' ? 'answer.empty' : 'answer.emptyFile') : undefined);
  const mayGo = useRef(true);
  // One that is still being read is waited for (send).
  mayGo.current = !isCutOff && files.why === undefined && stranger === undefined;

  /** What was pressed last, the words or one of the question's own answers: that is what goes, also when it was pressed on the way. */
  const asked = useRef<((files: readonly AnswerFile[]) => boolean) | null>(null);
  /** The file that goes up now, with the way to end it alone. */
  const upNow = useRef<{ id: string; ac: AbortController } | null>(null);
  const send = async (take: (files: readonly AnswerFile[]) => boolean): Promise<void> => {
    if (going.current || !mayGo.current) return;
    const ac = new AbortController();
    going.current = ac;
    asked.current = take;
    halted.delete(boxKey);
    ac.signal.addEventListener('abort', () => upNow.current?.ac.abort());
    let at = '';
    try {
      // No further file goes up once something came up on the way (a file that is no photo, a setting, no connection).
      while (mayGo.current) {
        const { files: all } = now.current.files.going();
        const next = all.findIndex((f) => ups.get(f.wire)?.id === undefined);
        const file = all[next];
        if (file) {
          at = file.manifest.name;
          setStep({ k: 'up', n: next + 1, of: all.length, name: at });
          const mine = { id: file.id, ac: new AbortController() };
          upNow.current = mine;
          try { await upOf(botKey, file, mine.ac.signal); } catch (error) {
            // It was taken out meanwhile: the others go on.
            if (ac.signal.aborted || now.current.files.going().files.some((f) => f.wire === file.wire)) throw error;
          } finally {
            if (upNow.current === mine) upNow.current = null;
          }
        } else if (now.current.files.waitsNow()) await new Promise((r) => setTimeout(r, READ_AGAIN_MS));
        else break;
        if (ac.signal.aborted) return;
      }
      const gone = now.current.files.going();
      // Nothing goes past that, nor past words that were begun: the box says so, unless nothing is left in it.
      setStep(gone.files.length > 0 || now.current.text.trim() !== '' ? { k: 'notYet' } : IDLE);
      if (!mayGo.current) return;
      if (!asked.current?.(gone.files.map((f) => ({ id: ups.get(f.wire)?.id ?? '', name: f.manifest.name })))) return;
      setStep(IDLE);
      now.current.files.went(gone, place);
      if (gone.files.length > 0) keepSent(place, now.current.files.settled);
      // Taken back or refused, they go up anew: the Bot may have let go of what it was given.
      for (const f of gone.files) ups.delete(f.wire);
    } catch (error) {
      if (!ac.signal.aborted) setStep({ k: 'failed', name: at, error });
    } finally {
      if (going.current === ac) going.current = null;
    }
  };
  const sendWords = (): void => { void send((all) => now.current.onSend(all)); };
  useImperativeHandle(p.ref, () => ({
    sendWith: (take) => {
      if (going.current) {
        asked.current = take;
        return true;
      }
      // A file that could not be added, one that is no photo, no connection: the box says it, and no answer goes past that.
      if (!mayGo.current) {
        input.current?.focus({ preventScroll: true });
        return true;
      }
      if (now.current.files.going().files.length === 0 && !now.current.files.waitsNow()) return false;
      void send(take);
      return true;
    },
    stop: () => stop.current(),
  }));

  if (stage !== 'open') return null;
  const cure = files.addOff?.cure;
  const known = step.k === 'failed' ? fileFailureWords(tp, step.error as { code?: string; status?: number; details?: unknown }, bot.files) : undefined;
  const notes: ComposerNote[] = [
    ...(step.k === 'up' ? [{ key: 'up', text: t('answer.sending', { n: step.n, of: step.of, name: step.name }), status: true, busy: true }] : []),
    ...(step.k === 'failed' ? [{
      key: 'failed', text: known ? t('answer.failedWhy', { name: step.name, why: known }) : t('answer.failed', { name: step.name }), status: true, warn: true, error: step.error,
      sends: { label: tp('action.tryAgain'), onPress: () => { input.current?.focus({ preventScroll: true }); if (text.trim() !== '') sendWords(); else if (asked.current) void send(asked.current); }, isDisabled: why !== undefined },
    }] : []),
    ...(step.k === 'halted' && files.count > 0 ? [{ key: 'halted', text: t('answer.halted'), status: true, warn: true }] : []),
    ...(step.k === 'notYet' && (files.count > 0 || text.trim() !== '') ? [{ key: 'notYet', text: t('answer.notYet'), status: true, warn: true }] : []),
    ...(stranger ? [{ key: 'photo', text: t('answer.onlyPhotos', { name: stranger.manifest.name }), warn: true, describes: true }] : []),
    ...(isCutOff ? [{ key: 'offline', text: tp('gate.offline'), status: true }] : []),
    // The question asks for a file, so what stands against one is said here and not only in the menu, with what lifts it.
    ...(cure && files.count === 0 ? [{
      key: 'add-off', text: files.addOff?.why ?? '', status: true, end: <Button size="sm" isDisabled={cure.isDisabled === true} {...(cure.disabledReason ? { disabledReason: cure.disabledReason } : {})} onPress={() => cure.onAction?.()}>{cure.label}</Button>,
    }] : []),
    ...files.notes,
    ...(p.readers && (text !== '' || files.count > 0) ? [{ key: 'readers', text: p.readers, describes: true }] : []),
  ];
  return (
    <div data-answer-box="" data-answer-step={step.k}>
      <AddBands of={files.bands} bot={here} />
      <Composer
        draft={text}
        setDraft={p.onText}
        inputRef={input}
        placeholder={p.label}
        label={p.label}
        max={p.max}
        canSend={why === undefined && !isUp && [...text].length <= p.max}
        onSend={sendWords}
        sendWhy={isUp ? t('answer.sending', { n: step.n, of: step.of, name: step.name }) : why ?? ''}
        notes={notes}
        attachments={files.chips}
        attachLabel={files.attachLabel}
        onAddFiles={files.take}
        onPathRefused={files.pathRefused}
        pathMax={files.pathMax}
        addOff={files.addOff}
        uploadLabel={files.uploadLabel}
        addMenu={files.addMenu}
        show={files.show}
        onRemoveAttachment={(id) => {
          files.remove(id);
          if (step.k === 'failed' || (!isUp && files.count === 1)) {
            halted.delete(boxKey);
            setStep(IDLE);
          }
          // While another one is being read none is taken out.
          if (upNow.current?.id === id && !files.going().files.some((f) => f.id === id)) upNow.current.ac.abort();
        }}
        tools={<FileButton label={t(p.wants === 'photo' ? 'answer.photo' : 'answer.file')} icon="upload" size="sm" multiple {...(p.wants === 'photo' ? { accept: PHOTOS } : {})}
          isDisabled={files.addOff !== null} {...(files.addOff ? { disabledReason: files.addOff.why } : {})} onFiles={files.take} />}
        flash={false}
        onTyping={noop}
        flush
      />
      <AttachDialogs show={files.shown} />
    </div>
  );
}

/** The Bot can't be read: words alone still go. */
function WordsOnly({ note, onAgain, onFocus, ...p }: AnswerBoxProps & { note: string; onAgain: () => void; onFocus: (has: boolean) => void }) {
  const tp = useStrings(pageStrings);
  const t = useStrings(strings);
  const input = useRef<HTMLTextAreaElement>(null);
  const isEmpty = p.text.trim() === '';
  return (
    <div onFocus={(e) => onFocus(input.current?.contains(e.target) === true)} onBlur={() => onFocus(false)}>
      <Composer
        draft={p.text} setDraft={p.onText} inputRef={input} placeholder={p.label} label={p.label} max={p.max}
        canSend={!isEmpty && [...p.text].length <= p.max} onSend={() => { p.onSend([]); }} sendWhy={isEmpty ? t(p.wants === 'photo' ? 'answer.empty' : 'answer.emptyFile') : ''}
        notes={[
          ...(note === '' ? [] : [{ key: 'away', text: note, status: true, end: <Button size="sm" onPress={onAgain}>{tp('action.tryAgain')}</Button> }]),
          ...(p.readers && !isEmpty ? [{ key: 'readers', text: p.readers, describes: true }] : []),
        ]}
        attachments={[]} onRemoveAttachment={noop} flash={false} onTyping={noop} show={false} flush
      />
    </div>
  );
}

export function AnswerBox(p: AnswerBoxProps) {
  const t = useStrings(strings);
  // The reads of a Bot need its computer's address, which this read gives them.
  const computers = useComputers();
  const hadFocus = useRef(false);
  const { bot, isError, refetch } = useBotView(p.botKey);
  const online = useOnline();
  // Handed over once: a later box takes the keyboard from nobody.
  useEffect(() => { if (bot) hadFocus.current = false; });
  if (bot) return <Box key={`${p.botKey}|${bot.uid}|${p.place}`} {...p} bot={bot} takesFocus={hadFocus.current} />;
  if (p.stage !== 'open') return null;
  return <WordsOnly {...p} note={isError || computers.isError || !online ? t('answer.away') : ''} onFocus={(has) => { hadFocus.current = has; }}
    // Its button goes away with the note, and the keyboard goes on in the field.
    onAgain={() => { hadFocus.current = true; if (computers.isError) void computers.refetch(); void refetch(); }} />;
}

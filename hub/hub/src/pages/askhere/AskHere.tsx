// The message box on the page of a thing: the question goes to an agent on the thing's computer, with what the thing is as the message's
// context. The chat opens in the panel beside the page and is a chat like any other. The start is the panel's own
// (kit startAgentConversation): sent once, and a lost answer is unknown, never failed, so the words stay until it is known that they arrived.
import { computersPage, providers, useCore, type ComputerRow } from '@core';
import { beside } from '@kit/chat/before/before.pure';
import { agentStartText, ASK_MAX_TEXT, askOn, ChatModelDrawer, IconButton, mentionsKept, ModelInstead, startAgentConversation, TextButton, ThinkLevel, useAskDock, useStartModel, useStrings } from '@kit';
import { MessageBox, useRealmPlace } from '@kit/chat';
import { AskFrame, AskOff } from '@kit/chat/AskFrame';
import { useEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react';
import { StartModelBox } from '../../ask/panel/ModelBox';
import { useBoxFiles } from '../attach/links';
import { useSentOn } from '../ai/parts/useSentOn';
import { ownWords, useMentionHost, withMentions } from '../mention/links';
import { useGrab } from './AskBot';
import { useKept } from './kept';
import { useAiUsedUp } from './limit';
import { useLoginRealms } from './login';
import strings from './strings.en.json';

const STAY = () => undefined;
/** What the question is about, for the agent (in English) and for the chat's line "Context". */
export interface AskedThing {
  /** One word: "computer", "VM", "program", "browser", "script". */
  kind: string;
  /** The word for it on the page, in the person's language. */
  kindShown: string;
  name: string;
  id: string;
  /** What the agent can't see by itself, or where to look. */
  context?: string;
}

export interface AskHereProps {
  about: AskedThing;
  /** Where the agent runs. */
  computer: ComputerRow & { readonly name: string };
  /** The page's shown title. */
  source: string;
  /** Up to three requests that fit what the page shows now. A press writes one into the box, it sends nothing. */
  examples: readonly string[];
  /** Why no agent can be asked now, with the one way to change that. */
  off?: { why: string; action?: ReactNode } | undefined;
  /** Somebody else was chosen just now (AskBot useGrab). */
  grab?: RefObject<number> | undefined;
  /** It isn't known yet who was chosen here: the words can be written, and nothing goes. */
  waits?: boolean | undefined;
}

export function AskHere({ about, computer, source, examples, off, grab, waits: undecided = false }: AskHereProps) {
  const t = useStrings(strings);
  // The one rule for every new chat; for a computer in several realms the choice stands at the start of the box's row.
  const { refetch, isFetching } = computersPage.use(undefined);
  const { id, name, project_id: project = '', server_name } = computer;
  const runs = project !== '' && !off;
  const agentAt = useMemo(() => (runs ? { project: { id: project }, container: { id, ...(server_name ? { server_name } : {}) } } : null), [id, project, server_name, runs]);
  const allowed = useLoginRealms(agentAt);
  const inRealm = useRealmPlace({ computer, realms: computer.realm_ids ?? null, allowed, onRetry: () => void refetch(), retrying: isFetching, inBox: true });
  const realm = inRealm.realm ?? '', { is } = inRealm.place;
  const dock = useAskDock();
  const { account } = useCore();
  // A program's id is only its computer's own.
  const thing = `${about.kind}|${id}|${about.id}`;
  const [{ words, said }, put] = useKept(`${account ?? ''}|${thing}`);
  const input = useRef<HTMLTextAreaElement>(null);
  const server = server_name ?? '';
  const can = realm !== '' && !off;
  const place = useMemo(() => (can ? { computer: { id, name, project, ...(server ? { server } : {}) }, realm } : null), [id, name, project, server, realm, can]);
  const model = useStartModel(place, { place: 'board', busy: said === 'out' });
  const mentions = useMentionHost(place ? { realm, draft: `askhere|${thing}`, own: { id, name, project, server, folder: '' } } : null);
  // Read when the message goes: a press may wait until the computer has told its models, and the words can change meanwhile.
  const now = useRef({ words, text: '' });
  now.current = { words, text: withMentions(words, mentions) };
  // A question that waits for the models goes only while its box stands here, in the same realm: left, moved or stopped before that, it is
  // said to be unsent.
  const { reading } = model.controls;
  const waits = useRef(false);
  useEffect(() => { waits.current = reading; }, [reading]);
  useEffect(() => () => { if (waits.current) put(() => ({ said: 'notSent' })); }, [put, can, realm]);
  const write = (v: string) => {
    // Should another box come here for the one who was chosen, the person writes on in that one.
    if (undecided && grab) grab.current = Date.now();
    put((k) => ({ words: v, said: k.said === 'out' ? 'out' : null }));
  };
  const press = useRef<() => void>(STAY);
  const before = useSentOn(can ? { project, computer: id, server: server || undefined, realm } : null, {
    words, isFree: said !== 'out' && said !== 'unknown' && !reading,
    put: (raw, standing) => write(beside(standing, mentionsKept.takenBack(`askhere|${thing}`, raw, ownWords(raw), standing))),
    send: () => press.current(),
  });
  const usedUp = useAiUsedUp(!off && model.controls.field.value === providers.FREE ? server : '');
  // The free AI is used up: until when, under the box, with the way to another one.
  const limit = usedUp.when === '' ? '' : t('limit', { free: providers.FREE_NAME, when: usedUp.when });
  useGrab(undecided ? undefined : grab, input);
  const contextLabel = t('about', { kind: about.kindShown, name: about.name });
  const context = [`The person asks this on the page of the ${about.kind} "${about.name}" (id ${about.id}), on the computer ${name}, where you run.`, about.context ?? ''].filter(Boolean).join('\n');
  // What "@" names counts too, and the thing itself needs a little room: the same measure as the start's own.
  const whole = agentStartText(now.current.text, context, { contextLabel });
  const files = useBoxFiles(`${account ?? ''}|${thing}`, whole ?? '');
  // Read when the message goes, as its words are.
  const taking = useRef(files.take);
  taking.current = files.take;
  if (!askOn()) return null;

  const label = t('box', { name: about.name });
  if (off) return <AskOff why={off.why} action={off.action} />;

  const typed = words.trim() !== '';
  const { controls } = model;
  const tooLong = typed && whole === null;
  // What the model controls say (`controls.why`) is no reason to hold the message: the press goes on with the model's own setting, or
  // opens what the model needs.
  const why = said === 'out' ? t('sending') : undecided || controls.reading ? t('reading') : is === 'none' ? t('outside') : is === 'failed' || is === 'reading' ? t('noRealm', { name })
    : tooLong ? t('tooLong') : files.why !== '' ? files.why : typed ? '' : t('needWords');
  const send = () => {
    if (why !== '') return;
    if (realm === '') return inRealm.ask();
    model.request(({ pick }) => {
      const { words: asked, text } = now.current;
      if (asked.trim() === '') return;
      inRealm.used(realm);
      const { parts, arrived } = taking.current();
      // Not certain that the one before arrived: a refusal of this press says nothing about that one.
      const before = said === 'unknown';
      put(() => ({ said: 'out' }));
      startAgentConversation({
        text, source, computer, contextLabel, context, realm, ...parts,
        ...(pick.model ? { model: pick.model, level: pick.effort ?? '' } : {}),
        // Words written since the press are another question: they stay.
        onStart: (o) => {
          if (o === 'sent') arrived();
          put((k) => ({ said: before && o === 'notSent' ? 'unknown' : o, ...(o === 'sent' && k.words === asked ? { words: '' } : {}) }));
        },
      });
    });
  };
  press.current = send;
  const another = realm !== '' || is === 'choice';
  return (
    <>
      <AskFrame
        box={(
          <MessageBox
            flush
            draft={words} setDraft={write} inputRef={input} placeholder={t('hint')} label={label} max={ASK_MAX_TEXT}
            canSend={why === ''} onSend={send} sendWhy={why} flash={false} onTyping={STAY}
            notes={[
              ...(files.refused.length > 0 ? [{ key: 'files', text: files.refused, warn: true, status: true, end: <IconButton icon="x" size="sm" label={t('dismiss')} onPress={files.dismiss} /> }] : []),
              ...(files.why !== '' ? [{ key: 'filesWhy', text: files.why, status: true }] : []),
            ]}
            attachments={files.attachments} onAddFiles={files.onAddFiles} onRemoveAttachment={files.onRemoveAttachment} show={{ chat: `askhere|${thing}`, room: files.room }}
            // Which models there are is read in a realm: with none chosen the list would never fill.
            model={<StartModelBox field={controls.field} isDisabled={realm === ''} />}
            think={<ThinkLevel {...controls.think} />}
            lead={is === 'choice' ? inRealm.line : undefined}
            mentions={mentions}
            before={before}
          />
        )}
        // One line under the box: what went wrong, else examples while it is empty, else where the answer will be.
        news={said === 'notSent' || said === 'unknown' ? (
          <>{t(said)}{said === 'unknown' ? <> <TextButton onPress={() => { dock.open(); }}>{t('look')}</TextButton></> : null}</>
        ) : controls.reading ? (
          controls.late ? <>{t('late', { name })} <TextButton busy={controls.late.busy} onPress={controls.late.retry}>{t('again')}</TextButton></> : t('reading')
        ) : inRealm.missing ? t('realmFirst') : tooLong ? t('tooLong') : controls.why || (controls.instead ? <ModelInstead of={controls.instead} /> : undefined)}
        say={typed || examples.length === 0 ? t('where') : undefined}
        above={is === 'choice' ? undefined : inRealm.line}
        examples={{ label: t('tries'), list: examples.slice(0, 3), onPick: (x) => { write(x); input.current?.focus(); } }}
        note={limit !== '' ? <>{limit}{another ? <> <TextButton onPress={realm === '' ? inRealm.ask : controls.show}>{t('chooseModel')}</TextButton></> : null}</> : undefined}
      />
      {usedUp.reads}
      <ChatModelDrawer resizeKey="start-model" {...controls.list} />
    </>
  );
}

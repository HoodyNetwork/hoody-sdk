// A task for an agent in one browser or in several: the shared message box (kit/chat) with the model and how hard it thinks. The message
// carries what the agent has to know of the browsers as the page's context (kit agentStartText), so the chat shows the person's own words.
// The start follows the unknown-outcome rule as New chat does: sent once, a lost answer is unknown and never failed, Check again only
// reads, and a start is never made twice. The chat it makes is kept with its browsers (workers.ts).
import {
  EmptyWords, useTask, type Asked,
} from './useTask';
import { chooseComputer, useRealms } from '@core';
import { Button, ChatModelDrawer, ModelInstead, ThinkLevel, useStrings, ASK_MAX_TEXT } from '@kit';
import { MessageBox } from '@kit/chat';
import { PickField, RealmHelp, RealmPick } from '@kit/pick';
import { usePickRealm } from '@app/PickRealm';
import type { ChatRealm } from './realm';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { StartModelBox } from '../../../ask/panel/ModelBox';
import { useMentionHost, withMentions } from '../../mention/links';
import { StarterBand } from '../../ai/settings/rules/StarterBand';
import { firstMessage } from './firstMessage';
import strings from './strings.en.json';
import s from './agent.module.css';

const NONE = [] as const;
const STAY = () => undefined;
/** What stands in the way is said without a word typed, but not while the page is still opening. */
const SETTLES_MS = 1500;

export interface AskAgentProps extends Omit<Asked, 'realm' | 'choice'> {
  realm: ChatRealm;
  words: string;
  setWords: (v: string) => void;
  /** Whether the words are on their way, or may have arrived: a reload does not offer them again then. */
  onSending?: (on: boolean) => void;
  focus?: boolean;
  /** Names the draft for a host that keeps its words after this box is gone: what they mention is found again with it. */
  draft?: string;
  /** Above the message box. */
  children?: ReactNode;
  /** Whole requests to start with, under the box while nothing is typed. */
  examples?: readonly string[];
  /** Instead of all of it while no agent can be asked and nothing was typed. */
  off?: (why: string) => ReactNode;
}

export function AskAgent({ children, words, setWords, onSending, focus = false, draft, examples, off, realm: { realm, several, pick: pickRealm }, ...asked }: AskAgentProps) {
  const t = useStrings(strings);
  const choice = several.length > 0;
  const { id, name: computer, project, server } = asked.at;
  // The words stay when another computer is chosen, and so does what they mention.
  const box = useId();
  const mentions = useMentionHost(realm ? { realm, draft: `browser|${draft ?? box}`, own: { id, name: computer, project, server: server ?? '', folder: '' } } : null);
  const packed = withMentions(words, mentions);
  // What "@" names counts too, and what the agent has to know needs a little room: the same measure as the start's own.
  const starts = asked.each && asked.rows.length > 1 ? asked.rows.map((row) => [row]) : [asked.rows];
  const tooLong = words.trim() !== '' && starts.some((mine) => {
    const one = mine.length === 1 ? mine[0] : undefined;
    return firstMessage(packed, mine, { id, name: computer }, one ? t('context', { n: one.index, computer: one.computer.name }) : t('contextMany')) === null;
  });
  const task = useTask({ ...asked, realm, choice, words: packed, clear: () => setWords('') });
  useEffect(() => { onSending?.(task.busy); }, [task.busy, onSending]);
  const names = useRealms().rows;
  const realmPick = usePickRealm(id);
  const { controls } = task.model;
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { if (focus) input.current?.focus({ preventScroll: true }); }, [focus]);
  const blocked = task.why === EmptyWords || task.busy ? '' : task.why;
  const [settled, setSettled] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettled(blocked), SETTLES_MS);
    return () => clearTimeout(timer);
  }, [blocked]);
  const stuck = blocked !== '' && settled === blocked;
  // This computer's agent is signed in only while the computer is the top bar's: one press chooses it and starts again.
  const pick = task.phase.k === 'notSent' && task.phase.pick === true;
  const pickAndSend = () => { chooseComputer({ id, project_id: project, ...(server ? { server_name: server } : {}) }); task.send(); };
  if (off && stuck && realm && words.trim() === '' && task.phase.k === 'none') return off(blocked);
  return (
    <>
      {children}
      <div className={s.foot}>
        {choice && (
          <PickField label={t('realm')} help={<RealmHelp />}>{(field) => (
            <RealmPick {...field} value={realm || undefined} onChange={pickRealm} realms={several.map((id) => {
              const row = names?.find((r) => r.id === id);
              return { id, name: row && 'text' in row.name ? row.name.text : id.slice(0, 6), ...(row?.tint ? { color: row.tint } : {}) };
            })} />
          )}</PickField>
        )}
        <StarterBand
          phase={task.phase} note={task.note} why={task.why || (tooLong ? t('tooLong') : '')} onPress={pick ? pickAndSend : task.send} onCheck={task.check} onStop={task.stop}
          words={{
            waiting: t('waiting', { computer }), starting: t('starting'), notSent: t('notSent'), notSentWhy: (why) => (pick ? t('pickWhy', { computer }) : t('notSentWhy', { why })), again: t(pick ? 'pickAgain' : 'again'),
            unknown: t('unknown', { computer }), unknownNoText: t('unknownNoText'), untracked: t('untracked'), unlinked: t('unlinked'), check: t('check'), stop: t('stop'),
          }}
        />
        {task.progress && task.progress.all > 1 && <p className={s.quiet} role="status">{t('progress', { done: task.progress.done, all: task.progress.all })}</p>}
        <MessageBox
          middle draft={words} setDraft={setWords} inputRef={input} placeholder={t('box')} label={t('box')} max={ASK_MAX_TEXT}
          canSend={task.why === '' && !tooLong} onSend={task.send} sendWhy={task.why === EmptyWords ? t('needWords') : task.why || (tooLong ? t('tooLong') : '')} notes={NONE} attachments={NONE} onRemoveAttachment={STAY} flash={false} onTyping={STAY}
          model={<StartModelBox field={controls.field} />}
          think={<ThinkLevel {...controls.think} />}
          mentions={mentions}
        />
        {examples && words === '' && !task.busy && (
          <div className={s.examples} role="group" aria-label={t('examples')}>
            {examples.map((x) => <Button key={x} size="sm" shrink wrap onPress={() => { setWords(x); input.current?.focus({ preventScroll: true }); }}>{x}</Button>)}
          </div>
        )}
        {tooLong && !task.busy && <p className={s.quiet} role="status">{t('tooLong')}</p>}
        {blocked !== '' && (realm !== '' || !choice) && (stuck || words.trim() !== '') && <p className={s.quiet} role="status">{blocked}</p>}
        {/* No realm known for this computer, so it has no choice of its own above the box: the realms stand under the words that ask. */}
        {blocked !== '' && realm === '' && !choice && (stuck || words.trim() !== '') && realmPick?.way}
        {controls.why && controls.why !== task.why && <p className={s.quiet} role="status">{controls.why}</p>}
        {controls.instead && !controls.why && <p className={s.quiet}><ModelInstead of={controls.instead} /></p>}
      </div>
      <ChatModelDrawer resizeKey="start-model" {...controls.list} />
    </>
  );
}

// ChatStop: why an agent's chat stands still, at its message box (kit/chat StateNote): the last run failed, or its plan's limit is used up.
// "Try again" is the message box's own send, with its rules (Conversation LiveComposer gives it); words that had files go back into the
// box only, for the person to attach those again. The model is changed in the box's own field.
import { StateNote } from '@kit/chat/StateNote';
import { stoppedTurn, type StoppedTurn } from '@kit/chat/stopped.pure';
import { useLimitOut } from '@kit/agent/slim/SlimLimit';
import { TextButton, useStrings, type ActiveSource } from '@kit';
import { useCallback, useSyncExternalStore } from 'react';
import { HoodyOut } from './HoodyOut';
import strings from './ChatStop.strings.en.json';

/** The failed turn of a source as it stands now; the same object while its blocks are the same. */
const last = new WeakMap<object, StoppedTurn | null>();
const stoppedOf = (source: Pick<ActiveSource, 'snapshot'>): StoppedTurn | null => {
  const snap = source.snapshot();
  if (!last.has(snap.blocks)) last.set(snap.blocks, stoppedTurn(snap));
  return last.get(snap.blocks) ?? null;
};

export interface ChatStopProps {
  source: ActiveSource;
  /** Something stands in the box: trying again would take its place. */
  writing: boolean;
  /** Why nothing can be sent now; '' when it can. */
  no: string;
  /** Sends the words again (`send`), or only puts them into the box. */
  onAgain: (words: string, send: boolean) => void;
  /** Opens the box's own model field; absent: this chat's model cannot be changed here. */
  onModel?: (() => void) | undefined;
  /** The chat runs on Hoody AI: its computer's id, whose server's Hoody AI it uses. '' on any other model, or while not known. */
  hoodyOn?: string;
}

export function ChatStop({ source, writing, no, onAgain, onModel, hoodyOn = '' }: ChatStopProps) {
  const t = useStrings(strings);
  const stop = useSyncExternalStore(source.subscribe, useCallback(() => stoppedOf(source), [source]));
  const reading = useSyncExternalStore(source.subscribe, useCallback(() => source.rateLimit?.() ?? null, [source]));
  const out = useLimitOut(reading);
  const model = onModel && { label: t('model'), onPress: onModel };
  // Whatever the last run failed on: while the plan refuses work, trying again cannot help, and another model can.
  if (out !== null) return <StateNote kind="limit" title={t('limit.title')} text={out ? t('limit.until', { at: out }) : t('limit.noTime')} main={model} />;
  if (!stop) return null;
  const again = {
    label: t(stop.files ? 'fill' : 'again'),
    onPress: () => onAgain(stop.text, !stop.files),
    why: no || (writing ? t('writing') : undefined),
  };
  // The reading says that the plan answers again: said as good news, not as the failure it was.
  if (stop.limit && reading) return <StateNote kind="free" title={t('free.title')} text={t('free.text')} main={again} />;
  const why = stop.why || t('failed.text');
  // A run that broke right after a failed step: what that step was and what it answered, which the general sentence leaves open.
  const step = stop.limit ? undefined : stop.step;
  const text = step ? <>{why} <span data-literal="">{step.command ? t('failed.command', { why: step.why }) : t('failed.step', { step: step.name, why: step.why })}</span></> : why;
  const note = (
    <StateNote
      kind={stop.limit ? 'limit' : 'failed'} title={t(stop.limit ? 'busy.title' : 'failed.title')} text={text} main={again}
      other={onModel && <TextButton onPress={onModel}>{t('model')}</TextButton>}
      command={step?.command ? { label: t('failed.show'), text: step.name } : undefined}
    />
  );
  return hoodyOn ? <HoodyOut computer={hoodyOn} again={again} onModel={onModel} fallback={note} /> : note;
}

/** The key of the talk's line that ChatStop says instead, or null. */
export const saidByStop = (source: Pick<ActiveSource, 'snapshot'>): string | null => stoppedOf(source)?.row ?? null;

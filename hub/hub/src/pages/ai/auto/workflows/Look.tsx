// "Let an agent look" at a failed run: the kit's Ask the Agent, with a fixed question and the run's own record as what it reads (its error
// with keys hidden). The person sees both before anything is sent; the question asks for an answer in words and for no change.
import { AskAgentDrawer, hideSecrets, useAskAgent, useStrings, type ActionSpec, type AskAgent } from '@kit';
import { useEffect, useState } from 'react';
import strings from '../cards.strings.en.json';
import type { Run } from './runs';
import runStrings from './Runs.strings.en.json';

/** The step a run is on, or once it is over the last one it was on. */
export const stepAt = (r: Run): string | null => (r.state === 'running' ? r.step : r.lastStep ?? r.step);

/** What the agent reads: the run as the agent's own list has it. */
export function runRecord(r: Run): string {
  const step = stepAt(r);
  return [
    `Workflow: ${r.workflow}`, `Run: ${r.id}`, `Realm: ${r.realm}`, `Chat: ${r.sid}`,
    ...(step ? [`Failed at step: ${step}`] : []), ...(r.error ? [`Error: ${hideSecrets(r.error)}`] : []), ...(r.cwd ? [`Folder: ${r.cwd}`] : []),
  ].join('\n');
}

export function useRunLook(run: Run): { ask: AskAgent; action: ActionSpec } {
  const t = useStrings(strings);
  const tr = useStrings(runStrings);
  const name = run.workflow, context = runRecord(run), text = t('look.ask', { name });
  const ask = useAskAgent({
    askKey: `workflow-run:${run.id}`,
    subject: name,
    source: tr('title'),
    request: { title: t('look.title', { name }), summary: t('look.summary'), text, textKind: 'prose' },
    // What went wrong in sight; the record with its realm and chat behind the fold.
    reads: [{ id: 'run', title: t('look.record', { name }), text: context, ...(run.error ? { note: hideSecrets(run.error) } : {}) }],
    explain: { run: (send) => send({ text, context, title: t('look.title', { name }), contextLabel: t('look.context', { name }) }) },
  });
  return { ask, action: { id: 'run-look', label: t('look.button'), icon: 'sparkle', opens: 'dialog', onPress: ask.open } };
}

/** The same from a card of the list: its window opens at once, and `onClose` says when it is gone. */
export function LookAtRun({ run, onClose }: { run: Run; onClose: () => void }) {
  const { ask } = useRunLook(run);
  const { isOpen, open } = ask;
  const [begun, setBegun] = useState(false);
  useEffect(() => {
    if (!begun) {
      setBegun(true);
      open();
    } else if (!isOpen) onClose();
  }, [begun, isOpen, open, onClose]);
  return <AskAgentDrawer ask={ask} />;
}

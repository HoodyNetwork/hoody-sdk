// What a workflow run produced, on its page: the run's own output and the outputs its workflow names under "Output", and what one step
// wrote, opened under its row, with how long it took and why it failed (the narrow pane drops those columns). The agent keeps an excerpt
// and says when it left something out; so does the page. Every text here is a step's or a model's: shown as text, with anything that looks
// like a key hidden.
// NeedsPill is the state of a run that is going while its chat waits for the person (waiting.ts).
import { cleanAlertText } from '@core';
import { CodeBlock, RowNote, Stack, StatusPill, SubSection, cleanAgentText, hideSecrets, useStrings, type SectionState } from '@kit';
import type { ReactNode } from 'react';
import type { RunDetail, RunStep } from './runs';
import strings from './RunResult.strings.en.json';

/** The section is drawn only once the run is read. */
const READY: SectionState = { kind: 'ready' };
const shown = (text: string): string => cleanAgentText(hideSecrets(text), undefined, { code: true }).text;

/** Whether the page has an Output to show: anything the run left, or a finished run (which then says that none was saved:
 *  the agent does not tell a run that wrote nothing from one it kept nothing of). */
export const hasResult = (d: RunDetail): boolean => d.output !== undefined || !!d.outputCut || !!d.outputs || !!d.outputsCut || d.run.state === 'completed';

/** One output, in a box that scrolls when it is long; "Empty" when nothing of it can be seen (blank, or control codes alone). */
function Text({ text, label }: { text: string; label: string }): ReactNode {
  const t = useStrings(strings);
  const code = shown(text);
  return code.trim() ? <CodeBlock code={code} label={label} wrap maxHeight="md" lang="ansi" /> : <RowNote>{t('empty')}</RowNote>;
}

export function RunResult({ d }: { d: RunDetail }): ReactNode {
  const t = useStrings(strings);
  if (!hasResult(d)) return null;
  const cut = d.outputCut || d.outputsCut;
  return (
    <SubSection id="wf-run-output" title={t('output')} state={READY}>
      <Stack gap={2}>
        {d.output !== undefined ? <Text text={d.output} label={t('output')} /> : null}
        {d.outputs?.map((o, i) => (
          <Stack gap={1} key={i}>
            <RowNote><bdi>{o.name}</bdi></RowNote>
            <Text text={o.value} label={o.name} />
          </Stack>
        ))}
        {cut ? <RowNote>{t('cut')}</RowNote> : null}
        {d.output === undefined && !d.outputs && !cut ? <RowNote>{t('none')}</RowNote> : null}
      </Stack>
    </SubSection>
  );
}

export function NeedsPill(): ReactNode {
  const t = useStrings(strings);
  return <StatusPill tone="warn" dot tip={t('needsTip')}>{t('needs')}</StatusPill>;
}

/** A step opens when it wrote something, the agent says it left out what it wrote, or it failed and says why. */
export const stepOpens = (st: RunStep): boolean => st.output !== undefined || !!st.outputCut || !!st.error;

/** `took`: how long the step ran, in words; '' when not known. */
export function StepOutput({ st, took = '' }: { st: RunStep; took?: string }): ReactNode {
  const t = useStrings(strings);
  return (
    <Stack gap={2}>
      {took ? <RowNote>{t('took', { time: took })}</RowNote> : null}
      {st.error ? <RowNote><bdi>{hideSecrets(st.error)}</bdi></RowNote> : null}
      {st.output !== undefined ? <Text text={st.output} label={t('step', { step: cleanAlertText(st.id, 120) })} /> : null}
      {st.outputCut ? <RowNote>{t(st.output !== undefined ? 'cut' : 'left')}</RowNote> : null}
    </Stack>
  );
}

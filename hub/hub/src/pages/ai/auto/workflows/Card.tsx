// A workflow in the list: its name with what it does, its steps as a line in run order, and how it went last. The step a run is on, or
// failed at, is marked on the line; the failed one opens what it wrote. A row of the graph with several steps is one place on the line
// (logic.ts graphOf): it says "side by side" only when the agent says so.
import { Button, Icon, Link, LinkButton, StatusPill, Tag, When, useStrings, type IconName } from '@kit';
import type { ReactNode } from 'react';
import { links } from '../../links';
import { Name } from '../../place/Name';
import strings from '../cards.strings.en.json';
import s from '../cards.module.css';
import { graphOf, stepKind, type GraphRow, type StepKind, type Workflow } from './logic';
import { stepAt } from './Look';
import type { Run } from './runs';
import { NeedsPill } from './RunResult';
import { needsYou, type Waiting } from './waiting';
import runStrings from './Runs.strings.en.json';
import flowStrings from './strings.en.json';

/** The most places on a line; the rest is counted at its end. */
const PLACES = 6;
const ICON: Record<StepKind, IconName> = { bash: 'terminal', agent: 'sparkle', fork: 'sparkle', tool: 'settings',workflow: 'workflow', foreach: 'reload' };

export function WorkflowCard({ workflow: w, run, never, waiting, onLook, menu }: { workflow: Workflow; run: Run | undefined; /** The runs were read and hold none of it. */ never: boolean; waiting: Waiting | undefined; /** Its last run failed: an agent looks at it. */ onLook?: (run: Run) => void; menu: ReactNode }) {
  const t = useStrings(flowStrings);
  const tc = useStrings(strings);
  const tr = useStrings(runStrings);
  const look = onLook && run?.state === 'failed' ? () => onLook(run) : null;
  const needs = !!run && needsYou(run, waiting);
  // The run's own page asks before it stops anything, and says how the stop went.
  const stop = run?.state === 'running' ? `${links.workflows}?view=runs&runsel=${encodeURIComponent(run.id)}&win=run-stop` : null;
  return (
    <div className={`${s.card} ${s.flow}`}>
      <div className={s.flowWords}>
        <h3 className={s.name}><Name>{w.name}</Name></h3>
        {w.summary && <p className={`${s.quiet} ${s.about}`}><bdi>{w.summary}</bdi></p>}
        {(w.origin !== 'yours' || w.hidden) && (
          <div className={s.tags}>
            {w.origin !== 'yours' && <Tag wrap tip={t(`wf.originTip.${w.origin}`)}>{t(`wf.originTag.${w.origin}`)}</Tag>}
            {w.hidden && <Tag wrap tip={t('wf.hiddenTip')}>{t('wf.hidden')}</Tag>}
          </div>
        )}
      </div>
      <StepLine workflow={w} run={run} asks={needs} />
      <div className={s.flowEnd} data-look={look || stop ? '' : undefined} data-needs={needs ? '' : undefined}>
        <div className={s.last}>
          {run ? (
            <>
              {needs ? <NeedsPill /> : <StatusPill tone={run.unknownOutcome ? 'warn' : run.state === 'running' ? 'ok' : run.state === 'failed' ? 'danger' : 'neutral'} dot>{tr(`st.${run.state}`)}</StatusPill>}
              <span className={s.quiet}><When at={run.startedAt} /></span>
            </>
          ) : never && <span className={s.quiet}>{tc('wf.never')}</span>}
        </div>
        {look && <Button size="sm" variant="secondary" chip={false} icon="sparkle" aria-haspopup="dialog" onPress={look}>{tc('look.button')}</Button>}
        {stop && <LinkButton size="sm" tone="danger" icon="stop" chip={false} href={stop}>{tr('act.cancel')}</LinkButton>}
        {menu}
      </div>
    </div>
  );
}

function StepLine({ workflow: w, run, asks }: { workflow: Workflow; run: Run | undefined; /** The step it is on waits for the person. */ asks: boolean }) {
  const tc = useStrings(strings);
  const rows: readonly Pick<GraphRow, 'steps' | 'kind'>[] = graphOf(w).rows;
  const line = rows.length > 0 ? rows : w.steps.map((step) => ({ steps: [step], kind: 'single' as const }));
  const shown = line.slice(0, line.length > PLACES ? PLACES - 1 : PLACES);
  const left = w.stepCount - shown.reduce((n, r) => n + r.steps.length, 0);
  const mark = asks ? 'asks' : run?.state === 'running' ? 'on' : run?.state === 'failed' ? 'bad' : undefined;
  const at = run ? stepAt(run) : null;
  return (
    <ol className={s.steps} aria-label={tc('wf.line', { name: w.name })}>
      {shown.map((row) => {
        const first = row.steps[0]!;
        const here = mark && row.steps.some((x) => x.id === at);
        const kind = stepKind(first).kind;
        const names = row.steps.map((x) => x.id).join(', ');
        const place = (
          <>
            <span className={s.node}><Icon name={kind ? ICON[kind] : 'settings'} size="sm" /></span>
            <span className={s.stepName} title={names}>{names}</span>
          </>
        );
        return (
          <li key={first.id} className={s.step} data-now={here ? mark : undefined}>
            {here && mark === 'bad' && run && at
              ? <Link variant="plain" className={s.stepOut} aria-label={tc('wf.output', { step: at })} href={`${links.workflows}?view=runs&runsel=${encodeURIComponent(run.id)}&runstep=${encodeURIComponent(at)}`}>{place}</Link>
              : place}
            {row.steps.length > 1 && row.kind !== 'level' && <span className={s.stepNote}>{tc(row.kind === 'parallel' ? 'wf.together' : 'wf.or')}</span>}
          </li>
        );
      })}
      {left > 0 && <li className={s.rest}>{tc('wf.more', { count: left })}</li>}
    </ol>
  );
}

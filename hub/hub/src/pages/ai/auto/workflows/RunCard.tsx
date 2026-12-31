// A run in All runs: when it started, on one line through all runs, and what became of it in a sentence. The row opens the run; the
// chat link and the menu (Stop run, Resume) stand at its end.
import { When, hideSecrets, useStrings } from '@kit';
import type { ReactNode } from 'react';
import { Name } from '../../place/Name';
import strings from '../cards.strings.en.json';
import s from '../cards.module.css';
import type { Run } from './runs';

export interface RunCardProps {
  run: Run;
  /** Its chat waits for the person. */
  needs: boolean;
  state: ReactNode;
  /** How long it ran, in words; '' while it runs or when not known. */
  took: string;
  /** '' when the agent reports none. */
  cost: string;
  chat: ReactNode;
  menu: ReactNode;
}

export function RunCard({ run, needs, state, took, cost, chat, menu }: RunCardProps) {
  const t = useStrings(strings);
  const step = run.step ?? run.lastStep;
  const said = needs ? (step ? t('run.waits', { step }) : t('run.waitsHere'))
    : run.state === 'running' ? (step ? t('run.on', { step }) : t('run.starting'))
      : run.state === 'failed' ? (run.error ? hideSecrets(run.error) : step ? t('run.failed', { step }) : '')
        : run.state === 'cancelled' ? (step ? t('run.stopped', { step }) : '')
          : took ? t('run.took', { time: took }) : '';
  const facts = [run.state === 'completed' ? '' : took && t('run.after', { time: took }), cost].filter(Boolean);
  return (
    <div className={s.run} data-state={needs ? 'needs' : run.unknownOutcome ? 'needs' : run.state}>
      <span className={s.runWhen}><When at={run.startedAt} /></span>
      <div className={`${s.card} ${s.runCard}`}>
        <div className={s.flowWords}>
          <h3 className={s.name}><Name>{run.workflow}</Name></h3>
          {said && <p className={s.quiet}><bdi>{said}</bdi></p>}
        </div>
        <div className={s.runState}>
          {state}
          {facts.length > 0 && <span className={s.quiet}>{facts.join(', ')}</span>}
        </div>
        <div className={s.runEnd}>{chat}{menu}</div>
      </div>
    </div>
  );
}

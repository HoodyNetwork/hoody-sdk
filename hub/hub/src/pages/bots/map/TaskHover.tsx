// What a task's box has no room for, for whoever rests on its name: its whole title, its last words in full, since when, who does it on
// which model and where, its last workflow and every request it waits with. All of it is in the Bot's list of tasks already: the card asks
// for nothing. It is the kit's hover card (pointer at rest or keyboard focus, never a finger, none in the terminal).
import { Code, HoverCardBody, Tag, formatShortDateTime, useStrings, type HoverFact } from '@kit';
import type { ReactNode } from 'react';
import { plainLine, scrubSecrets } from '../logic';
import { reportLine } from '../parts/taskReport.pure';
import { runWords } from '../parts/taskWords';
import type { MapTask } from './read';
import s from './taskHover.module.css';
import strings from './taskHover.strings.en.json';

/** The last words are read whole; what is longer than this is read in the chat. */
const WORDS = 600;
/** So many requests are named; the count in the label says how many there are. */
const ASKS = 5;

export function TaskCard({ x }: { x: MapTask }) {
  const t = useStrings(strings);
  const { task, detail } = x;
  const asks = x.group === 'needs' ? task.asks ?? [] : [];
  const said = task.lastReport ? reportLine(task.lastReport, WORDS).replace(/^done: /, '') : '';
  const moment = (at: string | undefined): string => (at && Number.isFinite(Date.parse(at)) ? formatShortDateTime(at) : '');
  const fact = (label: string, value: ReactNode): HoverFact | null => (value ? { label, value } : null);
  return (
    <HoverCardBody
      title={plainLine(scrubSecrets(task.title), 300) || x.title}
      status={<Tag>{x.state}</Tag>}
      {...(x.doing || detail.doing ? { now: x.doing || detail.doing } : {})}
      facts={[
        fact(t('waits', { count: asks.length }), asks.length > 0 && (
          <span className={s.lines}>{asks.slice(0, ASKS).map((a) => <Code key={a.id} wholeWords>{plainLine(scrubSecrets(a.summary), 200).replace(/^bash: /, '')}</Code>)}</span>
        )),
        // The kit's line under the title holds two lines; the last words are read whole here.
        fact(t('said'), said && <span className={s.said}>{said}</span>),
        fact(t('started'), moment(task.startedAt)),
        x.group === 'works' ? null : fact(t(x.group === 'needs' ? 'since.needs' : 'since.done'), moment(task.now?.since)),
        fact(t('runs'), x.by || t('hoody')),
        fact(t('model'), detail.model),
        fact(t('computer'), detail.computer?.name),
        fact(t('workflow'), task.lastRun && runWords(task.lastRun)),
      ]}
    />
  );
}

// TaskAbout: the small card of a helper: the model it runs on, since when it works, how many of its steps are done, and its
// computer. The kit's own card (InfoTip in its mark form): a mouse resting on the mark, keyboard focus, a press or a tap opens it.
// Its facts are data (taskAbout.logic.ts), so a row of the log draws again only when one of them changed.
import { formatDateTime, formatTime, Icon, InfoTip, useNow, useStrings, type InfoTipProps, type Translate } from '@kit';
import { plainLine, scrubSecrets } from '../logic';
import { elapsedOf } from '../task.logic';
import type { RunsOn, TaskFacts } from '../taskAbout.logic';
import strings from '../strings.en.json';
import { elapsedWords, taskTitle } from './taskWords';

type T = Translate<typeof strings>;
type Rows = Exclude<InfoTipProps['text'], string>;

/** The most characters of a model's or a computer's name: the card takes 200 in all. */
const NAME_MAX = 32;
const DAY = 24 * 60 * 60_000;
const name = (s: string): string => plainLine(scrubSecrets(s), NAME_MAX);

/** A model in words: its name, else the agent that runs it, else that it was not reported. */
export function runsOnWords(r: RunsOn, t: T): string {
  if (r.model) return name(r.model);
  return r.agent === 'claude' ? t('runs.tag.noModel') : r.agent === 'antigravity' ? t('runs.tag.agyNoModel') : t('details.modelMissing');
}

/** The card's rows. What is not known has no row; the model always has one. */
export function taskAboutRows(f: TaskFacts, t: T, now: number): Rows {
  const at = Date.parse(f.startedAt);
  const elapsed = elapsedOf(f.startedAt, now);
  const computer = name(f.computer);
  return [
    { label: t('runs.on'), value: runsOnWords(f.runsOn, t), ...(f.botRunsOn ? { note: t('task.about.botRuns', { model: runsOnWords(f.botRunsOn, t) }) } : {}) },
    ...(elapsed ? [{ label: t(f.working ? 'task.about.since' : 'work.col.started'), value: now - at < DAY ? formatTime(at) : formatDateTime(at), note: elapsedWords(elapsed, t) }] : []),
    ...(f.steps ? [{ label: t('task.about.steps'), value: t('setup.count', { done: f.steps.done, total: f.steps.total }) }] : []),
    ...(computer ? [{ label: t('work.col.where'), value: computer }] : []),
  ];
}

export function TaskAbout({ facts }: { facts: TaskFacts }) {
  const t = useStrings(strings);
  const now = useNow(true, 60_000);
  const title = taskTitle(facts, t);
  return <InfoTip subject={title} title={title} text={taskAboutRows(facts, t, now)} mark={<Icon name="info" size="sm" tone="muted" />} />;
}

// OpenTasks: the Bot's open tasks in the small window over the conversation's line (BackgroundWork), as the kit's rows of work.
// Pressed, a row opens the task beside the chat; Stop asks first, in the task itself.
// The time of a task at work is the conversation's line's own: since the task started, in the same words, by the second. A task that
// waits says how long it has waited.
import { useStrings } from '@kit';
import { WorkRows, type WorkRow } from '@kit/chat/WorkRows';
import type { Delegate } from '../data';
import { stateWordOf, taskLineOf } from '../task.logic';
import strings from '../strings.en.json';
import { reportLine, reportOf } from './taskReport.pure';
import reportStrings from './TaskReport.strings.en.json';
import { STATE_KEY, taskFailed, taskLineWords, taskTitle } from './taskWords';

export interface OpenTasksProps {
  tasks: readonly Delegate[];
  /** The list is out of date since then (epoch ms): the times stand still there. */
  stoodAt?: number | undefined;
  taskHref: (sessionId: string) => string;
  onOpenTask?: ((sessionId: string) => void) | undefined;
  aiHref: (sessionId: string) => string;
  /** Asks to stop a task, in the task itself. Not given while nothing can be stopped. */
  onStopTask?: ((sessionId: string) => void) | undefined;
}

export function OpenTasks({ tasks, stoodAt, taskHref, onOpenTask, aiHref, onStopTask }: OpenTasksProps) {
  const t = useStrings(strings);
  const r = useStrings(reportStrings);
  const rows = tasks.map((d): WorkRow => {
    const id = d.sessionId;
    const title = taskTitle(d, t);
    const word = t(STATE_KEY[stateWordOf(d)]);
    const line = taskLineOf(d);
    const live = d.state === 'working' || d.state === 'waiting';
    const failed = taskFailed(d);
    const ai = aiHref(id);
    return {
      id, title, openName: t('work.openOne', { title }), href: taskHref(id), onOpen: onOpenTask && (() => onOpenTask(id)),
      state: d.state,
      sign: d.state === 'waiting' ? 'needs' : d.state === 'working' ? 'working' : failed ? 'failed' : d.state === 'stopping' ? 'ending' : 'done',
      signName: d.state === 'working' ? word : undefined,
      word: line?.kind === 'step' ? undefined : line?.kind === 'report' && failed ? r('report.failed') : word,
      // The step without its time, which stands by itself at the line's end.
      does: line?.kind === 'report' ? reportLine(reportOf(line.report, { short: true }).body, 140) : taskLineWords(line, t, Number.NaN),
      since: d.state === 'working' ? d.startedAt : d.state === 'waiting' ? d.now?.since : undefined,
      large: ai ? { href: ai, name: t('bg.openAIName', { title }), tip: t('task.view.openAI'), more: t('bg.openAITip') } : undefined,
      stop: onStopTask && live ? { name: t('line.stopName', { name: title }), tip: t('work.stopGo'), onPress: () => onStopTask(id) } : undefined,
    };
  });
  return <WorkRows label={t('work.title')} rows={rows} stoodAt={stoodAt} />;
}

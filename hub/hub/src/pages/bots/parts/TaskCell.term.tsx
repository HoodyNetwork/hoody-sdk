// The Tasks tab's Task cell in the terminal: one line, as a table row is. The web's second line (what the task waits on or is
// doing, task.logic taskLineOf) follows the title on its line, cut at the end with it (the title first, so it keeps its room).
// A waiting row has the clock in the mark gutter, which never gives way; it is an InfoTip named by the whole sentence, so focused
// or pressed it shows what a cut line hides. No link: Enter on the row opens the task (the row's own open). No "Waiting" tag: the
// State column says it.
import { Icon, InfoTip, type Translate, MarkCell } from '@kit';
import type { Delegate } from '../data';
import { taskLineOf } from '../task.logic';
import type strings from '../strings.en.json';
import type * as Web from './TaskCell';
import { taskLineWords, taskTitle } from './taskWords';

export type { TaskOpen } from './TaskCell';

function TaskCell({ task, t, now }: { task: Delegate; t: Translate<typeof strings>; now: number }) {
  const title = taskTitle(task, t);
  const line = taskLineWords(taskLineOf(task), t, now);
  // A waiting row says what it waits on as a sentence ("Waiting to: …"): the clock's name and the cut line's start, so it
  // reads as the person being needed, not as a step the task runs.
  const waiting = task.state === 'waiting' && line ? t('work.waitingOn', { what: line }) : undefined;
  return (
    <MarkCell mark={waiting ? <InfoTip text={waiting} subject={waiting}><Icon name="clock" size="sm" label={waiting} /></InfoTip> : undefined}>
      {waiting ? `${title} · ${waiting}` : line ? `${title} · ${line}` : title}
    </MarkCell>
  );
}

export const taskCell: typeof Web.taskCell = (task, t, _open, now = Date.now()) => <TaskCell task={task} t={t} now={now} />;

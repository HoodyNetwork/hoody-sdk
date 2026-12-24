// The Tasks tab's Task cell: the task's title as a link to the open task (its live view), and under it what the task is
// doing or waits on (task.logic taskLineOf: the first request and how many more, the step it runs and for how long, its last
// report). A render function the column's cell callback calls with its translator (no component of its own, so the cell's
// text stays in the callback); its own module so the terminal sibling (TaskCell.term.tsx) can keep it on the title's line.
// The lines are the kit's (CellLines, RowNote): a waiting task's request wraps (the person is needed), any other line is cut.
//
// The title is a real link to the task's address: a plain click (or Enter on it) opens the task here through `open`, the same
// one history entry the row's own open pushes (the link's own navigation is not also made); a middle click, Ctrl or Cmd click,
// or the link's menu opens or copies the address as any link does. The elapsed time is not live text: it is said with the
// row, never announced as it changes.
import { CellLines, Link, RowNote, type Translate } from '@kit';
import type { Delegate } from '../data';
import { taskLineOf } from '../task.logic';
import type strings from '../strings.en.json';
import { plainPress, taskLineWords, taskTitle } from './taskWords';

/** How a task's row opens it: the task's address (the link's href) and the open made here on a plain press. */
export interface TaskOpen {
  href: string;
  open: () => void;
}

export function taskCell(task: Delegate, t: Translate<typeof strings>, open?: TaskOpen, now: number = Date.now()) {
  const title = taskTitle(task, t);
  const line = taskLineWords(taskLineOf(task), t, now);
  return (
    <CellLines>
      {open ? (
        <Link
          variant="nav"
          href={open.href}
          aria-label={t('work.openOne', { title })}
          onClick={(e) => {
            if (!plainPress(e)) return;
            e.preventDefault();
            open.open();
          }}
        >
          {title}
        </Link>
      ) : (
        title
      )}
      {line && <RowNote cut={task.state !== 'waiting'}>{line}</RowNote>}
    </CellLines>
  );
}

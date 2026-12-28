// One task as a row of the Tasks tab's list on the web (StateRow, as Chat apps and Keys have them): its title as a link to the
// open task, its state, and what it is doing; what it waits on is a sentence of its own. The computer is named only when it is
// not the Bot's own, which the Bot's head already names. A long list on a wide page is a table with its columns; the terminal
// keeps its own list.
import { formatRelative, Link, StateRow, type Tone, type Translate } from '@kit';
import type { Delegate } from '../data';
import { taskLineOf } from '../task.logic';
import type strings from '../strings.en.json';
import { MadeNames } from './MadeOf';
import type { TaskOpen } from './TaskCell';
import { plainPress, taskLineWords, taskTitle } from './taskWords';

interface Props {
  task: Delegate;
  t: Translate<typeof strings>;
  /** The state as the table says it: its words and their colour. */
  state: { text: string; tone: Tone };
  /** The computer it runs on, when that is another one than the Bot's. */
  elsewhere?: string;
  open?: TaskOpen;
  now: number;
}

/** A task's row: title, state and what it does or waits on. */
export function TaskRow({ task, t, state, elsewhere, open, now }: Props) {
  const title = taskTitle(task, t);
  const line = taskLineWords(taskLineOf(task), t, now);
  const waits = task.state === 'waiting';
  return (
    <StateRow
      icon="programs"
      name={open ? (
        <Link
          variant="plain"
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
      ) : title}
      state={state.text}
      tone={state.tone}
      waits={waits}
      still={task.state === 'closed'}
      // What it does now says for how long, and what it waits on is what counts there; any other task says when it started.
      facts={[waits ? null : line, line === '' || task.state === 'closed' ? t('activity.taskStarted', { when: formatRelative(task.startedAt) }) : null, elsewhere]}
      why={waits && line ? [line] : []}
    >
      {task.state === 'closed' ? <MadeNames taskId={task.sessionId} /> : null}
    </StateRow>
  );
}

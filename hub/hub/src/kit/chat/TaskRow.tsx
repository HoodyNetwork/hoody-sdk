// TaskRow: work given to a helper or an agent, in the talk: one line with its title and how it stands. The title is the link to its chat;
// with a report the line folds open instead, and the link stands under the report.
import { Disclosure } from '../controls/Disclosure';
import { Link } from '../controls/Link';
import { Prose } from '../agent/Reply';
import { useStrings } from '../strings';
import { ThingLink } from '../thing';
import type { TalkItem } from './shape';
import strings from './chat.strings.en.json';
import s from './chat.module.css';

type Task = Extract<TalkItem, { k: 'task' }>;

const WORD = {
  working: 'chat.task.working', waiting: 'chat.task.waiting', done: 'chat.task.done', failed: 'chat.task.failed', stopped: 'chat.task.stopped',
} as const satisfies Record<Task['state'], keyof typeof strings>;

export function TaskRow({ task }: { task: Task }) {
  const t = useStrings(strings);
  const state = t(WORD[task.state]);
  if (!task.report) {
    return (
      <p className={s.task} data-task={task.state}>
        <span className={s.taskTitle}><ThingLink kind="agent" name={task.title} href={task.href} provider={task.provider} sign={false} inText /></span>
        <span className={s.taskState}>{state}</span>
      </p>
    );
  }
  return (
    <Disclosure heading={false} title={task.title} aside={state} className={s.taskFold}>
      <Prose text={task.report} marks />
      {task.href && <p className={s.taskOpen}><Link href={task.href} variant="inline">{t('chat.task.open')}</Link></p>}
    </Disclosure>
  );
}

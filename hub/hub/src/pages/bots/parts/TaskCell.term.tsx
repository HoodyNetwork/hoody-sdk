// The Work tab's Task cell in the terminal: one line, as a table row is. The web's second line ("Waiting to: …", what
// the task waits on: a Bot needs the user) follows the title on its line, cut at the end with it (the title first, so
// it keeps its room). The clock in the mark gutter marks such a row and never gives way; it is an InfoTip named by the
// whole sentence, so focused or pressed it shows what a cut line hides. No "Waiting" tag: the State column says it.
import { Icon, InfoTip, type Translate, MarkCell } from '@kit';
import type { Delegate } from '../data';
import { plainLine, scrubSecrets } from '../logic';
import type strings from '../strings.en.json';
import type * as Web from './TaskCell';

function TaskCell({ task, t }: { task: Delegate; t: Translate<typeof strings> }) {
  const waiting = task.waitingOn ? t('work.waitingOn', { what: plainLine(scrubSecrets(task.waitingOn), 140) }) : undefined;
  const title = plainLine(scrubSecrets(task.title), 80);
  return (
    <MarkCell mark={waiting ? <InfoTip text={waiting} subject={waiting}><Icon name="clock" size="sm" label={waiting} /></InfoTip> : undefined}>
      {waiting ? `${title} · ${waiting}` : title}
    </MarkCell>
  );
}

export const taskCell: typeof Web.taskCell = (task, t) => <TaskCell task={task} t={t} />;

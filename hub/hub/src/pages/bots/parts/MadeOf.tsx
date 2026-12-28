// What one task shared, where the task itself stands: beside a finished task on the Tasks tab and in its view (`names`: the first
// few by name, each opening), and under its newest report in the conversation (one line: how many, one press to them). Drawn only on
// a Bot's page that has its files (MadeContext), and only where the agent named files of this task: nothing is said otherwise.
import { Icon, Link, Row, Stack, useStrings } from '@kit';
import { useContext } from 'react';
import { MadeContext } from '../made.data';
import { ofTask, type BotFile } from '../made.logic';
import { FileFailure, FileName, OpenedPicture, useFileActs } from './FileRow';
import type { MadeHere } from '../made.data';
import strings from './Files.strings.en.json';

/** Files named one by one before the rest is a number. */
const NAMED = 3;

export function useMadeOf(taskId: string | null | undefined): number {
  const here = useContext(MadeContext);
  return here && taskId ? ofTask(here.files.made, taskId).length : 0;
}

/** Under a report: "3 files". `seq`: the report's row; a task that reported again names them under its newest report only. */
export function MadeLine({ taskId, seq, title }: { taskId: string | null | undefined; seq: number; title: string | null }) {
  const t = useStrings(strings);
  const here = useContext(MadeContext);
  const count = useMadeOf(taskId);
  if (!here || !taskId || count === 0 || here.reports.get(taskId) !== seq) return null;
  return (
    <Row gap={1}>
      <Icon name="files" size="sm" />
      <Link variant="nav" href={here.taskHref(taskId)} {...(title ? { 'aria-description': t('lineOf', { title }) } : {})}>{t('line', { count })}</Link>
    </Row>
  );
}

/** The names of what a task shared, each opening its file; the rest as a number that leads to all of them. */
export function MadeNames({ taskId }: { taskId: string }) {
  const here = useContext(MadeContext);
  const files = here ? ofTask(here.files.made, taskId) : [];
  return here && files.length > 0 ? <Names here={here} files={files} taskId={taskId} /> : null;
}

function Names({ here, files, taskId }: { here: MadeHere; files: readonly BotFile[]; taskId: string }) {
  const t = useStrings(strings);
  const { acts, error, dismiss, open, close } = useFileActs(here.botKey);
  return (
    <Stack gap={1}>
      <Row gap={3} wrap>
        {files.slice(0, NAMED).map((f) => <FileName key={f.id} file={f} computers={here.computers} own={here.own} acts={acts} />)}
        {files.length > NAMED && <Link variant="nav" href={here.taskHref(taskId)}>{t('more', { count: files.length - NAMED })}</Link>}
      </Row>
      <FileFailure error={error} dismiss={dismiss} />
      <OpenedPicture open={open} close={close} />
    </Stack>
  );
}

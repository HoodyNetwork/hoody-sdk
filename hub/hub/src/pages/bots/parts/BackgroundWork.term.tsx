// BackgroundWork in the terminal: the same label as the web's opener on the conversation's line ("2 tasks", "1 task needs
// approval"), with nothing to press. No panel, no tooltip, no focus stop, no new key: the Tasks tab is the way to a task and its
// request. No label (the line's words say it all) or nothing at work: nothing drawn. The panel's props (its links and notes) are
// not read (BackgroundWork.scenario.ts says why).
import { StatusPill } from '@kit';
import { backgroundWordsOf } from '../task.logic';
import type * as Web from './BackgroundWork';

export type { BackgroundWorkProps } from './BackgroundWork';

export const BackgroundWork: typeof Web.BackgroundWork = ({ label, tasks, busyCount }) => {
  const words = backgroundWordsOf(tasks, busyCount);
  if (!words || !label) return null;
  const warn = words.kind === 'tasks' && words.bg.waiting > 0;
  return (
    <StatusPill tone={warn ? 'warn' : 'neutral'} {...(warn ? { icon: 'warn' as const } : {})}>
      {label}
    </StatusPill>
  );
};

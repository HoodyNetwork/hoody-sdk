// BackgroundWork in the terminal: the same words as the web's line above the message bar, on one line and nothing to press
// ("● 1 task working", "! 1 task needs approval · 1 working"). No panel, no tooltip, no focus
// stop, no new key: the Tasks tab is the way to a task and its request. Nothing at work, or not known: no line. The panel's
// props (its links and notes) are not read (BackgroundWork.scenario.ts says why).
import { StatusPill, useStrings } from '@kit';
import { backgroundWordsOf } from '../task.logic';
import strings from '../strings.en.json';
import type * as Web from './BackgroundWork';
import { backgroundWords } from './taskWords';

export const BackgroundWork: typeof Web.BackgroundWork = ({ tasks, busyCount }) => {
  const t = useStrings(strings);
  const words = backgroundWordsOf(tasks, busyCount);
  if (!words) return null;
  const warn = words.kind === 'tasks' && words.bg.waiting > 0;
  return (
    <StatusPill tone={warn ? 'warn' : words.kind === 'active' ? 'neutral' : 'info'} {...(warn ? { icon: 'warn' as const } : { dot: true })}>
      {backgroundWords(words, t)}
    </StatusPill>
  );
};

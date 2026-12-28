// A Bot's state in one pill, for its page's head and the card at its messages: one part, so the two never say different things.
// An idle Bot says its tasks at work or waiting in place of Idle ("1 task needs approval · 1 working").
import { StatusPill, useStrings } from '@kit';
import type { BotView, Delegate } from '../data';
import { statusOf } from '../logic';
import strings from '../strings.en.json';
import { backgroundWordsOf } from '../task.logic';
import { STATUS_TONE } from './Bits';
import { queuedLabel } from './queuedLabel';
import { backgroundWords } from './taskWords';

/** `tasks`: the Bot's open tasks as last read; undefined until that read first answered (the Bot's own count is said then). */
export function StatePill({ bot, tasks }: { bot: BotView; tasks: readonly Delegate[] | undefined }) {
  const t = useStrings(strings);
  const status = statusOf(bot);
  const bg = status === 'idle' ? backgroundWordsOf(tasks, bot.tasksBusy) : null;
  const waits = bg?.kind === 'tasks' && bg.bg.waiting > 0;
  const tone = !bg ? STATUS_TONE[status] : waits ? 'warn' : bg.kind === 'tasks' ? 'info' : 'neutral';
  // A live state has a dot; one that waits on the person or is paused is a warning, with its mark (the tone alone reads as
  // neutral in mono).
  return (
    <StatusPill tone={tone} {...(tone === 'warn' ? { icon: 'warn' as const } : { dot: true })}>
      {bg ? backgroundWords(bg, t) : status === 'queued' ? queuedLabel(t, bot.queued) : t(`status.${status}`)}
    </StatusPill>
  );
}

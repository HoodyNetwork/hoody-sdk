// A Bot was opened (an old link, a realm switched) and no computer is listed at all. The page is then the start page alone,
// at its full width: a pane beside it would squeeze the ways to a server into the list's column. What became of the opened
// Bot is this one line above it. The words are those of the pane (BotPane NoBot), without the list there is not.
import { Band, Button, useStrings } from '@kit';
import strings from '../strings.en.json';
import awayWords from './ComputerAway.strings.en.json';
import type { Instead } from './computerAway';

/** Nothing while it is still being read; then that its computer is not here, or that this could not be told, with a new read. */
export function AwayLine({ away }: { away: Instead | undefined }) {
  const t = useStrings(strings);
  const w = useStrings(awayWords);
  if (away === undefined || away === 'wait') return null;
  if ('error' in away || away.is === 'unsure') return <Band live="off" actions={<Button size="sm" onPress={away.onRetry}>{t('action.tryAgain')}</Button>}>{w('unsure')}</Band>;
  return away.is === 'gone' ? <Band tone="neutral" live="off">{w(away.everyRealm ? 'goneEverywhereLine' : 'goneLine')}</Band> : null;
}

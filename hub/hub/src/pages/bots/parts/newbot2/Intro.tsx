// A ready-made Bot says who it is, in the window that makes it: how it works and when that uses AI, then what it may do, what it asks
// about first and what it is told never to do.
import { useStrings } from '@kit';
import { ShortGroups, ShortSays } from '../../../../kit/shortform';
import type { ReadyBot } from '../../ready/catalogue';
import readyWords from '../../ready/Ready.strings.en.json';
import { asksBeforeOf, notToLine } from '../../ready/said';
import { asLine, looksLines, permissionLine, wayOf } from '../../ready/words';
import strings from './strings.en.json';

/** How often it looks, when it uses AI, and what a normal day cost where that was measured. One that writes at a time the person picks
 *  does not say how often its program looks: beside "Every day at 8:00" that reads like a second time. */
export function Rhythm({ bot, cost }: { bot: ReadyBot; cost?: string | undefined }) {
  const t = useStrings(readyWords);
  const tw = useStrings(strings);
  const way = wayOf(bot);
  return <ShortSays items={[
    ...(way === 'daily' ? [] : looksLines(t, bot).map((text) => ({ icon: 'clock' as const, text }))),
    { icon: 'sparkle' as const, text: tw(way === 'daily' ? 'rhythm.daily' : way === 'asked' ? 'rhythm.asked' : bot.aiWhenQuiet === 'none' ? 'rhythm.news' : 'rhythm.other').replace(/[.。]$/u, '') },
    ...(cost ? [{ icon: 'wallet' as const, text: `${tw('sum.cost')}: ${cost}` }] : []),
  ]} />;
}

/** "Is told never to" is an instruction to the Bot, not a lock: the words say so. */
export function Rights({ bot }: { bot: ReadyBot }) {
  const t = useStrings(strings);
  const tr = useStrings(readyWords);
  return <ShortGroups groups={[
    { kind: 'may', name: t('ready.may.it'), lines: bot.permissions.map((p) => permissionLine(tr, p)) },
    { kind: 'asks', name: t('ready.asks'), lines: bot.asksBefore.map((x) => asLine(asksBeforeOf(x))) },
    { kind: 'never', name: t('ready.never'), lines: bot.toldNotTo.map((x) => asLine(notToLine(x))) },
  ]} />;
}

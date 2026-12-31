// A Bot at its limit for today: what it used, when it goes on, and the two ways on (Continue, Change limit).
//
// Contract:
//   - Shown only while the Bot's read carries a limit and says that it holds (spend.ts: reached or unread). Nothing before that, no warning on the way.
//   - Continue names the amount the person sees and sends exactly that with the day's end: pressed twice, on a second device or
//     after the day ended, it allows nothing more.
//   - Its answer may be lost: the page is read again and Continue stays, for the same reason.
import { TextButton, formatTime, useStrings } from '@kit';
import { StateNote } from '@kit/chat/StateNote';
import { useContinueSpend, type BotView } from '../data';
import { dollars, holdsForToday, planOnly } from '../spend';
import strings from '../strings.en.json';

export function SpendNote({ bot, onChangeLimit }: { bot: Pick<BotView, 'key' | 'uid' | 'spendToday' | 'dayLimit' | 'queued'>; onChangeLimit: () => void }) {
  const t = useStrings(strings);
  const go = useContinueSpend({ botKey: bot.key, uid: bot.uid });
  const today = bot.spendToday;
  if (!today || bot.dayLimit == null || !holdsForToday(today)) return null;
  const { continueTo, resetsAt } = today;
  const limit = dollars(today.allowed ?? bot.dayLimit);
  const said = [
    today.unread ? t('spend.heldUnread') : t('spend.heldUsed', { used: dollars(today.used), time: formatTime(resetsAt) }),
    ...(!today.unread && today.unpriced > 0 ? [t('spend.unpriced', { count: today.unpriced })] : []),
    ...(bot.queued > 0 ? [t('spend.heldWaits', { count: bot.queued })] : []),
    ...(go.outcome === 'failed' || go.outcome === 'pending' ? [t('spend.notContinued')] : []),
  ].join(' ');
  return (
    <StateNote
      kind="paused"
      title={today.unread ? t('spend.unread') : planOnly(today) ? t('spend.heldPlan', { limit }) : t('spend.held', { limit })}
      text={said}
      main={continueTo === undefined ? undefined : {
        label: today.unread ? t('spend.continueMore', { amount: dollars(continueTo) }) : t('spend.continue', { amount: dollars(continueTo) }),
        busy: go.running,
        onPress: () => { void go.run({ allowed: continueTo, resetsAt }); },
      }}
      other={<TextButton onPress={onChangeLimit}>{t('spend.change')}</TextButton>}
    />
  );
}

// Settings > Guardrails and limits: the most a Bot may use in a day, everything it starts included.
//
// Contract:
//   - Shown only when the Bot's read says what it used today (spend.ts) and its agent keeps a limit (data.ts useKeepsDayLimit). "No limit" stands first and is what every Bot has.
//   - Choosing an amount sends nothing by itself: it is saved with the section, and an amount the agent would refuse holds Save.
//   - One line says what was used and when the day starts again; it names calls without a price and a day that was not counted
//     from its beginning. What is counted, and the part that ran over a plan, stand behind the (i).
import { NumberField, Row, Select, SettingGroup, SettingRow, formatTime, useStrings } from '@kit';
import type { BotView } from '../data';
import { LIMIT_MAX, LIMIT_MIN, dollars, limitProblem, type SpendToday } from '../spend';
import strings from '../strings.en.json';

/** What the Bot used today in one or more plain sentences. */
export function useSpendWords(): (s: SpendToday) => string {
  const t = useStrings(strings);
  return (s) => {
    if (s.unread) return t('spend.unread');
    const words = { used: s.estimated ? t('spend.about', { amount: dollars(s.used) }) : dollars(s.used), time: formatTime(s.resetsAt) };
    return [
      s.countedFrom ? t('spend.usedSince', words) : t('spend.used', words),
      ...(s.unpriced > 0 ? [t('spend.unpriced', { count: s.unpriced })] : []),
    ].join(' ');
  };
}

export function SpendLimit({ bot, limit, onChange, isDisabled, refused }: { bot: Pick<BotView, 'spendToday' | 'dayLimit'>; /** null: no limit. */ limit: number | null; onChange: (to: number | null) => void; isDisabled: boolean; /** The agent did not take the amount. */ refused: boolean }) {
  const t = useStrings(strings);
  const words = useSpendWords();
  const today = bot.spendToday;
  if (!today) return null;
  return (
    <SettingGroup variant="field" title={t('spend.title')}>
      <SettingRow below label={t('spend.limit')} info={[t('spend.info'), ...(today.plan > 0 ? [t('spend.plan', { amount: dollars(today.plan) })] : [])].join(' ')} help={words(today)}>
        {(ids) => (
          <Row gap={2} align="start" wrap>
            <Select<'none' | 'amount'>
              width="fill"
              aria-label={t('spend.limit')}
              aria-describedby={ids.helpId}
              isDisabled={isDisabled}
              value={limit === null ? 'none' : 'amount'}
              onChange={(v) => onChange(v === 'none' ? null : bot.dayLimit ?? Number.NaN)}
              options={[{ value: 'none', label: t('spend.none') }, { value: 'amount', label: t('spend.amount') }]}
            />
            {limit !== null && (
              <NumberField
                width="fill"
                aria-label={t('spend.most')}
                description={t('spend.mostHelp')}
                unit={t('spend.unit')}
                isDisabled={isDisabled}
                minValue={LIMIT_MIN}
                maxValue={LIMIT_MAX}
                formatOptions={{ minimumFractionDigits: 0, maximumFractionDigits: 2 }}
                value={limit}
                onChange={onChange}
                errorMessage={refused ? t('spend.refused') : limitProblem(limit) && !Number.isNaN(limit) ? t('spend.range') : undefined}
              />
            )}
          </Row>
        )}
      </SettingRow>
    </SettingGroup>
  );
}

// The New ticket drawer's limits note in a terminal: one warn note (the `!` mark, then one line for each count that is
// at or one short of its maximum, then the tip), with a blank row between it and Category. The numbers come from
// GET /support/limits, as on the web (Limits.tsx).
import type * as Web from './Limits';
import { InfoTip, formatNumber, useStrings } from '@kit';
import { Box, Text } from '@term/prim';
import { nearLimits } from '../logic';
import strings from '../strings.en.json';

// The warn mark before the lines, as the status column marks a ticket waiting on you.
const MARK = '!';

export const Limits: typeof Web.Limits = ({ limits }) => {
  const t = useStrings(strings);
  const rows = nearLimits(limits);
  if (!limits || rows.length === 0) return null;
  return (
    <Box dir="row" gap={1} shrink={0} pad={{ bottom: 1 }} sem={{ role: 'note' }}>
      <Text colour="warn" bold>
        {MARK}
      </Text>
      <Box dir="column" grow={1} shrink={1}>
        {rows.map((k) => {
          const r = limits[k];
          return r ? (
            <Text key={k} colour="warn">
              {t(`limits.${k}`, { used: formatNumber(r.used), max: formatNumber(r.max) })}
            </Text>
          ) : null;
        })}
        <InfoTip text={t('limits.tip')} subject={t('limits.tipSubject')} />
      </Box>
    </Box>
  );
};

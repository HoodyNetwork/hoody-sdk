// The New ticket drawer's limits summary: shown as one quiet line when any counter is at or one short of its maximum,
// with the explanation in its info tip and the full list behind a quiet disclosure when more than two counters are near.
// Numbers always come from GET /support/limits, never from constants.
import { Disclosure, Facts, InfoTip, Row, RowNote, Stack, formatNumber, useStrings } from '@kit';
import { nearLimits, type Limits as LimitsData } from '../logic';
import strings from '../strings.en.json';

/** Quiet one-line near-limit summary with full breakdown behind a disclosure when needed. */
export function Limits({ limits }: { limits: LimitsData | undefined }) {
  const t = useStrings(strings);
  const rows = nearLimits(limits);
  if (!limits || rows.length === 0) return null;
  const shortParts = rows
    .slice(0, 2)
    .map((k) => {
      const r = limits[k];
      return r ? t(`limits.short.${k}`, { used: formatNumber(r.used), max: formatNumber(r.max) }) : null;
    })
    .filter((x): x is string => x !== null);
  const items = rows
    .map((k) => {
      const r = limits[k];
      return r
        ? {
            label: t(`limits.short.${k}`, { used: formatNumber(r.used), max: formatNumber(r.max) }),
            value: t(`limits.${k}`, { used: formatNumber(r.used), max: formatNumber(r.max) }),
          }
        : null;
    })
    .filter((x): x is { label: string; value: string } => x !== null);
  return (
    <Stack gap={1}>
      <Row gap={2} wrap align="center">
        <RowNote>{t('limits.summary', { items: shortParts.join(' · ') })}</RowNote>
        <InfoTip text={t('limits.tip')} subject={t('limits.tipSubject')} />
      </Row>
      {rows.length > 2 && (
        <Disclosure title={t('limits.all')}>
          <Facts layout="plain" columns={1} items={items} />
        </Disclosure>
      )}
    </Stack>
  );
}

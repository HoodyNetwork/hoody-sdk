// One lane's reading in the allowance table: the percent in words beside its bar on one line (matching LaneReading.term.tsx).
import { Meter, Row, useStrings } from '@kit';
import strings from './Allowance.strings.en.json';

export interface LaneReadingProps {
  /** Percent used, 0-100. */
  pct: number;
  /** The bar's accessible name, with the lane and its reading in words. */
  label: string;
  tone: 'neutral' | 'warn' | 'danger';
}

export function LaneReading({ pct, label, tone }: LaneReadingProps) {
  const t = useStrings(strings);
  return (
    <Row gap={1}>
      <span>{t('aiu.pct', { pct })}</span>
      <Meter value={pct} size="sm" label={label} tone={tone} />
    </Row>
  );
}

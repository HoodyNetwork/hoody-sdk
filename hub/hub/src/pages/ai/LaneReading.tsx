// One lane's reading in the allowance table: the percent in words beside its bar on one line (matching LaneReading.term.tsx).
import { Row, useStrings } from '@kit';
import { Bar } from '@kit/look';
import s from './LaneReading.module.css';
import strings from './Allowance.strings.en.json';

export interface LaneReadingProps {
  /** Percent used, 0-100. */
  pct: number;
  /** The bar's accessible name, with the lane and its reading in words. */
  label: string;
  tone: 'neutral' | 'warn' | 'danger';
}

export function LaneReading({ pct, label }: LaneReadingProps) {
  const t = useStrings(strings);
  return (
    <Row gap={1}>
      <span className={s.pct}>{t('aiu.pct', { pct })}</span>
      <span className={s.track}><Bar share={pct} says={label} /></span>
    </Row>
  );
}

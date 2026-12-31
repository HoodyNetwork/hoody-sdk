// From and To of a range filter (a price, cores), under its chip and in the filter window. A file of its own: the terminal has its own
// form (FilterChips.term.tsx) and never loads this one.
import { useState } from 'react';
import { Button } from '../controls/Button';
import { NumberField } from '../forms/more';
import { numberFits } from '../forms/numberWords';
import { useStrings } from '../strings';
import { formatFilter } from './DataTableViewLogic';
import chipStrings from './FilterChips.strings.en.json';
import { parsed, rangeEnd, type FilterChip } from './FilterChips.pure';
import s from './DataTable.module.css';

/** A range may be of prices or sizes: decimals go in also where it names no step. */
const DECIMALS: Intl.NumberFormatOptions = { maximumFractionDigits: 3 };

export function RangePanel({ f, close }: { f: FilterChip; close: () => void }) {
  const t = useStrings(chipStrings);
  const v = parsed(f);
  const cur = v?.kind === 'range' ? v : undefined;
  const [min, setMin] = useState<number | undefined>(cur?.min);
  const [max, setMax] = useState<number | undefined>(cur?.max);
  // A number outside the bounds stays as typed and says so; the filter waits for one inside.
  const fits = [min, max].every((n) => numberFits(n ?? Number.NaN, f.range?.min, f.range?.max));
  const apply = () => {
    if (!fits) return;
    f.onChange(formatFilter({ kind: 'range', min: rangeEnd(min, f.range), max: rangeEnd(max, f.range) }));
    close();
  };
  return (
    <form
      className={s.rangePanel}
      onSubmit={(e) => {
        e.preventDefault();
        apply();
      }}
    >
      <div className={s.rangeFields}>
        <NumberField label={t('range.min')} value={min ?? Number.NaN} onChange={(n) => setMin(Number.isFinite(n) ? n : undefined)} formatOptions={DECIMALS} minValue={f.range?.min} maxValue={f.range?.max} step={f.range?.step} />
        <NumberField label={t('range.max')} value={max ?? Number.NaN} onChange={(n) => setMax(Number.isFinite(n) ? n : undefined)} formatOptions={DECIMALS} minValue={f.range?.min} maxValue={f.range?.max} step={f.range?.step} />
      </div>
      <div className={s.rangeActions}>
        <Button
          size="sm"
          variant="ghost"
          onPress={() => {
            f.onChange(undefined);
            close();
          }}
        >
          {t('range.any')}
        </Button>
        <Button size="sm" type="submit" isDisabled={!fits}>
          {t('range.apply')}
        </Button>
      </div>
    </form>
  );
}

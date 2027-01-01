// What is chosen, one small chip each, beside the Filters button: a press takes it away. A file of its own: only a page that shows it
// loads it.
//   <FiltersButton filters={view.chips} onClearAll={view.clearAll} />
//   <FilterPicks filters={view.chips} onClearAll={view.clearAll} />
import { cloneElement, isValidElement, useEffect, useRef } from 'react';
import { Button as AriaButton } from 'react-aria-components';
import { Button, cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { useStripEdges } from '../controls/Tabs';
import { Icon } from '../icons';
import { PixelSign } from '../PixelSign';
import { RealmSign } from '../RealmSign';
import { useStrings } from '../strings';
import chipStrings from './FilterChips.strings.en.json';
import { chipValueText, parsed, type FilterChip, type FilterOption } from './FilterChips.pure';
import { hasSign, OptionSign } from './FilterFace';
import { signOf } from './filterSigns';
import strings from './FilterWindow.strings.en.json';
import s from './FilterFace.module.css';

interface Pick { key: string; f: FilterChip; label: string; option?: FilterOption; without: string | undefined }

/** A sign of the Hub is drawn anew for a chip, in its small form; every other mark stays as it is. */
const inChip = (o: FilterOption): FilterOption =>
  isValidElement<{ size?: number }>(o.mark) && (o.mark.type === PixelSign || o.mark.type === RealmSign) ? { ...o, mark: cloneElement(o.mark, { size: 16 }) } : o;

/** Every single thing that is chosen now, and what is left of its filter without it. */
function picksOf(filters: readonly FilterChip[], text: (f: FilterChip) => string | undefined): Pick[] {
  return filters.flatMap((f): Pick[] => {
    const v = parsed(f);
    if (f.required || !v) return [];
    if (v.kind === 'range') return [{ key: f.id, f, label: text(f) ?? '', without: undefined }];
    const values = v.kind === 'multi' ? v.values : [v.value];
    return values.map((id) => {
      const option = f.options.find((o) => o.value === id);
      return { key: `${f.id}:${id}`, f, label: option?.label ?? id, ...(option ? { option } : {}), without: values.filter((x) => x !== id).join(',') || undefined };
    });
  });
}

function PickChip({ p, label, onPress }: { p: Pick; label: string; onPress: () => void }) {
  const press = useDisabledPressRef<HTMLButtonElement>();
  return (
    <AriaButton ref={press} className={s.pick} data-filter-pick="" aria-label={label} onPress={onPress}>
      {p.option && hasSign(p.option, p.f.id) ? <OptionSign o={inChip(p.option)} kind={p.f.id} /> : <PixelSign name={signOf(p.f)} size={16} />}
      <bdi className={s.pickName}>{p.label}</bdi>
      <Icon name="x" size="sm" className={s.pickX} />
    </AriaButton>
  );
}

/** Stands right beside FiltersButton, in the same box. Empty it draws nothing, but stays: the last chip's press still has to hand on the focus.
 *  `oneRow` (a phone): the chips and "Clear all" stay on one row, which is moved sideways. */
export function FilterPicks({ filters, onClearAll, oneRow }: { filters: readonly FilterChip[]; onClearAll: () => void; oneRow?: boolean }) {
  const t = useStrings(strings);
  const tt = useStrings(chipStrings);
  const picks = picksOf(filters, (f) => chipValueText(f, tt));
  // A chip leaves with its press: the focus goes to the next one, after the last to the Filters button.
  const { ref: box, fadeClassName } = useStripEdges<HTMLSpanElement>(undefined);
  const next = useRef<number | null>(null);
  useEffect(() => {
    if (next.current === null) return;
    const at = next.current;
    next.current = null;
    const chips = box.current?.querySelectorAll<HTMLElement>('[data-filter-pick]');
    const to = chips?.[Math.min(at, chips.length - 1)] ?? box.current?.parentElement?.querySelector<HTMLElement>('[data-filters-trigger]');
    to?.focus({ preventScroll: true });
    if (oneRow) to?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
  return (
    <span ref={box} className={cx(s.picks, fadeClassName)} data-one-row={oneRow ? '' : undefined} {...(picks.length ? { role: 'group', 'aria-label': t('chosen') } : { 'data-empty': '' })}>
      {picks.map((p, i) => (
        <PickChip key={p.key} p={p} label={t('remove', { name: p.f.label, value: p.label })} onPress={() => { next.current = i; p.f.onChange(p.without); }} />
      ))}
      {picks.length > 1 ? <Button size="toolbar" variant="ghost" className={s.clear} onPress={() => { next.current = 0; onClearAll(); }}>{tt('clearAll')}</Button> : null}
    </span>
  );
}

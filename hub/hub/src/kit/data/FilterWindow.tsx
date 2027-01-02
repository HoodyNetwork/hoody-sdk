// The filter window: at the left the kinds of filter with what is chosen in each, at the right the choices of the kind that is open. A
// choice works at once. On a phone the choices unfold under their kind. FiltersButton (FilterChips.tsx) opens it; its code comes then.
import { useEffect, useRef, useState } from 'react';
import { Button as AriaButton, ListBox, ListBoxItem, Tab, TabList, TabPanel, Tabs, Text } from 'react-aria-components';
import { Button, cx, IconButton } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { SearchField } from '../forms/fields';
import { Icon } from '../icons';
import overlayStrings from '../overlays/strings.en.json';
import { Heading, HeadingBelow } from '../layouts/anatomy/Heading';
import { useFieldAboveFoot } from '../layouts/fieldAboveFoot';
import { useIsPhone } from '../overlays/shared';
import { PixelSign } from '../PixelSign';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { formatFilter, matchesSearch } from './DataTableViewLogic';
import { RangePanel } from './FilterRange';
import chipStrings from './FilterChips.strings.en.json';
import { activeCount, chipValueText, parsed, type FilterChip, type FilterOption } from './FilterChips.pure';
import { hasSign, OptionFacts, OptionSign } from './FilterFace';
import { signOf } from './filterSigns';
import strings from './FilterWindow.strings.en.json';
import s from './FilterWindow.module.css';

const ANY = '__any';
/** From this many choices on they can be searched. */
const SEARCH_FROM = 9;

export interface FilterWindowProps {
  filters: readonly FilterChip[];
  onClearAll: () => void;
  close: () => void;
  /** How many rows are left, of how many. */
  shown?: number | undefined;
  total?: number | undefined;
  /** What is counted beside each choice ("Computers"). */
  unit?: string | undefined;
}

const chosenIds = (f: FilterChip): readonly string[] => {
  const v = parsed(f);
  return v?.kind === 'multi' ? v.values : v?.kind === 'single' ? [v.value] : [];
};

function Choices({ f }: { f: FilterChip }) {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const [q, setQ] = useState('');
  if (f.kind === 'range') return <div className={s.range}><RangePanel key={f.value ?? ''} f={f} close={() => undefined} /></div>;
  const multi = f.kind === 'multi';
  const chosen = chosenIds(f);
  const any: FilterOption[] = multi || f.required || q ? [] : [{ value: ANY, label: f.anyLabel ?? kt('table.filterAny'), ...(f.anyDescription ? { description: f.anyDescription } : {}) }];
  const found = q ? f.options.filter((o) => matchesSearch([o.label, o.description, o.says, ...(o.facts ?? [])], q)) : f.options;
  const signs = f.options.some((o) => hasSign(o, f.id));
  const pick = (ids: readonly string[]) => {
    // A search shows a part of the choices: what is chosen outside it stays chosen.
    if (multi) f.onChange(formatFilter({ kind: 'multi', values: f.options.map((o) => o.value).filter((v) => (found.some((o) => o.value === v) ? ids.includes(v) : chosen.includes(v))) }));
    else f.onChange(ids[0] === ANY ? undefined : ids[0]);
  };
  return (
    <>
      {f.options.length >= SEARCH_FROM ? <div className={s.find}><SearchField size="toolbar" label={t('find', { name: f.label })} placeholder={t('find', { name: f.label })} value={q} onChange={setQ} /></div> : null}
      <ListBox
        className={s.list}
        aria-label={f.label}
        items={[...any, ...found].map((o) => ({ id: o.value, o }))}
        dependencies={[f, signs]}
        selectionMode={multi ? 'multiple' : 'single'}
        disallowEmptySelection={f.required === true}
        escapeKeyBehavior="none"
        selectedKeys={chosen.length || multi ? chosen : [ANY]}
        onSelectionChange={(keys) => pick(keys === 'all' ? found.map((o) => o.value) : [...keys].map(String))}
        renderEmptyState={() => <p className={s.none}>{t('none')}</p>}
      >
        {({ o }) => (
          <ListBoxItem id={o.value} textValue={o.label} className={s.row} data-none={o.count === 0 || undefined}>
            {({ isSelected }) => (
              <>
                <span className={s.box} data-many={multi || undefined} data-on={isSelected || undefined} aria-hidden="true">{isSelected && multi ? <Icon name="check" size="sm" /> : null}</span>
                {signs && o.value !== ANY ? <span className={s.sign} data-art={f.art || undefined}><OptionSign o={o} kind={f.id} /></span> : null}
                <span className={s.words}>
                  <Text slot="label" className={s.name}><bdi>{o.label}</bdi></Text>
                  {o.facts?.length || o.description ? <Text slot="description" className={s.about}><OptionFacts o={o} />{o.description ? <span>{o.description}</span> : null}</Text> : null}
                </span>
                {o.count !== undefined ? <span className={s.count}>{o.count}</span> : null}
              </>
            )}
          </ListBoxItem>
        )}
      </ListBox>
    </>
  );
}

/** What is chosen in a kind, in one line: the value, or how many. */
function useChosenWords(): (f: FilterChip) => string | undefined {
  const t = useStrings(strings);
  const ct = useStrings(chipStrings);
  return (f) => {
    const n = chosenIds(f).length;
    return n > 1 ? t('chosenCount', { count: n }) : chipValueText(f, ct);
  };
}

function KindWords({ f, said }: { f: FilterChip; said: string | undefined }) {
  return (
    <>
      <PixelSign name={signOf(f)} size={22} />
      <span className={s.kindWords}><span className={s.kindName}>{f.label}</span>{said ? <bdi className={s.kindValue}>{said}</bdi> : null}</span>
    </>
  );
}

/** A phone's row of a kind: its choices unfold under it. */
function KindFold({ f, said, on, onPress }: { f: FilterChip; said: string | undefined; on: boolean; onPress: () => void }) {
  const press = useDisabledPressRef<HTMLButtonElement>();
  return (
    <AriaButton ref={press} className={s.kind} data-filter-kind="" aria-expanded={on} onPress={onPress}>
      <KindWords f={f} said={said} />
      <Icon name="chevron-down" size="sm" className={s.turn} />
    </AriaButton>
  );
}

export function FilterWindow(p: FilterWindowProps) {
  const t = useStrings(strings);
  const kt = useStrings(kitStrings);
  const tt = useStrings(chipStrings);
  const ot = useStrings(overlayStrings);
  const phone = useIsPhone();
  const said = useChosenWords();
  const { filters } = p;
  const active = activeCount(filters);
  const [open, setOpen] = useState<string>(() => (filters.find((f) => !f.required && parsed(f)) ?? filters[0])?.id ?? '');
  const now = filters.find((f) => f.id === open) ?? filters[0];
  const box = useRef<HTMLDivElement>(null);
  const foot = useFieldAboveFoot<HTMLDivElement>();
  // The focus starts on the kind that is open, and goes there when the button it stood on leaves with what it cleared.
  const home = () => box.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"], [data-filter-kind]')?.focus({ preventScroll: true });
  // The tabs are drawn one step after the window itself.
  useEffect(() => {
    if (phone) return;
    const at = requestAnimationFrame(home);
    return () => cancelAnimationFrame(at);
  }, [phone]);
  const cleared = useRef(false);
  useEffect(() => { if (cleared.current) { cleared.current = false; home(); } });
  const clearAll = () => { cleared.current = true; p.onClearAll(); };
  // Said only once something is chosen: "60 of 60" tells nothing.
  const counted = active > 0 && p.shown !== undefined && p.total !== undefined ? { shown: p.shown, total: p.total } : undefined;
  if (!now) return null;

  if (phone) {
    return (
      <div ref={box} className={s.phone}>
        {filters.map((f) => {
          const on = f.id === open;
          return (
            <div key={f.id} className={s.fold}>
              <KindFold f={f} said={said(f)} on={on} onPress={() => setOpen(on ? '' : f.id)} />
              {on ? <Choices f={f} /> : null}
            </div>
          );
        })}
        <div ref={foot} className={s.foot}>
          {active > 0 ? <Button variant="ghost" onPress={clearAll}>{tt('clearAll')}</Button> : null}
          <Button variant="primary" literal={counted !== undefined} className={s.done} onPress={p.close}>{counted ? t('showResults', counted) : t('done')}</Button>
        </div>
      </div>
    );
  }
  return (
    <div ref={box} className={s.window}>
      <div className={s.head}>
        <span className={s.planet} aria-hidden="true" />
        <span className={s.thing} aria-hidden="true"><PixelSign name={signOf(now)} size={48} /></span>
        <div className={s.title}>
          <HeadingBelow level={1}><Heading>{kt('table.filters')}</Heading></HeadingBelow>
          <p role="status">{counted ? t('shows', counted) : t('lead')}</p>
        </div>
        {active > 0 ? <Button size="sm" chip={false} onPress={clearAll}>{tt('clearAll')}</Button> : null}
        <IconButton icon="x" size="sm" label={ot('close')} shortcut="Esc" onPress={p.close} />
      </div>
      <Tabs className={s.body} orientation="vertical" selectedKey={now.id} onSelectionChange={(k) => setOpen(String(k))}>
        <TabList className={s.kinds} aria-label={t('kinds')}>
          {filters.map((f) => <Tab key={f.id} id={f.id} className={s.kind} data-set={(!f.required && !!parsed(f)) || undefined}><KindWords f={f} said={said(f)} /></Tab>)}
        </TabList>
        <TabPanel key={now.id} id={now.id} className={s.side}>
          <div className={s.sideHead}>
            <HeadingBelow level={2}><Heading>{now.label}</Heading></HeadingBelow>
            {!now.required && parsed(now) ? <Button size="sm" variant="ghost" aria-label={kt('table.clearFilter', { name: now.label })} onPress={() => { cleared.current = true; now.onChange(undefined); }}>{t('clearKind')}</Button> : null}
            {p.unit && now.kind !== 'range' && now.options.some((o) => o.count !== undefined) ? <span className={cx(s.unit)}>{p.unit}</span> : null}
          </div>
          <Choices f={now} />
        </TabPanel>
      </Tabs>
    </div>
  );
}

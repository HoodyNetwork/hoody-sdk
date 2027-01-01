// Filter chips: one chip per filter, as tall as a toolbar control (`--tb-ctl-h`); pressing it opens its options. A chip
// with no value is its name and a caret. A set chip is one plate in three parts with a rule between them: its name
// (muted caps), its value (ink, cut short with an ellipsis when long; the button's name keeps the whole value) and an ×
// that clears it. The folded Filters panel draws the same chips. Kinds: single (one choice, or a segmented control with
// `display: 'segmented'`), multi ("State: Running +1"), range ("Size: 2–8"). On narrow toolbars everything folds into
// one "Filters (n)" button. Values are URL strings (useDataView keeps them in the URL): "running", "running,paused", "2..8".
import { type ReactElement, type RefObject, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { Button as AriaButton, Dialog, DialogTrigger, Menu, MenuItem, MenuTrigger, Popover, Text } from 'react-aria-components';
import { Button, cx, IconButton } from '../controls/Button';
import { SegmentedControl } from '../controls/SegmentedControl';
import { frameEdge } from '../hubFrame';
import { MenuFrame, menuPopoverClass } from '../overlays/Menu';
import { stillList } from '../overlays/Menu.still';
import { Icon } from '../icons';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import chipStrings from './FilterChips.strings.en.json';
import { lazyPanel } from '../lazyPanel';
import { Popover as KitPopover } from '../overlays/Popover';
import { formatFilter } from './DataTableViewLogic';
import { hasSign,OptionFacts, OptionSign } from './FilterFace';
import { RangePanel } from './FilterRange';
import { activeCount, chipValueText, filterSegments, isSegmentedFilter, parsed, requiredValues, type FilterChip, type FilterOption } from './FilterChips.pure';
import s from './DataTable.module.css';

export type { FilterOption, FilterChip } from './FilterChips.pure';
export { chipValueText, activeCount, isSegmentedFilter, FILTER_CONTROL } from './FilterChips.pure';

const loadWindow = () => import('./FilterWindow');
const FilterWindow = lazyPanel(loadWindow, 'FilterWindow', { fallback: <div className={s.filtersWait} /> });

/** The sign of the option the chip shows first (a single value, or a multi's first), if it has one. */
function chipMark(f: FilterChip): ReactElement | undefined {
  const v = parsed(f);
  const id = v?.kind === 'single' ? v.value : v?.kind === 'multi' ? v.values[0] : undefined;
  const o = id === undefined ? undefined : f.options.find((x) => x.value === id);
  return o && hasSign(o, f.id) ? <OptionSign o={o} kind={f.id} /> : undefined;
}

// The option's name is its label alone ("Billing"); its line (`description`, under the label) and its count are its
// description, so neither ever changes what the item is called. Both carry their own ids, which the item names in
// aria-describedby (line first), never React Aria's description slot: the slot is read only when the item mounts, so a
// line or count that comes or goes on an open menu would leave the description wrong (as the kit ActionMenu, Menu.tsx).
function OptionRow({ o, kind, isSelected, ids }: { o: FilterOption; kind: string; isSelected: boolean; ids: OptionIds }) {
  const label = (
    <Text slot="label" className={s.menuLabel}>
      {o.label}
    </Text>
  );
  return (
    <>
      <span className={s.menuCheck}>{isSelected && <Icon name="check" size="sm" />}</span>
      <OptionSign o={o} kind={kind} />
      {o.description || o.facts?.length ? (
        <span className={s.menuLabels}>
          {label}
          <span id={ids.line} className={s.menuLine}>
            <OptionFacts o={o} />
            {o.description}
          </span>
        </span>
      ) : (
        label
      )}
      {o.count !== undefined && (
        <span id={ids.count} className={s.menuCount}>
          {o.count}
        </span>
      )}
    </>
  );
}

interface OptionIds {
  line: string;
  count: string;
}

/** Ids for an option's line and count. `base` comes from the chip's useId and `i` is the option's place, so ids are the
 *  chip's own and an option value never has to be a valid id. */
function optionIds(base: string, i: number): OptionIds {
  return { line: `${base}-${i}-line`, count: `${base}-${i}-count` };
}

/** The ids of the parts this option renders now, line first; none = no description. */
function describedBy(ids: OptionIds, o: FilterOption): string | undefined {
  const parts = [o.description || o.facts?.length ? ids.line : undefined, o.count !== undefined ? ids.count : undefined].filter((x) => x !== undefined);
  return parts.length ? parts.join(' ') : undefined;
}

type DrawnOption = FilterOption & { id: string; gone?: boolean };

/** Inside one of a chip's buttons: puts its hover and press on the whole plate. A `:has([data-pressed])` on the plate would do the
 *  same, but it makes the browser look at every element of the Hub again at each press anywhere. */
function OnPlate({ plate, hovered, pressed }: { plate: RefObject<HTMLElement | null>; hovered: boolean; pressed: boolean }) {
  useLayoutEffect(() => {
    const el = plate.current;
    if (hovered) el?.setAttribute('data-plate-hovered', '');
    if (pressed) el?.setAttribute('data-plate-pressed', '');
    return () => {
      if (hovered) el?.removeAttribute('data-plate-hovered');
      if (pressed) el?.removeAttribute('data-plate-pressed');
    };
  }, [plate, hovered, pressed]);
  return null;
}

function Chip({ f }: { f: FilterChip }) {
  const kt = useStrings(kitStrings);
  const t = useStrings(chipStrings);
  const kind = f.kind ?? 'single';
  const v = parsed(f);
  const text = chipValueText(f, t);
  const mark = text ? chipMark(f) : undefined;
  const [rangeOpen, setRangeOpen] = useState(false);
  const idBase = useId();
  // While its list is open no row moves (kit/overlays/Menu.still.ts): a late option joins at the end, one that has gone stays, off.
  const [listOpen, setListOpen] = useState(false);
  const drawn = useRef<readonly DrawnOption[] | undefined>(undefined);
  const options = stillList<DrawnOption>(listOpen ? drawn.current : undefined, f.options.map((o) => ({ ...o, id: o.value })), (o) => ({ ...o, gone: true }));
  useLayoutEffect(() => { drawn.current = listOpen ? options : undefined; });
  // The x removes itself with the value it clears: focus goes to this chip's own button, not to the page.
  const wrap = useRef<HTMLSpanElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current || text) return;
    refocus.current = false;
    wrap.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
  }, [text]);
  const button = (
    <AriaButton className={s.chip}>{({ isHovered, isPressed }) => <>
      <OnPlate plate={wrap} hovered={isHovered} pressed={isPressed} />
      <span className={s.chipName}>{f.label}</span>
      {text ? (
        <span className={cx(s.chipValue, mark && s.chipValueMarked)}>
          {mark}
          <span className={s.chipValueText}>{text}</span>
          {/* One that always has a value has no "x" behind it: the arrow says that it opens a list. */}
          {f.required && <Icon name="chevron-down" size="sm" />}
        </span>
      ) : (
        <Icon name="chevron-down" size="sm" />
      )}
    </>}</AriaButton>
  );
  let body;
  if (kind === 'range') {
    body = (
      <DialogTrigger isOpen={rangeOpen} onOpenChange={setRangeOpen}>
        {button}
        <Popover className={cx(menuPopoverClass, s.popover)} placement="bottom start" {...frameEdge()}><MenuFrame>
          <Dialog className={s.filtersDialog} aria-label={f.label}>
            <RangePanel f={f} close={() => setRangeOpen(false)} />
          </Dialog>
</MenuFrame></Popover>
      </DialogTrigger>
    );
  } else if (kind === 'multi') {
    const selected = v?.kind === 'multi' ? v.values : [];
    body = (
      <MenuTrigger isOpen={listOpen} onOpenChange={setListOpen}>
        {button}
        <Popover className={cx(menuPopoverClass, s.popover)} placement="bottom start" {...frameEdge()}><MenuFrame>
          <Menu
            className={s.menu}
            aria-label={f.label}
            selectionMode="multiple"
            selectedKeys={new Set(selected)}
            onSelectionChange={(keys) => {
              const values = keys === 'all' ? f.options.map((o) => o.value) : f.options.map((o) => o.value).filter((x) => keys.has(x));
              f.onChange(formatFilter({ kind: 'multi', values }));
            }}
          >
            {options.map((o, i) => {
              const ids = optionIds(idBase, i);
              return (
                <MenuItem key={o.value} id={o.value} isDisabled={o.gone === true} className={s.menuItem} textValue={o.label} aria-describedby={describedBy(ids, o)}>
                  {({ isSelected }) => <OptionRow o={o} kind={f.id} isSelected={isSelected} ids={ids} />}
                </MenuItem>
              );
            })}
          </Menu>
</MenuFrame></Popover>
      </MenuTrigger>
    );
  } else {
    const any: FilterOption = { value: '__any', label: f.anyLabel ?? kt('table.filterAny'), description: f.anyDescription };
    const anyIds = optionIds(idBase, -1);
    body = (
      <MenuTrigger isOpen={listOpen} onOpenChange={setListOpen}>
        {button}
        <Popover className={cx(menuPopoverClass, s.popover)} placement="bottom start" {...frameEdge()}><MenuFrame>
          <Menu
            className={s.menu}
            aria-label={f.label}
            selectionMode="single"
            selectedKeys={new Set([v?.kind === 'single' ? v.value : '__any'])}
            onAction={(key) => f.onChange(key === '__any' ? undefined : String(key))}
          >
            {!f.required && (
              <MenuItem id="__any" className={s.menuItem} textValue={any.label} aria-describedby={describedBy(anyIds, any)}>
                {({ isSelected }) => <OptionRow o={any} kind={f.id} isSelected={isSelected} ids={anyIds} />}
              </MenuItem>
            )}
            {options.map((o, i) => {
              const ids = optionIds(idBase, i);
              return (
                <MenuItem key={o.value} id={o.value} isDisabled={o.gone === true} className={s.menuItem} textValue={o.label} aria-describedby={describedBy(ids, o)}>
                  {({ isSelected }) => <OptionRow o={o} kind={f.id} isSelected={isSelected} ids={ids} />}
                </MenuItem>
              );
            })}
          </Menu>
</MenuFrame></Popover>
      </MenuTrigger>
    );
  }
  return (
    <span ref={wrap} className={cx(s.chipWrap, text && s.chipOn)} data-chip={f.id}>
      {body}
      {text && !f.required && (
        <AriaButton className={s.chipX} aria-label={kt('table.clearFilter', { name: f.label })} onPress={() => { refocus.current = true; f.onChange(undefined); }}>{({ isHovered, isPressed }) => <>
          <OnPlate plate={wrap} hovered={isHovered} pressed={isPressed} />
          <Icon name="x" size="sm" />
        </>}</AriaButton>
      )}
    </span>
  );
}

function SegmentedFilter({ f }: { f: FilterChip }) {
  const kt = useStrings(kitStrings);
  const v = parsed(f);
  return (
    <SegmentedControl
      variant="folder"
      label={f.label}
      value={v?.kind === 'single' ? v.value : '__any'}
      onChange={(id) => f.onChange(id === '__any' ? undefined : id)}
      items={filterSegments(f, kt('table.filterAny'))}
    />
  );
}

/** Wide toolbars: one chip (or segmented control) per filter, then "Clear all" once two are set. `bar` draws the chips
 *  as one flush bar that fills its width (a table's second filter tier) and leaves Clear all to the row above it;
 *  `clearOf` names the filters Clear all counts and clears when they are not all drawn here (that row). `focusAfterClear`
 *  finds where focus goes when Clear all leaves a group with no filter of its own (the chips live in the other tier). */
export function FilterChips({ filters, onClearAll, bar, clearOf, focusAfterClear }: { filters: readonly FilterChip[]; onClearAll?: () => void; bar?: boolean; clearOf?: readonly FilterChip[]; focusAfterClear?: () => HTMLElement | null | undefined }) {
  const kt = useStrings(kitStrings);
  const t = useStrings(chipStrings);
  const scope = clearOf ?? filters;
  const active = bar ? 0 : activeCount(scope);
  // Clear all leaves with the filters it clears: focus goes to the first chip.
  const group = useRef<HTMLDivElement>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current || active >= 2) return;
    refocus.current = false;
    const own = group.current?.querySelector<HTMLElement>('[data-chip] button, [role="radio"]');
    (own ?? focusAfterClear?.())?.focus({ preventScroll: true });
  }, [active, focusAfterClear]);
  if (filters.length === 0 && active < 2) return null;
  return (
    <div ref={group} className={s.chips} role="group" aria-label={kt('table.filters')} data-chip-bar={bar ? '' : undefined}>
      {filters.map((f) => (isSegmentedFilter(f) ? <SegmentedFilter key={f.id} f={f} /> : <Chip key={f.id} f={f} />))}
      {active >= 2 && (
        <Button variant="ghost" size="toolbar" className={s.tbWords} onPress={() => { refocus.current = true; (onClearAll ?? (() => scope.forEach((f) => !f.required && f.onChange(undefined))))(); }}>
          {t('clearAll')}
        </Button>
      )}
    </div>
  );
}

/** Narrow toolbars: every filter behind one button. `iconOnly` (the tightest toolbars) draws the icon alone, marked
 *  while filters are on; the words, with the number on, are its name and tooltip. It opens the filter window
 *  (FilterWindow.tsx), a sheet on a phone. What is chosen can stand beside it, a removable chip each: FilterPicks.tsx.
 *  `framed`: the icon alone has the frame of the controls beside it.
 *  `shown` of `total` rows are left; `unit` names what the numbers beside the choices count ("Computers"). */
export function FiltersButton({ filters, onClearAll, iconOnly, framed, shown, total, unit }: {
  filters: readonly FilterChip[]; onClearAll?: () => void; iconOnly?: boolean; framed?: boolean; shown?: number; total?: number; unit?: string;
}) {
  const kt = useStrings(kitStrings);
  const ct = useStrings(chipStrings);
  const active = activeCount(filters);
  // A required filter is not counted: the button names what it is set to ("Filters · Inbox"), so a folded toolbar
  // still shows the chosen value.
  const kept = requiredValues(filters, ct).join(', ');
  const keptText = kept ? ` · ${kept}` : '';
  const words = (active ? kt('table.filtersButtonCount', { count: active }) : kt('table.filtersButton')) + keptText;
  const clear = onClearAll ?? (() => filters.forEach((f) => !f.required && f.onChange(undefined)));
  // The window's code starts on its way as the pointer or the focus reaches the button. A failed try is told by the window itself.
  const soon = () => void loadWindow().catch(() => undefined);
  const trigger = (
    <span className={s.filtersTrigger} onPointerEnter={soon} onFocus={soon}>
      {iconOnly ? (
        // The field look draws set and unset alike, so a set button shows its number in a small badge
        // inside its box. Hidden from the name, which already says "Filters (2)"; the number is the cue, not colour.
        <span className={s.filtersIcon} data-count={active > 0 ? '' : undefined}>
          <IconButton size="toolbar" variant={framed ? 'secondary' : 'ghost'} icon="filter" label={words} data-filters-trigger="" />
          {active > 0 && (
            <span className={s.filtersCount} aria-hidden="true" data-filters-count="">
              {active}
            </span>
          )}
        </span>
      ) : (
        <Button size="toolbar" variant="ghost" icon="filter" literal={kept !== ''} data-filters-trigger="">
          <span className={s.filtersWords}>{active ? kt('table.filtersButtonCount', { count: active }) : kt('table.filtersButton')}</span>
          {keptText && <span className={s.filtersKept}>{keptText}</span>}
        </Button>
      )}
    </span>
  );
  return (
    <KitPopover trigger={trigger} label={kt('table.filters')} phone="sheet" flush className={s.filtersPanel}>
      {(close) => <FilterWindow filters={filters} onClearAll={clear} close={close} shown={shown} total={total} unit={unit} />}
    </KitPopover>
  );
}

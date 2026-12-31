// Filter chips in the terminal: one chip per filter ("State: Running ×" or "State ▾"); Enter, Space or a click opens
// its options under it (Up/Down move, Enter or Space picks, Esc closes); "Clear all" once two are set. A multi filter's
// options toggle; a range filter takes From / To and Apply. FiltersButton folds every chip into one "Filters (n)" panel.
import { useContext, useEffect, useMemo, useRef, useState, type ReactElement } from 'react';
import type * as Web from './FilterChips';
import { Box, Text, useBoxSize, useFocusable, useFocusControl, type Focusable, type Key } from '../../term/prim';
import { focusMark } from '../../term/prim/FocusInk';
import { gutterText, PickerFace } from '@term/kit';
import { cellWidth } from '../../term/prim/TableCells';
import { TableMark } from '../../term/prim/TableMark';
import { Layer, useAnchor } from '../../term/prim/Overlay';
import { mergeRefs, useSem, type Sem } from '../../term/prim/semantics';
import type { BoxRenderable } from '../../term/prim/otui';
import { SegmentedControl } from '../controls/SegmentedControl';
import { rowNeed } from '../controls/termSegmented';
import { NumberField } from '../forms/more';
import { numberFits } from '../forms/numberWords';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import chipStrings from './FilterChips.strings.en.json';
import { formatFilter } from './DataTableViewLogic';
import { FilterRefocusCtx } from './filterRefocus';
import { activeCount, chipValueText, filterSegments, isSegmentedFilter, parsed, rangeEnd, type FilterChip } from './FilterChips.pure';

export type { FilterOption, FilterChip } from './FilterChips.pure';
export { chipValueText, activeCount, isSegmentedFilter, FILTER_CONTROL } from './FilterChips.pure';

const isPress = (k: Key) => k.name === 'return' || k.name === 'linefeed' || k.name === 'space';

/** The focus handle's ref plus what the node is for the semantics tree (role, name, states): as the web's ARIA. */
function useNamed(f: Focusable, sem: Sem): (node: unknown) => void {
  const semRef = useSem(sem, { role: sem.role, focus: f });
  return useMemo(() => mergeRefs<unknown>(f.ref, semRef), [f.ref, semRef]);
}

/** A focusable line of the chip panel; `first` takes the focus when the panel opens. `at` is its place in the panel's
 *  `list`: a focus move re-renders only the lines it changes, so a line writes its own place, never appends. `under` is a
 *  sentence about the choice: on its own line under the label (as on the web), so it never takes the label's cells. `off`: it
 *  waits (drawn faint, said as disabled) and keeps its place for the keys. */
function Opt({ label, on, off, mark, first, onPick, onClose, list, at, hint, under, role = 'button' }: { label: string; on?: boolean; off?: boolean; mark?: string; first?: boolean; onPick: () => void; onClose: () => void; list: Focusable[]; at: number; hint?: string; under?: string; role?: 'button' | 'menuitemradio' | 'menuitemcheckbox' }) {
  const f = useFocusable({
    onKey: (k) => {
      if (isPress(k)) { onPick(); return true; }
      if (k.name === 'escape') { onClose(); return true; }
      if (k.name === 'down' || k.name === 'up') {
        list[(at + (k.name === 'down' ? 1 : -1) + list.length) % list.length]?.focus();
        return true;
      }
      return false;
    },
  });
  list[at] = f;
  const ref = useNamed(f, role === 'button' ? { role, name: label, disabled: off } : { role, name: label, checked: on === true });
  useEffect(() => { if (first) f.focus(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const name = <Text colour={off ? 'faint' : f.focused ? 'ink' : 'muted'} bold={on}>{label}</Text>;
  return (
    <Box dir="row" boxRef={ref} onPress={() => { f.focus(); onPick(); }} bg={f.focused ? 'selected' : undefined} gap={1}>
      <TableMark colour="focus" width={2}>{gutterText(f.focused ? 'cursor' : 'none')}</TableMark>
      {mark !== undefined && <TableMark colour="ok" width={3}>{mark}</TableMark>}
      {under ? <Box dir="column" shrink={1} raw={{ minWidth: 0 }}>{name}<Text colour="faint">{under}</Text></Box> : name}
      {hint && <Text colour="faint">{hint}</Text>}
    </Box>
  );
}

function Panel({ f, onClose }: { f: FilterChip; onClose: () => void }) {
  const kt = useStrings(kitStrings);
  const t = useStrings(chipStrings);
  const kind = f.kind ?? 'single';
  const v = parsed(f);
  const list: Focusable[] = [];
  if (kind === 'range') return <RangePanel f={f} onClose={onClose} />;
  const selected = v?.kind === 'multi' ? v.values : v?.kind === 'single' ? [v.value] : [];
  const pick = (value: string | undefined) => {
    if (kind === 'multi' && value !== undefined) {
      const values = selected.includes(value) ? selected.filter((x) => x !== value) : [...selected, value];
      f.onChange(formatFilter({ kind: 'multi', values: f.options.map((o) => o.value).filter((x) => values.includes(x)) }));
      return;
    }
    f.onChange(value);
    onClose();
  };
  const mark = (on: boolean) => (kind === 'multi' ? (on ? '[x]' : '[ ]') : on ? '(•)' : '( )');
  const role = kind === 'multi' ? 'menuitemcheckbox' as const : 'menuitemradio' as const;
  const any = kind === 'single' && !f.required;
  const base = any ? 1 : 0;
  return (
    <Box dir="column" sem={{ role: 'menu', name: f.label }}>
      <Text colour="faint">{f.label}</Text>
      {any && <Opt list={list} at={0} role={role} first label={f.anyLabel ?? kt('table.filterAny')} on={selected.length === 0} mark={mark(selected.length === 0)} under={f.anyDescription} onPick={() => pick(undefined)} onClose={onClose} />}
      {f.options.map((o, i) => (
        <Opt key={o.value} role={role} list={list} at={base + i} first={i === 0 && (kind !== 'single' || f.required === true)} label={o.label} on={selected.includes(o.value)} mark={mark(selected.includes(o.value))}
          hint={[o.count === undefined ? '' : String(o.count), o.description ?? ''].filter(Boolean).join('  ')} onPick={() => pick(o.value)} onClose={onClose} />
      ))}
      {kind === 'multi' && <Opt list={list} at={base + f.options.length} label={t('range.apply')} onPick={onClose} onClose={onClose} />}
    </Box>
  );
}

/** A range may be of prices or sizes: decimals go in also where it names no step (FilterRange.tsx). */
const DECIMALS: Intl.NumberFormatOptions = { maximumFractionDigits: 3 };

function RangePanel({ f, onClose }: { f: FilterChip; onClose: () => void }) {
  const t = useStrings(chipStrings);
  const v = parsed(f);
  const [min, setMin] = useState(v?.kind === 'range' ? v.min : undefined);
  const [max, setMax] = useState(v?.kind === 'range' ? v.max : undefined);
  const list: Focusable[] = [];
  // As on the web (FilterRange.tsx): a number outside the bounds stays as typed and says so, and the filter waits for one
  // inside; an empty end stays open.
  const inside = (n: number | undefined) => numberFits(n ?? Number.NaN, f.range?.min, f.range?.max);
  const fits = inside(min) && inside(max);
  // Both ends as typed last, ahead of the render: keys of both fields and Enter can come in one read.
  const now = useRef({ min, max });
  const apply = () => {
    const at = now.current;
    if (!inside(at.min) || !inside(at.max)) return;
    f.onChange(formatFilter({ kind: 'range', min: rangeEnd(at.min, f.range), max: rangeEnd(at.max, f.range) }));
    onClose();
  };
  const end = (which: 'min' | 'max', value: number | undefined, set: (n: number | undefined) => void) => {
    const take = (n: number) => { now.current[which] = Number.isFinite(n) ? n : undefined; set(now.current[which]); };
    // Each key is taken as it is typed (onTyped): a press on Apply moves the focus and applies in one go, before a render.
    return (
      <Box grow={1} minWidth={23} raw={{ flexBasis: 0 }}>
        <NumberField label={t(`range.${which}`)} value={value ?? Number.NaN} onChange={take} onTyped={take} onEnter={apply} formatOptions={DECIMALS} minValue={f.range?.min} maxValue={f.range?.max} step={f.range?.step} />
      </Box>
    );
  };
  return (
    <Box dir="column" border borderColour="line" bg="card" padX={1}>
      <Text colour="faint">{f.label}</Text>
      {/* Side by side: one above the other they push Apply off an 80x24 screen in the folded Filters panel. */}
      <Box dir="row" gap={1} wrap>
        {end('min', min, setMin)}
        {end('max', max, setMax)}
      </Box>
      <Box dir="row" gap={2}>
        <Opt list={list} at={0} label={t('range.any')} onPick={() => { f.onChange(undefined); onClose(); }} onClose={onClose} />
        <Opt list={list} at={1} label={t('range.apply')} off={!fits} onPick={apply} onClose={onClose} />
      </Box>
    </Box>
  );
}

/** One chip: its name and value, a × that clears it, its options under it while open. */
/** The options panel's width: its longest option (with its mark and count) or the line under Any, and frame, 24 to 52 cells.
 *  A range's two number fields stand side by side in 56: each number between its − and +. */
function panelWidth(f: FilterChip): number {
  if (f.kind === 'range') return 56;
  const words = f.options.map((o) => cellWidth(o.label) + (o.count !== undefined ? String(o.count).length + 1 : 0));
  // ▸ and the radio mark (6), a space before the count, the layer frame and padding (6).
  return Math.max(24, Math.min(52, Math.max(cellWidth(f.label), cellWidth(f.anyDescription ?? ''), ...words) + 14));
}

/** After mount, while the bar was refolded and nothing has the focus, focus `f` (a control registers after its commit,
 *  so it asks again for a few ticks). The first control to ask wins; later ones find the focus taken. */
/** `open`: this control's popover is open (the focus is in it, still the bar's). */
function useTakeLostFocus(f: Focusable, on: boolean, open: boolean): void {
  const held = useContext(FilterRefocusCtx);
  const fc = useFocusControl();
  // The bar holds the focus while this control (or its popover) has it; it gives it up when the focus goes elsewhere.
  // A control that just went (a form change) changes nothing here, so the bar still holds it for the new form.
  useEffect(() => {
    if (!held || !on) return;
    if (f.focused || open) held.current = true;
    else if (fc.current() !== null) held.current = false;
  });
  useEffect(() => {
    if (!held?.current || !on) return;
    let n = 0, timer: ReturnType<typeof setTimeout> | null = null;
    const tick = () => { timer = null; if (fc.current() !== null) return; f.focus(); if (fc.current() === null && ++n < 5) timer = setTimeout(tick, 0); };
    timer = setTimeout(tick, 0);
    return () => { if (timer) clearTimeout(timer); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

function TermChip({ f, inline }: { f: FilterChip; inline?: boolean }): ReactElement {
  const t = useStrings(chipStrings);
  const text = chipValueText(f, t);
  const [open, setOpen] = useState(false);
  const chip = useFocusable({ onKey: (k) => {
    // Enter or Space toggles (as a press does); ↓ opens. An inline chip (inside Filters) folds on Esc before the popover around it does.
    if (isPress(k)) { setOpen((o) => !o); return true; }
    if (k.name === 'down') { setOpen(true); return true; }
    if (k.name === 'escape' && inline && open) { setOpen(false); return true; }
    if ((k.name === 'backspace' || k.name === 'delete') && text && !f.required) { f.onChange(undefined); return true; }
    return false;
  } });
  useTakeLostFocus(chip, !inline, open);
  const back = useRef(false);
  const close = () => { setOpen(false); back.current = true; };
  useEffect(() => { if (!open && back.current) { back.current = false; chip.focus(); } });
  const x = useFocusable({ disabled: !text || f.required === true, onKey: (k) => { if (isPress(k)) { f.onChange(undefined); chip.focus(); return true; } return false; } });
  const kt = useStrings(kitStrings);
  const chipRef = useNamed(chip, { role: 'button', name: text ? `${f.label} ${text}` : f.label, expanded: open });
  const xRef = useNamed(x, { role: 'button', name: kt('table.clearFilter', { name: f.label }) });
  const anchor = useAnchor();
  return (
    // A chip wider than its toolbar line (a long value) cuts its value at the end with one "…": never past its box.
    <Box dir="column" shrink={1} raw={{ minWidth: 0 }}>
      <Box dir="row" boxRef={anchor.ref} shrink={1} raw={{ minWidth: 0 }}>
        <Box dir="row" boxRef={chipRef} shrink={1} raw={{ minWidth: 0 }} onPress={() => { chip.focus(); setOpen((o) => !o); }} bg={chip.focused ? 'selected' : undefined}>
          <Text colour={chip.focused ? 'ink' : 'muted'} underline={chip.focused} shrink={0}>{f.label}</Text>
          {text ? <Text colour="ink" bold truncate>{`: ${text}`}</Text> : <TableMark colour="faint">{' ▾'}</TableMark>}
        </Box>
        {text && !f.required && (
          <Box dir="row" boxRef={xRef} onPress={() => { f.onChange(undefined); chip.focus(); }}>
            {/* focusMark: with colour off the ink and the plate are gone, so the focused × is bold and underlined. */}
            <TableMark colour={x.focused ? 'ink' : 'faint'} bg={x.focused ? 'selected' : undefined} {...focusMark(x.focused)}>{' ×'}</TableMark>
          </Box>
        )}
      </Box>
      {open && inline ? <Panel f={f} onClose={close} /> : null}
      {/* On a toolbar the options float under the chip on the overlay layer (never inside the toolbar's own box,
          which clips what it holds): a press outside or Esc closes it and gives the chip the keys back. */}
      {!inline && (
        <Layer open={open} kind="popover" place={{ at: 'anchor', anchor: anchor.rect, side: 'bottom', align: 'start', width: panelWidth(f) }} initialFocus="none" padX={1} onEscape={close} onOutside={close}>
          <Panel f={f} onClose={close} />
        </Layer>
      )}
    </Box>
  );
}

/** A single filter shown as a segmented control on a wide toolbar (the web's display: 'segmented'). */
function SegmentedFilter({ f }: { f: FilterChip }) {
  const kt = useStrings(kitStrings);
  const v = parsed(f);
  return (
    <SegmentedControl
      label={f.label}
      value={v?.kind === 'single' ? v.value : '__any'}
      onChange={(id) => f.onChange(id === '__any' ? undefined : id)}
      items={filterSegments(f, kt('table.filterAny'))}
    />
  );
}

const clearAllOf = (filters: readonly FilterChip[], onClearAll?: () => void) => onClearAll ?? (() => filters.forEach((f) => !f.required && f.onChange(undefined)));

function ClearAll({ label, onPress }: { label: string; onPress: () => void }) {
  const f = useFocusable({ onKey: (k) => { if (isPress(k)) { onPress(); return true; } return false; } });
  const ref = useNamed(f, { role: 'button', name: label });
  return (
    <Box dir="row" boxRef={ref} onPress={onPress} shrink={0}>
      {/* Always underlined (it is a link-like action); with colour off the focused one is bold too (focusMark). */}
      <Text colour={f.focused ? 'ink' : 'muted'} underline {...focusMark(f.focused)}>{label}</Text>
    </Box>
  );
}

/** Terminal FilterChips — show the active filters and let each be cleared. */
export const FilterChips: typeof Web.FilterChips = ({ filters, onClearAll, bar, clearOf, focusAfterClear }) => {
  const t = useStrings(chipStrings);
  const kt = useStrings(kitStrings);
  // As the web: Clear all counts and clears `clearOf` (the whole bar's filters) when given; a `bar` part never shows it.
  const scope = clearOf ?? filters;
  const active = bar ? 0 : activeCount(scope);
  const [size, onSize] = useBoxSize();
  // Clear all leaves with the filters it clears: once it is gone and nothing took the focus, the first chip takes it,
  // else what the page names (`focusAfterClear`). Asked after this tick: the focus scope hears of the removal first.
  const fc = useFocusControl();
  const row = useRef<BoxRenderable | null>(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!refocus.current || active >= 2) return;
    refocus.current = false;
    setTimeout(() => {
      if (fc.current() !== null) return;
      if (row.current && fc.focusFirst(row.current, 'asked')) return;
      focusAfterClear?.()?.focus();
    }, 0);
  }, [active, focusAfterClear, fc]);
  // A segmented filter shows only where every option fits whole beside the other chips; else it is a chip with a menu,
  // as on a narrow web toolbar (never a segmented row cut mid-word).
  // The measured box is never sized by what it shows: the segmented row is narrower than its chip, so a box sized by its
  // content flipped segmented ↔ chip on every frame and the page never settled (Notifications: 43 cells as a row, 49 as
  // chips, need 45). Its width is what the filters need drawn with their segmented rows (fixed by the filters alone),
  // shrunk to the room it is given: the rows show exactly when that width is all there, else the chips, which wrap inside
  // it. The same answer every frame.
  const chipT = useStrings(chipStrings);
  const need = useMemo(() => {
    const asChip = (f: FilterChip) => { const v = chipValueText(f, chipT); return cellWidth(f.label) + (v ? 2 + cellWidth(v) + (f.required ? 0 : 2) : 2); };
    const parts = filters.reduce((n, f) => n + (isSegmentedFilter(f) ? rowNeed(filterSegments(f, kt('table.filterAny'))) : asChip(f)), 0);
    const clear = active >= 2 ? 2 + cellWidth(t('clearAll')) : 0;
    return parts + 2 * Math.max(0, filters.length - 1) + clear;
  }, [filters, active, chipT, kt, t]);
  const segmentedFits = size !== null && size.width >= need;
  return (
    <Box dir="row" gap={2} gapY={0} wrap shrink={1} width={need} maxWidth="100%" raw={{ minWidth: 0 }} onSize={onSize} boxRef={row}>
      {filters.map((f) => (isSegmentedFilter(f) && segmentedFits ? <SegmentedFilter key={f.id} f={f} /> : <TermChip key={f.id} f={f} />))}
      {active >= 2 && <ClearAll label={t('clearAll')} onPress={() => { refocus.current = true; clearAllOf(scope, onClearAll)(); }} />}
    </Box>
  );
};

/** Terminal FiltersButton — open filter controls and indicate the current filter state. */
export const FiltersButton: typeof Web.FiltersButton = ({ filters, onClearAll, iconOnly }) => {
  const kt = useStrings(kitStrings);
  const active = activeCount(filters);
  const words = active ? kt('table.filtersButtonCount', { count: active }) : kt('table.filtersButton');
  const anchor = useAnchor();
  const [open, setOpen] = useState(false);
  const f = useFocusable({ onKey: (k) => {
    if (isPress(k)) { setOpen((o) => !o); return true; }
    if (k.name === 'escape' && open) { setOpen(false); return true; }
    return false;
  } });
  const ref = useNamed(f, { role: 'button', name: iconOnly && active ? `${kt('table.filters')} ${active}` : words, expanded: open });
  useTakeLostFocus(f, true, open);
  return (
    <Box dir="column" shrink={0}>
      <Box dir="row" boxRef={anchor.ref}>
        {/* A trigger that opens a list: "Filters ▾" (prim PickerFace), bold while a filter is set. */}
        <Box dir="row" boxRef={ref} onPress={() => { f.focus(); setOpen((o) => !o); }}>
          <PickerFace label={<Text colour={f.focused ? undefined : active ? 'ink' : 'muted'} bold={active > 0}>{iconOnly && active ? String(active) : words}</Text>} focused={f.focused} />
        </Box>
      </Box>
      <Layer open={open} kind="popover" place={{ at: 'anchor', anchor: anchor.rect, side: 'bottom', align: 'start', width: Math.max(28, ...filters.map(panelWidth)) }} initialFocus="none" padX={1} onEscape={() => { setOpen(false); f.focus(); }} onOutside={() => setOpen(false)}>
        <Box dir="column">
          {filters.map((c) => <TermChip key={c.id} f={c} inline />)}
          {active > 0 && <ClearAll label={kt('table.clearFilters')} onPress={() => { clearAllOf(filters, onClearAll)(); setOpen(false); }} />}
        </Box>
      </Layer>
    </Box>
  );
};

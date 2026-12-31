// More form controls in the terminal: NumberField, Select, Combobox, EntityPicker, RadioGroup, TimeField, Form and
// FormFooter. The rules (what a list shows for a query, time parsing, the unknown-outcome lock, the footer's states) are the web's:
// more.pure.ts, lock.tsx, Outcome.pure.ts. Lists open in an anchored popover layer (prim/Overlay): keys stay in it,
// Esc clears the search first and closes next, the focus comes back to the trigger.
import { gutterText, rowGround } from '@term/kit';
import { Item } from 'react-stately/Item';
import { useRadioGroupState } from 'react-stately/useRadioGroupState';
import { useSelectState } from 'react-stately/useSelectState';
import { useComboBoxState } from 'react-stately/useComboBoxState';
import { useNumberFieldState } from 'react-stately/useNumberFieldState';
import { useCallback, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type JSX, type ReactNode, type Ref } from 'react';
// Prop types only: each component's own web file has a terminal sibling that re-exports from here, so a
// `typeof` of the web component would describe this file by itself.
import type { NumberFieldProps, SelectProps, ComboboxProps, EntityPickerProps, RadioGroupProps, FormProps, FormFooterProps, TimeFieldProps } from './more';
import { Box, Text, useBoxSize, useFocusable, isPressKey, type Key } from '../../term/prim';
import { focusInk, heldFocusMark, heldWords } from '../../term/prim/FocusInk';
import type { Focusable, FocusRect } from '../../term/prim/focus';
import type { BoxRenderable } from '../../term/prim/otui';
import { FieldInput, type FieldHandle } from '../../term/prim/FieldInput';
import { Layer, useAnchor, useLayer } from '../../term/prim/Overlay';
import { cellWidth } from '../../term/prim/Caret';
import { mergeRefs, useSem, type Sem } from '../../term/prim/semantics';
import { Button } from '../controls/Button';
import { Tag } from '../data/Display';
import { TextButton } from '../controls/Link';
import { AddRow } from '../pickers/AddRow';
import { jumpTakes } from '../jumpWait';
import { useDrawer } from '../overlays/Drawer';
import { plainText } from '../overlays/InfoTip';
import { unflagged } from '../format';
import { isUnknown } from '../outcome';
import { ErrorDetails, errorSentence, pendingFacts, useErrorInfo } from '../states/ErrorDetails';
import { Spinner } from '../states/States';
import stateStrings from '../states/strings.en.json';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import { TextField } from './fields';
import strings from './forms.strings.en.json';
import { type FooterLock, FooterLockContext, FormStateProvider, useFieldLock, useFormState, useReportFooterLock } from './lock';
import { Outcome } from './Outcome';
import { useCheck, useDoneFlash, useOutcome, useOutcomeFacts, usePendingToast } from './Outcome.pure';
import { type Option, SELECT_SEARCH_ABOVE, TIME, groupOf, optionSections, normalizeTime, selectSections, stepTime } from './more.pure';
import { ControlRow, FIELD_CELLS, FieldFrame, fieldSem, TermFormContext, useTermForm, useTermFormHost, useValidation } from './termField';
import ts from './term.strings.en.json';
import { isWritten, measureWord, numberFormat, useLimitsError } from './numberWords';

export type { NumberFieldProps, NumberTextFieldProps, SelectProps, ComboboxProps, EntityPickerProps, RadioGroupProps, FormProps, FormFooterProps, TimeFieldProps } from './more';
export { NumberTextField } from './NumberTextField';
export type { Option } from './more.pure';
export type { SecretFieldProps, SecretInputProps, SecretConfirm, CopyAttempt } from './Secret';
export { SELECT_SEARCH_ABOVE, SELECT_MAX_ROWS, selectSections, normalizeTime, stepClock } from './more.pure';
export { SecretField, SecretInput, copyWhenRead, useRevealGuard } from './Secret';

/** A focusable handle as the element-shaped ref web callers hold (focus() works; `value` where the field gives its text). */
function refLike<T>(focus: () => void, value?: () => string): T {
  const part = { focus, blur: () => {}, select: focus };
  return (value ? { ...part, get value() { return value(); } } : part) as unknown as T; // contract-any: an element-shaped handle; a terminal has no DOM element, only focus and the text
}

// ── NumberField ─────────────────────────────────────────────────────────────────────

export const NumberField: (props: NumberFieldProps) => JSX.Element = ({ label, description, errorMessage: pageError, unit: fixedUnit, measure, placeholder, width, inputRef, onTyped, onEnter, action, reserveError, ...rest }) => {
  const isDisabled = useFieldLock(rest.isDisabled);
  const { minValue: min, maxValue: max, step } = rest;
  const formatOptions = numberFormat(rest.formatOptions, step);
  // The number handed over last, for a field that keeps its own.
  const [own, setOwn] = useState(rest.defaultValue ?? Number.NaN);
  // React Stately's number field state (the web's), in the kit's locale: parsing (grouping, units, percent), what typing
  // may enter (validate), formatting, the steppers (they stop at the limits), and onChange only for a different number.
  // A typed number is handed over as it is, never brought inside the limits or to a step.
  const handed = rest.value ?? own;
  const [typing, setTyping] = useState(false);
  // As on the web: a typed text that is not how its number is written ("1.0" on its way to 1.07) is not written anew,
  // unless the page has another number from elsewhere.
  const [text, setText] = useState('');
  const told = useRef(Number.NaN);
  const kept = useRef(handed);
  if (!typing || isWritten(text, handed) || !Object.is(handed, told.current)) kept.current = handed;
  const state = useNumberFieldState({
    locale: 'en', value: onTyped && rest.value !== undefined ? kept.current : rest.value, defaultValue: rest.defaultValue, onChange: (n) => { setTyping(false); setOwn(n); rest.onChange?.(n); },
    minValue: min, maxValue: max, step, formatOptions, commitBehavior: 'validate', isDisabled, isReadOnly: rest.isReadOnly,
  });
  const value = state.numberValue;
  const outside = useLimitsError({ value: handed, min, max, formatOptions, typing });
  const errorMessage = pageError || outside;
  const unit = measure ? measureWord(measure, handed) : fixedUnit;
  // The number as it is typed, told once the field has read it and before the next key (as the web's).
  // While they type also one that an arrow brought back to the number the field was given: no onChange tells of that.
  const typed = useRef(false);
  useLayoutEffect(() => {
    if (!typed.current && (!typing || Object.is(told.current, value))) return;
    typed.current = false;
    told.current = value;
    onTyped?.(value);
  });
  const [focused, setFocused] = useState(false);
  const handle = useRef<FieldHandle | null>(null);
  // The text in the field, as the web's input holds it: also what is typed and not handed over yet.
  const shownText = useRef(state.inputValue);
  shownText.current = state.inputValue;
  useImperativeHandle(inputRef as Ref<HTMLInputElement> | undefined, () => refLike<HTMLInputElement>(() => handle.current?.focus(), () => shownText.current), []);
  const v = useValidation({
    name: rest.name, value, empty: Number.isNaN(value), isRequired: rest.isRequired, validate: rest.validate,
    // The web field spreads pageErrorProps after the caller's props: a page error validates 'aria' whatever was asked.
    isInvalid: rest.isInvalid, errorMessage, validationBehavior: (rest.isInvalid ?? pageError) ? 'aria' : outside ? rest.validationBehavior ?? 'native' : rest.validationBehavior, isDisabled, focus: () => handle.current?.focus(),
  });
  // The number when the focus came, and a leave waiting for the render that holds the committed number.
  const atFocus = useRef(value);
  const leaving = useRef(false);
  const { left } = v;
  useEffect(() => {
    if (!leaving.current || focused) return;
    leaving.current = false;
    left(!Object.is(atFocus.current, value));
  });
  const atMin = !state.canDecrement;
  const atMax = !state.canIncrement;
  const inert = isDisabled || rest.isReadOnly === true;
  const form = useTermForm();
  // Enter commits the typed text (onChange) and then submits. The form's onSubmit is the one of the render that holds
  // the committed number, so the submit runs after that render, as a browser's submit event comes after the keydown's
  // update (a submit in the same handler would send the number from before the typing).
  const formNow = useRef(form);
  formNow.current = form;
  // `onEnter` takes the Enter instead of the form, with the committed number too.
  const enterNow = useRef(onEnter);
  enterNow.current = onEnter;
  const [submits, setSubmits] = useState(0);
  useEffect(() => { if (submits > 0) { if (enterNow.current) enterNow.current(); else formNow.current?.submit(); } }, [submits]);
  // What of a text may be part of a number, each character judged in turn (as React Aria's input refuses the others).
  const keep = (x: string): string => (state.validate(x) ? x : [...x].reduce((acc, ch) => (state.validate(acc + ch) ? acc + ch : acc), ''));
  const control = (
      <ControlRow focused={focused} invalid={v.invalid} disabled={isDisabled}>
        <Box onPress={inert || atMin ? undefined : () => state.decrement()}><Text colour={isDisabled || atMin ? 'faint' : 'muted'}>[−]</Text></Box>
        <FieldInput
          handle={handle}
          value={state.inputValue}
          // As React Aria's input: what cannot become part of a number is refused as it is typed. Each character is
          // judged in turn (keys in one burst reach here as one text, the refused ones included).
          onChange={(x) => { typed.current = true; setText(keep(x)); setTyping(true); state.setInputValue(keep(x)); }}
          placeholder={placeholder}
          disabled={isDisabled}
          readOnly={rest.isReadOnly === true}
          autoFocus={rest.autoFocus}
          sem={fieldSem({ label: label ?? rest['aria-label'], description, error: v.error, invalid: v.invalid, required: rest.isRequired })}
          // Enter commits the text the editor holds (`typed`), not this render's text: keys that arrive in one burst
          // ("42" and Enter in one read, a paste ending in a new line) reach here before any render, so the render's
          // text is still the one from before the typing and a commit of it changes nothing.
          onSubmit={(text) => { setTyping(false); state.commit(keep(text)); if (form || onEnter) setSubmits((n) => n + 1); }}
          onKey={(k) => {
            if (inert) return k.name === 'up' || k.name === 'down' || k.name === 'pageup' || k.name === 'pagedown';
            if (k.name === 'up') { state.increment(); return true; }
            if (k.name === 'down') { state.decrement(); return true; }
            if (k.name === 'pageup' && max !== undefined) { state.incrementToMax(); return true; }
            if (k.name === 'pagedown' && min !== undefined) { state.decrementToMin(); return true; }
            return false;
          }}
          onFocusChange={(f) => {
            setFocused(f);
            rest.onFocusChange?.(f);
            if (f) { atFocus.current = value; return; }
            // The number this commit makes is known only in the next render (`state.numberValue` here is this render's),
            // so the leave is judged there, against the number the field had when the focus came.
            leaving.current = true;
            setTyping(false);
            state.commit();
          }}
        />
        {/* As on the web: beside a placeholder in words ("Never") the unit waits for a number. */}
        {unit && !(state.inputValue === '' && placeholder && /\p{L}/u.test(placeholder)) ? <Text colour="faint">{unit}</Text> : null}
        <Box onPress={inert || atMax ? undefined : () => state.increment()}><Text colour={isDisabled || atMax ? 'faint' : 'muted'}>[+]</Text></Box>
      </ControlRow>
  );
  return (
    <FieldFrame label={label} required={rest.isRequired} disabled={isDisabled} readOnly={rest.isReadOnly} description={description} error={v.error} reserveError={reserveError} width={width}>
      {action ? (
        <Box dir="row" gap={1} wrap>
          <Box grow={1} minWidth={16}>{control}</Box>
          <Button variant="secondary" busy={action.busy} isDisabled={Boolean(action.disabledReason)} disabledReason={action.disabledReason} tone={action.tone} onPress={() => action.onPress()}>
            {action.label}
          </Button>
        </Box>
      ) : control}
    </FieldFrame>
  );
};

// ── Choice lists (Select, Combobox) ─────────────────────────────────────────────────

type Row<V extends string> = { kind: 'head'; title: string } | { kind: 'opt'; o: Option<V> };

function rowsOf<V extends string>(sections: { title: string | null; rows: Option<V>[] }[]): Row<V>[] {
  const out: Row<V>[] = [];
  for (const g of sections) {
    if (g.title !== null) out.push({ kind: 'head', title: g.title });
    for (const o of g.rows) out.push({ kind: 'opt', o });
  }
  return out;
}

/** The next enabled option row from `at` in `dir` (wrapping off), or `at` when there is none. */
function nextEnabled<V extends string>(rows: Row<V>[], at: number, dir: 1 | -1): number {
  for (let i = at + dir; i >= 0 && i < rows.length; i += dir) {
    const r = rows[i]!;
    if (r.kind === 'opt' && !r.o.isDisabled) return i;
  }
  return at;
}

const LIST_ROWS = 10;
/** PageUp / PageDown in an open list: LIST_ROWS enabled options on (or as many as there are) from `at`. */
function pageRows<V extends string>(rows: Row<V>[], at: number, dir: 1 | -1): number {
  let c = at;
  for (let i = 0; i < LIST_ROWS; i++) c = nextEnabled(rows, c, dir);
  return c;
}

/** One option as a line: ✓ marks the picked one, a description dims after it, a disabled one is faint and says so. */
function OptionLine<V extends string>({ o, picked, cursor, focused, slots }: { o: Option<V>; picked: boolean; cursor: boolean; focused: boolean; slots?: boolean }) {
  const off = o.isDisabled === true;
  return (
    // The list cursor (prim Gutter): "▌" in the focus colour, the whole line on the `selected` plate; while the list is
    // not focused there is no cursor at all.
    <Text truncate colour={off ? 'faint' : 'ink'} {...rowGround({ cursor, focused })}>
      <Text colour="focus">{gutterText(cursor && focused ? 'cursor' : 'none')}</Text>{picked ? '✓ ' : '  '}{o.label}
      {o.description ? <Text colour="faint">{slots ? ` · ${o.description}` : ` ${o.description}`}</Text> : null}
    </Text>
  );
}

/** The rows of a list, windowed around the cursor; a press picks. At most LIST_ROWS rows, fewer when the layer has less
 *  room (its lines less `reserve`, the other lines of the panel): the cursor's row is always drawn, so a key never picks
 *  a row that is cut off. */
function ListRows<V extends string>({ rows, cursor, value, focused, onPick, slots, emptyText, onWheel, reserve = 0 }: {
  rows: Row<V>[]; cursor: number; value: V | undefined; focused: boolean; onPick: (o: Option<V>) => void; slots?: boolean; emptyText: string; onWheel?: (dir: 1 | -1) => void; reserve?: number;
}) {
  const room = (useLayer()?.room ?? Infinity) - reserve;
  if (rows.length === 0) return <Text colour="faint">{emptyText}</Text>;
  // All rows when they fit; else a window with its ↑ / ↓ count lines inside the room.
  const most = rows.length <= Math.min(LIST_ROWS, room) ? rows.length : Math.max(1, Math.min(LIST_ROWS, room - 2));
  const start = Math.max(0, Math.min(cursor - Math.floor(most / 2), rows.length - most));
  const shown = rows.slice(start, start + most);
  return (
    <Box dir="column" onWheel={onWheel ? (e: { scroll?: { direction?: string } }) => onWheel(e.scroll?.direction === 'up' ? -1 : 1) : undefined}>
      {start > 0 ? <Text colour="faint">  ↑ {start}</Text> : null}
      {shown.map((r, i) => (r.kind === 'head' ? (
        <Text key={'h' + r.title + i} colour="muted" bold truncate>{r.title}</Text>
      ) : (
        <Box key={r.o.value} onPress={r.o.isDisabled ? undefined : () => onPick(r.o)} sem={optionSem(r.o, r.o.value === value, slots)}>
          <OptionLine o={r.o} picked={r.o.value === value} cursor={start + i === cursor} focused={focused} slots={slots} />
        </Box>
      )))}
      {start + most < rows.length ? <Text colour="faint">  ↓ {rows.length - start - most}</Text> : null}
    </Box>
  );
}

/** An option as React Aria names it: the label, and its description too unless the description is its own slot. */
const optionSem = (o: Option, picked: boolean, slots?: boolean): Sem => ({
  role: 'option', name: o.description && !slots ? `${o.label} ${o.description}` : o.label, ...(slots && o.description ? { description: o.description } : {}),
  selected: picked, disabled: o.isDisabled || undefined,
});

const widestLabel = (options: readonly Option[]): number => options.reduce((w, o) => Math.max(w, cellWidth(o.label) + (o.description ? cellWidth(o.description) + 1 : 0)), 0);

/** The keyboard-owned list inside an open Select: arrows, Home/End, Enter/Space pick; typing goes to the search. */
function SelectList<V extends string>({ rows, value, cursor, setCursor, onPick, onType, slots, emptyText, autoFocus, handle, name, reserve }: {
  name: string; rows: Row<V>[]; value: V | undefined; cursor: number; setCursor: (n: number) => void; onPick: (o: Option<V>) => void; onType: ((ch: string) => void) | null; slots?: boolean; emptyText: string; autoFocus: boolean;
  handle: Ref<FieldHandle>; reserve: number;
}) {
  const f = useFocusable({
    auto: autoFocus ? 'explicit' : undefined,
    onKey: (k) => {
      if (k.name === 'down') { setCursor(nextEnabled(rows, cursor, 1)); return true; }
      if (k.name === 'up') { setCursor(nextEnabled(rows, cursor, -1)); return true; }
      if (k.name === 'home') { setCursor(nextEnabled(rows, -1, 1)); return true; }
      if (k.name === 'end') { setCursor(nextEnabled(rows, rows.length, -1)); return true; }
      if (k.name === 'pagedown') { setCursor(pageRows(rows, cursor, 1)); return true; }
      if (k.name === 'pageup') { setCursor(pageRows(rows, cursor, -1)); return true; }
      if (isPressKey(k)) { const r = rows[cursor]; if (r && r.kind === 'opt' && !r.o.isDisabled) onPick(r.o); return true; }
      if (onType && !k.ctrl && !k.meta && k.sequence && k.sequence.length === 1 && k.sequence > ' ') { onType(k.sequence); return true; }
      return false;
    },
  });
  useImperativeHandle(handle, () => ({ focus: f.focus }), [f.focus]);
  const semRef = useSem({ role: 'listbox', name }, { focus: f });
  const ref = useMemo(() => mergeRefs<BoxRenderable>(f.ref, semRef), [f.ref, semRef]);
  return (
    <Box dir="column" boxRef={ref}>
      <ListRows rows={rows} cursor={cursor} value={value} focused={f.focused} onPick={onPick} slots={slots} emptyText={emptyText} reserve={reserve}
        onWheel={(d) => setCursor(nextEnabled(rows, cursor, d))} />
    </Box>
  );
}

const firstCursor = <V extends string>(rows: Row<V>[], value: V | undefined): number => {
  const at = rows.findIndex((r) => r.kind === 'opt' && r.o.value === value);
  return at >= 0 ? at : nextEnabled(rows, -1, 1);
};

/** A trigger: focusable, Enter/Space/↓/↑ open; a typed letter picks the next option starting with what was typed. */
function useTrigger(o: { disabled: boolean; autoFocus?: boolean; onOpen: () => void; onType?: (ch: string) => void }) {
  return useFocusable({
    disabled: o.disabled,
    auto: o.autoFocus ? 'explicit' : undefined,
    onKey: (k: Key) => {
      if (isPressKey(k) || k.name === 'down' || k.name === 'up') { o.onOpen(); return true; }
      // The letter after a `g` typed on another control is the jump's.
      if (jumpTakes(k.sequence ?? '')) return false;
      if (o.onType && !k.ctrl && !k.meta && k.sequence && k.sequence.length === 1 && k.sequence > ' ') { o.onType(k.sequence); return true; }
      return false;
    },
  });
}

/** Terminal Select — pick one value from the supplied options. */
export function Select<V extends string>({ label, description, errorMessage, options, value, onChange, placeholder, descriptionSlots = false, width, triggerRef, onOpen, maxRows, add, ...rest }: SelectProps<V>) {
  const t = useStrings(kitStrings);
  const tt = useStrings(ts);
  const isDisabled = useFieldLock(rest.isDisabled);
  // React Stately's select state (the web's): open/close and the selected key; onChange only for a different key.
  // Its collection is every option; the terminal's own list (search, sections, cursor) draws from `options`.
  const state = useSelectState<Option<V>>({
    items: options, children: (o: Option<V>) => <Item key={o.value}>{o.label}</Item>,
    selectedKey: value ?? null, onSelectionChange: (k) => { if (k !== null) onChange(String(k) as V); },
    disabledKeys: options.filter((o) => o.isDisabled).map((o) => o.value), isDisabled, allowsEmptyCollection: true,
    onOpenChange: (o) => { if (o) onOpen?.(); },
  });
  const open = state.isOpen;
  const [query, setQuery] = useState('');
  const searchable = options.length > SELECT_SEARCH_ABOVE;
  const view = useMemo(() => selectSections(options, open && searchable ? query : '', value, maxRows), [options, open, searchable, query, value, maxRows]);
  const rows = useMemo(() => rowsOf(view.sections), [view]);
  const [cursor, setCursor] = useState(0);
  useEffect(() => { setCursor(firstCursor(rows, value)); }, [rows, value]);
  const picked = options.find((o) => o.value === value);
  const anchor = useAnchor();
  const v = useValidation({ value, empty: value === undefined, isRequired: rest.isRequired, errorMessage, isDisabled, focus: () => trig.focus() });
  // Typeahead on the closed trigger (React Aria's): letters typed within a second build a prefix.
  const typed = useRef({ text: '', at: 0 });
  const typeahead = (ch: string): void => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 1000 ? typed.current.text : '') + ch.toLowerCase(), at: now };
    const from = options.findIndex((o) => o.value === value);
    const n = options.length;
    for (let i = 1; i <= n; i++) {
      const o = options[(from + i + (typed.current.text.length > 1 ? n - 1 : 0)) % n]!;
      if (!o.isDisabled && o.label.toLowerCase().startsWith(typed.current.text)) { state.setSelectedKey(o.value); return; }
    }
  };
  const close = (): void => { state.close(); setQuery(''); };
  const trig = useTrigger({ disabled: isDisabled, onOpen: () => state.open(), ...(rest.letters === false ? {} : { onType: typeahead }) });
  useImperativeHandle(triggerRef as Ref<HTMLButtonElement> | undefined, () => refLike<HTMLButtonElement>(trig.focus), [trig.focus]);
  const pick = (o: Option<V>): void => {
    close();
    state.setSelectedKey(o.value);
  };
  const cells = width ? FIELD_CELLS[width] : undefined;
  // Wide enough for the widest option and for the key hint line (border 2 + padding 2), up to 64.
  const panelW = Math.min(64, Math.max(cells ?? 0, widestLabel(options) + 6, cellWidth(tt('select.keys')) + 4, 24));
  const search = useRef<FieldHandle | null>(null);
  const list = useRef<FieldHandle | null>(null);
  // React Aria's trigger: a button named by the shown value and the label, that pops up a listbox.
  const name = label ?? rest['aria-label'] ?? '';
  const shownText = picked ? picked.label : (placeholder ?? t('select.placeholder'));
  const trigSem = useSem({ ...fieldSem({ label: `${shownText} ${name}`.trim(), description, error: v.error, invalid: v.invalid, required: rest.isRequired }), role: 'button', expanded: open, popup: 'listbox' },
    { role: 'button', disabled: isDisabled, focus: trig });
  const trigRef = useMemo(() => mergeRefs<BoxRenderable>(trig.ref, trigSem), [trig.ref, trigSem]);
  return (
    <FieldFrame label={label} required={rest.isRequired} disabled={isDisabled} description={description} error={v.error} width={width} fit>
      <Box boxRef={anchor.ref} dir="row">
        <Box boxRef={trigRef} dir="row" grow={cells ? 1 : 0} shrink={1} onPress={isDisabled ? undefined : () => { trig.focus(); state.open(); }}>
          <ControlRow focused={trig.focused} invalid={v.invalid} disabled={isDisabled}>
            {/* Off and keeping the focus: the field's focus gutter (ControlRow) is its focus mark, the words keep the disabled look. */}
            <Text truncate colour={isDisabled ? 'faint' : picked ? 'ink' : 'faint'} {...(isDisabled && trig.focused ? { dim: true, ...heldWords() } : focusInk(trig.focused))}>
              {picked ? picked.label : (placeholder ?? t('select.placeholder'))}
            </Text>
            <Text colour="faint">▾</Text>
          </ControlRow>
        </Box>
      </Box>
      <Layer open={open} kind="popover" place={{ at: 'anchor', anchor: anchor.rect, width: panelW }} onEscape={() => (query !== '' ? setQuery('') : close())} onOutside={close}>
        {searchable && (
          <Box dir="row" gap={1}>
            <Text colour="faint">/</Text>
            <FieldInput handle={search} value={query} onChange={setQuery} placeholder={t('select.search')} autoFocus
              onKey={(k) => {
                if (k.name === 'escape' && query !== '') { setQuery(''); return true; }
                if (k.name === 'down' || k.name === 'return') { list.current?.focus(); return true; }
                return false;
              }} />
          </Box>
        )}
        {/* The search line, the "more" line and the key hint share the panel with the list. */}
        <SelectList name={name} rows={rows} value={value} cursor={cursor} setCursor={setCursor} onPick={pick} slots={descriptionSlots} emptyText={t('combo.empty')} handle={list}
          reserve={(searchable ? 1 : 0) + (view.total > view.shown ? 1 : 0) + (add ? (add.note ? 2 : 1) : 0) + 1}
          autoFocus={!searchable} onType={searchable ? (ch) => { setQuery((q) => q + ch); search.current?.focus(); } : null} />
        {view.total > view.shown ? <Text colour="faint">{t('select.more', { count: view.total - view.shown })}</Text> : null}
        {/* The "New ..." line: Tab reaches it from the list. */}
        {add ? <AddRow add={add} close={close} /> : null}
        <Text colour="faint" truncate>{tt('select.keys')}</Text>
      </Layer>
    </FieldFrame>
  );
}

/** Terminal Combobox — filter suggestions while keeping the typed value editable. */
export function Combobox<V extends string>({ label, description, errorMessage, options, value, onChange, placeholder, emptyText, width, inputRef, onCommitText, onInputText, ...rest }: ComboboxProps<V>) {
  const t = useStrings(kitStrings);
  const isDisabled = useFieldLock(rest.isDisabled);
  const pickedLabel = options.find((o) => o.value === value)?.label ?? '';
  // React Stately's combo box state (the web's): the input text (reset to the pick on leaving and on Escape), open on
  // focus (menuTrigger "focus"), the selected key; onChange only for a different key. The terminal's own list
  // (filter over label, description and group; sections; cursor) draws from `options`.
  const state = useComboBoxState<Option<V>>({
    items: options, children: (o: Option<V>) => <Item key={o.value} textValue={unflagged(o.label)}>{o.label}</Item>,
    selectedKey: value ?? null, onSelectionChange: (k) => { if (k !== null) onChange(String(k) as V); },
    disabledKeys: options.filter((o) => o.isDisabled).map((o) => o.value), isDisabled, allowsEmptyCollection: true,
    onInputChange: (next) => onInputText?.(next),
    // Free entry (the web's): the list opens on typing, the arrows or ▾, not with the focus, so the field can take the
    // focus back after an entry without the list covering what sits under it; leaving keeps typed text, then hands it
    // over (onFocusChange below).
    menuTrigger: onCommitText ? 'input' : 'focus',
    allowsCustomValue: onCommitText ? true : undefined,
  });
  // Free entry: emptying the box after a taken entry is a text change, which the state answers by opening the list
  // again while the field has the focus; that one opening is closed. Any key or press of the person's own ends it.
  const cleared = useRef(false);
  useEffect(() => {
    if (!cleared.current) return;
    if (state.inputValue !== '') { cleared.current = false; return; }
    if (state.isOpen) { cleared.current = false; state.close(); }
  });
  const text = state.inputValue;
  const focused = state.isFocused;
  const open = state.isOpen;
  const query = text === pickedLabel ? '' : text;
  const q = query.toLowerCase();
  const hit = (o: Option<V>): boolean => [o.label, o.description, groupOf(o)].some((x) => !!x && x.toLowerCase().includes(q));
  const shown = useMemo(
    () => (q === '' ? options : options.filter((o) => o.value === value || hit(o))),
    [options, q, value], // eslint-disable-line react-hooks/exhaustive-deps -- `hit` reads only q
  );
  const rows = useMemo(() => rowsOf(optionSections(shown)), [shown]);
  const [cursor, setCursor] = useState(0);
  // The picked option stays in the list while one searches, but the mark goes to the first match: Enter takes what was typed for.
  useEffect(() => {
    const match = q === '' ? -1 : rows.findIndex((r) => r.kind === 'opt' && !r.o.isDisabled && hit(r.o));
    setCursor(match >= 0 ? match : firstCursor(rows, value));
  }, [rows, value]); // eslint-disable-line react-hooks/exhaustive-deps -- the rows change with q
  // Free entry (the web's): an option counts as highlighted only once the arrows moved to it after the last typing;
  // the terminal's list always draws a cursor row, the web's has none until then.
  const [moved, setMoved] = useState(false);
  const handle = useRef<FieldHandle | null>(null);
  useImperativeHandle(inputRef as Ref<HTMLInputElement> | undefined, () => refLike<HTMLInputElement>(() => handle.current?.focus()), []);
  const anchor = useAnchor();
  const v = useValidation({ value, empty: value === undefined, isRequired: rest.isRequired, errorMessage, isDisabled, focus: () => handle.current?.focus() });
  const form = useTermForm();
  // The pick already chosen puts its label back and closes (React Stately's commit of the selected key); another one
  // reports itself and closes (the text follows when the parent stores it, else returns to the parent's on leaving).
  const pick = (o: Option<V>): void => {
    if (o.value === state.selectedKey) { state.revert(); return; }
    state.setSelectedKey(o.value);
    state.close();
  };
  // Enter on the open list picks the highlighted option. The list's own layer takes it first (onKeyFirst), so a dialog
  // holding the field never presses its primary instead (React Aria's listbox consumes the Enter).
  const enter = (k: Key): boolean => {
    if (!(k.name === 'return' || k.name === 'linefeed')) return false;
    if (onCommitText && !(open && moved) && text.trim() !== '' && text !== pickedLabel) {
      if (onCommitText(text)) { state.setInputValue(''); cleared.current = true; }
      state.close();
      return true;
    }
    if (!open) return false;
    const r = rows[cursor];
    if (r && r.kind === 'opt' && !r.o.isDisabled) pick(r.o); else state.close();
    return true;
  };
  const cells = width ? FIELD_CELLS[width] : undefined;
  return (
    <FieldFrame label={label} required={rest.isRequired} disabled={isDisabled} description={description} error={v.error} width={width}>
      <Box boxRef={anchor.ref} dir="row">
        <ControlRow focused={focused} invalid={v.invalid} disabled={isDisabled}>
          <FieldInput
            handle={handle}
            value={text}
            onChange={(n) => { cleared.current = false; state.setInputValue(n); state.open(null, 'input'); setMoved(false); }}
            placeholder={placeholder}
            disabled={isDisabled}
            sem={{ ...fieldSem({ label: label ?? rest['aria-label'], description, error: v.error, invalid: v.invalid, required: rest.isRequired }), role: 'combobox', expanded: open && focused, popup: 'listbox' }}
            onSubmit={() => form?.submit()}
            onKey={(k) => {
              if (k.name !== 'return' && k.name !== 'linefeed') cleared.current = false;
              if (k.name === 'down') { if (!open) state.open('first', 'manual'); else setCursor(nextEnabled(rows, cursor, 1)); setMoved(true); return true; }
              if (k.name === 'up') { if (open) { setCursor(nextEnabled(rows, cursor, -1)); setMoved(true); } return true; }
              // The open list pages, as a Select's: passed on, they scrolled the drawer behind it. Closed, they are the drawer's.
              if (open && (k.name === 'pagedown' || k.name === 'pageup')) { setCursor(pageRows(rows, cursor, k.name === 'pagedown' ? 1 : -1)); setMoved(true); return true; }
              if (enter(k)) return true;
              // Escape (React Aria's): put the picked label back and close.
              if (k.name === 'escape' && (open || text !== pickedLabel)) { state.revert(); return true; }
              return false;
            }}
            // menuTrigger "focus" (without free entry): the list opens with the focus; leaving resets the text to the picked
            // label (the state's).
            onFocusChange={(f) => {
              state.setFocused(f);
              if (f || !onCommitText || (pickedLabel !== '' && text === pickedLabel)) return;
              if (onCommitText(text) && text !== '') state.setInputValue('');
            }}
          />
          <Box onPress={isDisabled ? undefined : () => { cleared.current = false; handle.current?.focus(); state.toggle(null, 'manual'); }}><Text colour="faint">▾</Text></Box>
        </ControlRow>
      </Box>
      <Layer open={open && focused} kind="tip" place={{ at: 'anchor', anchor: anchor.rect, width: Math.min(64, Math.max(cells ?? 0, widestLabel(options) + 6, 24)) }} onEscape={() => state.revert()} onKeyFirst={enter}>
        <Box dir="column" sem={{ role: 'listbox', name: label ?? rest['aria-label'] ?? '' }}>
          <ListRows rows={rows} cursor={cursor} value={value} focused onPick={pick} emptyText={emptyText ?? t('combo.empty')} />
        </Box>
      </Layer>
    </FieldFrame>
  );
}

/** Terminal EntityPicker — choose an entity from searchable rows. */
export function EntityPicker<V extends string>({ options, isLoading, error, onRetry, description, ...rest }: EntityPickerProps<V>) {
  const t = useStrings(kitStrings);
  const tsx = useStrings(stateStrings);
  const info = useErrorInfo(error);
  const pending = pendingFacts(info);
  const status = error ? (
    <Box dir="row" gap={1} wrap>
      <Text colour="warn">! {pending ? t('outcome.pending.title') : t('picker.error')}</Text>
      {info && <Text colour="muted">{errorSentence(info, undefined, tsx)}</Text>}
      {onRetry && <TextButton onPress={onRetry}>{pending ? t('outcome.pending.check') : t('action.retry')}</TextButton>}
      {info && <ErrorDetails error={info} mode="button" />}
    </Box>
  ) : isLoading || !options ? (
    <Box dir="row" gap={1}><Spinner /><Text colour="muted">{t('picker.loading')}</Text></Box>
  ) : null;
  return <Combobox {...rest} options={options ?? []} isDisabled={rest.isDisabled || (!options && !rest.onCommitText)} description={status ?? description} />;
}

// ── RadioGroup ──────────────────────────────────────────────────────────────────────

/** The web's card grid in cells: `minmax(180px, 1fr)` columns, `gap: var(--sp-2)`. */
const CARD_MIN = 23;
const CARD_GAP = 1;

type Placed = { y?: number; height?: number; parent?: unknown; viewport?: { height?: number } };
/** Where the cursor's option stands in a group that is taller than the scroll around it; null for one that fits, which is shown whole. */
function cursorRect(option: unknown, group: unknown): FocusRect | null {
  const o = option as Placed | undefined;
  const g = group as Placed | null;
  if (typeof o?.y !== 'number' || typeof g?.y !== 'number') return null;
  let up = g.parent as Placed | null | undefined;
  while (up && up.viewport === undefined) up = up.parent as Placed | null | undefined;
  const view = up?.viewport?.height;
  return view !== undefined && (g.height ?? 0) > view ? { y: o.y - g.y, height: o.height ?? 1 } : null;
}

/** One radio: its own node in the semantics tree; focusing it puts the group's cursor on it (the group is one Tab stop). */
function Radio<V extends string>({ o, on, here, off, cards, lineBeside = false, width, group, onPick }: {
  o: Option<V>; on: boolean; here: boolean; off: boolean; cards: boolean; /** The description after the label, in its row where it fits. */ lineBeside?: boolean; width?: number; group: Focusable & { focusOn: (v: V) => void; placeOf: (v: V, node: unknown) => void }; onPick: () => void;
}) {
  const focus = useMemo<Focusable>(() => ({ focused: here, ref: group.ref, focus: () => group.focusOn(o.value), blur: group.blur }), [here, group, o.value]);
  // An aside (a price per month, a saving) is read with the option, as on the web where it sits inside the radio's label.
  const aside = o.aside;
  const described = [aside?.text, aside?.tag, o.description].filter((x): x is string => !!x).join(' · ');
  const semRef = useSem({ role: 'radio', name: o.label, checked: on, ...(described ? { description: described } : {}) }, { disabled: off, focus });
  const { placeOf } = group;
  const boxRef = useMemo(() => mergeRefs<BoxRenderable>(semRef, (node: BoxRenderable | null) => placeOf(o.value, node)), [semRef, placeOf, o.value]);
  return (
    <Box boxRef={boxRef} dir="row" onPress={off ? undefined : onPick}
      {...(cards ? { border: true, borderColour: on ? 'focus' : 'line', padX: 1, minWidth: 18 } : {})}
      {...(width !== undefined ? { width, shrink: 0 } : {})}>
      {/* The mark is its own cell run (the web's radio beside its text column): a label that wraps continues under
          its first word, not under the mark. */}
      <Box shrink={0}>
        {off && here
          // Off and keeping the focus (the group turned off under it): the held look (FocusInk heldFocusMark).
          ? <Text><Text {...heldFocusMark()}>(</Text><Text colour="faint" dim {...heldWords()}>{on ? '•' : ' '}</Text><Text {...heldFocusMark()}>)</Text> </Text>
          : <Text colour={off ? 'faint' : 'ink'} {...focusInk(here)}>{on ? '(•) ' : '( ) '}</Text>}
      </Box>
      <Box shrink={1} minWidth={0} {...(lineBeside && !aside ? { dir: 'row', wrap: true, gapX: 2 } : { dir: 'column' })} {...(aside ? { grow: 1 } : {})}>
        {aside ? (
          // Card facts follow the label on their own line.
          <Box dir={cards ? 'column' : 'row'} wrap={!cards} gap={cards ? 0 : 2} minWidth={0}>
            <Text colour={off ? 'faint' : 'ink'} {...(off && here ? { dim: true, ...heldWords() } : focusInk(here))}>{o.label}{o.isDisabled ? <Text colour="faint"> (unavailable)</Text> : null}</Text>
            <Box grow={cards ? 0 : 1} dir="row" justify={cards ? 'start' : 'end'} wrap={cards} gap={1} shrink={0}>
              <Text colour="muted">{aside.text}</Text>
              {aside.tag ? <Tag tone="ok">{aside.tag}</Tag> : null}
            </Box>
          </Box>
        ) : (
          <Text colour={off ? 'faint' : 'ink'} {...(off && here ? { dim: true, ...heldWords() } : focusInk(here))}>{o.label}{o.isDisabled ? <Text colour="faint"> (unavailable)</Text> : null}</Text>
        )}
        {o.description ? <Text colour="faint">{o.description}</Text> : null}
      </Box>
    </Box>
  );
}

/** Terminal RadioGroup — choose one enabled option and reveal its related fields. `arrowsMove`, `lineBeside`: ChoiceCards' own. */
export function RadioGroup<V extends string>({ label, description, errorMessage, options, value, onChange, variant = 'list', orientation, columns: _columns, arrowsMove = false, lineBeside = false, ...rest }: RadioGroupProps<V>) {
  const isDisabled = useFieldLock(rest.isDisabled);
  const horizontal = (orientation ?? (variant === 'cards' ? 'horizontal' : 'vertical')) === 'horizontal';
  const enabled = options.filter((o) => !o.isDisabled);
  // The cursor is read by key handlers that may run before a re-render (a focus then a key in one burst): keep a ref.
  // It is always on one of the options. A value that is none of them (ModelRows: a plan without models yet) leaves it where
  // it is, so the row just pressed can be pressed again.
  const rowOf = (c: V | undefined): V | undefined => options.find((o) => o.value === c)?.value;
  const valueRow = rowOf(value);
  const [at, setCursorState] = useState<V | undefined>(valueRow);
  const cursorRef = useRef(at);
  const setCursor = (c: V | undefined): void => { cursorRef.current = c; setCursorState(c); };
  useEffect(() => { if (valueRow !== undefined) setCursor(valueRow); }, [valueRow]);
  const cursorOf = (c: V | undefined): V | undefined => rowOf(c) ?? valueRow ?? enabled[0]?.value;
  const cursor = cursorOf(at);
  /** Each option's own node, for the scroll around the group. */
  const nodes = useRef(new Map<string, unknown>());
  // React Stately's radio group state (the web's): the selection, and onChange only for a different value. Validation
  // stays the kit's (useValidation), so the state gets no isRequired.
  const state = useRadioGroupState({ value: value ?? null, onChange: (next) => { if (next !== null) onChange(next as V); }, isDisabled });
  const selected = (state.selectedValue ?? undefined) as V | undefined;
  const v = useValidation({ value: selected, empty: selected === undefined, isRequired: rest.isRequired, errorMessage, isDisabled, focus: () => f.focus() });
  const choose = (o: Option<V>): void => { setCursor(o.value); state.setSelectedValue(o.value); };
  // One Tab stop: arrows move and select, as React Aria's radio group does; Space selects the one under the cursor. With
  // `arrowsMove` they only move, and Enter selects too.
  const step = (dir: 1 | -1): void => {
    if (enabled.length === 0) return;
    // From where the cursor stands, also on a disabled option (the chosen one can be), to the next one that can be chosen.
    let i = options.findIndex((o) => o.value === cursorOf(cursorRef.current));
    do i = (i + dir + options.length) % options.length; while (options[i]!.isDisabled);
    if (arrowsMove) setCursor(options[i]!.value);
    else choose(options[i]!);
    // A group taller than the view: the scroll around it follows the row (`rect`), so none is chosen that is not in view.
    f.reveal?.();
  };
  const rowRect = useRef<() => FocusRect | null>(() => null);
  const f = useFocusable({
    rect: () => rowRect.current(),
    disabled: isDisabled || enabled.length === 0,
    onKey: (k) => {
      if (k.name === 'down' || k.name === 'right') { step(1); return true; }
      if (k.name === 'up' || k.name === 'left') { step(-1); return true; }
      if (k.name === 'space' || (arrowsMove && (k.name === 'return' || k.name === 'linefeed'))) { const o = options.find((x) => x.value === cursorOf(cursorRef.current)); if (o && !o.isDisabled) choose(o); return true; }
      return false;
    },
  });
  rowRect.current = () => cursorRect(nodes.current.get(cursorOf(cursorRef.current) ?? ''), f.ref.current);
  const placeOf = useCallback((c: V, node: unknown): void => { if (node) nodes.current.set(c, node); else nodes.current.delete(c); }, []);
  const group = useMemo(() => ({ ...f, placeOf, focusOn: (c: V) => { setCursor(c); f.focus(); } }), [f, placeOf]);
  // Named by its label, else by the caller's aria-label or the element aria-labelledby points at (a setting row's label).
  const semRef = useSem({ role: 'radiogroup', ...fieldSem({ label: label ?? rest['aria-label'], description, error: v.error, invalid: v.invalid, required: rest.isRequired }),
    name: (label ?? rest['aria-label']) || undefined, labelledBy: rest['aria-labelledby'], describedBy: rest['aria-describedby'] }, { disabled: isDisabled });
  const ref = useMemo(() => mergeRefs<BoxRenderable>(f.ref, semRef), [f.ref, semRef]);
  // Cards are the web's grid (`repeat(auto-fit, minmax(180px, 1fr))`, gap 8px): as many equal columns as fit at 23
  // cells or more, each card as wide as its column. They were as wide as their own text: two cards under each other
  // of different widths (Tunnels' "What to connect").
  const [size, onSize] = useBoxSize();
  const cards = variant === 'cards';
  const room = size?.width ?? 0;
  const perRow = Math.max(1, Math.min(options.length, Math.floor((room + CARD_GAP) / (CARD_MIN + CARD_GAP))));
  const cardWidth = cards && room > 0 ? Math.max(1, Math.floor((room - (perRow - 1) * CARD_GAP) / perRow)) : undefined;
  // The picked option's own fields (`reveal`), drawn while the parent's value is that option, as the web does
  // (RadioGroup.tsx: `value !== o.value`). Under a vertical list they sit right below the picked radio, indented under
  // its label ("(•) " is 4 cells); after a horizontal row or the cards they span the group. They are their own Tab
  // stops. Only the focused control gets a key (term/prim/focus.ts), so the group's arrows never reach a revealed field
  // and nothing like the web's keepArrowsInReveal is needed.
  const shown = options.find((o) => !!o.reveal && o.value === value);
  const reveal = (o: Option<V>, indent: number) => (
    <Box key={`${o.value}-reveal`} dir="column" minWidth={0} pad={{ left: indent }} sem={{ role: 'group' }}>{o.reveal}</Box>
  );
  if (cards) {
    return (
      <FieldFrame label={label} required={rest.isRequired} disabled={isDisabled} description={description} error={v.error}>
        <Box boxRef={ref} dir="row" wrap gapX={CARD_GAP} gapY={0} onSize={onSize}>
          {options.map((o) => (
            <Radio key={o.value} o={o} on={o.value === selected} here={f.focused && o.value === cursor} off={isDisabled || o.isDisabled === true} cards width={cardWidth}
              group={group} onPick={() => { f.focus(); choose(o); }} />
          ))}
        </Box>
        {shown ? reveal(shown, 0) : null}
      </FieldFrame>
    );
  }
  return (
    <FieldFrame label={label} required={rest.isRequired} disabled={isDisabled} description={description} error={v.error}>
      {/* Horizontal: two cells after each choice, as padding of the choice (it wraps with its choice; no gap between wrapped lines). */}
      <Box boxRef={ref} dir={horizontal ? 'row' : 'column'} wrap={horizontal}>
        {options.flatMap((o) => {
          const off = isDisabled || o.isDisabled === true;
          const radio = (
            <Radio key={o.value} o={o} on={o.value === selected} here={f.focused && o.value === cursor} off={off} cards={false} lineBeside={lineBeside} group={group}
              onPick={() => { f.focus(); choose(o); }} />
          );
          if (horizontal) return [<Box key={o.value} shrink={0} pad={{ right: 2 }}>{radio}</Box>];
          return o === shown ? [radio, reveal(o, 4)] : [radio];
        })}
      </Box>
      {horizontal && shown ? reveal(shown, 0) : null}
    </FieldFrame>
  );
}

// ── Form + FormFooter ───────────────────────────────────────────────────────────────

export const Form: (props: FormProps) => JSX.Element = ({ onSubmit, fieldErrors, busy = false, outcome, onCheck, locked, layout = 'stack', ref, lockFields = true, children }) => {
  const o = useOutcome(outcome);
  const [footer, setFooter] = useState<FooterLock | null>(null);
  const isLocked = Boolean(locked) || busy || isUnknown(o) || Boolean(footer && (footer.busy || footer.pending));
  // lockFields={false}: as the web's, the lock refuses the submit but leaves the fields to the page's own isDisabled.
  const fieldsFree = !lockFields;
  const state = useMemo(() => ({ locked: isLocked, busy, outcome: o, onCheck, ...(fieldsFree ? { fieldsFree } : {}) }), [isLocked, busy, o, onCheck, fieldsFree]);
  const host = useTermFormHost(onSubmit, isLocked, fieldErrors);
  useImperativeHandle(ref, () => ({ requestSubmit: () => host.submit(), submit: () => host.submit(), focus: () => {}, reset: () => {} }) as unknown as HTMLFormElement, [host]); // contract-any: a form-shaped handle; submit goes to the terminal form host, nothing else exists
  return (
    <FooterLockContext.Provider value={setFooter}>
      <FormStateProvider value={state}>
        <TermFormContext.Provider value={host}>
          <Box dir={layout === 'inline' ? 'row' : 'column'} gap={layout === 'bare' ? 0 : layout === 'inline' ? 2 : 1} wrap={layout === 'inline'} align={layout === 'inline' ? 'end' : undefined}
            {...(layout === 'stack' ? { maxWidth: 90 } : {})}>
            {children}
          </Box>
        </TermFormContext.Provider>
      </FormStateProvider>
    </FooterLockContext.Provider>
  );
};

/** A real drawer context (a stand-in for an unported module is a hole that answers every read: never a drawer). */
const isDrawer = (d: unknown): d is { requestClose: () => void; reportOutcome?: (id: string, s: unknown) => void } =>
  typeof d === 'object' && d !== null && 'requestClose' in d;

/** Terminal FormFooter — keep the save outcome, discard action and submit controls together. */
export const FormFooter: (props: FormFooterProps) => JSX.Element = ({
  dirty, busy: busyProp, outcome: outcomeProp, onCheck: onCheckProp, checking, onDiscard, submitLabel, busyLabel, doneText, doneFor, pendingDetail, pendingAbove = false, failedDetail,
  onSubmit, onCancel, requireDirty = true, submitDisabled, tone = 'default', toastOnLeave = true, nested = false, error, errorWords, reason, explain = false, nativeReason = false, reasonAtField = false,
}) => {
  const t = useStrings(strings);
  const form = useFormState();
  const busy = busyProp ?? form.busy;
  const own = useOutcome(outcomeProp);
  const o = outcomeProp !== undefined ? own : form.outcome;
  const onCheck = onCheckProp ?? form.onCheck;
  const [checkBusy, check] = useCheck(onCheck, checking);
  const doneShown = useDoneFlash(o, doneFor);
  const { info, kind } = useOutcomeFacts(o, error);
  const pending = kind === 'pending';
  const lock = busy || checkBusy;
  const raw = useDrawer() as unknown;
  const drawer = isDrawer(raw) ? raw : null;
  const report = drawer?.reportOutcome;
  const reporter = useId();
  useEffect(() => {
    if (!report) return;
    report(reporter, { pending, busy: lock, nested, ...(onCheck ? { onCheck: () => void onCheck() } : {}) });
  }, [report, reporter, pending, lock, nested, onCheck]);
  useEffect(() => (report ? () => report(reporter, null) : undefined), [report, reporter]);
  usePendingToast(o, onCheck, toastOnLeave, info);
  useReportFooterLock(busy, pending);
  const cancel = drawer ? drawer.requestClose : onCancel;

  let state: ReactNode = null;
  if (pending && pendingAbove) {
    state = null;
  } else if (o && o.kind !== 'done') {
    // A page's refusal words show only on a refusal (kind failed): a refusal whose facts say pending keeps the unknown-outcome words,
    // and not sent / stale keep their own (a stale answer was dropped after its context ended, not refused).
    const detail = o.kind === 'pending' ? pendingDetail : o.kind === 'failed' && !pending ? failedDetail : undefined;
    state = <Outcome outcome={o} detail={detail} error={info} errorWords={errorWords} wrap />;
  } else if (doneShown && !dirty) {
    state = <Outcome outcome={o} doneText={doneText ?? t('form.saved')} />;
  } else if (reasonAtField) {
    state = null;
  } else if (reason !== undefined && reason !== null && reason !== false && reason !== '') {
    // The page's line on what the primary does or why it is off takes the place of "Unsaved changes".
    state = typeof reason === 'string' || typeof reason === 'number' ? <Text colour="muted">{String(reason)}</Text> : reason;
  } else if (dirty && !busy) {
    state = <Text colour="warn">● {t('form.unsaved')}</Text>;
  } else if ((explain || nativeReason) && requireDirty && !dirty && !busy && !form.locked) {
    // As the web: an untouched form says why its submit is off (never a locked one: read-only or held).
    state = <Text colour="muted">{t('form.noChanges')}</Text>;
  }
  // As the web: with `explain`, the off submit says why (the slot's plain-string reason, a formatted reason's words, or
  // "No changes yet." for an untouched form), so it stays a Tab stop that tells why.
  const submitOff = Boolean((requireDirty && !dirty) || form.locked || submitDisabled);
  const reasonWords = typeof reason === 'string' ? reason : reason ? plainText(reason).trim() : '';
  const offReason = !explain || nativeReason || reasonAtField || !submitOff ? undefined
    : reasonWords !== '' ? reasonWords
      : !reason && requireDirty && !dirty && !form.locked ? t('form.noChanges')
        : undefined;

  return (
    // Wraps only when there is a state line to fold under the buttons; an empty state takes no room (a content-sized
    // wrapping row measured its empty 10-cell slot onto a second line, past the footer's one row: goldens layout-cut).
    // As the web's footer (`.footer { width: 100% }`, `.footerState { flex: 1 1 0 }`): the row is as wide as its place,
    // also where it is a row's item (a Drawer's foot), and the state takes the room left beside the buttons, its words
    // wrapping there. With its text as the basis a wrapping row puts the buttons on a line of their own under the
    // words; with basis 0 in a row sized by its content the row is only as wide as the buttons and they are cut.
    <Box dir="row" gap={2} wrap={state !== null} align="center" shrink={0} width={state !== null ? '100%' : undefined}>
      {state !== null ? <Box grow={1} shrink={1} basis={0} minWidth={10}>{state}</Box> : null}
      <Box dir="row" gap={1} shrink={0}>
        {onDiscard && dirty && !pending && (
          <Button variant="ghost" isDisabled={busy} onPress={onDiscard}>{t('form.discard')}</Button>
        )}
        {(onCancel || drawer) && cancel && (
          <Button variant="secondary" isDisabled={lock} onPress={cancel}>{pending ? t('form.close') : t('form.cancel')}</Button>
        )}
        {pending ? (
          <Button variant="primary" busy={checkBusy} isDisabled={!check} onPress={check}>{checkBusy ? t('outcome.checking') : t('outcome.check')}</Button>
        ) : (
          <Button
            variant={tone === 'danger' ? 'secondary' : 'primary'}
            tone={tone}
            busy={busy}
            isDisabled={submitOff}
            {...(offReason ? { disabledReason: offReason } : {})}
            type={onSubmit ? 'button' : 'submit'}
            onPress={busy ? undefined : onSubmit}
          >
            {busy ? (busyLabel ?? t('form.saving')) : (submitLabel ?? t('form.save'))}
          </Button>
        )}
      </Box>
    </Box>
  );
};

// ── TimeField ───────────────────────────────────────────────────────────────────────

export const TimeField: (props: TimeFieldProps) => JSX.Element = ({ label, value, onChange, description, errorMessage, step = 15, isDisabled, isRequired }) => {
  const t = useStrings(kitStrings);
  const invalid = value !== '' && !TIME.test(value);
  return (
    <TextField
      label={label}
      value={value}
      onChange={(v) => onChange(v.replace(/[^\d:]/g, '').slice(0, 5))}
      onBlur={() => {
        const n = normalizeTime(value);
        if (n !== value) onChange(n);
      }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault();
          onChange(stepTime(value, step, e.key === 'ArrowUp' ? 1 : -1));
        } else e.continuePropagation();
      }}
      inputMode="numeric"
      placeholder={t('time.placeholder')}
      mono
      width="xs"
      description={description}
      errorMessage={errorMessage ?? (invalid ? t('time.invalid') : undefined)}
      isInvalid={invalid || Boolean(errorMessage)}
      validationBehavior={errorMessage ? 'aria' : 'native'}
      isDisabled={isDisabled}
      isRequired={isRequired}
    />
  );
};


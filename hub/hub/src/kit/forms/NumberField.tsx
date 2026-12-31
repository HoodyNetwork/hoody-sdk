// NumberField: a number typed, or stepped with the small arrows at its end, the arrow keys, Page Up and Page Down, with an
// optional unit after it ("GB"). Only what can be part of a number goes in, typed or pasted. The mouse wheel never changes it.
// Use it for a count, a size or a port; a number that is really an id or a code is a TextField, money is an AmountField.
// A number outside the limits stays as typed, with a sentence under it; the arrows stop at the limits. The page holds its
// button for such a number (`numberFits`). A form that keeps what was typed as text uses NumberTextField.
import { type KeyboardEvent as ReactKeyboardEvent, type Ref, useCallback, useContext, useId, useLayoutEffect, useRef, useState } from 'react';
import { Button as AriaButton, ButtonContext, Group, Input, NumberField as AriaNumberField, NumberFieldStateContext, type NumberFieldProps as AriaNumberFieldProps } from 'react-aria-components';
import { cx } from '../controls/Button';
import { useDisabledPressRef } from '../controls/disabledPress';
import { Icon } from '../icons';
import { ActionControl } from '../layouts/anatomy/ActionBar';
import type { ActionSpec } from '../layouts/anatomy/types';
import { DialogEnter } from '../overlays/dialogEnter';
import { useStrings } from '../strings';
import kitStrings from '../strings.en.json';
import b from './fieldBox.module.css';
import { type FieldChrome, type FieldWidth, fieldWidthClass } from './fields';
import f from './fields.module.css';
import { isOwnEnter } from './ime';
import { useFieldLock } from './lock';
import s from './more.module.css';
import { describedProps } from './described';
import { pageErrorProps } from './pageError';
import { FieldLabel, FieldNotes } from './FieldShell';
import { isWritten, type NumberMeasure, measureWord, numberFormat, useLimitsError } from './numberWords';

export interface NumberFieldProps extends Omit<AriaNumberFieldProps, 'className' | 'style' | 'children' | 'isWheelDisabled' | 'commitBehavior'>, FieldChrome {
  /** A unit after the number that is the same for every number ("GB", "%"). */
  unit?: string;
  /** A unit that is a word: it stands after the number in the right plural and in the language in use ("1 day", "30 days"). */
  measure?: NumberMeasure;
  /** Shown while the field is empty, saying what empty means ("Default", "Automatic"). */
  placeholder?: string;
  /** Requested width within the available space. Without one the box is as wide as a number needs, not as its form. */
  width?: FieldWidth;
  /** The input itself, so a page can focus it without searching the DOM. */
  inputRef?: Ref<HTMLInputElement>;
  /** The number as it is being typed (NaN while empty), before it is handed over by `onChange` on leaving or Enter. */
  onTyped?: (value: number) => void;
  /** Enter in the field, after the number was handed over; the form is then not submitted. */
  onEnter?: () => void;
  /** A button beside the field, as TextField's `action`. */
  action?: ActionSpec;
  /** Keep the error line's height even without an error, so a form does not jump when one appears. */
  reserveError?: boolean;
}

/** Reports a number a person typed, once the field has read it. In a layout effect: the page then holds it before the next key.
 *  While they type, also a number that came otherwise and that React Aria tells nobody, as it is the one it was given (1.05,
 *  "1.0" typed, then 1.05 pasted). */
function Typed({ typed, told, typing, onTyped }: { typed: { current: boolean }; /** The number reported last. */ told: { current: number }; typing: boolean; onTyped: (value: number) => void }) {
  const state = useContext(NumberFieldStateContext);
  useLayoutEffect(() => {
    if (!state || (!typed.current && (!typing || Object.is(told.current, state.numberValue)))) return;
    typed.current = false;
    told.current = state.numberValue;
    onTyped(state.numberValue);
  });
  return null;
}

/** A placeholder that says what empty means in words ("Never"), not an example number ("30"). */
const inWords = (placeholder: string | undefined): boolean => placeholder !== undefined && /\p{L}/u.test(placeholder);

/** Edit a number within the supplied limits. */
export function NumberField({ label, description, errorMessage: pageError, className, unit: fixedUnit, measure, placeholder, width, inputRef, onTyped, onEnter, action, reserveError, ...rest }: NumberFieldProps) {
  const t = useStrings(kitStrings);
  const isDisabled = useFieldLock(rest.isDisabled);
  // The number handed over last, for a field that keeps its own.
  const [own, setOwn] = useState(rest.defaultValue ?? Number.NaN);
  const value = rest.value ?? own;
  const [typing, setTyping] = useState(false);
  // React Aria writes the text anew for another number. Where the typed text is not how its number is written ("1.0" on its way
  // from 1.05 to 1.07), the field keeps the number from before until the text is, or the typing ends. A number the page has from
  // elsewhere (a new read, another record) is always shown.
  const [text, setText] = useState('');
  const told = useRef(Number.NaN);
  const kept = useRef(value);
  if (!typing || isWritten(text, value) || !Object.is(value, told.current)) kept.current = value;
  const { minValue: min, maxValue: max } = rest;
  const formatOptions = numberFormat(rest.formatOptions, rest.step);
  const outside = useLimitsError({ value, min, max, formatOptions, typing });
  const errorMessage = pageError || outside;
  // The state is always said: React Aria then never adds the browser's own check, which takes cents (20.50) for an error.
  const plain = !rest.validate && !rest.isRequired && !rest.name;
  const invalid = rest.isInvalid ?? (errorMessage ? true : plain ? false : undefined);
  // A number outside the limits holds the form; a page's error never does (pageError.ts), nor a field whose page judges it ('aria').
  const holds = plain && !pageError && rest.isInvalid === undefined && rest.validationBehavior !== 'aria' ? outside : undefined;
  const box = useRef<HTMLInputElement | null>(null);
  const setBox = useCallback((el: HTMLInputElement | null) => {
    box.current = el;
    if (typeof inputRef === 'function') inputRef(el);
    else if (inputRef) inputRef.current = el;
  }, [inputRef]);
  useLayoutEffect(() => {
    if (plain) box.current?.setCustomValidity(holds ?? '');
  }, [plain, holds]);
  const unit = measure ? measureWord(measure, value) : fixedUnit;
  // The unit stands beside the input, outside its label: a screen reader hears it as part of the description. Before the
  // page's own help line, which need not name it.
  const unitId = useId();
  const describedBy = [unit ? unitId : undefined, rest['aria-describedby']].filter(Boolean).join(' ') || undefined;
  // A stepper is disabled at its limit and with the field, and enabled in place (a typed value, a form's lock ending).
  const downRef = useDisabledPressRef<HTMLButtonElement>();
  const upRef = useDisabledPressRef<HTMLButtonElement>();
  const typed = useRef(false);
  // The Enter's own commit renders the caller again before this runs: the newest handler, with the committed number.
  const enter = useRef(onEnter);
  enter.current = onEnter;
  const dialog = useContext(DialogEnter);
  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (isOwnEnter(e)) setTyping(false);
    if (!isOwnEnter(e) || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    // Without an Enter of its own: the dialog's, unless the field stands in a form, which takes it.
    const go = enter.current ?? (e.currentTarget.form === null ? dialog?.current : undefined);
    if (!go) return;
    e.preventDefault();
    go();
  };
  return (
    <AriaNumberField
      {...rest}
      formatOptions={formatOptions}
      {...(onTyped && rest.value !== undefined ? { value: kept.current } : {})}
      // The number is handed over as it was typed, never brought inside the limits or to a step.
      commitBehavior="validate"
      onChange={(n) => { setTyping(false); setOwn(n); rest.onChange?.(n); }}
      onFocusChange={(on) => { if (!on) setTyping(false); rest.onFocusChange?.(on); }}
      aria-describedby={describedBy}
      isWheelDisabled
      {...describedProps(description)}
      isDisabled={isDisabled}
      isInvalid={invalid}
      {...pageErrorProps(plain || rest.isInvalid || pageError)}
      className={cx(f.field, fieldWidthClass(width), action && f.withAction, className)}
    >
      <FieldLabel>{label}</FieldLabel>
      <Group className={cx(b.box, s.number, action ? f.numberBox : !width && s.numberShort)}>
        <Input ref={setBox} className={s.numberInput} placeholder={placeholder} onChange={(e) => { typed.current = true; setText(e.currentTarget.value); setTyping(true); }} onKeyDown={onKeyDown} />
        {/* "Never days" is no sentence: beside a placeholder in words the unit waits for a number. */}
        {unit && <span id={unitId} className={cx(s.unit, inWords(placeholder) && s.unitOfNumber)}>{unit}</span>}
        <span className={s.steps}>
          <AriaButton ref={upRef} slot="increment" className={s.step} aria-label={t('field.increment')}>
            <Icon name="chevron-up" size="sm" />
          </AriaButton>
          <AriaButton ref={downRef} slot="decrement" className={s.step} aria-label={t('field.decrement')}>
            <Icon name="chevron-down" size="sm" />
          </AriaButton>
        </span>
      </Group>
      {onTyped && <Typed typed={typed} told={told} typing={typing} onTyped={onTyped} />}
      {action && (
        <div className={f.action}>
          {/* Not one of the field's own arrows: its ButtonContext knows only those two, and any other button in it throws. */}
          <ButtonContext.Provider value={null}>
            <ActionControl action={action} variant="secondary" />
          </ButtonContext.Provider>
        </div>
      )}
      <FieldNotes description={description} errorMessage={errorMessage} reserveError={reserveError} invalid={invalid} />
    </AriaNumberField>
  );
}

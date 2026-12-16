// AmountField: an amount of money typed in large figures, its sign before and its currency code after inside one field
// box, one line under it for the help or the error, then a row of quick picks that fill it. Use it where a person chooses
// how much to pay or add; a count or a size is a NumberField. The value is the typed text (the caller reads it); the sign
// and the code are drawn beside it, never part of it. Label, help, error and the form lock work as in the kit TextField.
import { type ReactNode, type Ref } from 'react';
import { Input, TextField as AriaTextField } from 'react-aria-components';
import { Button, cx } from '../controls/Button';
import b from './fieldBox.module.css';
import f from './fields.module.css';
import a from './AmountField.module.css';
import { isPickedAmount } from './AmountField.pure';
import { describedProps } from './described';
import { FieldLabel, FieldNotes } from './FieldShell';
import { useFieldLock } from './lock';
import { pageErrorProps } from './pageError';

export interface AmountPick {
  /** The value a press puts in the field ("7.50", "10", "50"). */
  value: string;
  /** What the pick shows ("$10", "Needed · $7.50"). */
  label: string;
  /** A lead pick: takes the whole row when the picks do not fit one line. */
  wide?: boolean;
}

export interface AmountFieldProps {
  /** The visible field label ("Amount"); it names the input. */
  label: string;
  /** The typed text (controlled). */
  value: string;
  /** Receive the next value after a user edit. */
  onChange: (value: string) => void;
  /** Drawn before the figures ("$"), never part of the value. */
  sign?: string;
  /** Drawn after the figures ("USD"), never part of the value. */
  code?: string;
  /** Quick picks under the field; none, no row. The pick whose amount equals the typed one shows pressed. */
  picks?: readonly AmountPick[];
  /** The accessible name of the picks' group. */
  picksLabel?: string;
  /** What a pick's press does with its value. Default: onChange(value). */
  onPick?: (value: string) => void;
  /** The line under the field ("From $5.00 to $2,000.00."). */
  description?: ReactNode;
  /** Takes the description's place on the same line and marks the field invalid. */
  errorMessage?: string;
  /** Shown while the field is empty. Default "0.00". */
  placeholder?: string;
  /** The field and every pick are disabled (also while an enclosing Form is locked). */
  isDisabled?: boolean;
  /** Move focus here on mount. */
  autoFocus?: boolean;
  /** The input itself, so a page can focus it without searching the DOM. */
  inputRef?: Ref<HTMLInputElement>;
}

/** Edit a decimal amount as text and highlight a matching preset. */
export function AmountField({ label, value, onChange, sign, code, picks, picksLabel, onPick, description, errorMessage, placeholder = '0.00', isDisabled, autoFocus, inputRef }: AmountFieldProps) {
  const disabled = useFieldLock(isDisabled);
  const invalid = errorMessage ? true : undefined;
  // One line under the box: the error takes the help's place, so the input is described by one of them at a time.
  const note = errorMessage ? undefined : description;
  const press = onPick ?? onChange;
  return (
    <div className={a.root}>
      <AriaTextField
        {...pageErrorProps(errorMessage)}
        {...describedProps(note)}
        value={value}
        onChange={onChange}
        inputMode="decimal"
        // A page asks for the focus only where the amount is the one thing to fill (a panel opened to add funds).
        {...{ autoFocus }}
        isDisabled={disabled}
        isInvalid={invalid}
        className={cx(f.field, a.field)}
      >
        <FieldLabel>{label}</FieldLabel>
        {/* Money reads left to right in every language: the sign, the figures, the code. */}
        <div className={cx(b.box, f.slotBox, a.box)} dir="ltr">
          {sign && <span className={a.sign}>{sign}</span>}
          <Input ref={inputRef} className={cx(f.boxInput, a.input)} placeholder={placeholder} autoComplete="off" />
          {code && <span className={a.code}>{code}</span>}
        </div>
        <div className={a.notes}>
          <FieldNotes description={note} errorMessage={errorMessage} />
        </div>
      </AriaTextField>
      {picks && picks.length > 0 && (
        <div role="group" aria-label={picksLabel} className={a.picks}>
          {picks.map((p) => {
            const on = isPickedAmount(value, p.value);
            return (
              <Button
                key={`${p.value} ${p.label}`}
                variant="secondary"
                chip={false}
                literal
                pressed={on}
                isDisabled={disabled}
                onPress={() => press(p.value)}
                className={cx(a.pick, p.wide && a.wide)}
              >
                <span className={a.pickFace}>
                  {p.label}
                </span>
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// DateField: one date with the words around it. The field and its calendar, where a date can also be typed (2026-3-5, 20260305), are
// kit/pick's DatePick. The value is '' while empty or the day as YYYY-MM-DD.
import type { ReactNode, Ref } from 'react';
import { DatePick } from '../pick/WhenPick';
import { PickField } from '../pick/PickField';
import { cx } from '../controls/Button';
import { type FieldWidth, fieldWidthClass } from './fields';

export interface DateFieldProps {
  /** Label that identifies this control. */
  label: string;
  /** YYYY-MM-DD, '' while empty; anything else is text still being typed (or wrong). */
  value: string;
  /** Receive the next value after a user edit. */
  onChange: (value: string) => void;
  /** Supporting text for the label. */
  description?: ReactNode;
  /** A refusal from the page. */
  errorMessage?: string;
  /** Earliest and latest day (YYYY-MM-DD): the calendar disables the days outside them; a typed one outside them is refused in the calendar. */
  minValue?: string;
  /** Largest accepted value. */
  maxValue?: string;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** The day can't be cleared. That one is chosen is the page's own check (`errorMessage`). */
  isRequired?: boolean;
  /** Terminal only: the value in monospace. */
  mono?: boolean;
  /** Extra class for the component root. */
  className?: string;
  /** Requested width within the available space. */
  width?: FieldWidth;
  /** The field itself, so a page can focus it without searching the DOM. */
  inputRef?: Ref<HTMLButtonElement>;
}

/** Choose a calendar day. */
export function DateField({ label, value, onChange, description, errorMessage, minValue, maxValue, isDisabled, isRequired, className, width, inputRef }: DateFieldProps) {
  return (
    <PickField label={label} description={description} errorMessage={errorMessage} className={cx(fieldWidthClass(width), className)}>
      {(field) => <DatePick {...field} value={value} onChange={onChange} minValue={minValue} maxValue={maxValue} isDisabled={isDisabled} canClear={!isRequired} fieldRef={inputRef} />}
    </PickField>
  );
}

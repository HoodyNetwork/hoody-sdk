// DateTimeField: a day and a time as one moment, with the words around it. The field and its window are kit/pick's DateTimePick.
import type { ReactNode } from 'react';
import { DateTimePick } from '../pick/WhenPick';
import { PickField } from '../pick/PickField';

export interface DateTimeFieldProps {
  /** Label that identifies this control. */
  label: string;
  /** Epoch ms; null while empty. */
  value: number | null;
  /** Receive the next value after a user edit. */
  onChange: (ms: number | null) => void;
  /** Supporting text for the label. */
  description?: ReactNode;
  /** A refusal about the whole value (out of range, in the future); the window checks what is typed. */
  errorMessage?: string;
  /** Minutes per ↑/↓ press on the time (default 15). */
  step?: number;
  /** Earliest and latest moment (epoch ms): nothing outside them can be set. */
  minValue?: number | null;
  /** Largest accepted value. */
  maxValue?: number | null;
  /** Prevent interaction while keeping the control visible. */
  isDisabled?: boolean;
  /** The moment can't be cleared. That one is chosen is the page's own check (`errorMessage`). */
  isRequired?: boolean;
  /** Extra class for the component root. */
  className?: string;
}

// The pure rules live in DateTimeField.pure.ts (shared with the terminal); their names stay importable from here.
export { normalizeDate, dayOf, partsOf } from './DateTimeField.pure';

/** Choose a day and a time as a single value. */
export function DateTimeField({ label, value, onChange, description, errorMessage, step = 15, minValue, maxValue, isDisabled, isRequired, className }: DateTimeFieldProps) {
  return (
    <PickField label={label} description={description} errorMessage={errorMessage} className={className}>
      {(field) => <DateTimePick {...field} value={value} onChange={onChange} minValue={minValue} maxValue={maxValue} step={step} isDisabled={isDisabled} canClear={!isRequired} />}
    </PickField>
  );
}

// NumberTextField: a NumberField for a form that keeps the number as the text of its draft ('' while empty). The draft
// follows every key, so the form's own check and its Save are right while a person still types. Only digits go in (and a
// point with `decimals`, a minus with a `minValue` below zero); no thousands separators, so a port reads "8080".
// A number outside the limits stays as typed: the field says so, and the form holds its Save.
// One file for the web and the terminal: it only composes NumberField.
import { useRef } from 'react';
import { NumberField, type NumberFieldProps } from './NumberField';

export interface NumberTextFieldProps extends Omit<NumberFieldProps, 'value' | 'defaultValue' | 'onChange' | 'onTyped' | 'formatOptions' | 'validate' | 'step'> {
  /** The draft: '' while the field is empty. */
  value: string;
  /** Receive the next draft while the person types or steps. */
  onChange: (value: string) => void;
  /** Digits allowed after the point. Default 0: whole numbers. */
  decimals?: 0 | 1 | 2 | 3;
  /** What one press of an arrow adds. A typed number need not be a multiple of it. Default 1. */
  arrowStep?: number;
}

// One object each for good: React Aria writes the number anew whenever the format is another object.
const FORMATS = {
  0: { useGrouping: false, maximumFractionDigits: 0 },
  1: { useGrouping: false, maximumFractionDigits: 1 },
  2: { useGrouping: false, maximumFractionDigits: 2 },
  3: { useGrouping: false, maximumFractionDigits: 3 },
} as const;

/** The number a draft means; NaN for an empty one and for a text that is no number. */
const read = (text: string): number => (text.trim() === '' ? Number.NaN : Number(text));

/** The draft of a number, never in exponent form. */
const write = (n: number, decimals: number): string => (Number.isFinite(n) ? new Intl.NumberFormat('en', { numberingSystem: 'latn', useGrouping: false, maximumFractionDigits: decimals }).format(n).replace(/^-0$/, '0') : '');

/** Edit a number that a form keeps as text. */
export function NumberTextField({ value, onChange, decimals = 0, arrowStep, ...rest }: NumberTextFieldProps) {
  // The draft handed over last: leaving can come before the render that holds it.
  const latest = useRef(value);
  latest.current = value;
  const give = (n: number) => {
    const next = write(n, decimals);
    // The number the draft already means, written otherwise ("05", or more digits than the field shows): not an edit.
    if (next === latest.current || (latest.current.trim() !== '' && next === write(read(latest.current), decimals))) return;
    latest.current = next;
    onChange(next);
  };
  return (
    <NumberField
      {...rest}
      {...(arrowStep === undefined ? {} : { step: arrowStep })}
      value={read(value)}
      onTyped={give}
      onChange={give}
      formatOptions={FORMATS[decimals]}
      // The form judges its draft and holds its own Save.
      validationBehavior="aria"
    />
  );
}

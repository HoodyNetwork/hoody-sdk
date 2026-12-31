// One choice of a schedule window as the Hub's own list, its name above it. The terminal has its own (Choice.term.tsx).
import type { Option } from '@kit';
import { PlainPick } from '@kit/pick';
import { useId } from 'react';
import s from './Window.module.css';

export interface ChoiceProps<V extends string> {
  label: string;
  options: readonly Option<V>[];
  /** Undefined: nothing chosen yet, `placeholder` says what is missing. */
  value: V | undefined;
  placeholder?: string;
  onChange: (value: V) => void;
  isDisabled?: boolean;
  errorMessage?: string | undefined;
}

export function Choice<V extends string>({ label, placeholder, errorMessage, isDisabled = false, ...p }: ChoiceProps<V>) {
  const id = useId();
  return (
    <div className={s.field}>
      <span className={s.label} aria-hidden="true">{label}</span>
      <PlainPick label={label} {...p} isDisabled={isDisabled} {...(placeholder ? { placeholder } : {})} {...(errorMessage ? { isInvalid: true, 'aria-describedby': id } : {})} />
      {errorMessage && <span id={id} className={s.wrong}>{errorMessage}</span>}
    </div>
  );
}

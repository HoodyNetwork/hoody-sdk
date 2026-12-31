// One of a few values: the Hub's dropdown (kit/pick) with its name above it, where a form had a plain select.
import { useId, type ReactNode } from 'react';
import type { Option } from '@kit';
import { PlainPick } from '../../../kit/pick';
import s from './place.module.css';

export interface ChooseProps<V extends string> {
  label?: string;
  /** Its spoken name, where the row beside it already names it. */
  'aria-label'?: string;
  'aria-describedby'?: string;
  value: V | undefined;
  onChange: (value: V) => void;
  options: readonly Option<V>[];
  /** The value that counts unless another is chosen. */
  usual?: V;
  placeholder?: string;
  description?: ReactNode;
  /** What is wrong with the choice: it stands under the field, in the description's place. */
  errorMessage?: string;
  isRequired?: boolean;
  isDisabled?: boolean;
}

export function Choose<V extends string>({ label, 'aria-label': spoken, 'aria-describedby': by, value, onChange, options, usual, placeholder, description, errorMessage, isDisabled }: ChooseProps<V>) {
  const note = useId();
  const said = errorMessage || description;
  const described = [by, said ? note : ''].filter(Boolean).join(' ');
  return (
    <div className={s.choice}>
      {label && <span className={s.choiceName} aria-hidden="true">{label}</span>}
      <PlainPick<V>
        label={label ?? spoken ?? ''}
        options={options}
        value={value}
        onChange={onChange}
        {...(usual !== undefined ? { usual } : {})}
        {...(placeholder ? { placeholder } : {})}
        {...(isDisabled ? { isDisabled } : {})}
        {...(errorMessage ? { isInvalid: true } : {})}
        {...(described ? { 'aria-describedby': described } : {})}
      />
      {said && <p id={note} className={errorMessage ? s.choiceWrong : s.choiceNote}>{said}</p>}
    </div>
  );
}

/** Two short fields beside each other. */
export const Pair = ({ children }: { children: ReactNode }) => <div className={s.pair}>{children}</div>;

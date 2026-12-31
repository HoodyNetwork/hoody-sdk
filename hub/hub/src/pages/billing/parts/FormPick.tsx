// One choice of a form, in the Hub's own dropdown with its label, help and error. The terminal keeps the kit's Select
// (FormPick.term.tsx).
import type { Ref } from 'react';
import { Pick } from '../../../kit/pick';
import { PickField } from '../../../kit/pick/PickField';

export interface FormOption {
  value: string;
  label: string;
  description?: string;
  /** A country's code, for its flag. */
  flag?: string;
  isDisabled?: boolean;
}

export interface FormPickProps {
  label: string;
  options: readonly FormOption[];
  value: string | undefined;
  onChange: (value: string) => void;
  description?: string | undefined;
  errorMessage?: string | undefined;
  isDisabled?: boolean | undefined;
  isRequired?: boolean | undefined;
  /** The terminal's button, to move the focus to: a terminal has no document to look it up in. The web finds its own. */
  triggerRef?: Ref<HTMLButtonElement> | undefined;
}

export function FormPick({ label, options, value, onChange, description, errorMessage, isDisabled }: FormPickProps) {
  return (
    <PickField label={label} description={description} errorMessage={errorMessage}>
      {(field) => (
        <Pick
          {...field}
          plain
          placeholder={label}
          rows={options.map((o) => ({
            id: o.value, name: o.label, ...(o.flag ? { flag: o.flag } : {}), ...(o.description ? { line: o.description } : {}), ...(o.isDisabled ? { off: true } : {}),
          }))}
          value={value}
          onChange={onChange}
          isDisabled={isDisabled}
        />
      )}
    </PickField>
  );
}

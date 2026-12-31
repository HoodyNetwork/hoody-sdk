// The terminal's choice: the kit's Select, which draws itself there.
import { Select } from '@kit';
import type { ChoiceProps } from './Choice';

export function Choice<V extends string>({ label, options, value, placeholder, onChange, isDisabled, errorMessage }: ChoiceProps<V>) {
  return <Select label={label} options={options} value={value} onChange={onChange} {...(placeholder ? { placeholder } : {})} {...(isDisabled ? { isDisabled } : {})} {...(errorMessage ? { errorMessage } : {})} />;
}

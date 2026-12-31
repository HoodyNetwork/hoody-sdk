// The terminal's form: the kit's Select, which its shell draws as a list.
import { Select } from '@kit';
import type * as Web from './FormPick';

export const FormPick: typeof Web.FormPick = ({ options, isRequired, ...rest }) => (
  <Select<string> {...rest} maxRows={options.length} isRequired={!!isRequired} options={options.map(({ flag: _flag, ...o }) => o)} />
);

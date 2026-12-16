// Terminal account cards expose the same choices as a radio group.
import { RadioGroup } from '../forms/more';
import type * as Web from './AccountCards';

export const AccountCards: typeof Web.AccountCards = ({ options, ...props }) => (
  <RadioGroup {...props} variant="cards" options={options.map((o) => ({ ...o, label: o.title }))} />
);

// Terminal account cards expose the same choices as a radio group.
import { RadioGroup } from '../forms/more';
import type * as Web from './AccountCards';

export const AccountCards: typeof Web.AccountCards = ({ options, id, help, ...props }) => (
  <div id={id}>
    {/* A press starts a sign-in: the arrows only move, Enter and Space press. */}
    <RadioGroup {...props} arrowsMove {...(help ? { description: help } : {})} variant="cards" options={options.map((o) => ({ ...o, label: o.title }))} />
  </div>
);

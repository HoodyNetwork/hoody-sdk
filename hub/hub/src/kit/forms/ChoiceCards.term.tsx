// Terminal cards share RadioGroup's single focus stop and inline field reveal.
import type * as Web from './ChoiceCards';
import { plainText } from '../overlays/InfoTip';
import { RadioGroup } from './RadioGroup';

export type { ChoiceCard, ChoiceCardsProps } from './ChoiceCards';

/** Keep the current flag and cue in the option description, outside its name. */
export const ChoiceCards: typeof Web.ChoiceCards = ({ label, options, ...props }) => (
  <RadioGroup
    {...props}
    aria-label={label}
    options={options.map(({ value, name, line, cue, flag, detail, isDisabled }) => ({
      value, label: name, isDisabled, reveal: detail,
      description: [plainText(flag), line, plainText(cue)].filter(Boolean).join(' · '),
    }))}
  />
);

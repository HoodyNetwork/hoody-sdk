// A country flag in the terminal: never the regional-indicator emoji (wide, colour, font-dependent). The two-letter
// code is drawn as muted text, named as on the web (the label, default the upper-case code). Nothing for an unknown
// code: the same test as the web's (countryFlag answers '' for anything but two ASCII letters). With children: the
// code, one space, the text (the code is decorative there, as the web's flag); the text alone for an unknown code.
import type * as Web from './CountryFlag';
import { Text } from '../../term/prim';
import { asCode, countryFlag } from '../format';

export type { CountryFlagProps } from './CountryFlag';

/** Terminal CountryFlag — display the flag for a country code with an optional accessible name. */
export const CountryFlag: typeof Web.CountryFlag = ({ code, label, children }) => {
  const known = !!countryFlag(asCode(code));
  const shown = String(asCode(code)).toUpperCase();
  if (children !== undefined && children !== null && children !== false && children !== '') {
    return (
      <Text>
        {known ? <Text colour="muted">{shown}</Text> : null}
        {known ? ' ' : null}
        {children}
      </Text>
    );
  }
  if (!known) return null;
  return <Text colour="muted" sem={{ role: 'img', name: label ?? shown }}>{shown}</Text>;
};

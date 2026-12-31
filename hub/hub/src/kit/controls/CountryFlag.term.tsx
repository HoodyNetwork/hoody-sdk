// A country flag in the terminal: never the regional-indicator emoji (wide, colour, font-dependent). The two-letter
// code is drawn as muted text. Nothing for an unknown code: the same test as the web's (countryFlag answers '' for
// anything but two ASCII letters). There is no hover here, so a place the caller gives stands behind the code in words
// ("US Ashburn, US East"); without one the code stands alone and is named by the country. With children: the code, one
// space, the text (the code is decorative there, as the web's flag); the text alone for an unknown code.
import type * as Web from './CountryFlag';
import { useShellData } from '../../shell/context';
import { Text } from '../../term/prim';
import { asCode, countryFlag } from '../format';
import { placeLine } from '../purchase/placeWords';

export type { CountryFlagProps } from './CountryFlag';

/** Terminal CountryFlag — display the flag for a country code with its place in words. */
export const CountryFlag: typeof Web.CountryFlag = ({ code, label, quiet, children, place, computer }) => {
  const { computers } = useShellData();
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
  const words = place ?? (computer ? computers.find((c) => c.id === computer)?.place : undefined);
  if (words && !quiet) return <Text colour="muted">{`${shown} ${words}`}</Text>;
  return <Text colour="muted" sem={{ role: 'img', name: label ?? placeLine({ country: code }) }}>{shown}</Text>;
};

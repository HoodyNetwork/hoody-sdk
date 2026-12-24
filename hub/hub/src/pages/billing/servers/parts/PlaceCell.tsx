// The Listings Location cell: the kit's flag beside its text (CountryFlag: the Hub's one flag size and gap), then the
// city (the country's name when the row gives no city). The flag is decorative there; when the text is a city, the
// country's name follows it for a screen reader only. The city carries an InfoTip with the city and the country
// ("Beauharnois, Canada") in the Hub's language. The terminal draws PlaceCell.term.tsx.
import { CountryFlag, InfoTip, SR_ONLY, countryFlag } from '@kit';
import type { ReactNode } from 'react';

export interface PlaceCellProps {
  /** The row's ISO 3166 alpha-2 country code, or '' when the row has no country. */
  code: string;
  /** The country's name in the Hub's language: said after a city, for a screen reader. */
  country: string;
  /** What the cell says: the city, else the country's name. */
  text: string;
  /** The tip ("Beauharnois, Canada"); '' for none. */
  tip: string;
}

/** --gap-dot (kit/tokens.css), the gap CountryFlag draws between the flag and its text. */
const FLAG_GAP_PX = 6;
/** The Location column is measured by its flagged text ("🇨🇦 Beauharnois": the flag at 1 em, then an en space), but
 *  the cell draws the kit's CountryFlag: the flag at 1.15 em, then --gap-dot (6 px). The px the drawn flag takes
 *  beyond the measured one at a cell size of `size` px (6 − 0.35 em; 2 px at 12 px, 1 px at 15 px), added to the
 *  column (meta.fitPad) so a city whose column fits its text never breaks inside its name. The terminal draws
 *  PlaceCell.term.tsx, where the measure is the cell's own characters (0). */
export const placeFitPad = (size: number): number => Math.max(0, Math.ceil(FLAG_GAP_PX - 0.35 * size));

export function placeCell({ code, country, text, tip }: PlaceCellProps): ReactNode {
  const flag = countryFlag(code);
  // Nothing to say: no element, so a card's empty field hides with its separator.
  if (!flag && !text) return null;
  const words = tip ? (
    <InfoTip text={tip} subject={text}>
      {text}
    </InfoTip>
  ) : (
    text
  );
  const spoken = flag && country && country !== text ? `, ${country}` : '';
  return (
    <CountryFlag code={code}>
      {words}
      {spoken ? <span className={SR_ONLY}>{spoken}</span> : null}
    </CountryFlag>
  );
}

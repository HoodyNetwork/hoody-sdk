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
  return (
    <CountryFlag code={code}>
      {words}
      {flag && country && country !== text ? <span className={SR_ONLY}>, {country}</span> : null}
    </CountryFlag>
  );
}

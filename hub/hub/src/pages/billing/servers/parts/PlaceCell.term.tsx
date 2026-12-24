// The Listings Location cell in the terminal: the country code (the terminal's flag), then the city with its tip, as
// on the web (PlaceCell.tsx).
import { InfoTip, countryFlag } from '@kit';
import { Box, Text } from '@term/prim';
import type * as Web from './PlaceCell';

/** The terminal measures the cell's own characters: the flag needs no pad (PlaceCell.tsx placeFitPad). */
export const placeFitPad: typeof Web.placeFitPad = () => 0;

export const placeCell: typeof Web.placeCell = ({ code, country, text, tip }) => {
  const flag = countryFlag(code);
  return !flag && !text ? null : (
    <Box dir="row" gap={1} shrink={1} minWidth={0}>
      {flag ? <Text sem={{ role: 'img', name: country }}>{flag}</Text> : null}
      {tip ? <InfoTip text={tip} subject={text}><Text truncate>{text}</Text></InfoTip> : <Text truncate>{text}</Text>}
    </Box>
  );
};

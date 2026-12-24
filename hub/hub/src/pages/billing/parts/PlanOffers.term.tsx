// The plans on sale in the terminal: one under the other, a blank row between two and, from 30 rows, a thin line. A shorter
// screen keeps that row for the plans, so both stand on 80x24. What is the same for all is said once, else with each plan:
// where they can run, right above the first, and how they are paid, under the last, before the line that closes the plans.
import { useShortScreen } from '@kit';
import { Box, Text, cellWidth } from '@term/prim';
import { Fragment } from 'react';
import type { PlanRegion } from '../plans-regions';
import type { T } from './Bits.pure';
import { Places, PlanOffer } from './PlanOffer';
import { OFFER_CELLS, offerPlaces, sharedNote, sharedPlaces } from './PlanOffer.pure';
import type * as Web from './PlanOffers';

/** The cells one line has on an 80 column screen: longer names of places give way to their codes and number. */
const LINE_CELLS = 76;

/** What parts two plans, and the plans from what follows: a blank row, and the line under it when there is room. */
const Gap = ({ short }: { short: boolean }) => (
  <Box dir="column" shrink={0} pad={{ top: 1 }}>{!short && <Box border={['top']} borderColour="line" height={1} shrink={0} />}</Box>
);

/** Where every plan can run, in one line, and that the place is picked in checkout. */
function PlacesLine({ t, places }: { t: T; places: readonly PlanRegion[] }) {
  const { inCountries } = offerPlaces(t, places);
  const pick = `· ${t('fit.atCheckout')}`;
  return (
    <Box dir="row" wrap gapX={1} shrink={0}>
      {cellWidth(inCountries) + 1 + cellWidth(pick) <= LINE_CELLS ? <Text>{inCountries}</Text> : <Places t={t} places={places} />}
      <Text colour="muted">{pick}</Text>
    </Box>
  );
}

/** Terminal PlanOffers: every plan's lines, with what is true of all of them around them. Nothing while no plan is read or on sale. */
export const PlanOffers: typeof Web.PlanOffers = ({ offers }) => {
  const short = useShortScreen();
  const [first] = offers;
  if (!first) return <></>;
  const note = sharedNote(offers.map((o) => o.price.note));
  const places = sharedPlaces(offers.map((o) => o.places));
  // Each plan has an amount of its own under its price ("$250.00 billed yearly"): on a short screen the places line takes
  // the blank row above it, so that what the last plan charges stands on the first screen with its price and button.
  const lift = short && places !== null && note === null && offers.length > 1;
  return (
    // One free cell at the end: the buttons do not touch the page's scrollbar.
    <Box dir="column" shrink={0} maxWidth={OFFER_CELLS} pad={{ right: 1 }} {...(lift ? { raw: { marginTop: -1 } } : {})}>
      {places && <PlacesLine t={first.t} places={places} />}
      {offers.map((o, i) => (
        <Fragment key={o.plan.id}>
          {i > 0 && <Gap short={short} />}
          <PlanOffer {...o} price={note === null ? o.price : { ...o.price, note: undefined }} places={places ? null : o.places} />
        </Fragment>
      ))}
      {note !== null && <Box shrink={0} pad={{ top: 1 }}><Text colour="muted">{note}</Text></Box>}
      {!short && <Gap short={short} />}
    </Box>
  );
};

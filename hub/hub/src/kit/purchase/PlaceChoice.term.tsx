// PlaceChoice in the terminal: the question, then every place as one radio row (nothing to open), Automatic first with
// where that is now. A full place is listed, off, with its word at the end of its line. One Tab stop: the arrows move and
// choose. PlaceFact: the one place there is, said in the same block.
import type * as Web from './PlaceChoice';
import { Box, Text } from '@term/prim';
import { RadioGroup } from '../forms/RadioGroup';
import { flagged } from '../format';
import { PlaceNote } from './PlaceNote';

export type { PlaceFactProps, PlaceOption, PlaceChoiceProps } from './PlaceChoice';

const nameOf = (p: Web.PlaceOption): string => flagged(p.code, p.country ? `${p.name}, ${p.country}` : p.name);

/** Terminal PlaceChoice: ask where it should be, one place per row. */
export const PlaceChoice: typeof Web.PlaceChoice = ({ question, hint, auto, places, value, onChange, fullLabel, note, unread, isDisabled }) => (
  <Box dir="column" shrink={0}>
    <Text colour="ink" bold>{question}</Text>
    {hint ? <Text colour="muted">{hint}</Text> : null}
    <RadioGroup<string>
      aria-label={question}
      value={value}
      onChange={onChange}
      isDisabled={isDisabled}
      options={[
        { value: auto.value, label: auto.name, description: auto.line },
        ...places.map((p) => ({ value: p.value, label: nameOf(p), ...(p.full ? { isDisabled: true, aside: { text: fullLabel } } : {}) })),
      ]}
    />
    <PlaceNote note={note} unread={unread} />
  </Box>
);

/** Terminal PlaceFact: say where it will be. */
export const PlaceFact: typeof Web.PlaceFact = ({ title, hint, place, fullLabel, note }) => (
  <Box dir="column" shrink={0}>
    <Text colour="ink" bold>{title}</Text>
    {hint ? <Text colour="muted">{hint}</Text> : null}
    <Text colour="ink">{place.full ? `${nameOf(place)} (${fullLabel})` : nameOf(place)}</Text>
    <PlaceNote note={note} />
  </Box>
);

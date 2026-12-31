// PlaceChoice: where the thing being bought will be, asked with the Hub's one dropdown (kit/pick). "Automatic" comes first
// and says which place it means now; then one row per place (flag, city, country). A full place stays in the list, off,
// and says why. Use it for a place that is chosen once and cannot be changed later; use PlacePick for a setting.
// PlaceFact: the same block when there is only one place: it is said, not asked.
// The page owns the words, the list and what a choice does. Nothing here knows a place the caller did not pass.
import { CountryFlag } from '../controls/CountryFlag';
import { Stack } from '../layouts/Stack';
import { Pick } from '../pick/Pick';
import { PickField } from '../pick/PickField';
import s from './PlaceChoice.module.css';
import { PlaceNote, type PlacesUnread } from './PlaceNote';

/** One place of the list. */
export interface PlaceOption {
  /** Stable id returned to the parent. */
  value: string;
  /** Two-letter country code, for the flag; '' draws none. */
  code: string;
  /** The place's name: the city, or the country when no city is named. */
  name: string;
  /** The country beside the city; leave it out when `name` already says it. */
  country?: string;
  /** No room there now: listed, off, with `fullLabel`. */
  full?: boolean;
}

export interface PlaceChoiceProps {
  /** The question above the field; it names it. */
  question: string;
  /** One line under the field: what to know before choosing. */
  hint?: string;
  /** The first choice, which leaves the place to Hoody. `line` says which place that is now. */
  auto: { value: string; name: string; line?: string };
  /** The places, in the order they show. */
  places: readonly PlaceOption[];
  /** The chosen value: `auto.value` or a place's. */
  value: string;
  /** Receives the value of the row the person picked; never a full place's. */
  onChange: (value: string) => void;
  /** The word on a full place. */
  fullLabel: string;
  /** Why a full place can't be picked, in its row ("New York has no room right now. Choose another."); without it the row
   *  says `fullLabel`. The terminal says `fullLabel` on the line, and the arrows pass over it. */
  fullWhy?: (place: PlaceOption) => string;
  /** What the page has to say about the choice (a choice that was put back, a place that filled up), under the field. */
  note?: string;
  /** The list could not be read: said under the field, with a Retry. */
  unread?: PlacesUnread;
  /** Locks the whole choice. */
  isDisabled?: boolean;
}

export interface PlaceFactProps {
  /** The words above the place ("Your server's location"); they name the group. */
  title: string;
  /** One line under it. */
  hint?: string;
  /** The one place. */
  place: PlaceOption;
  /** The word on it when it is full. */
  fullLabel: string;
  /** What the page has to say about it, under the place. */
  note?: string;
}

/** Ask where it should be. */
export function PlaceChoice({ question, hint, auto, places, value, onChange, fullLabel, fullWhy, note, unread, isDisabled }: PlaceChoiceProps) {
  return (
    <Stack gap={2}>
      <PickField label={question} description={hint}>
        {(field) => (
          <Pick
            {...field}
            plain
            sign="map"
            fieldBits={[]}
            isDisabled={isDisabled}
            value={value}
            onChange={onChange}
            rows={[
              { id: auto.value, name: auto.name, ...(auto.line ? { line: auto.line } : {}) },
              ...places.map((p) => ({
                id: p.value,
                name: p.name,
                ...(p.code ? { flag: p.code } : {}),
                ...(p.country ? { bits: [{ text: p.country }], keywords: [p.country] } : {}),
                ...(p.full ? { disabledReason: fullWhy?.(p) ?? fullLabel } : {}),
              })),
            ]}
          />
        )}
      </PickField>
      <PlaceNote note={note} unread={unread} />
    </Stack>
  );
}

/** Say where it will be, when there is only one place. */
export function PlaceFact({ title, hint, place, fullLabel, note }: PlaceFactProps) {
  return (
    <Stack gap={2}>
      <div role="group" aria-label={title}>
        <PickField label={title} description={hint}>
          {() => (
            <div className={s.row} data-full={place.full || undefined}>
              <span className={s.flag} aria-hidden="true"><CountryFlag code={place.code} /></span>
              <span className={s.text}>
                <bdi className={s.name}>{place.name}</bdi>
                {place.country && <bdi className={s.country}>{place.country}</bdi>}
              </span>
              {place.full && <span className={s.full}>{fullLabel}</span>}
            </div>
          )}
        </PickField>
      </div>
      <PlaceNote note={note} />
    </Stack>
  );
}

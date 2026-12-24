// PlaceChoice: where the thing being bought will be, as a question with every place in view. "Automatic" comes first and
// says which place it means now; then one row per place (flag, city, country). A full place stays in view, off, and says
// so. Use it for a place that is chosen once and cannot be changed later; use Select for a setting.
// PlaceFact: the same block when there is only one place: it is said, not asked.
// The page owns the words, the list and what a choice does. Nothing here knows a place the caller did not pass.
import { type ReactNode, useId, useState } from 'react';
import { CountryFlag } from '../controls/CountryFlag';
import { FormSection } from '../forms/FormSection';
import { useFieldLock } from '../forms/lock';
import { Icon } from '../icons';
import s from './PlaceChoice.module.css';
import { PlaceNote, type PlacesUnread } from './PlaceNote';
import { cityAndCountry } from './placeWords';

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
  /** The question above the rows; it names the group. */
  question: string;
  /** One line under the question: what to know before choosing. */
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
  /** What a press on a full place answers, in its row ("New York has no room right now. Choose another."); it chooses
   *  nothing. The terminal has no such press: its word is on the line, and the arrows pass over it. */
  fullWhy?: (place: PlaceOption) => string;
  /** What the page has to say about the choice (a choice that was put back, a place that filled up), under the rows. */
  note?: string;
  /** The list could not be read: said under the rows, with a Retry. */
  unread?: PlacesUnread;
  /** Locks the whole choice. */
  isDisabled?: boolean;
}

export interface PlaceFactProps {
  /** The words above the place ("Your server's location"); they name the group. */
  title: string;
  /** One line under them. */
  hint?: string;
  /** The one place. */
  place: PlaceOption;
  /** The word on it when it is full. */
  fullLabel: string;
  /** What the page has to say about it, under the place. */
  note?: string;
}

/** The name a radio is read by: "Frankfurt, Germany". */
const spoken = (p: PlaceOption): string => (p.country ? cityAndCountry(p.name, p.country) : p.name);

const PlaceText = ({ p, children }: { p: PlaceOption; children?: ReactNode }) => (
  <>
    <span className={s.flag} aria-hidden="true"><CountryFlag code={p.code} /></span>
    <span className={s.text}>
      <bdi className={s.name}>{p.name}</bdi>
      {p.country && <bdi className={s.country}>{p.country}</bdi>}
      {children}
    </span>
  </>
);

/** Ask where it should be, with every place in view. */
export function PlaceChoice({ question, hint, auto, places, value, onChange, fullLabel, fullWhy, note, unread, isDisabled }: PlaceChoiceProps) {
  const id = useId();
  const locked = useFieldLock(isDisabled);
  // The full place that was pressed last, and what was chosen then: another choice takes its answer away.
  const [asked, setAsked] = useState<{ place: string; chosen: string } | null>(null);
  const choose = (v: string) => {
    setAsked(null);
    onChange(v);
  };
  return (
    // The form's own titled group: every choice of a purchase, and every form, names its parts alike. It is the radio
    // group itself, so the question and the hint are read together on the way into the rows.
    <FormSection title={question} description={hint} choice={locked ? 'off' : 'on'}>
      <div className={s.rows}>
        <label className={s.row} data-selected={value === auto.value || undefined} data-off={locked || undefined}>
          <input
            type="radio"
            name={id}
            value={auto.value}
            aria-label={auto.name}
            aria-describedby={auto.line ? `${id}-auto` : undefined}
            checked={value === auto.value}
            disabled={locked}
            onChange={() => choose(auto.value)}
          />
          <span className={s.flag} aria-hidden="true"><Icon name="globe" /></span>
          <span className={s.auto}>
            <span className={s.name}>{auto.name}</span>
            {auto.line && <span id={`${id}-auto`} className={s.line}>{auto.line}</span>}
          </span>
        </label>
        {places.map((p, i) => (
          <label
            key={p.value}
            className={s.row}
            data-selected={value === p.value || undefined}
            data-full={p.full || undefined}
            data-off={locked || p.full || undefined}
          >
            <input
              type="radio"
              name={id}
              value={p.value}
              aria-label={spoken(p)}
              aria-describedby={p.full ? `${id}-full-${i}` : undefined}
              checked={value === p.value}
              // A full place is off, but never `disabled`: a press or an arrow key on it says why. And were the chosen one
              // disabled once it fills, Tab would skip the whole group (a browser stops only at the checked radio).
              disabled={locked}
              aria-disabled={p.full || undefined}
              onChange={() => (p.full ? setAsked({ place: p.value, chosen: value }) : choose(p.value))}
            />
            <PlaceText p={p}>
              {/* Always there on a full place, so a screen reader hears it when it fills. */}
              {p.full && fullWhy && <span role="status" className={s.why}>{asked?.place === p.value && asked.chosen === value ? fullWhy(p) : ''}</span>}
            </PlaceText>
            {p.full && <span id={`${id}-full-${i}`} className={s.full}>{fullLabel}</span>}
          </label>
        ))}
      </div>
      <PlaceNote note={note} unread={unread} />
    </FormSection>
  );
}

/** Say where it will be, when there is only one place. */
export function PlaceFact({ title, hint, place, fullLabel, note }: PlaceFactProps) {
  return (
    <FormSection title={title} description={hint}>
      <div className={s.rows}>
        <div className={s.row} data-full={place.full || undefined}>
          <PlaceText p={place} />
          {place.full && <span className={s.full}>{fullLabel}</span>}
        </div>
      </div>
      <PlaceNote note={note} />
    </FormSection>
  );
}

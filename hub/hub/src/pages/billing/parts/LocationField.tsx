// Buy a plan's place: "Where should your server be?", asked right under what is bought and before the price, because a
// server never moves. Automatic (the default) says which place it means right now; then the plan's own locations, every
// one in view, one with no room for the plan now off and marked Full. Under the rows: why it is back on Automatic, or
// what is wrong with the choice; the price says which place was chosen. A plan with one location says it, without asking.
// After a refusal the field adds no line of its own (the refusal's Band says it). A list that cannot be read says so and
// leaves Automatic (and a choice already made) with a Retry: it never blocks the purchase.
import { PlaceChoice, PlaceFact, type PlaceOption, PurchaseItem, useFieldLock, useFocusInto, useStrings } from '@kit';
import { type MutableRefObject, useEffect, useRef } from 'react';
import { refusedHere } from '../logic';
import { type PaidPlace, type PaidRegion, placeName, placeParts } from '../plans-regions';
import strings from '../strings.en.json';
import buyStrings from './buy.strings.en.json';

/** The location chosen at checkout: its region code, its name in words and its country (for the flag). */
export interface LocChoice {
  code: string;
  name: string;
  country: string;
}

/** A purchase refused for its location (no room there, or anywhere for Automatic; or the location left the list). */
export const LOC_REFUSALS: ReadonlySet<string> = new Set(['loc.refusedFull', 'loc.refusedFullIn', 'loc.refusedAuto', 'loc.refusedUnknown']);

/** The values: Automatic, or a location of the list by its code (prefixed, so no code can read as Automatic). */
const LOC_AUTO = 'auto';
const locValue = (code: string): string => `r:${code}`;

/** A place as its row draws it: the city and its country; one name when only one is known or both say the same. */
function optionOf(r: PaidRegion): PlaceOption {
  const { city, country } = placeParts(r);
  const both = !!city && !!country;
  return { value: locValue(r.region), code: r.country, name: both ? city : placeName(r), ...(both ? { country } : {}), ...(r.available ? {} : { full: true }) };
}

export interface LocationFieldProps {
  value: LocChoice | null;
  onChange: (next: LocChoice | null) => void;
  read: { data?: PaidRegion[]; isPending: boolean; isFetching: boolean; isError: boolean; error: unknown; refetch: () => unknown };
  /** The quote's place: with Automatic, where the server would be placed right now. */
  place: PaidPlace | null;
  note: 'dropped' | 'reset' | null;
  /** The purchase (or its price read) was just refused for the location shown: the Band says it, the field adds nothing. */
  refused: boolean;
  /** Set to "move the focus to the choice shown" (the picked radio). */
  focusRef: MutableRefObject<(() => void) | null>;
  disabled: boolean;
}

/** The place on a page that sends no payment (the one-file Hub): it is chosen where the purchase is made, so
 *  nothing is asked here. It says how many places there are to choose from, or the one there is; while the list is not
 *  read, only where to choose. */
export function LocationAtCheckout({ read }: Pick<LocationFieldProps, 'read'>) {
  const { label, name, note } = usePlaceAtCheckout(read);
  return <PurchaseItem label={label} icon="globe" name={name}>{note}</PurchaseItem>;
}

/** The words of LocationAtCheckout: the one-file Hub's plate and the terminal's table (PlanTable) say the same. */
export function usePlaceAtCheckout(read: LocationFieldProps['read']): { label: string; name: string; note: string | null } {
  const t = useStrings(strings);
  const tb = useStrings(buyStrings);
  const list = read.isError ? [] : (read.data ?? []);
  const room = list.filter((r) => r.available).length;
  return {
    label: tb('where.label'),
    name: list.length === 1 ? placeName(list[0]!) : room > 0 ? tb('where.count', { count: room }) : t('loc.atCheckout'),
    note: list.length > 0 && room === 0 ? t('plans.regionsFull') : null,
  };
}

/** Ask where a new server should be. */
export function LocationField({ value, onChange, read, place, note, refused, focusRef, disabled }: LocationFieldProps) {
  const t = useStrings(strings);
  const tb = useStrings(buyStrings);
  // A failed read offers no location (an earlier answer may be stale); the choice already made stays selectable.
  const list = read.isError ? [] : (read.data ?? []);
  const picked = value ? (list.find((r) => r.region === value.code) ?? null) : null;
  const allFull = !read.isError && list.length > 0 && !list.some((r) => r.available);
  const autoNow = !value && !refused && place ? t('loc.autoNow', { place: placeName(place) }) : null;
  const places: PlaceOption[] = [
    ...(value && !picked ? [{ value: locValue(value.code), code: value.country, name: value.name }] : []),
    ...list.map(optionOf),
  ];
  const choose = (v: string) => {
    if (v === LOC_AUTO) return onChange(null);
    const r = list.find((x) => locValue(x.region) === v);
    // A location with no room is listed, never taken: whatever hands its value over, the choice stays as it was.
    if (r && !r.available) return;
    if (r) return onChange({ code: r.region, name: placeName(r), country: r.country });
    // The kept choice the list does not hold (it could not be read).
    if (value && locValue(value.code) === v) onChange(value);
  };
  // One location, and the price names no other: nothing to choose, so it is said. What is sent stays as it was
  // (Automatic, or the choice already made). A choice that was just put back keeps the question, which its line is about.
  const one = !read.isPending && !read.isError && list.length === 1 ? list[0]! : null;
  const only = one && (!value || value.code === one.region) && (!place || place.region === one.region) && (value || !note) ? one : null;
  const box = useRef<HTMLDivElement>(null);
  // A focus asked for while the field is still off (the refusal lands while the send still locks the form) waits until
  // it is on.
  const off = useFieldLock(disabled);
  const wantFocus = useRef(false);
  const focusInto = useFocusInto();
  const focusNow = () => {
    // The picked radio (the refused place), else the first one that is on.
    const on = Array.from(box.current?.querySelectorAll<HTMLInputElement>('input[type="radio"]') ?? []).filter((r) => !r.disabled);
    // One location: the block that says it, so the next key goes on from there.
    const el = on.find((r) => r.checked) ?? on[0] ?? (only ? box.current : null);
    if (el) el.focus();
    // The terminal's radios are no inputs: its focus scope finds the group.
    else focusInto(box.current);
    // Taken when the document says so; a host without one (the terminal's nodes have no ownerDocument) took it.
    const doc = (el ?? box.current)?.ownerDocument;
    wantFocus.current = !!doc && (!el || doc.activeElement !== el);
  };
  useEffect(() => {
    focusRef.current = focusNow;
    if (wantFocus.current && !off) focusNow();
  });
  useEffect(
    () => () => {
      focusRef.current = null;
    },
    [focusRef],
  );
  // What the price read answered for, when it is another place than the one chosen: the line says what the answer
  // says, never that the server will be in the chosen one.
  const elsewhere = value && place && place.region !== value.code ? place : null;
  const said = value
    ? refused
      ? null
      : picked && !picked.available
        ? t('loc.fullNow')
        : elsewhere
          ? t('loc.answerSays', { place: placeName(elsewhere) })
          : null
    : read.isPending && !read.isError
      ? t('loc.loading')
      : note
        ? t(note === 'reset' ? 'loc.reset' : 'loc.dropped')
        : allFull
          ? t('plans.regionsFull')
          : null;
  if (only)
    return (
      <div key="one" ref={box} tabIndex={-1}>
        <PlaceFact title={tb('where.one')} hint={tb('where.fixed')} place={optionOf(only)} fullLabel={t('loc.full')} note={said ?? undefined} />
      </div>
    );
  return (
    <div key="many" ref={box}>
      <PlaceChoice
        question={tb('where.question')}
        hint={tb('where.fixed')}
        // Every place full: Automatic promises no room under its name (the line under the rows says none has room).
        auto={{ value: LOC_AUTO, name: tb('where.auto'), ...(allFull || read.isError ? {} : { line: autoNow ?? t('loc.autoHelp') }) }}
        places={places}
        value={value ? locValue(value.code) : LOC_AUTO}
        onChange={choose}
        fullLabel={t('loc.full')}
        fullWhy={(p) => t('loc.noRoomIn', { place: p.name })}
        isDisabled={disabled}
        note={said ?? undefined}
        {...(read.isError
          ? {
              unread: {
                text: t('loc.listErr'),
                error: read.error,
                retryLabel: t('action.tryAgain'),
                ...(refusedHere(read.error) ? {} : { onRetry: () => void read.refetch() }),
              },
            }
          : {})}
      />
    </div>
  );
}

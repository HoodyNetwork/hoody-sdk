// What a flag says of its place, for the kit's two flags (CountryFlag, PickFlag): the words, and the tip that shows them.
import type { ReactNode } from 'react';
import { useShellData } from '../../shell/context';
import { type HoverTip, useHoverTip } from '../overlays/hoverTip';
import { placeLine } from '../purchase/placeWords';

export interface FlagPlace {
  /** The place in words ("Ashburn, US East", from `placeLine`); '' says nothing. */
  place?: string | undefined;
  /** The full id of the computer the flag belongs to: its place comes from the Hub's own list, with no request. Where the
   *  caller holds the computer's own facts, `place` is better: the list may not reach that far. */
  computer?: string | undefined;
  /** For a flag inside a link or a button: that element names this id in its `aria-describedby`, and the flag is no part of its name. */
  id?: string | undefined;
}

export interface FlagTip {
  on: Omit<HoverTip<HTMLSpanElement>['on'], 'aria-description'> & { role?: 'img'; 'aria-label'?: string; 'aria-hidden'?: true };
  /** Drawn beside the flag: the tip, and with an `id` the hidden words it names. */
  tip: ReactNode;
}

/** The flag in the head or row of a list, in that list's own size. Without `place` it is only drawn (a card says it). */
export function ListFlag({ flag, place, id, className }: { flag: string; place?: string | undefined; id: string; className?: string | undefined }) {
  const { on, tip } = useFlagPlace(flag, { place, id }, !place);
  return <><span className={className} {...on}>{flag}</span>{tip}</>;
}

/** `silent`: the place stands beside the flag, or a card says it. */
export function useFlagPlace(code: unknown, { place, computer, id }: FlagPlace, silent: boolean, label?: string): FlagTip {
  const { computers } = useShellData();
  const at = computer ? computers.find((c) => c.id === computer) : undefined;
  const words = silent ? '' : label ?? place ?? at?.place ?? placeLine({ city: at?.server?.city, country: code });
  const { on, tip } = useHoverTip<HTMLSpanElement>(words || undefined, { host: true });
  // The words are the flag's name already; a description would say them twice.
  const { 'aria-description': _, ...events } = on;
  const named = !words || id ? { 'aria-hidden': true as const } : { role: 'img' as const, 'aria-label': words };
  return { on: { ...events, ...named }, tip: id && words ? <><span id={id} hidden>{words}</span>{tip}</> : tip };
}

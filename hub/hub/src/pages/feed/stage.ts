// What stands beside the question (on a phone above it): the draft the card is about, or the part of the Map the question
// belongs to, or what is being written now. Pure: no React, no request.
import type { Shown } from './deck';
import type { Card, Made, Place, Progress, Working } from './types';
import { currentOf, hasText } from './versions';

export type RowState = 'open' | 'decided' | 'made' | 'inWork';

export interface PartRow {
  /** The place's id; '' for a question that has no place on the Map yet. */
  id: string;
  question: string;
  state: RowState;
  /** What was decided, whole; and what a row shows of it. */
  value: string;
  short: string;
  forYou: boolean;
  now: boolean;
}

export interface OtherArea {
  area: string;
  decided: number;
  total: number;
  rows: PartRow[];
}

export interface MapPart {
  area: string;
  decided: number;
  /** A question the Map does not hold yet is one of them. */
  rows: PartRow[];
  others: OtherArea[];
}

export type StageShows =
  | { type: 'draft'; made: Made }
  | { type: 'part'; part: MapPart }
  /** Nothing is decided and nothing is made: what is being written now. */
  | { type: 'writing' };

/** Its text exists and it is not one the person turned down. */
const canShow = (m: Made): boolean => hasText(m) && m.state !== 'rejected';
/** The page to look at: the newest one there is. */
export const pageOf = (made: readonly Made[] | undefined): Made | undefined => currentOf(made ?? [], (m) => canShow(m) && m.kind === 'page').sort((a, b) => b.at - a.at)[0];
/** What came out of the answers last, of whatever kind: its beginning stands beside every question. */
export const newestMade = (made: readonly Made[] | undefined): Made | undefined => currentOf(made ?? [], canShow).sort((a, b) => b.at - a.at)[0];
const isDone = (p: Place): boolean => p.state !== 'open';
/** "Decided" is only what the person decided: not what was made, and not what was answered for them. */
const byPerson = (p: Place): boolean => p.state === 'decided';
const areasOf = (places: readonly Place[]): string[] => [...new Set(places.map((p) => p.area))];

/** The question a part of the Map is drawn for. */
export interface Asked {
  /** '': it stands under no area and is counted nowhere. Nothing is guessed from its title or from what it rests on. */
  place: string;
  title: string;
  /** The area the agent names, for a place the Map does not hold yet. */
  area: string;
}

/** The area that is drawn: that of the question's place, else the first one with open places. */
export function areaOf(places: readonly Place[], asked: Asked | null): string | null {
  const own = asked?.place ? places.find((p) => p.id === asked.place)?.area ?? asked.area : '';
  return own || ((places.find((p) => !isDone(p)) ?? places[0])?.area ?? null);
}

/** Where a card stands: "Refills, 3 of 7", counted by mapPartOf, so it is always the number that stands beside the card. The
 *  one the agent sent with the card is as old as the card, which can wait through several answers: only its area is used.
 *  Until the Map was read there is no number. null: it stands under no area. */
export function progressOf(card: Pick<Card, 'progress' | 'place'>, places: readonly Place[] | undefined): Progress | { area: string; total?: undefined } | null {
  if (card.place === '') return null;
  const area = places?.find((p) => p.id === card.place)?.area ?? card.progress?.area ?? '';
  if (area === '') return null;
  const part = places && mapPartOf(places, { place: card.place, title: '', area }, []);
  return part ? { area, done: part.decided, total: part.rows.length } : { area };
}

export function mapPartOf(places: readonly Place[], asked: Asked | null, working: readonly Working[]): MapPart | null {
  const area = areaOf(places, asked);
  if (area === null) return null;
  // An ignored one counts neither as decided nor as open.
  const mine = places.filter((p) => p.area === area && p.state !== 'ignored');
  const rowOf = (p: Place): PartRow => ({
    id: p.id, question: p.question, value: p.value, short: p.short || p.value, forYou: p.state === 'for_you', now: asked !== null && p.id === asked.place,
    state: p.state === 'made' ? 'made' : isDone(p) ? 'decided' : working.some((w) => w.made !== '' && w.made === p.id) ? 'inWork' : 'open',
  });
  const rows = mine.map(rowOf);
  // A place the Map does not hold yet stands there as the last one of its area.
  if (asked?.place && asked.area === area && !rows.some((r) => r.now)) rows.push({ id: '', question: asked.title, state: 'open', value: '', short: '', forYou: false, now: true });
  return {
    area,
    decided: mine.filter(byPerson).length,
    rows,
    others: areasOf(places).filter((a) => a !== area).map((a) => {
      const of = places.filter((p) => p.area === a);
      return { area: a, decided: of.filter(byPerson).length, total: of.length, rows: of.map(rowOf) };
    }),
  };
}

/** Which whole rows have room, as a run from `from` up to `to`: the one at `at` is always among them, then its neighbours in
 *  turn, the one after it first. `last` is the height of a line that is needed as soon as one is left out. */
export function fitRows(heights: readonly number[], at: number, space: number, last = 0): { from: number; to: number; used: number } {
  const all = heights.reduce((a, b) => a + b, 0);
  if (all <= space) return { from: 0, to: heights.length, used: all };
  let from = Math.max(0, Math.min(at, heights.length - 1));
  let to = from + 1;
  let used = (heights[from] ?? 0) + last;
  for (let down = true, stuck = 0; stuck < 2; down = !down) {
    const h = down ? heights[to] : heights[from - 1];
    if (h === undefined || used + h > space) {
      stuck++;
      continue;
    }
    stuck = 0;
    used += h;
    if (down) to++;
    else from--;
  }
  return { from, to, used };
}

/** A text below its own title: a first heading that says the title once more is left out. */
export function belowTitle(text: string, title: string): string {
  const first = /^\s*#{1,3}[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/.exec(text);
  return first?.[1]?.toLowerCase() === title.trim().toLowerCase() ? text.slice(first[0].length) : text;
}

/** How many of the other areas, in the order of the Map, have room with all their rows, one below the other, when the rest keep
 *  only their number, one row each below them (`line` high). Whole areas only. -1: not even the numbers have room. */
export function fitAreas(heights: readonly number[], space: number, gap: number, line: number): number {
  for (let open = heights.length; open >= 0; open--) {
    const rest = heights.length - open;
    const blocks = [...heights.slice(0, open), ...(rest > 0 ? [rest * line] : [])];
    if (blocks.reduce((a, b) => a + b, 0) + gap * Math.max(0, blocks.length - 1) <= space) return open;
  }
  return -1;
}

const askedOf = (c: Card): Asked | null => (c.kind === 'question' ? { place: c.place, title: c.title, area: c.progress?.area ?? '' } : null);

export function stageOf(shown: Shown | null, places: readonly Place[] | undefined, made: readonly Made[] | undefined, working: readonly Working[]): StageShows | null {
  if (!shown) return null;
  const things = currentOf(made ?? [], canShow);
  if (shown.type === 'own') {
    const { own } = shown;
    if (own.kind === 'exists' && own.made[0]) return { type: 'draft', made: own.made[0] };
    // As it lies now: an answer given meanwhile can have made it out of date.
    if (own.kind === 'new') return { type: 'draft', made: made?.find((m) => m.id === own.made.id) ?? own.made };
    if (own.kind === 'writing') return { type: 'writing' };
    const part = places && mapPartOf(places, own.kind === 'open' ? { place: own.place.id, title: own.place.question, area: own.place.area } : null, working);
    return part ? { type: 'part', part } : { type: 'writing' };
  }
  const { card } = shown;
  // The thing this card is about, also when it was turned down a moment ago.
  const about = card.made ? (made ?? []).find((m) => m.id === card.made && hasText(m)) : undefined;
  if (about) return { type: 'draft', made: about };
  const rests = card.place ? things.filter((m) => m.restsOn.includes(card.place)).sort((a, b) => b.at - a.at)[0] : undefined;
  if (rests) return { type: 'draft', made: rests };
  // Until the Map was read nothing is said about it.
  if (!places) return null;
  const part = mapPartOf(places, askedOf(card), working);
  if (!part || (card.kind !== 'question' && things.length === 0 && !places.some(isDone))) return { type: 'writing' };
  return { type: 'part', part };
}

/** The places decided so far, the newest first. */
export const newestOf = (places: readonly Place[] | undefined): Place[] => (places ?? []).filter((p) => p.state === 'decided' && p.value !== '').sort((a, b) => b.at - a.at);

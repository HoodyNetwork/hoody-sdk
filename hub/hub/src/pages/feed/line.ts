// The line of cards somebody scrolls through: which card stands where. Pure: no React, no request; the deck keeps the cards and
// the answers, the page says what is seen.
//
// Two rules, and nothing else:
//   - What was seen stays where it stood, for as long as the account is here. Nothing is put in between, nothing is taken out,
//     so scrolling back always finds the same cards. The card whose edge looks in stays as well, unless the agent puts it away.
//   - What nobody has seen yet follows the agent's order: a new card that knows an answer stands behind the edge. A card goes only
//     when the agent says that it is put away (`withdrawn`), or when it was answered. That a page does not name it says nothing:
//     while the agent compares the cards with what the Bot has answered, it names the first two alone.
import { withAdvice, withSheet, type Deck, type DeckState } from './deck';
import { typedFor } from './own';
import type { Card } from './types';

/** One place in the line. A card that was left for later and came back stands in two; its answer counts for both. */
export interface Stop { key: string; card: Card }

/** The cards that wait, in the agent's order. */
export function waitingIn({ shown, stock, order }: Pick<DeckState, 'shown' | 'stock' | 'order'>): readonly Card[] {
  const all = shown?.type === 'card' && shown.settled === null ? [shown.card, ...stock] : [...stock];
  return all.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

export interface Arranging {
  /** So many places from the first one stay as they are. */
  fixed: number;
  /** Whether a card that stood there so often already is due once more. */
  isDue: (id: string, been: number) => boolean;
  /** Answered, left for later or put away: it does not stand among those to come. */
  drops: (id: string) => boolean;
}
/** The line with what waits now behind the places that stay, and behind that what the agent did not name this time. The same line
 *  when nothing changes. */
export function arrange(stops: readonly Stop[], waiting: readonly Card[], { fixed, isDue, drops }: Arranging): readonly Stop[] {
  const stay = stops.slice(0, Math.max(0, fixed));
  const times = new Map<string, number>();
  for (const { card } of stay) times.set(card.id, (times.get(card.id) ?? 0) + 1);
  const next = waiting.flatMap((card): Stop[] => {
    const been = times.get(card.id) ?? 0;
    return been > 0 && !isDue(card.id, been) ? [] : [{ key: `${card.id}/${been}`, card }];
  });
  const named = new Set(next.map((x) => x.key));
  const all = [...stay, ...next, ...stops.slice(stay.length).filter((x) => !named.has(x.key) && !drops(x.card.id))];
  return all.length === stops.length && all.every((x, i) => x.key === stops[i]?.key && x.card === stops[i].card) ? stops : all;
}

export interface LineState {
  stops: readonly Stop[];
  /** The place the page came to rest on. One behind the last: no card is there yet. */
  at: number;
}

export interface Line {
  state(): LineState;
  subscribe(l: () => void): () => void;
  /** Somebody comes to the page. It opens at the first card that is not dealt with, and what was finished meanwhile stands
   *  before it, also when the news of it comes a moment later: until `settles`, or until they do something. */
  open(): void;
  settles(): void;
  /** More than the edge of the places up to this one was seen. The edge of the one behind it is seen as well. */
  sees(place: number): void;
  /** The cards before this place were gone past: whoever has no answer is left for later. */
  passes(place: number): void;
  /** Somebody goes to this place because a line of the page led there ("Show it"). What stands on the way was not gone past: it stays
   *  open, until they rest on it and go on. */
  leads(place: number): void;
  rests(place: number): void;
}

/** `bot`: only the cards of this one stand in it (beside its chat, and on the page when it is open). What was answered there counts here
 *  as well: the deck is the same. `takesLoose`: also those that name no Bot, as a finished draft does. */
export function createLine(deck: Deck, bot?: string, takesLoose = false): Line {
  let st: LineState = { stops: [], at: 0 };
  let seen = -1;
  let isFresh = false;
  /** The Feed these cards are of, by its birth: one that was deleted and made again begins a new line. */
  let born = 0;
  /** The cards before this place were gone past. */
  let past = 0;
  /** Cards that were seen and put away. None of them is gone for good: one that was only put off comes again under the same name. */
  const away = new Set<string>();
  /** How often each card was left for later and came back, as far as it was dealt with here. */
  const known = new Map<string, number>();
  /** Cards that are due once more: how often they stood in the line then. Seen again they stand there once more, and are no longer
   *  due; so the same news twice changes nothing. */
  const due = new Map<string, number>();
  /** The cards that were answered, ignored or gone past when this was looked at last. */
  let dealt: ReadonlySet<string> = new Set();
  /** The card whose answer was just taken back: it is open where it stands, and the page is on its way there. What is moved over on
   *  that way is not gone past. */
  let reopened = '';
  /** The answers whose files did not arrive and whose card somebody has rested on since: it said so there. Until then such a card is
   *  not gone past, also when the page went on from it by itself. */
  const read = new Set<string>();
  const isUnread = (id: string): boolean => {
    const lost = deck.state().unfiled[id];
    return lost !== undefined && !read.has(lost.key);
  };
  /** Cards that were open when a line of the page led past them. */
  const kept = new Set<string>();
  const listeners = new Set<() => void>();
  const set = (next: Partial<LineState>): void => {
    st = { ...st, ...next };
    for (const l of [...listeners]) l();
  };
  /** Answered, left for later or put away by the agent. */
  const isDealtWith = (id: string): boolean => deck.state().given[id] !== undefined || deck.state().gone.includes(id);
  /** It was gone past, and it waits: it comes once more. Where it stands before somebody still, it is open there again. */
  const comes = (id: string): void => {
    if (st.stops.findLastIndex((x) => x.card.id === id) < past) due.set(id, st.stops.filter((x) => x.card.id === id).length);
  };
  const look = (): void => {
    const { feed, again, gone } = deck.state();
    const before = st.stops;
    const isAnother = feed !== null && born !== 0 && feed.createdAt !== born;
    if (feed) {
      if (isAnother) {
        seen = -1;
        past = 0;
        reopened = '';
        dealt = new Set();
        for (const old of [away, known, due, kept]) old.clear();
        st = { stops: [], at: 0 };
      }
      born = feed.createdAt;
    }
    const here = st.stops[st.at]?.card.id;
    // An answer, or words somebody is writing: their card stays where it is.
    if (here !== undefined && (isDealtWith(here) || typedFor(here) !== null)) isFresh = false;
    // A request for a yes goes before everything else that waits: the agent puts it second, for it does not know what is on the screen.
    const mine = waitingIn(deck.state()).filter((c) => bot === undefined || c.bot === bot || (takesLoose && c.bot === ''));
    const waiting = [...mine.filter((c) => c.kind === 'approval'), ...mine.filter((c) => c.kind !== 'approval')];
    for (const { card } of st.stops.slice(0, seen + 1)) if (gone.includes(card.id)) away.add(card.id);
    // An Undo: it was dealt with, waits again, and the agent did not bring it back. It is open in its old place and in no other, and
    // whatever stands from there on was not gone past any more.
    for (const { id } of waiting) {
      const place = st.stops.findLastIndex((x) => x.card.id === id);
      if (place < 0 || place >= past || !dealt.has(id) || isDealtWith(id) || (again[id] ?? 0) > (known.get(id) ?? 0)) continue;
      past = place;
      reopened = id;
    }
    dealt = new Set(Object.keys(deck.state().given));
    for (const { id } of waiting) {
      const times = again[id] ?? 0;
      const isBack = times > (known.get(id) ?? 0);
      known.set(id, times);
      if (away.delete(id) || isBack) comes(id);
    }
    // What the Bot has finished, or asks back, comes right behind the card on the screen: the edge that is seen there makes room. Only
    // where the agent has it so far in front, and never twice.
    // A request for the person's yes is news as well: work stands still until it is given.
    const isBots = (c: Card): boolean => c.kind === 'approval' || (c.from === 'bot' && (c.kind === 'outcome' || c.kind === 'question'));
    const isNews = waiting.slice(0, waiting.findIndex((c) => c.id === here) + 2).some((c) => isBots(c) && !st.stops.slice(0, seen + 2).some((x) => x.card.id === c.id));
    const edge = st.stops[seen + 1];
    // For a yes even something of the Bot makes room there.
    const isAsked = waiting[0]?.kind === 'approval' && edge?.card.kind !== 'approval' && !st.stops.slice(0, seen + 2).some((x) => x.card.id === waiting[0]?.id);
    const fixed = isFresh ? st.at : edge && !isDealtWith(edge.card.id) && !isAsked && !(isNews && !isBots(edge.card)) ? seen + 2 : seen + 1;
    // One that waits takes in what is finished meanwhile, as a further quiet line: it is always shown as the agent has it now. Also on
    // the screen, where the agent does not know yet that it is there: else that result would be seen nowhere.
    // A question keeps its words: only its sheet can be a newer one, and the suggested answer somebody asked for comes to it.
    const newest = ({ card }: Stop): Card => {
      const now = waiting.find((c) => c.id === card.id);
      return now?.kind === 'outcome' ? now : withAdvice(withSheet(card, now), now);
    };
    if (st.stops.some((x, i) => i >= st.at && newest(x) !== x.card)) st = { ...st, stops: st.stops.map((x, i) => (i >= st.at ? { ...x, card: newest(x) } : x)) };
    const put = (): readonly Stop[] => arrange(st.stops, waiting, { fixed, isDue: (id, been) => due.get(id) === been, drops: isDealtWith });
    let stops = put();
    // Never an end while the agent has a card that waits, whatever became of it here.
    const left = stops.length <= st.at + 1 ? waiting.filter((c) => !isDealtWith(c.id) && c.id !== st.stops[st.at]?.card.id) : [];
    if (left.length > 0) {
      for (const { id } of left) comes(id);
      stops = put();
    }
    if (stops !== before) set({ stops });
  };
  const passes = (place: number): void => {
    isFresh = false;
    const { stops } = st;
    // Never a negative end: slice would then count from the other side and put off cards nobody has seen.
    const back = stops.findLastIndex((x) => x.card.id === reopened);
    past = Math.max(0, back < 0 ? place : Math.min(place, back));
    for (const [i, { card }] of stops.slice(0, past).entries()) {
      // It stands further down once more: there it is still to come.
      if (!isDealtWith(card.id) && !isUnread(card.id) && !kept.has(card.id) && card.can.includes('skip') && !stops.slice(i + 1).some((x) => x.card.id === card.id)) deck.post(card, { kind: 'skip' });
    }
  };
  deck.subscribe(look);
  look();
  return {
    state: () => st,
    subscribe(l) {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    open() {
      let at = st.at;
      while (at < st.stops.length && isDealtWith(st.stops[at]!.card.id)) at++;
      seen = at;
      past = at;
      isFresh = true;
      set({ at });
      look();
    },
    settles() {
      isFresh = false;
    },
    sees(place) {
      seen = Math.max(seen, place);
    },
    passes,
    leads(place) {
      for (const { card } of st.stops.slice(st.at, place)) if (!isDealtWith(card.id)) kept.add(card.id);
    },
    rests(place) {
      kept.delete(st.stops[place]?.card.id ?? '');
      // Wherever the way there has ended, also when somebody stopped it: from now on going on counts again.
      reopened = '';
      if (place !== st.at) set({ at: place });
      passes(place);
      const lost = deck.state().unfiled[st.stops[place]?.card.id ?? ''];
      if (lost) read.add(lost.key);
      // What was left open on the way comes once more, soon and not only at the end. Nothing was put off that would make the deck speak.
      for (const id of kept) comes(id);
      if (kept.size > 0) look();
    },
  };
}

/** One line per deck, and one more for each Bot it is seen beside: it is there again after a look at another page. */
const lines = new WeakMap<Deck, Map<string, Line>>();
export function lineOf(deck: Deck, bot?: string, takesLoose = false): Line {
  const all = lines.get(deck) ?? new Map<string, Line>();
  lines.set(deck, all);
  // "Of nobody" ('') is one line, and "of all" (no `bot`) is another.
  const key = bot === undefined ? 'all' : `${takesLoose ? 'with' : 'only'} ${bot}`;
  const line = all.get(key) ?? createLine(deck, bot, takesLoose);
  all.set(key, line);
  return line;
}

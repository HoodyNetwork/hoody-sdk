// The deck: what lies on the device. The card on the screen, up to 8 waiting ones, those already seen in this visit, and
// the outbox of answers nobody has confirmed yet. Pure: no React, no request, no clock of its own. The clock, the key
// maker, the timer and the sender are handed in (DeckPorts), so every rule here has a test (deck.test.ts).
//
// The rules, in plain words:
//   - A press moves on at once, whatever the network does. The answer waits in the outbox.
//   - The outbox goes out one after the other, in the order pressed. An answer whose fate is unknown (no connection, a
//     time-out, a 5xx) goes out again with THE SAME Idempotency-Key. This is the one exception to the Hub's rule "never
//     send again blindly" (AGENTS.md, Unknown outcome): the agent gives the same key its first result again, so a second
//     send can never count twice. `resend` below is the only place it happens.
//   - A page of the agent replaces the stock, it is never appended. An older revision is ignored. The card on the screen
//     is never changed or taken away by it; a withdrawn one stays, without its answers, with Next.
//   - Skip decides nothing. When the stock is empty the deck makes a card itself, so there is always a next one. Such a
//     card decides nothing and sends nothing.
import type { NewCard } from './away';
import { isAnswered, isIgnored } from './ignore';
import { holdBack, type ToMeasure } from './measured';
import { keepTyped } from './own';
import { NOTICE_ANSWERS, type AnswerKind, type Card, type Feed, type FeedPage, type Item, type Led, type Made, type Place, type Problem, type Undone, type Working } from './types';
import { currentOf } from './versions';
import { goesOut, stillWaits } from './work';

/** How many waiting cards lie on the device (the agent never keeps more either). */
export const AHEAD = 8;
/** How many of them the agent is asked for: the one on the screen, the edge of the next, and enough for somebody who is quick. */
export const ASK_AHEAD = 5;
/** The waits before an answer goes out again; the last one repeats. */
export const RETRY_MS: readonly number[] = [1000, 2000, 5000, 15_000, 30_000];
/** How long a press the Bot does not hear of can be taken back; for the others the agent says when it goes out (`sends_at`). */
export const NOTED_MS = 5000;
/** Whether the agent takes this press back at all: of an answer to a notice it takes back nothing. */
const isTakenBack = (card: Pick<Card, 'kind'>, { kind }: Pick<Press, 'kind'>): boolean => card.kind !== 'notice' && !NOTICE_ANSWERS.includes(kind);
/** With so few cards behind the one on the screen the agent must hear what was gone past, to make new ones. */
const SHORT = 1;
/** How many seen cards one can go back to. */
const SEEN_MOST = 200;
/** How long a mark outlives the agent's yes: by then the Map was read again and says the same. */
export const MARK_MS = 5000;

export interface Press {
  kind: AnswerKind;
  choice?: string;
  text?: string;
  reason?: string;
  /** What the line on the next card says about it ("Vanilla"); '' says it by the kind alone. */
  value?: string;
  /** The other answer of the question was pressed on a finished thing: its id. `reason` then holds that answer, not one's own words. */
  instead?: string;
  /** The photos and files that go with it, as they lie ready at the Bot. */
  files?: readonly { id: string; name: string }[];
}

/** Why the files of an answer did not reach the Bot's folder: they were given up meanwhile, a file of that name lies there, or there is
 *  no folder. Nothing of the answer was booked, so its card is open again. */
export const FILE_TROUBLES = ['file_gone', 'file_exists', 'no_folder'] as const;
export type FileTrouble = (typeof FILE_TROUBLES)[number];
/** `files`: their names. */
export interface Unfiled { key: string; card: Card; why: FileTrouble; files: readonly string[] }

/** An answer given in the line of cards (post). `out`: on its way, or lost and going out again. `taken`: the agent has it. `late`:
 *  the same, and an Undo of it came too late. `refused`: the agent takes no answer to this card any more. A press of `skip` is no
 *  answer: the card was left for later. `before`: the card was ignored until then, and an Undo leaves it ignored. */
export interface Given {
  key: string;
  card: Card;
  press: Press;
  stands: 'out' | 'taken' | 'late' | 'refused';
  before?: Given;
}

export type Outgoing =
  /** `refused`: how many of its tries the agent plainly refused for a reason that passes. While that is all of them, nothing of it
   *  was booked, and an Undo only takes it out of the line. `held`: a card of the line that was left for later. It stands aside
   *  while the last answer can be taken back (canTakeBack). */
  | { type: 'answer'; key: string; card: Card; press: Press; revision: number; tries: number; refused?: number; notBefore: number; held?: true | undefined }
  /** Takes back the answer sent with `key`: waits its turn behind that answer. */
  | { type: 'undo'; key: string; card: Card; tries: number; notBefore: number };

/** What a send ended with. `page` null: taken, but the answer could not be read (the next news says the rest). `lost`:
 *  nobody knows whether it arrived. A refusal carries the agent's own code, and its reason (or the state of the card) when it
 *  gives one. */
export type Sent = { ok: true; card: Card | null; page: FeedPage | null } | { ok: false; lost: true } | { ok: false; lost: false; status: number; code: string; reason?: string };

export interface DeckPorts {
  now(): number;
  newKey(): string;
  /** One request for one entry, with its key. Never throws a refusal: it answers it. */
  send(out: Outgoing): Promise<Sent>;
  /** Not sure: sent at once, beside the outbox, because it decides nothing. */
  ask(card: Card, key: string, revision: number): Promise<Sent>;
  later(ms: number, run: () => void): () => void;
  save?(saved: Saved): void;
  /** Asked before each send. false: another tab, whose answer this was, has sent it or taken it back since. */
  mayGo?(out: Outgoing): boolean;
  /** Says once what was wrong with a finished sheet. Missing: nobody looks them over here, and none is held back. */
  measured?(file: ToMeasure, faults: readonly string[]): Promise<Sent>;
  /** The sheets that were shown though nobody had looked them over, by their names, also before a reload: nothing is said of them. */
  wasShown?(name: string): boolean;
  noteShown?(names: readonly string[]): void;
}

/** A card the page made itself. */
export type OwnCard =
  | { kind: 'exists'; made: Made[] }
  /** `card`: the question itself, when it was skipped in this visit: it comes back with its own answers. */
  | { kind: 'open'; place: Place; card?: Card }
  | { kind: 'whole' }
  | { kind: 'writing'; working: Working[]; problem: Problem | null };

/** Why a card on the screen takes no answer any more: `withdrawn`, `decided` on another device, or its Undo was refused, because
 *  it came too late or because what was made from the answer lies in the folder. */
export type Settled = 'withdrawn' | 'decided' | 'undo_late' | 'undo_put_in';
export type Refusal = 'answer_not_allowed' | 'bad_request';

export type Shown =
  | {
      type: 'card';
      card: Card;
      settled: Settled | null;
      /** The agent did not take the last answer to it: the card is here again, with this reason. */
      refused: Refusal | null;
      /** "Not sure" is on its way, or was not taken. Once it was, the card itself says how it stands (`suggesting`). */
      advice: 'asking' | 'offline' | 'failed' | null;
    }
  | { type: 'own'; id: string; own: OwnCard | NewCard };

export interface Seen {
  shown: Shown;
  /** What was pressed on it; null: only gone past. */
  press: Press | null;
  key: string | null;
}

/** What a press of this device did to a place, while the Map that was read does not say it yet: `value` decided it, null opened
 *  it again (Undo). */
export interface Mark { key: string; place: string; value: string | null }

/** The one line that says what the last press led to. */
export type Line =
  | { type: 'pressed'; key: string; cardKind: Card['kind']; press: Press; items: Item[]; said: string; led: Led[]; onlySuggested: string; undo: boolean }
  /** An answer was taken back. `all`: how many questions "Take all" had answered, 0 for any other. `undone`: what went with
   *  it, once the agent has said so; the page never guesses it. */
  | { type: 'undone'; key: string; all: number; undone: Undone | null }
  | { type: 'wish'; id: string; text: string; preset: string | null };

/** The quiet line about an answer the agent did not take, or about work that ended with an Undo when somebody has pressed on
 *  since. `open`: nobody has answered the question, and what was said to it can be given on the Map. */
export type Note = { type: 'dropped'; title: string; why: 'closed' | 'withdrawn' | 'gone'; open?: { place: string; said: string } } | { type: 'comes_back'; title: string } | { type: 'undone'; undone: Undone };

export interface DeckState {
  shown: Shown | null;
  stock: Card[];
  seen: Seen[];
  /** How many cards back the person looks; 0: the card of now. */
  back: number;
  outbox: Outgoing[];
  /** In the order pressed; the last one of a place counts. */
  marks: Mark[];
  line: Line | null;
  note: Note | null;
  feed: Feed | null;
  revision: number;
  /** false: the last request got no answer, or the browser says there is no connection. */
  connected: boolean;
  /** Answered for the person since their last press ("Answered for you: a paper bag. Undo"). */
  forYou: Item[];
  /** What was given in the line of cards, by card. */
  given: Readonly<Record<string, Given>>;
  /** The cards that are open again because of the files of their answer, until they are answered anew. By card. */
  unfiled: Readonly<Record<string, Unfiled>>;
  /** Cards of the line on which "Not sure" is on its way, or was not taken. Once it was, the card itself says how it stands. */
  asks: Readonly<Record<string, 'asking' | 'offline' | 'failed'>>;
  /** The key of the last answer while it can be taken back without a trace: as long as the agent says that it waits (`work`), or
   *  for a moment where the Bot does not hear of it. */
  takeable: { key: string; untilSent: boolean } | null;
  /** The cards the agent has put away and not named again since. Never for good: one that was only put off waits again later, under
   *  the same id, and is none of them then. */
  gone: readonly string[];
  /** How often a card that was left for later, or whose answer was refused, has come back. */
  again: Readonly<Record<string, number>>;
  /** The cards that wait, in the agent's own order: the card on the screen and the stock do not say it. */
  order: readonly string[];
  /** Whose card each of them is. */
  botOf: Readonly<Record<string, string>>;
  /** For a Bot it is seen beside: how many cards of the others ask something. Nothing for one the agent did not say it of. */
  elsewhere: Readonly<Record<string, number>>;
  /** Finished sheets to look over, the first one first. Until then nothing else here names them, and they count as being made. */
  toMeasure: readonly ToMeasure[];
}

/** What survives a reload (see keep.ts for where it lies). */
export interface Saved {
  v: 1;
  revision: number;
  shown: Card | null;
  stock: Card[];
  outbox: Outgoing[];
}

export interface Deck {
  state(): DeckState;
  subscribe(l: () => void): () => void;
  /** The answer for the card `id`. false: nothing happened (another card is there by now, or it takes no such answer). */
  press(id: string, p: Press): boolean;
  /** An answer for a skipped card one went back to, while that skip was the last press: the skip is taken back, then this is
   *  sent. With `unsure` it asks for a suggested answer instead. false: that skip can no longer be taken back. */
  answerSkipped(id: string, p: Press): boolean;
  /** The line of cards (line.ts): an answer to any card of it, wherever it stands, also to one that was left for later. It goes out
   *  at once: the agent keeps it for the seconds in which it can be taken back. Its key, or null when nothing happened (the card
   *  has an answer, or takes no such one). */
  post(card: Card, p: Press): string | null;
  /** "Not sure" on a card of the line: asks for a suggested answer. It decides nothing, and the card stays open. */
  ask(card: Card): void;
  /** Takes back the last answer of the line; its card is open again at once. false: it can no longer be taken back. */
  takeBack(key: string): boolean;
  /** Whoever looks away takes nothing back any more: what stands aside goes out now. */
  flush(): void;
  /** "Only ask me" was switched on, and the computer has not said yet that it holds: as long as `on`, nothing leaves the device. */
  hold(on: boolean): void;
  /** This card was answered on another device: the agent does not name it any more, and says nothing about it. */
  putAway(id: string): void;
  /** Go on without an answer: a page's own card, a settled one, or one of those already seen. */
  next(): void;
  /** One card back; false when there is none. */
  goBack(): boolean;
  askSuggestion(id: string): void;
  /** Takes the last press back. Answers the wish to take back when the line is about a wish (the page removes it). */
  undo(): { wish: string } | boolean;
  /** Whether the press with this key can still be undone. */
  canUndo(key: string | null): boolean;
  /** `bot`: the page has the cards of this one alone (beside its chat). Those of the others stay as they were. */
  receive(page: FeedPage, bot?: string): boolean;
  /** The revision of the last page with the cards of this Bot, or with those of all: what is asked for next is what came after it. An
   *  answer is given back with the cards of all, so whoever sees only one Bot's has not heard its news by that. */
  heard(bot?: string): number;
  /** Nobody sees it beside this Bot any more: from the next page on only the cards the agent names wait. */
  leaves(bot: string): void;
  /** A sheet of `toMeasure` was looked over. Without faults its card comes now; with some it stays away until the agent has said what
   *  becomes of it. null: nobody could look it over, so its card comes, and nothing is said of it any more. */
  measured(name: string, faults: readonly string[] | null): void;
  setFacts(f: { places?: readonly Place[]; made?: readonly Made[] }): void;
  setOnline(on: boolean): void;
  /** A question for news got no answer: said on the page; the answers keep going out at their own pace. */
  lost(): void;
  noteWish(id: string, text: string, preset: string | null): void;
  clearLine(): void;
  /** A place was decided or taken back outside the cards (the Map, "Answered for you"): for the agent that is the last press
   *  now, so the press on a card before it can no longer be taken back, and what was answered for the person there is gone.
   *  With `value` its place holds it at once, before the Map is read again: a card that asks for it stops asking. */
  decidedElsewhere(place: string, value?: string): void;
  /** The page is looked at after a while away. What the last press of back then led to is no news any more. `own`: the card
   *  about what is new comes first, and the one that stood there comes after it; once per draft in the life of this deck. */
  cameBack(own: NewCard | null): void;
  /** The open question of the page's own card on the screen was decided with this answer (on the Map, so it is said there):
   *  its place holds it at once, and the next card comes. */
  decidedHere(place: string, value: string): void;
  /** Nothing goes out any more from this deck (the account left). */
  stop(): void;
}

export const shownId = (s: Shown): string => (s.type === 'card' ? s.card.id : s.id);

/** Whether a card that is finished says Next and not Skip: a made thing and what was answered for one are only looked at. */
export const isFinished = (s: Shown): boolean => s.type === 'own' || s.settled !== null || s.card.kind === 'result' || s.card.kind === 'for_you';

type Verdict = 'again' | 'closed' | 'withdrawn' | 'gone' | 'bring_back' | 'nothing_to_undo';
/** What a refusal means for the entry it answers. */
export function verdictOf(status: number, code: string): Verdict {
  if (code === 'card_closed') return 'closed';
  if (code === 'card_withdrawn') return 'withdrawn';
  if (code === 'card_not_found' || code === 'feed_not_found') return 'gone';
  if (code === 'nothing_to_undo') return 'nothing_to_undo';
  if (code === 'answer_not_allowed' || FILE_TROUBLES.some((x) => x === code) || status === 400 || status === 422) return 'bring_back';
  // Signed out, switched off, too many at once: nothing was applied, and the answer is still the person's. It waits.
  return 'again';
}

/** The card as it stands on the screen, with the agent's newest sheet: only another `sum` makes it another sheet, and its words stay. */
export const withSheet = (card: Card, now: Card | undefined): Card =>
  (now?.show && (card.show?.at || now.show.at) && card.show?.at?.sum !== now.show.at?.sum ? { ...card, show: now.show } : card);

const fresh = (card: Card, refused: Refusal | null = null): Shown => ({ type: 'card', card, settled: null, refused, advice: null });

/** The items of "Take all" that are still open: a place that was decided since, or whose answer is on its way, is none of
 *  them. A place the Map does not name (not read yet) stays: nothing is known against it. */
export function openItems(items: readonly Item[], places: readonly Place[] | undefined, marks: readonly Mark[]): Item[] {
  return items.filter(({ place }) => {
    const mark = marks.findLast((m) => m.place === place);
    return mark ? mark.value === null : (places?.find((p) => p.id === place)?.state ?? 'open') === 'open';
  });
}

/** The places a press decides, with their words. */
function marksOf(key: string, card: Card, press: Press | null): Mark[] {
  if (press?.kind === 'take_all') return card.items.map((i) => ({ key, place: i.place, value: i.value }));
  const value = press?.value ?? press?.text ?? '';
  return (press?.kind === 'choice' || press?.kind === 'own') && card.place !== '' && value !== '' ? [{ key, place: card.place, value }] : [];
}
/** The answer to a question that was put away unanswered: its words, for the Map, which still takes them. */
function putAway(out: Outgoing): { open?: { place: string; said: string } } {
  const said = out.type === 'answer' && (out.press.kind === 'own' || out.press.kind === 'choice') ? out.press.text ?? out.press.value ?? '' : '';
  return said !== '' && out.card.place !== '' ? { open: { place: out.card.place, said } } : {};
}
/** An Undo takes the place of the marks of its press. */
const reopened = (marks: readonly Mark[], key: string, card: Card, press: Press | null): Mark[] =>
  [...marks.filter((m) => m.key !== key), ...marksOf(key, card, press).map((m) => ({ ...m, value: null }))];

/** The Map with the marks on it. An answer never stands over what is decided already, and an Undo opens only what is decided. */
export function mapNow(places: readonly Place[], marks: readonly Mark[]): readonly Place[] {
  if (marks.length === 0) return places;
  // The newest of all, in the order pressed: the line above the card and the rows below it go by that.
  const newest = Math.max(0, ...places.map((p) => p.at));
  return places.map((p) => {
    const i = marks.findLastIndex((m) => m.place === p.id);
    const value = marks[i]?.value;
    if (value === null && p.state === 'decided') return { ...p, state: 'open', value: '', short: '' };
    return typeof value === 'string' && (p.state === 'open' || p.state === 'ignored') ? { ...p, state: 'decided', value, short: '', at: newest + 1 + i } : p;
  });
}

/** The card on the screen with how it stands with its suggested answer: `suggesting` while the agent still looks. */
const advisedBy = (card: Card, now: Card | null): Card => ({ ...card, unsure: true, suggesting: now?.suggesting ?? false, suggested: now?.suggested ?? card.suggested });

/** A card of the line with what became of "Not sure" on it; the same card where nothing did. */
export const withAdvice = (card: Card, now: Card | undefined): Card =>
  (now?.unsure && (!card.unsure || card.suggesting !== now.suggesting || (now.suggested !== null && (card.suggested?.choice !== now.suggested.choice || card.suggested.text !== now.suggested.text))) ? advisedBy(card, now) : card);

/** Whether the files this card was answered with are wanted here no more: the answer is there and Undo is over, or the card was put away.
 *  Not yet while it is on its way, while its files did not arrive, or once it was taken back, wherever its card stands then. */
export function filesDone(s: DeckState, card: string): boolean {
  const g = s.given[card];
  // One that was ignored or left for later takes an answer still.
  return g && isAnswered(g.card, g.press) ? g.stands !== 'out' && s.takeable?.key !== g.key : s.gone.includes(card);
}

/** Starts a deck, from what was saved when there is something. */
export function createDeck(ports: DeckPorts, saved?: Saved | null): Deck {
  /** What was given before a reload and is not confirmed yet, with the keys it had. */
  const waited = (saved?.outbox ?? []).flatMap((o): Given[] => (o.type === 'answer' ? [{ key: o.key, card: o.card, press: o.press, stands: 'out' }] : []));
  const isBack = ({ key }: Given): boolean => saved?.outbox.some((o) => o.type === 'undo' && o.key === key) === true;
  let st: DeckState = {
    shown: saved?.shown ? fresh(saved.shown) : null,
    stock: saved?.stock ?? [],
    seen: [],
    back: 0,
    outbox: saved?.outbox ?? [],
    marks: (saved?.outbox ?? []).reduce<Mark[]>((marks, o) => (o.type === 'answer' ? [...marks, ...marksOf(o.key, o.card, o.press)] : marks.map((m) => (m.key === o.key ? { ...m, value: null } : m))), []),
    line: null,
    note: null,
    feed: null,
    revision: saved?.revision ?? 0,
    connected: true,
    forYou: [],
    given: Object.fromEntries(waited.filter((g) => !isBack(g)).map((g) => [g.card.id, g])),
    unfiled: {},
    asks: {},
    takeable: null,
    gone: [],
    again: {},
    order: [],
    botOf: {},
    elsewhere: {},
    toMeasure: [],
  };
  /** The last page as the agent sent it, with what is held back. */
  let raw: FeedPage | null = null;
  /** The cards of the one Bot somebody looks at beside its chat, as they were given last. The agent names only the first ones of the
   *  Feed otherwise, and these can stand far behind them. */
  let besideCards: { bot: string; cards: readonly Card[] } | null = null;
  const heard = new Map<string, number>();
  /** Both together, so that one deck has the cards of both views: an answer given in one stands in the other, and goes out once. */
  const joined = (said: FeedPage, bot: string | undefined): FeedPage => {
    if (bot !== undefined) {
      besideCards = { bot, cards: said.cards };
      const before = (raw?.cards ?? []).filter((c) => !said.withdrawn.includes(c.id));
      return { ...said, cards: [...before.flatMap((c) => (c.bot === bot ? said.cards.filter((x) => x.id === c.id) : [c])), ...said.cards.filter((c) => !before.some((x) => x.id === c.id))] };
    }
    // Older than this page: one that was put away is named once, and one that was answered on another device not at all, while the page
    // names a card that stood behind it. Kept here, either would wait again. A list of the same revision knows as much as the page, and
    // the agent can have changed the order: it stays as it is.
    if (besideCards && (heard.get(besideCards.bot) ?? -1) < said.revision) {
      const was = (raw?.cards ?? []).map((c) => c.id);
      const last = Math.max(-1, ...said.cards.map((c) => was.indexOf(c.id)));
      const isPast = (id: string): boolean => was.includes(id) && was.indexOf(id) < last && !said.cards.some((c) => c.id === id);
      besideCards = { ...besideCards, cards: besideCards.cards.filter((c) => !said.withdrawn.includes(c.id) && !isPast(c.id)) };
    }
    // One that was dealt with here waits only when the agent says so itself.
    const more = besideCards?.cards.filter((c) => st.given[c.id] === undefined && !said.withdrawn.includes(c.id) && !said.cards.some((x) => x.id === c.id)) ?? [];
    return more.length === 0 ? said : { ...said, cards: [...said.cards, ...more] };
  };
  /** The sheets that hold nothing back any more, and those whose faults are on their way to the agent. */
  const free = new Set<string>();
  const toldFaults = new Set<string>();
  const isFree = (name: string): boolean => !ports.measured || free.has(name) || ports.wasShown?.(name) === true;
  /** Answers that are being taken back, by their key: a refused Undo puts them there again. */
  const backs = new Map<string, Given>(waited.filter(isBack).map((g) => [g.key, g]));
  /** Taken back, and nobody knows whether that or an answer from elsewhere holds: the Map says it (setFacts). By card. */
  const doubts = new Map<string, Given>();
  let isOnHold = false;
  const listeners = new Set<() => void>();
  let places: readonly Place[] = [];
  let made: readonly Made[] = [];
  /** Cards that come before the stock: the agent did not take their answer. */
  let returning: { card: Card; why: Refusal }[] = [];
  /** Cards gone past without an answer the agent could be told: not shown again in this visit. */
  const passed = new Set<string>();
  const told = new Set<string>();
  const openShown = new Map<string, number>();
  let ownCount = 0;
  let lastOwn: { kind: OwnCard['kind']; what: string } | null = null;
  /** The key of the last press while it can be taken back. Going past a card of the page itself keeps it. */
  let last: string | null = null;
  /** The card "Not sure" was pressed on while its skip was still being taken back. */
  let askAfter = '';
  /** The draft the card after a while away has just told of: the agent's own card about it does not follow at once. */
  let toldOf = '';
  let online = true;
  let sending = false;
  let stopped = false;
  let cancelTimer: (() => void) | null = null;

  const set = (next: Partial<DeckState>): void => {
    st = { ...st, ...next };
    ports.save?.({ v: 1, revision: st.revision, shown: st.shown?.type === 'card' ? st.shown.card : null, stock: st.stock, outbox: st.outbox });
    for (const l of [...listeners]) l();
  };

  /** The cards whose answer is on its way (one taken back again no longer is). */
  const answering = (outbox: readonly Outgoing[] = st.outbox): Set<string> => {
    const ids = new Set<string>();
    for (const o of outbox) if (o.type === 'answer') ids.add(o.card.id);
      else ids.delete(o.card.id);
    return ids;
  };

  // ── the next card ───────────────────────────────────────────────────────────────

  const ownCards: Record<OwnCard['kind'], () => { own: OwnCard; what: string } | null> = {
    exists: () => {
      const news = currentOf(made, (m) => m.state === 'draft' || m.state === 'put_in').filter((m) => !m.seen && !told.has(m.id));
      if (news.length === 0) return null;
      for (const m of news) told.add(m.id);
      return { own: { kind: 'exists', made: news }, what: news.map((m) => m.id).join() };
    },
    open: () => {
      // A skip on its way leaves its question open; any other answer closes it.
      const waiting = answering(st.outbox.filter((o) => !(o.type === 'answer' && o.press.kind === 'skip')));
      // With the answers of a moment ago on them, which the Map read last does not hold yet.
      const open = mapNow(places, st.marks).filter((p) => p.state === 'open' && !(p.card && waiting.has(p.card)));
      // The one shown longest ago, so that they take turns.
      const p = [...open].sort((a, b) => (openShown.get(a.id) ?? 0) - (openShown.get(b.id) ?? 0))[0];
      if (!p) return null;
      const was = st.seen.findLast(({ shown }) => shown.type === 'card' && shown.card.place === p.id);
      const card = was?.shown.type === 'card' && was.press?.kind === 'skip' && was.shown.card.kind === 'question' && was.shown.card.choices.length > 0 ? was.shown.card : undefined;
      return { own: { kind: 'open', place: p, ...(card ? { card } : {}) }, what: p.id };
    },
    whole: () => (st.feed ? { own: { kind: 'whole' }, what: '' } : null),
    writing: () => ({ own: { kind: 'writing', working: st.feed?.working ?? [], problem: st.feed?.problem ?? null }, what: '' }),
  };
  const TURNS = ['open', 'whole', 'writing'] as const;

  /** A card of the page itself: what is new first, then in turns, never the same twice in a row. */
  const ownCard = (): Shown => {
    const after = lastOwn && lastOwn.kind !== 'exists' ? TURNS.indexOf(lastOwn.kind) + 1 : 0;
    const order: OwnCard['kind'][] = ['exists', ...TURNS.map((_, i) => TURNS[(after + i) % TURNS.length]!)];
    for (const kind of order) {
      const got = ownCards[kind]();
      if (!got || (lastOwn?.kind === kind && lastOwn.what === got.what)) continue;
      ownCount++;
      lastOwn = { kind, what: got.what };
      if (got.own.kind === 'open') openShown.set(got.own.place.id, ownCount);
      return { type: 'own', id: `own-${ownCount}`, own: got.own };
    }
    // Reached only before the Feed itself was read: "being written" is then the one true thing to say.
    ownCount++;
    return { type: 'own', id: `own-${ownCount}`, own: { kind: 'writing', working: [], problem: null } };
  };

  /** Nobody has answered or gone past anything yet. Right after Start the agent's first page is empty: its questions are only being written. Nothing of the page's own stands
   *  in their place then, except for things that were made. */
  const untouched = (): boolean => st.seen.length === 0 && st.outbox.length === 0 && st.feed?.counts.decided === 0;
  const firstToCome = (): boolean => untouched() && st.feed?.state === 'running' && !st.feed.problem && st.feed.working.some((x) => x.kind === 'cards')
    && !currentOf(made, (m) => m.state === 'draft' || m.state === 'put_in').some((m) => !m.seen && !told.has(m.id));

  const pick = (stock: readonly Card[]): { shown: Shown | null; stock: Card[] } => {
    const back = returning.shift();
    if (back) return { shown: fresh(back.card, back.why), stock: stock.filter((c) => c.id !== back.card.id) };
    // Not the same draft twice in a row: a question that waits goes before the agent's card about it.
    const first = stock.find((c) => c.kind !== 'result' || c.made !== toldOf) ?? stock[0];
    toldOf = '';
    return first ? { shown: fresh(first), stock: stock.filter((c) => c !== first) } : { shown: firstToCome() ? null : ownCard(), stock: [] };
  };

  const moveOn = (press: Press | null, key: string | null, more: Partial<DeckState>): void => {
    const here = st.shown;
    const seen = here ? [...st.seen, { shown: here, press, key }].slice(-SEEN_MOST) : st.seen;
    // The outbox first: a page card about an open question leaves out one whose answer is on its way.
    st = { ...st, ...more, seen };
    set({ ...pick(st.stock), back: 0 });
  };

  // ── the outbox ──────────────────────────────────────────────────────────────────

  const without = (o: Outgoing): Outgoing[] => st.outbox.filter((x) => !(x.type === o.type && x.key === o.key));
  const isHeld = (o: Outgoing): boolean => o.type === 'answer' && o.held === true && o.tries === 0;
  /** The agent takes back only the last press, and a skip is one too. So a card gone past is not told while the answer before it
   *  can be taken back, or while that is just being done. Where few cards are left the next ones matter more, and the Undo ends. */
  const canTakeBack = (): boolean => st.takeable !== null || st.outbox.some((o) => o.type === 'undo');
  /** How an answer of the line stands by now; the same as before for any other entry. */
  const standing = (o: Outgoing, stands: Given['stands']): DeckState['given'] => {
    const g = st.given[o.card.id];
    return g?.key === o.key ? { ...st.given, [o.card.id]: { ...g, stands } } : st.given;
  };
  const leftOut = (given: DeckState['given'], card: string): DeckState['given'] => Object.fromEntries(Object.entries(given).filter(([id]) => id !== card));
  const notTakeable = (key: string): DeckState['takeable'] => (st.takeable?.key === key ? null : st.takeable);
  /** The agent has it: its marks go once the Map was read again. An answer whose Undo already waits has none of its own. */
  const unmark = (out: Outgoing): void => {
    const mine = st.marks.filter((m) => m.key === out.key && (m.value === null) === (out.type === 'undo'));
    if (mine.length > 0) ports.later(MARK_MS, () => { if (!stopped) set({ marks: st.marks.filter((m) => !mine.includes(m)) }); });
  };

  const pump = (): void => {
    cancelTimer?.();
    cancelTimer = null;
    if (stopped || sending || !online || isOnHold) return;
    if (st.takeable && st.stock.length <= SHORT && st.outbox.some(isHeld)) set({ takeable: null });
    const isAside = canTakeBack();
    const head = st.outbox.find((o) => !(isAside && isHeld(o)));
    // What stands aside needs no timer: whatever ends the Undo calls this again.
    if (!head) return;
    const wait = head.notBefore - ports.now();
    if (wait > 0) {
      cancelTimer = ports.later(wait, pump);
      return;
    }
    if (ports.mayGo?.(head) === false) {
      // What became of it is that tab's to know: here it counts as neither given nor taken back.
      const isGiven = head.type === 'answer' && st.given[head.card.id]?.key === head.key;
      backs.delete(head.key);
      set({ outbox: without(head), marks: st.marks.filter((m) => m.key !== head.key), given: isGiven ? leftOut(st.given, head.card.id) : st.given, takeable: notTakeable(head.key) });
      askNow();
      pump();
      return;
    }
    sending = true;
    // Counted before it leaves: after a reload the deck still knows that it may have arrived.
    const out = { ...head, tries: head.tries + 1 };
    set({ outbox: st.outbox.map((o) => (o === head ? out : o)), given: standing(out, 'out') });
    ports.send(out).then((r) => settle(out, r), () => settle(out, { ok: false, lost: true }));
  };

  /** Lost, or refused for a reason that passes: the same entry again, with the SAME key (see the head of this file). */
  const resend = (out: Outgoing, refused = 0): void => {
    const wait = RETRY_MS[Math.min(out.tries, RETRY_MS.length) - 1] ?? RETRY_MS[0]!;
    set({ outbox: st.outbox.map((x) => (x.type === out.type && x.key === out.key ? { ...x, notBefore: ports.now() + wait, ...(refused > 0 ? { refused } : {}) } : x)) });
  };

  const settle = (out: Outgoing, r: Sent): void => {
    sending = false;
    if (stopped) return;
    if (!r.ok && r.lost) {
      set({ connected: false });
      resend(out);
      pump();
      return;
    }
    if (!st.connected) set({ connected: true });
    if (r.ok) {
      const { said = '', led = [], onlySuggested = '' } = r.card?.answer ?? {};
      const undone = out.type === 'undo' ? (r.page?.undone ?? null) : null;
      const isItsLine = st.line?.type === 'undone' && st.line.key === out.key;
      const line = st.line?.type === 'pressed' && st.line.key === out.key && (said || led.length > 0) ? { ...st.line, said, led, onlySuggested }
        : st.line?.type === 'undone' && isItsLine && undone ? { ...st.line, undone }
        : st.line;
      const note: Note | null = undone && undone.what !== 'nothing' && !isItsLine ? { type: 'undone', undone } : st.note;
      // One change and not two: between them the answer would be neither on its way nor known to the agent.
      st = { ...st, outbox: without(out), line, note, given: standing(out, 'taken') };
      if (out.type === 'undo') backs.delete(out.key);
      unmark(out);
      if (!r.page || !receive(r.page)) set({});
      askNow();
      pump();
      return;
    }
    const v = verdictOf(r.status, r.code);
    if (v === 'again') {
      const refused = out.type === 'answer' ? (out.refused ?? 0) + 1 : 0;
      // Taken back while it was on its way, and none of its tries was booked: neither of the two is sent any more.
      if (refused === out.tries && st.outbox.some((x) => x.type === 'undo' && x.key === out.key)) {
        backs.delete(out.key);
        set({ outbox: st.outbox.filter((x) => x.key !== out.key), marks: st.marks.filter((m) => m.key !== out.key) });
      } else resend(out, refused);
    } else if (out.type === 'answer' && st.given[out.card.id]?.key === out.key && FILE_TROUBLES.some((x) => x === r.code)) {
      // Its files are missing and nothing else is wrong with it, so the card takes an answer again and says why.
      const { card } = out;
      const why = r.code as FileTrouble;
      const before = st.given[card.id]?.before;
      const rest = st.stock.filter((c) => c.id !== card.id);
      wordsBack(card, out.press);
      set({
        outbox: without(out), marks: st.marks.filter((m) => m.key !== out.key), takeable: notTakeable(out.key), stock: before ? rest : [card, ...rest],
        given: before ? { ...st.given, [card.id]: before } : leftOut(st.given, card.id), unfiled: { ...st.unfiled, [card.id]: { key: out.key, card, why, files: (out.press.files ?? []).map((f) => f.name) } },
      });
    } else if (st.given[out.card.id]?.key === out.key) {
      // Its card says so itself, wherever it stands in the line. Should it come back, one's own words are in its field.
      if (out.type === 'answer') wordsBack(out.card, out.press);
      set({ outbox: without(out), marks: st.marks.filter((m) => m.key !== out.key), given: standing(out, 'refused'), takeable: notTakeable(out.key) });
    } else if (out.type === 'undo') undoRefused(out, r.reason === 'put_in' ? 'undo_put_in' : 'undo_late');
    else if (backs.has(out.key)) {
      // Taken back in the line meanwhile. Where the card takes no answer any more it is not open again either.
      const was = backs.get(out.key)!;
      backs.delete(out.key);
      const isClosed = v !== 'bring_back' && st.given[out.card.id] === undefined;
      set({
        outbox: st.outbox.filter((x) => x.key !== out.key), marks: st.marks.filter((m) => m.key !== out.key),
        ...(isClosed ? { given: { ...st.given, [out.card.id]: { ...was, stands: 'refused' } }, stock: st.stock.filter((c) => c.id !== out.card.id) } : {}),
      });
    } else {
      // The answer was not taken, so there is nothing to take back either.
      if (last === out.key) last = null;
      st = { ...st, marks: st.marks.filter((m) => m.key !== out.key) };
      const rest = without(out).filter((x) => x.key !== out.key);
      const line = st.line?.type === 'pressed' && st.line.key === out.key ? null : st.line;
      const takenBack = st.outbox.some((x) => x.type === 'undo' && x.key === out.key);
      if (v === 'bring_back') {
        // Taken back meanwhile: its card is here already. Otherwise it comes next, with the reason.
        if (!takenBack) {
          returning = [...returning.filter((x) => x.card.id !== out.card.id), { card: out.card, why: r.code === 'answer_not_allowed' ? 'answer_not_allowed' : 'bad_request' }];
          if (out.type === 'answer') wordsBack(out.card, out.press);
        }
        set({ outbox: rest, line, note: takenBack ? st.note : { type: 'comes_back', title: out.card.title } });
      } else {
        const shown = takenBack && st.shown?.type === 'card' && st.shown.card.id === out.card.id ? { ...st.shown, settled: 'withdrawn' as const } : st.shown;
        set({ outbox: rest, shown, line, note: takenBack ? st.note : { type: 'dropped', title: out.card.title, why: v === 'closed' || v === 'withdrawn' ? v : 'gone', ...(v === 'withdrawn' || (v === 'closed' && r.reason === 'skipped') ? putAway(out) : {}) } });
      }
    }
    askNow();
    pump();
  };

  /** An answer in one's own words that does not count: they are in the field again when its card comes back. */
  const wordsBack = (card: Card, p: Press | null | undefined): void => {
    if (p?.instead !== undefined) return;
    const words = p?.kind === 'own' ? p.text : p?.reason;
    if (words !== undefined) keepTyped(card.id, words, card.kind === 'outcome' || card.kind === 'result' ? Number(p?.choice ?? 0) : undefined);
  };

  /** The suggestion that waited for its card's own answers to be settled, whichever way they ended: asked for now, or no
   *  longer waited for when the card takes no answer any more. */
  const askNow = (): void => {
    if (askAfter === '' || st.outbox.some((o) => o.card.id === askAfter)) return;
    const id = askAfter;
    askAfter = '';
    const here = st.shown;
    if (here?.type !== 'card' || here.card.id !== id) return;
    if (here.settled === null) sendAsk(id, here.card, sayAdvice(id));
    else set({ shown: { ...here, advice: null } });
  };

  /** Not taken back (another device pressed since, or what was made from it lies in the folder): its card says so and offers
   *  Next, and no line says "Taken back" any more. */
  const undoRefused = (out: Outgoing, why: Settled): void => {
    const here = st.shown;
    // Sent more than once: the first send took it back and its answer was lost, so "nothing to undo" says it is done.
    const refused = out.tries <= 1 || why === 'undo_put_in';
    const was = backs.get(out.key);
    if (was) {
      backs.delete(out.key);
      const { id } = out.card;
      const isOpen = st.given[id] === undefined || st.given[id] === was.before;
      // Or somebody answered it elsewhere since: its card stays open only until the Map says that.
      if (!refused && isOpen) doubts.set(id, was);
      // The answer holds after all, and its card says that it was too late. Answered anew meanwhile: that answer goes out and is
      // refused by itself.
      set({ outbox: without(out), ...(refused && isOpen ? { given: { ...st.given, [id]: { ...was, stands: 'late' as const } }, stock: st.stock.filter((c) => c.id !== id) } : {}) });
      return;
    }
    const isHere = here?.type === 'card' && here.card.id === out.card.id;
    const line = refused && st.line?.type === 'undone' && st.line.key === out.key ? null : st.line;
    // Refused, the place holds its answer after all.
    set({ outbox: without(out), marks: refused ? st.marks.filter((m) => m.key !== out.key) : st.marks, line, shown: refused && isHere ? { ...here, settled: why } : here });
    unmark(out);
  };

  // ── what comes back ─────────────────────────────────────────────────────────────

  /** Nothing of the Feed that had this id before is shown or sent any more. */
  const beginAnew = (): void => {
    last = null;
    lastOwn = null;
    askAfter = '';
    returning = [];
    places = [];
    made = [];
    for (const kept of [passed, told, openShown, backs, doubts, free, toldFaults, heard]) kept.clear();
    raw = null;
    besideCards = null;
    st = { ...st, shown: null, stock: [], seen: [], back: 0, outbox: [], marks: [], line: null, note: null, feed: null, revision: 0, forYou: [], given: {}, unfiled: {}, asks: {}, takeable: null, gone: [], again: {}, order: [], botOf: {}, elsewhere: {}, toMeasure: [] };
  };

  /** What was left for later and waits again is asked anew: nothing is given for it any more. The same goes for an answer the agent
   *  refused, for one because the card was put off in that moment: it waits, so it can be answered. */
  const cameBack = (cards: readonly Card[]): Pick<DeckState, 'given' | 'again'> => {
    const isAsked = (g: Given | undefined): boolean => g !== undefined && (g.stands === 'refused' || (g.press.kind === 'skip' && g.stands !== 'out'));
    const back = cards.filter((c) => isAsked(st.given[c.id])).map((c) => c.id);
    if (back.length === 0) return { given: st.given, again: st.again };
    return {
      given: Object.fromEntries(Object.entries(st.given).filter(([id]) => !back.includes(id))),
      again: { ...st.again, ...Object.fromEntries(back.map((id) => [id, (st.again[id] ?? 0) + 1])) },
    };
  };

  /** There is a connection again: that "Not sure" needs one is no longer true. It asks again only when it is pressed. */
  const askable = (here: DeckState['shown']): DeckState['shown'] => (here?.type === 'card' && here.advice === 'offline' ? { ...here, advice: null } : here);

  const receive = (said: FeedPage, bot?: string): boolean => {
    if (stopped) return false;
    // Deleted and made again elsewhere: the agent gives the new Feed the old id, and its revisions begin anew.
    const born = said.feed.createdAt - (st.feed ?? said.feed).createdAt;
    if (born > 0) beginAnew();
    if (born < 0 || said.revision < st.revision) return false;
    // The page as it was, looked at once more: something is no longer held back, and nothing was heard.
    const isAgain = said === raw;
    const all = isAgain ? said : joined(said, bot);
    raw = all;
    if (!isAgain) heard.set(bot ?? '', said.revision);
    const { page, held, order } = holdBack(all, isFree, st.feed?.work?.making);
    const gone = new Set(page.withdrawn);
    const busy = answering();
    returning = returning.filter((r) => !gone.has(r.card.id));
    const back = online && !st.connected && !isAgain;
    let shown = online ? askable(st.shown) : st.shown;
    if (shown?.type === 'card') {
      const { card, advice } = shown;
      if (gone.has(card.id)) shown = { ...shown, settled: 'withdrawn', advice: null };
      // It was only put off, and waits again under the same id.
      else if (shown.settled === 'withdrawn' && page.cards.some((c) => c.id === card.id && c.state === 'waiting')) shown = fresh(card);
      // What the Bot has finished meanwhile is added to its card.
      else if (card.kind === 'outcome' && shown.settled === null) shown = { ...shown, card: page.cards.find((c) => c.id === card.id) ?? card };
      else if (card.unsure || advice !== null) {
        // The one thing that may still come to the card on the screen: the suggested answer the person asked for, or that the
        // search for it has ended without one.
        const now = page.cards.find((c) => c.id === card.id);
        if (now?.unsure) shown = { ...shown, card: advisedBy(card, now), advice: null };
      }
      if (shown.type === 'card') shown = { ...shown, card: withSheet(shown.card, page.cards.find((c) => c.id === card.id)) };
    }
    const here = shown?.type === 'card' ? shown.card.id : null;
    const kept = page.cards.filter((c) => c.state === 'waiting' && c.id !== here && !gone.has(c.id) && !busy.has(c.id) && !passed.has(c.id) && !returning.some((r) => r.card.id === c.id));
    for (const id of order) doubts.delete(id);
    st = {
      ...st, shown, stock: kept.slice(0, besideCards ? AHEAD + ASK_AHEAD : AHEAD), botOf: Object.fromEntries(all.cards.map((c) => [c.id, c.bot])),
      elsewhere: bot === undefined || said.waitingElsewhere === undefined ? st.elsewhere : { ...st.elsewhere, [bot]: said.waitingElsewhere }, feed: page.feed, revision: page.revision, ...(isAgain ? {} : { connected: online, forYou: page.forYou }),
      toMeasure: held.filter((f) => !toldFaults.has(f.name)), ...cameBack(kept), order, gone: [...new Set([...st.gone, ...gone])].filter((id) => !order.includes(id)),
    };
    // An answer came through, so the connection is back: what waits goes out now, not at the end of its wait.
    if (back) st = { ...st, outbox: st.outbox.map((o) => ({ ...o, notBefore: 0 })) };
    // The Bot gets it now, or has it: from here on it can only be told that it was taken back.
    const { takeable } = st;
    if (takeable?.untilSent && !stillWaits(page.feed.work, Object.values(st.given).find((g) => g.key === takeable.key)?.card) && !st.outbox.some((o) => o.key === takeable.key)) st = { ...st, takeable: null };
    // The very first question comes by itself, also over a card of the page's own. What was made stays.
    const waitsFor = st.shown?.type === 'own' && st.shown.own.kind !== 'exists' && untouched() && st.stock.length > 0;
    set(st.shown && !waitsFor ? {} : pick(st.stock));
    if (back || st.outbox.some(isHeld)) pump();
    return true;
  };

  const measured = (name: string, faults: readonly string[] | null): void => {
    const file = st.toMeasure.find((f) => f.name === name);
    // Its card is shown, or its faults were sent: from then on nothing is said of it.
    if (stopped || !file || !ports.measured) return;
    const lets = (): void => {
      free.add(name);
      if (raw) receive(raw);
    };
    if (faults === null) {
      ports.noteShown?.([name]);
      return lets();
    }
    const isFine = faults.length === 0;
    if (!isFine) toldFaults.add(name);
    ports.measured(file, faults).then((r) => {
      // Taken, and nobody could read what the agent made of it: the next news says it, and until then the card stays away.
      if (stopped || (r.ok && !r.page && !isFine)) return;
      toldFaults.delete(name);
      free.add(name);
      // Whether the agent has it nobody knows, and it is said once only.
      if (!r.ok) ports.noteShown?.([name]);
      if (!(r.ok && r.page && receive(r.page)) && raw && !isFine) receive(raw);
    }, () => { if (!stopped) lets(); });
    if (isFine) lets();
    else set({ toMeasure: st.toMeasure.filter((f) => f !== file) });
  };

  const press =(id: string, p: Press): boolean => {
    const here = st.shown;
    // Bound to the card it was pressed on: a second press of the same finger finds another card and does nothing.
    if (st.back > 0 || here?.type !== 'card' || here.card.id !== id) return false;
    // Words somebody was typing while another device decided go out all the same: the agent refuses them, and the page says so.
    if (here.settled && !(here.settled === 'decided' && p.kind === 'own')) return false;
    if (p.kind === 'unsure' || !here.card.can.includes(p.kind)) return false;
    const key = ports.newKey();
    const out: Outgoing = { type: 'answer', key, card: here.card, press: p, revision: st.revision, tries: 0, notBefore: 0 };
    const canUndo = isTakenBack(here.card, p);
    last = canUndo ? key : null;
    // Only what is still open is taken, and the card shows no more than that when somebody goes back to it.
    const items = p.kind === 'take_all' ? openItems(here.card.items, places, st.marks) : [];
    if (p.kind === 'take_all') st = { ...st, shown: { ...here, card: { ...here.card, items, fewer: here.card.fewer === true || items.length < here.card.items.length } } };
    moveOn(p, key, {
      outbox: [...st.outbox, out],
      marks: [...st.marks, ...marksOf(key, { ...here.card, items }, p)],
      line: { type: 'pressed', key, cardKind: here.card.kind, press: p, items, said: '', led: [], onlySuggested: '', undo: canUndo },
      note: null,
      forYou: [],
    });
    pump();
    return true;
  };

  const next = (): void => {
    if (st.back > 0) return set({ back: st.back - 1 });
    const here = st.shown;
    if (!here) return;
    if (here.type === 'card' && !here.settled) {
      // The agent hears of it when it can, so that the card does not come again at once.
      if (press(here.card.id, { kind: 'skip' })) return;
      passed.add(here.card.id);
    }
    moveOn(null, null, { line: null, note: null });
  };

  const sayAdvice = (id: string) => (advice: 'asking' | 'offline' | 'failed'): void => {
    const now = st.shown;
    if (now?.type === 'card' && now.card.id === id) set({ shown: { ...now, advice } });
  };

  const askSuggestion = (id: string): void => {
    const here = st.shown;
    if (st.back > 0 || here?.type !== 'card' || here.card.id !== id || here.settled || here.advice === 'asking' || here.card.unsure || !here.card.can.includes('unsure')) return;
    const say = sayAdvice(id);
    if (!online) return say('offline');
    say('asking');
    // Its skip is being taken back: until the agent knows that, the card is not there to ask about.
    if (st.outbox.some((o) => o.card.id === id)) {
      askAfter = id;
      return;
    }
    sendAsk(id, here.card, say);
  };

  const sendAsk = (id: string, card: Card, say: (advice: 'offline' | 'failed') => void): void => {
    ports.ask(card, ports.newKey(), st.revision).then((r) => {
      if (stopped) return;
      if (!r.ok) return say(r.lost ? 'offline' : 'failed');
      // For the agent this is the last press now, so the one before it can no longer be taken back.
      last = null;
      const now = st.shown;
      // Answered or gone past meanwhile: then the suggestion is nobody's any more. News that overtook this answer knows more.
      const overtaken = now?.type === 'card' && now.card.unsure && r.page !== null && r.page.revision < st.revision;
      set(now?.type === 'card' && now.card.id === id && !overtaken ? { shown: { ...now, card: advisedBy(now.card, r.card), advice: null } } : {});
      if (r.page) receive(r.page);
    }, () => say('offline'));
  };

  /** An answer that was written on the Map: its place holds it until the Map was read again. */
  const markFor = (place: string, value: string): Mark => {
    const mark: Mark = { key: ports.newKey(), place, value };
    ports.later(MARK_MS, () => { if (!stopped) set({ marks: st.marks.filter((m) => m !== mark) }); });
    return mark;
  };

  const undo = (): { wish: string } | boolean => {
    if (st.line?.type === 'wish') {
      const wish = st.line.id;
      set({ line: null });
      return { wish };
    }
    const key = last;
    const at = st.seen.findLastIndex((x) => x.key !== null && x.key === key);
    const was = st.seen[at]?.shown;
    const pressed = st.seen[at]?.press;
    if (key === null || was?.type !== 'card') return false;
    last = null;
    const { card } = was;
    wordsBack(card, pressed);
    const out = st.outbox.find((x) => x.key === key && x.type === 'answer');
    // Never sent, or every try plainly refused: nothing of it was booked.
    const stayed = out?.type === 'answer' && out.tries === (out.refused ?? 0);
    const marks = stayed ? st.marks.filter((m) => m.key !== key) : reopened(st.marks, key, card, pressed ?? null);
    const outbox: Outgoing[] = stayed
      ? without(out)
      // It left the device, or may have: the answer first gets its result, then this takes it back.
      : [...st.outbox, { type: 'undo', key, card, tries: 0, notBefore: 0 }];
    const here = st.shown;
    // The card that had come in its place goes back to the front.
    const stock = here?.type === 'card' && !here.settled ? [here.card, ...st.stock.filter((c) => c.id !== here.card.id)] : st.stock;
    // A skip answered nothing, so there is nothing to say about it.
    const line: Line | null = pressed?.kind === 'skip' ? null : { type: 'undone', key, all: pressed?.kind === 'take_all' ? card.items.length : 0, undone: null };
    set({ outbox, marks, shown: { ...was, refused: null }, stock: stock.filter((c) => c.id !== card.id), seen: st.seen.slice(0, at), back: 0, line, note: null });
    pump();
    return true;
  };

  const answerSkipped = (id: string, p: Press): boolean => {
    const at = st.seen.at(-st.back);
    if (st.back === 0 || at?.shown.type !== 'card' || at.shown.card.id !== id || at.shown.settled || at.press?.kind !== 'skip' || at.key === null || at.key !== last) return false;
    if (!at.shown.card.can.includes(p.kind)) return false;
    // The line may be about a wish by now: this takes back the skip, not the wish.
    if (st.line?.type === 'wish') st = { ...st, line: null };
    undo();
    if (p.kind === 'unsure') askSuggestion(id);
    else press(id, p);
    return true;
  };

  // ── the line of cards ───────────────────────────────────────────────────────────

  const post = (card: Card, p: Press): string | null => {
    const was = st.given[card.id];
    // Left for later is no answer, and ignored is none either: a real one takes its place, whenever it comes. What was ignored is not
    // left for later any more.
    if ((was && (isAnswered(card, was.press) || p.kind === 'skip' || (isIgnored(card, was.press) && isIgnored(card, p)))) || st.gone.includes(card.id) || !card.can.includes(p.kind)) return null;
    const key = ports.newKey();
    const isLater = p.kind === 'skip';
    const before = was && isIgnored(card, was.press) ? { before: was } : {};
    const out: Outgoing = { type: 'answer', key, card, press: p, revision: st.revision, tries: 0, notBefore: 0, ...(isLater ? { held: true as const } : {}) };
    const untilSent = goesOut(card, p, st.feed?.work);
    const canUndo = isTakenBack(card, p);
    // The skip it takes the place of need not go out any more, unless it is on its way. The others stood aside for the answer before
    // this one, which nobody takes back now: they go first, so the agent makes no new card of one that was gone past.
    const outbox = st.outbox.filter((o) => !(was?.press.kind === 'skip' && o.key === was.key && o.tries === 0)).map((o) => (isLater || o.type !== 'answer' ? o : { ...o, held: undefined }));
    const isShown = st.shown?.type === 'card' && st.shown.card.id === card.id;
    doubts.delete(card.id);
    st = {
      // The line about a wish ends with the next answer, for its Undo belongs to that one.
      ...st, line: isLater ? st.line : null, outbox: [...outbox, out], stock: st.stock.filter((c) => c.id !== card.id), marks: [...st.marks, ...marksOf(key, card, p)],
      given: { ...st.given, [card.id]: { key, card, press: p, stands: 'out', ...before } }, unfiled: Object.fromEntries(Object.entries(st.unfiled).filter(([id]) => id !== card.id)), 
      // An answer to a notice has no Undo, and it ends the one of the answer before it: the agent takes back only the last.
      takeable: isLater ? st.takeable : canUndo ? { key, untilSent } : null,
    };
    set(isShown ? pick(st.stock) : {});
    if (!isLater && canUndo && !untilSent) ports.later(NOTED_MS, () => { if (!stopped && st.takeable?.key === key) endUndo(); });
    pump();
    return key;
  };

  const ask = (card: Card): void => {
    const { id } = card;
    if (st.given[id] || st.gone.includes(id) || st.asks[id] === 'asking' || card.unsure || !card.can.includes('unsure')) return;
    const say = (how: 'asking' | 'offline' | 'failed'): void => set({ asks: { ...st.asks, [id]: how } });
    if (!online) return say('offline');
    say('asking');
    ports.ask(card, ports.newKey(), st.revision).then((r) => {
      if (stopped) return;
      if (!r.ok) return say(r.lost ? 'offline' : 'failed');
      // For the agent this is the last press now, so the one before it can no longer be taken back.
      last = null;
      const asks = Object.fromEntries(Object.entries(st.asks).filter(([k]) => k !== id));
      const told = (c: Card): Card => (c.id === id && !c.unsure ? advisedBy(c, r.card) : c);
      set({ asks, stock: st.stock.map(told), ...(st.shown?.type === 'card' ? { shown: { ...st.shown, card: told(st.shown.card) } } : {}) });
      if (r.page) receive(r.page);
      if (st.takeable) endUndo();
    }, () => { if (!stopped) say('offline'); });
  };

  /** What stood aside for the Undo goes out now. */
  const endUndo = (): void => {
    set({ takeable: null });
    pump();
  };

  const takeBack = (key: string): boolean => {
    const g = Object.values(st.given).find((x) => x.key === key);
    if (!g || st.takeable?.key !== key) return false;
    wordsBack(g.card, g.press);
    const { card, before } = g;
    // Never sent, or every try plainly refused: nothing of it was booked, and nobody else needs to hear of it.
    const out = st.outbox.find((o) => o.key === key && o.type === 'answer');
    const stayed = out?.type === 'answer' && out.tries === (out.refused ?? 0);
    if (!stayed) backs.set(key, g);
    const rest = st.stock.filter((c) => c.id !== card.id);
    set({
      outbox: stayed ? st.outbox.filter((o) => o.key !== key) : [...st.outbox, { type: 'undo', key, card, tries: 0, notBefore: 0 }],
      // It was ignored before that answer, and so it is again.
      marks: st.marks.filter((m) => m.key !== key), stock: before ? rest : [card, ...rest],
      given: before ? { ...st.given, [card.id]: before } : leftOut(st.given, card.id), takeable: null,
    });
    pump();
    return true;
  };

  /** What the Map says about an answer of the line whose Undo is in doubt: decided, so that holds, or open. */
  const settleDoubts = (): void => {
    let { given } = st;
    for (const [id, was] of doubts) {
      const state = places.find((p) => p.id === was.card.place)?.state;
      if (state === 'decided' && given[id] === undefined) given = { ...given, [id]: { ...was, stands: 'late' } };
      else if (state === 'open' && given[id]?.key === was.key) given = leftOut(given, id);
    }
    if (given !== st.given) set({ given, stock: st.stock.filter((c) => given[c.id] === undefined) });
  };

  // Answers from before a reload go out by themselves, with the keys they had.
  if (st.outbox.length > 0) queueMicrotask(pump);

  return {
    state: () => st,
    subscribe(l) {
      listeners.add(l);
      return () => { listeners.delete(l); };
    },
    press,
    answerSkipped,
    post,
    ask,
    takeBack,
    flush() { if (st.takeable) endUndo(); },
    hold(on) {
      isOnHold = on;
      if (!on) pump();
    },
    putAway(id) { if (!st.gone.includes(id)) set({ gone: [...st.gone, id], stock: st.stock.filter((c) => c.id !== id) }); },
    next,
    goBack() {
      if (st.back >= st.seen.length) return false;
      set({ back: st.back + 1 });
      return true;
    },
    askSuggestion,
    undo,
    canUndo: (key) => key !== null && key === last,
    receive,
    heard: (bot) => heard.get(bot ?? '') ?? st.revision,
    leaves: (bot) => { if (besideCards?.bot === bot) besideCards = null; },
    measured,
    setFacts(f) {
      places = f.places ?? places;
      made = f.made ?? made;
      if (f.places && doubts.size > 0) settleDoubts();
      // The question on the screen was answered on another device: it says so and asks no more, and it asks again when that was
      // taken back there. What was pressed here is told by its mark and never counts as another device's.
      const here = st.shown;
      if (!f.places || here?.type !== 'card' || here.card.kind !== 'question' || here.card.place === '' || st.marks.some((m) => m.place === here.card.place)) return;
      const decided = places.find((p) => p.id === here.card.place)?.state === 'decided';
      if (decided && here.settled === null) set({ shown: { ...here, settled: 'decided', advice: null } });
      else if (!decided && here.settled === 'decided') set({ shown: { ...here, settled: null } });
    },
    setOnline(on) {
      if (on === online && (on === st.connected || !on)) return;
      online = on;
      set({ connected: on, ...(on ? { shown: askable(st.shown), outbox: st.outbox.map((o) => ({ ...o, notBefore: 0 })) } : {}) });
      pump();
    },
    lost() {
      if (!stopped && st.connected) set({ connected: false });
    },
    noteWish(id, text, preset) {
      set({ line: { type: 'wish', id, text, preset } });
    },
    clearLine: () => set({ line: null }),
    decidedElsewhere(place, value) {
      last = null;
      const marks = st.marks.filter((m) => m.place !== place);
      if (value !== undefined) marks.push(markFor(place, value));
      set({ marks, forYou: st.forYou.filter((i) => i.place !== place) });
      // The agent takes back only the last thing that was decided, and that is this one now.
      if (st.takeable) endUndo();
    },
    decidedHere(place, value) {
      last = null;
      const mark = markFor(place, value);
      const marks = [...st.marks, mark];
      const here = st.shown;
      // Somebody went on while the answer was on its way: then only the Map has it.
      if (st.back === 0 && here?.type === 'own' && here.own.kind === 'open' && here.own.place.id === place) moveOn({ kind: 'choice', value }, mark.key, { marks, line: null, note: null, forYou: [] });
      else set({ marks });
    },
    cameBack(own) {
      if (!own || told.has(own.made.id)) return set({ line: null });
      told.add(own.made.id);
      toldOf = own.made.id;
      const here = st.shown;
      const stock = here?.type === 'card' && !here.settled ? [here.card, ...st.stock.filter((c) => c.id !== here.card.id)] : st.stock;
      set({ shown: { type: 'own', id: `own-${++ownCount}`, own }, stock, back: 0, line: null });
    },
    stop() {
      stopped = true;
      cancelTimer?.();
    },
  };
}

/** Reads what was saved back; null for anything that is not whole, so a reload never starts from half a deck. */
export function savedOf(raw: unknown): Saved | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<Saved>;
  const isCard = (c: unknown): c is Card => !!c && typeof c === 'object' && typeof (c as Card).id === 'string' && Array.isArray((c as Card).can) && Array.isArray((c as Card).choices);
  const isOut = (o: unknown): o is Outgoing => {
    const x = o as Outgoing | null;
    return !!x && typeof x === 'object' && typeof x.key === 'string' && x.key !== '' && typeof x.tries === 'number' && isCard(x.card) && (x.type === 'undo' || (x.type === 'answer' && typeof x.press?.kind === 'string'));
  };
  if (s.v !== 1 || typeof s.revision !== 'number' || !Array.isArray(s.stock) || !Array.isArray(s.outbox)) return null;
  if (!s.stock.every(isCard) || !s.outbox.every(isOut) || !(s.shown === null || isCard(s.shown))) return null;
  return { v: 1, revision: s.revision, shown: s.shown, stock: s.stock, outbox: s.outbox.map((o) => ({ ...o, notBefore: 0 })) };
}

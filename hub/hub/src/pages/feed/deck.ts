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
import { keepTyped } from './own';
import { NOTICE_ANSWERS, type AnswerKind, type Card, type Feed, type FeedPage, type Item, type Led, type Made, type Place, type Problem, type Undone, type Working } from './types';
import { currentOf } from './versions';

/** How many waiting cards lie on the device (the agent never keeps more either). */
export const AHEAD = 8;
/** The waits before an answer goes out again; the last one repeats. */
export const RETRY_MS: readonly number[] = [1000, 2000, 5000, 15_000, 30_000];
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
}

export type Outgoing =
  | { type: 'answer'; key: string; card: Card; press: Press; revision: number; tries: number; notBefore: number }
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
  /** Go on without an answer: a page's own card, a settled one, or one of those already seen. */
  next(): void;
  /** One card back; false when there is none. */
  goBack(): boolean;
  askSuggestion(id: string): void;
  /** Takes the last press back. Answers the wish to take back when the line is about a wish (the page removes it). */
  undo(): { wish: string } | boolean;
  /** Whether the press with this key can still be undone. */
  canUndo(key: string | null): boolean;
  receive(page: FeedPage): boolean;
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
  if (code === 'answer_not_allowed' || status === 400 || status === 422) return 'bring_back';
  // Signed out, switched off, too many at once: nothing was applied, and the answer is still the person's. It waits.
  return 'again';
}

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
    return typeof value === 'string' && p.state === 'open' ? { ...p, state: 'decided', value, short: '', at: newest + 1 + i } : p;
  });
}

/** The card on the screen with how it stands with its suggested answer: `suggesting` while the agent still looks. */
const advisedBy = (card: Card, now: Card | null): Card => ({ ...card, unsure: true, suggesting: now?.suggesting ?? false, suggested: now?.suggested ?? card.suggested });

/** Starts a deck, from what was saved when there is something. */
export function createDeck(ports: DeckPorts, saved?: Saved | null): Deck {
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
  };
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
  /** The agent has it: its marks go once the Map was read again. An answer whose Undo already waits has none of its own. */
  const unmark = (out: Outgoing): void => {
    const mine = st.marks.filter((m) => m.key === out.key && (m.value === null) === (out.type === 'undo'));
    if (mine.length > 0) ports.later(MARK_MS, () => { if (!stopped) set({ marks: st.marks.filter((m) => !mine.includes(m)) }); });
  };

  const pump = (): void => {
    cancelTimer?.();
    cancelTimer = null;
    if (stopped || sending || !online) return;
    const head = st.outbox[0];
    if (!head) return;
    const wait = head.notBefore - ports.now();
    if (wait > 0) {
      cancelTimer = ports.later(wait, pump);
      return;
    }
    sending = true;
    // Counted before it leaves: after a reload the deck still knows that it may have arrived.
    const out = { ...head, tries: head.tries + 1 };
    set({ outbox: [out, ...st.outbox.slice(1)] });
    ports.send(out).then((r) => settle(out, r), () => settle(out, { ok: false, lost: true }));
  };

  /** Lost, or refused for a reason that passes: the same entry again, with the SAME key (see the head of this file). */
  const resend = (out: Outgoing): void => {
    const wait = RETRY_MS[Math.min(out.tries, RETRY_MS.length) - 1] ?? RETRY_MS[0]!;
    set({ outbox: st.outbox.map((x) => (x.type === out.type && x.key === out.key ? { ...x, notBefore: ports.now() + wait } : x)) });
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
      set({ outbox: without(out), line, note });
      unmark(out);
      if (r.page) receive(r.page);
      askNow();
      pump();
      return;
    }
    const v = verdictOf(r.status, r.code);
    if (v === 'again') resend(out);
    else if (out.type === 'undo') undoRefused(out, r.reason === 'put_in' ? 'undo_put_in' : 'undo_late');
    else {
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
    if (p?.kind === 'own' && p.text !== undefined) keepTyped(card.id, p.text);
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
    for (const kept of [passed, told, openShown]) kept.clear();
    st = { ...st, shown: null, stock: [], seen: [], back: 0, outbox: [], marks: [], line: null, note: null, feed: null, revision: 0, forYou: [] };
  };

  /** There is a connection again: that "Not sure" needs one is no longer true. It asks again only when it is pressed. */
  const askable = (here: DeckState['shown']): DeckState['shown'] => (here?.type === 'card' && here.advice === 'offline' ? { ...here, advice: null } : here);

  const receive = (page: FeedPage): boolean => {
    if (stopped) return false;
    // Deleted and made again elsewhere: the agent gives the new Feed the old id, and its revisions begin anew.
    const born = page.feed.createdAt - (st.feed ?? page.feed).createdAt;
    if (born > 0) beginAnew();
    if (born < 0 || page.revision < st.revision) return false;
    const gone = new Set(page.withdrawn);
    const busy = answering();
    returning = returning.filter((r) => !gone.has(r.card.id));
    const back = online && !st.connected;
    let shown = online ? askable(st.shown) : st.shown;
    if (shown?.type === 'card') {
      const { card, advice } = shown;
      if (gone.has(card.id)) shown = { ...shown, settled: 'withdrawn', advice: null };
      else if (card.unsure || advice !== null) {
        // The one thing that may still come to the card on the screen: the suggested answer the person asked for, or that the
        // search for it has ended without one.
        const now = page.cards.find((c) => c.id === card.id);
        if (now?.unsure) shown = { ...shown, card: advisedBy(card, now), advice: null };
      }
    }
    const here = shown?.type === 'card' ? shown.card.id : null;
    const kept = page.cards.filter((c) => c.state === 'waiting' && c.id !== here && !gone.has(c.id) && !busy.has(c.id) && !passed.has(c.id) && !returning.some((r) => r.card.id === c.id));
    st = { ...st, shown, stock: kept.slice(0, AHEAD), feed: page.feed, revision: page.revision, connected: online, forYou: page.forYou };
    // An answer came through, so the connection is back: what waits goes out now, not at the end of its wait.
    if (back) st = { ...st, outbox: st.outbox.map((o) => ({ ...o, notBefore: 0 })) };
    // The very first question comes by itself, also over a card of the page's own. What was made stays.
    const waitsFor = st.shown?.type === 'own' && st.shown.own.kind !== 'exists' && untouched() && st.stock.length > 0;
    set(st.shown && !waitsFor ? {} : pick(st.stock));
    if (back) pump();
    return true;
  };

  const press = (id: string, p: Press): boolean => {
    const here = st.shown;
    // Bound to the card it was pressed on: a second press of the same finger finds another card and does nothing.
    if (st.back > 0 || here?.type !== 'card' || here.card.id !== id) return false;
    // Words somebody was typing while another device decided go out all the same: the agent refuses them, and the page says so.
    if (here.settled && !(here.settled === 'decided' && p.kind === 'own')) return false;
    if (p.kind === 'unsure' || !here.card.can.includes(p.kind)) return false;
    const key = ports.newKey();
    const out: Outgoing = { type: 'answer', key, card: here.card, press: p, revision: st.revision, tries: 0, notBefore: 0 };
    const canUndo = here.card.kind !== 'notice' && !NOTICE_ANSWERS.includes(p.kind);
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
    const stayed = out !== undefined && out.tries === 0;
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
    setFacts(f) {
      places = f.places ?? places;
      made = f.made ?? made;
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

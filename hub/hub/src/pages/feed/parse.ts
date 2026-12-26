// The one door for what the agent says about a Feed: one parser per answer, typed results, no raw field behind it.
// A parser throws on an answer that is not the thing asked for (the read then failed; it is never "empty"). One card
// that cannot be read, or of a kind this page does not know yet, is passed over quietly: the contract only grows.
import {
  ANSWER_KINDS, CARD_KINDS, LED_WHATS, PROBLEM_CODES, TONES, UNDONE_WHATS, VIAS,
  type Answer, type AnswerKind, type Attached, type Card, type CardKind, type Feed, type FeedPage, type Item, type Led, type Made, type MadeContent, type Match, type ModelChoice, type ModelRef, type Models, type Place, type Problem, type ProblemCode, type Progress, type Settings, type Since, type Suggested, type Undone, type Wish, type Working,
} from './types';

type Raw = Record<string, unknown>;

const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown): string[] => list(v).filter((x): x is string => typeof x === 'string');
const at = (v: unknown): number => {
  const t = typeof v === 'string' ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : 0;
};
const oneOf = <T extends string>(all: readonly T[], v: unknown): T | null => all.find((x) => x === v) ?? null;
const bad = (what: string): Error => new Error(`feed: unreadable ${what}`);
const obj = (v: unknown, what: string): Raw => {
  if (!isObj(v)) throw bad(what);
  return v;
};
const id = (v: unknown, what: string): string => {
  const s = str(v);
  if (s === '') throw bad(`${what} id`);
  return s;
};
/** Every row that reads; one that does not is left out. */
const rows = <T>(v: unknown, read: (x: unknown) => T | null): T[] => list(v).flatMap((x) => {
  const r = read(x);
  return r === null ? [] : [r];
});

// ── cards ─────────────────────────────────────────────────────────────────────────

const itemOf = (v: unknown): Item | null => (isObj(v) && str(v.question) !== '' ? { card: str(v.card), place: str(v.place), question: str(v.question), value: str(v.value) } : null);

const suggestedOf = (v: unknown): Suggested | null => (isObj(v) && (str(v.choice) !== '' || str(v.text) !== '')
  ? { choice: str(v.choice), text: str(v.text), reason: str(v.reason), source: str(v.source), by: str(v.by), proposal: v.proposal === true }
  : null);

/** All parts of what an answer led to; an agent without `led_all` says the first one as `led`. A `what` this page does not
 *  know counts as none. */
const ledOf = (v: Record<string, unknown>): Led[] => (Array.isArray(v.led_all) ? v.led_all as unknown[] : [v.led]).flatMap((x) => {
  const what = isObj(x) ? oneOf(LED_WHATS, x.what) : null;
  return isObj(x) && what ? [{ what, title: str(x.title), count: num(x.count) }] : [];
});
const onlySuggestedOf = (v: unknown): string => (isObj(v) && v.what === 'only_suggested' ? str(v.topic) || 'other' : '');
const answerOf = (v: unknown): Answer | null => (isObj(v) && str(v.kind) !== ''
  ? { kind: str(v.kind), choice: str(v.choice), text: str(v.text), reason: str(v.reason), said: str(v.said), led: ledOf(v), onlySuggested: onlySuggestedOf(v.note) }
  : null);
const progressOf = (v: unknown): Progress | null => (isObj(v) && str(v.area) !== '' && num(v.total) > 0 ? { area: str(v.area), done: num(v.done), total: num(v.total) } : null);

/** A card, or null for one this page cannot show. */
export function cardOf(v: unknown): Card | null {
  if (!isObj(v)) return null;
  const kind = oneOf<CardKind>(CARD_KINDS, v.kind);
  const state = oneOf(['waiting', 'answered', 'skipped', 'withdrawn'] as const, v.state);
  if (kind === null || state === null || str(v.id) === '' || str(v.title) === '' || !Array.isArray(v.can)) return null;
  const choices = rows(v.choices, (x) => (isObj(x) && str(x.id) !== '' && str(x.text) !== '' ? { id: str(x.id), text: str(x.text), sub: str(x.sub) } : null));
  // "Not sure" finds the best of the answers given: for a question without any the agent has nothing to suggest.
  const helpless = kind === 'question' && choices.length === 0;
  return {
    id: str(v.id),
    feed: str(v.feed),
    bot: str(v.bot),
    kind,
    from: oneOf(['bot', 'noticed'] as const, v.from) ?? 'made',
    title: str(v.title),
    body: str(v.body),
    why: str(v.why),
    topic: str(v.topic),
    place: str(v.place),
    restsOn: strs(v.rests_on),
    made: str(v.made),
    can: rows<AnswerKind>(v.can, (x) => oneOf(ANSWER_KINDS, x)).filter((k) => k !== 'unsure' || !helpless),
    choices,
    state,
    answer: answerOf(v.answer),
    unsure: v.unsure === true,
    suggesting: v.suggesting === true,
    small: v.small === true,
    items: rows(v.items, itemOf),
    suggested: suggestedOf(v.suggested),
    madeAt: at(v.made_at),
    progress: progressOf(v.progress),
  };
}

// ── feeds ─────────────────────────────────────────────────────────────────────────

const refOf = (v: unknown): ModelRef | null => {
  if (!isObj(v)) return null;
  const via = oneOf(VIAS, v.via);
  return via !== null && str(v.model) !== '' ? { model: str(v.model), via } : null;
};

export function modelsOf(v: unknown): Models | null {
  if (!isObj(v)) return null;
  const setup = oneOf(['auto', 'thrifty', 'best', 'own'] as const, v.setup);
  const questions = refOf(v.questions);
  const work = refOf(v.work);
  return setup && questions && work ? { setup, questions, work, repair: refOf(v.repair), checks: v.checks === true } : null;
}

const settingsOf = (v: unknown): Settings => {
  const s = obj(v, 'settings');
  return {
    tone: oneOf(TONES, s.tone),
    suggestions: oneOf(['when_asked', 'every_card', 'by_itself'] as const, s.suggestions),
    models: modelsOf(s.models),
    limit: oneOf(['auto', 'off', 'amount'] as const, s.limit),
    limitUsd: num(s.limit_usd),
    wishes: rows<Wish>(s.wishes, (x) => (isObj(x) && str(x.id) !== '' ? { id: str(x.id), text: str(x.text), at: at(x.at) } : null)),
  };
};

const problemOf = (v: unknown): Problem | null => {
  if (!isObj(v) || str(v.code) === '') return null;
  const until = at(v.until);
  return { code: oneOf<ProblemCode>(PROBLEM_CODES, v.code) ?? 'other', message: str(v.message), until: until > 0 ? until : null, at: at(v.at) };
};

const matchOf = (v: unknown): Match => (isObj(v) ? { same: num(v.same), of: num(v.of), enough: v.enough === true } : { same: 0, of: 0, enough: false });

const workingOf = (v: unknown): Working | null => {
  if (!isObj(v)) return null;
  const kind = oneOf(['cards', 'draft'] as const, v.kind);
  return kind ? { kind, title: str(v.title), made: str(v.made), since: at(v.since) } : null;
};

/** A row without a readable `cards_day` is left out: what is not said is never "no limit". */
const attachedOf = (v: unknown): Attached | null => {
  if (!isObj(v) || str(v.bot) === '') return null;
  const day = v.cards_day;
  if (day !== null && !(typeof day === 'number' && Number.isInteger(day) && day >= 0)) return null;
  return { bot: str(v.bot), cardsDay: day, cardsToday: num(v.cards_today) };
};

export function feedOf(v: unknown): Feed {
  const f = obj(v, 'feed');
  const state = oneOf(['new', 'running', 'paused'] as const, f.state);
  if (state === null || typeof f.revision !== 'number') throw bad('feed state');
  const counts = obj(f.counts, 'counts');
  const today = isObj(f.today) ? f.today : {};
  return {
    id: id(f.id, 'feed'),
    name: str(f.name),
    goal: str(f.goal),
    folder: str(f.folder),
    bots: strs(f.bots),
    attached: Array.isArray(f.attached) ? rows(f.attached, attachedOf) : null,
    settings: settingsOf(f.settings),
    state,
    createdAt: at(f.created_at),
    revision: f.revision,
    counts: { waiting: num(counts.waiting), new: num(counts.new), open: num(counts.open), decided: num(counts.decided) },
    today: { usd: num(today.usd), keyUsd: typeof today.key_usd === 'number' ? today.key_usd : null, priceKnown: today.price_known !== false, limitUsd: typeof today.limit_usd === 'number' ? today.limit_usd : null, pays: oneOf(['key', 'plan', 'free'] as const, today.pays) },
    working: rows(f.working, workingOf),
    problem: problemOf(f.problem),
    checksOut: isObj(f.checks_out) ? { until: at(f.checks_out.until) || null } : null,
    matchSmall: matchOf(f.match_small),
  };
}

/** GET /feeds. */
export function feedsOf(v: unknown): Feed[] {
  const o = obj(v, 'list');
  if (!Array.isArray(o.feeds)) throw bad('list');
  return o.feeds.map(feedOf);
}

const undoneOf = (v: unknown): Undone | null => {
  const what = isObj(v) ? oneOf(UNDONE_WHATS, v.what) : null;
  return isObj(v) && what ? { what, title: str(v.title), count: num(v.count) } : null;
};

/** GET /feeds/{feed}/cards, and the page every press answers with. */
export function pageOf(v: unknown): FeedPage {
  const p = obj(v, 'page');
  if (typeof p.revision !== 'number' || !Array.isArray(p.cards)) throw bad('page');
  return { revision: p.revision, feed: feedOf(p.feed), cards: rows(p.cards, cardOf), withdrawn: strs(p.withdrawn), forYou: rows(p.for_you, itemOf), undone: undoneOf(p.undone) };
}

/** POST …/answer: the card as it is now, and the page. */
export function answeredOf(v: unknown): { card: Card | null; page: FeedPage } {
  const o = obj(v, 'answer');
  return { card: cardOf(o.card), page: pageOf(o.page) };
}

// ── map, made, models ─────────────────────────────────────────────────────────────

const placeOf = (v: unknown): Place | null => {
  if (!isObj(v) || str(v.id) === '' || str(v.question) === '') return null;
  const state = oneOf(['open', 'decided', 'for_you', 'made'] as const, v.state);
  return state ? { id: str(v.id), area: str(v.area), question: str(v.question), state, value: str(v.value), short: str(v.short), bot: str(v.bot), card: str(v.card), at: at(v.at) } : null;
};

/** GET /feeds/{feed}/map. */
export function placesOf(v: unknown): Place[] {
  const o = obj(v, 'map');
  if (!Array.isArray(o.places)) throw bad('map');
  return rows(o.places, placeOf);
}

/** An entry without an id cannot be agreed to, so it still stands there: the agent then refuses, and says which ones there are. */
const sinceOf = (v: unknown): Since[] => (Array.isArray(v) ? rows(v, (x) => (isObj(x) && (str(x.question) !== '' || str(x.value) !== '') ? { id: str(x.id), place: str(x.place), question: str(x.question), value: str(x.value) } : null)) : []);

/** "open" is the agent's word for a question nobody had answered when the draft was written: no answer it was made for. */
const madeForOf = (v: unknown): string => (v === 'open' ? '' : str(v));

const madeRow = (v: unknown): Made | null => {
  if (!isObj(v) || str(v.id) === '') return null;
  // An agent calls a failed draft `not_finished` or `failed`: both are the same thing here.
  const state = v.state === 'failed' ? 'not_finished' : oneOf(['writing', 'draft', 'not_finished', 'rejected', 'put_in'] as const, v.state);
  const kind = oneOf(['text', 'table', 'page'] as const, v.kind);
  if (!state || !kind) return null;
  return {
    id: str(v.id), title: str(v.title), kind, file: str(v.file), state, version: num(v.version), before: str(v.before), restsOn: strs(v.rests_on), open: strs(v.open), stale: v.stale === true, since: sinceOf(v.since), madeFor: madeForOf(v.made_for), why: str(v.why), seen: v.seen === true, at: at(v.at),
    ...(typeof v.judged === 'boolean' ? { judged: v.judged } : {}),
    putInPath: isObj(v.put_in) ? str(v.put_in.path) : '',
  };
};

/** GET /feeds/{feed}/made. */
export function madeListOf(v: unknown): Made[] {
  const o = obj(v, 'made');
  if (!Array.isArray(o.made)) throw bad('made');
  return rows(o.made, madeRow);
}

/** One made thing (put in, take out, make it again). */
export function madeOf(v: unknown): Made {
  const m = madeRow(v);
  if (!m) throw bad('made thing');
  return m;
}

/** GET /feeds/{feed}/made/{made}: the thing with its text. */
export function contentOf(v: unknown): MadeContent {
  const o = obj(v, 'content');
  if (typeof o.content !== 'string') throw bad('content');
  return { made: madeOf(o.made), content: o.content };
}

/** `unread`: the agent cannot read its settings file, so Feeds stand still and the switch is no cure. */
export type Switched = 'on' | 'off' | 'unread';

/** GET /feeds/settings. An older agent does not send `unread`. */
export function switchedOf(v: unknown): Switched {
  const o = obj(v, 'switch');
  if (typeof o.enabled !== 'boolean') throw bad('switch');
  if (o.unread === true) return 'unread';
  return o.enabled ? 'on' : 'off';
}

/** GET /feeds/model-choices. The sign-in `key` stands there once per provider. */
export function modelChoicesOf(v: unknown): ModelChoice[] {
  const o = obj(v, 'model choices');
  if (!Array.isArray(o.choices)) throw bad('model choices');
  return rows<ModelChoice>(o.choices, (x) => {
    if (!isObj(x)) return null;
    const via = oneOf(VIAS, x.via);
    const setups = isObj(x.setups) ? x.setups : {};
    return via ? { via, provider: str(x.provider), ready: x.ready === true, code: str(x.code), why: str(x.why), pays: oneOf(['key', 'plan', 'free'] as const, x.pays), setups: { auto: modelsOf(setups.auto), thrifty: modelsOf(setups.thrifty), best: modelsOf(setups.best) } } : null;
  });
}

// ── refusals ──────────────────────────────────────────────────────────────────────

/** What a refusal of the agent says beside its code. A detail it does not give is null or ''. */
export interface Refused {
  code: string;
  /** `bot_has_visitors`, `bot_visitors_unknown`: the Bot it is about. */
  bot: string;
  name: string;
  /** `nothing_to_undo`: 'put_in' when a thing made from that answer lies in the folder. */
  reason: string;
  /** `card_closed`: how it was closed ('skipped': its question is still open). */
  state: string;
  /** `bad_request`: which part of what was sent. */
  field: string;
  /** `file_exists`: the file's name and, when it is a text, what stands in it now. */
  file: string;
  now: string | null;
  /** `made_not_ready`: an answer it was made from has changed since. */
  stale: boolean;
  /** `decided_since`: every decision made after the draft was ordered, with its present value. */
  since: Since[];
  /** `too_early`: how many answers were compared, how many were the same, and how many of each it takes. */
  early: { of: number; same: number; needed: number; neededSame: number } | null;
}
export function refusedOf(e: unknown): Refused {
  const o = isObj(e) ? e : {};
  const d = isObj(o.details) ? o.details : {};
  const all = [d.of, d.same, d.needed, d.needed_same];
  return {
    code: str(o.code), bot: str(d.bot), name: str(d.name), reason: str(d.reason), state: str(d.state), field: str(d.field), file: str(d.file), now: typeof d.now === 'string' ? d.now : null, stale: d.stale === true, since: sinceOf(d.since),
    early: all.every((x) => typeof x === 'number') ? { of: num(d.of), same: num(d.same), needed: num(d.needed), neededSame: num(d.needed_same) } : null,
  };
}

/** GET /version: whether the agent names the capability `feeds`. An agent without the list is older than the Feed; a list that
 *  cannot be read is no answer. */
export function feedsCapOf(v: unknown): boolean {
  const caps = isObj(v) ? v.capabilities : undefined;
  if (isObj(v) && caps === undefined && Array.isArray(v.supported)) return false;
  if (!Array.isArray(caps)) throw bad('capabilities');
  const mine = caps.filter((c): c is Raw => isObj(c) && c.name === 'feeds');
  if (mine.length > 1 || mine.some((c) => typeof c.supported !== 'boolean' || typeof c.available !== 'boolean')) throw bad('capability');
  return mine[0]?.supported === true && mine[0]?.available === true;
}

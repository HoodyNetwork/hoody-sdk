// The one door for what the agent says about a Feed: one parser per answer, typed results, no raw field behind it.
// A parser throws on an answer that is not the thing asked for (the read then failed; it is never "empty"). One card
// that cannot be read, or of a kind this page does not know yet, is passed over quietly: the contract only grows.
import { agent } from '@core';
import {
  ANSWER_KINDS, CARD_KINDS, DISPATCHES, FILE_CHANGES, FILE_KINDS, HUB_TABS, ITEM_STATES, LED_WHATS, LINK_ANSWERS, NO_CARD_CODES, OUTCOME_STATES, OVER_WHYS, PROBLEM_CODES, SENT_STATES, SHOW_KINDS, TONES, UNDONE_WHATS, VIAS, WANTS, WORK_STATES,
  type CardLink, type LevelNote,
  type FileContent, type GoesOnFrom, type Making, type NoCard, type Outcome, type OutcomeFile, type Ready,
  type Answer, type AnswerKind, type Approval, type Attached, type Card, type CardKind, type Feed, type FeedPage, type Item, type Led, type Made, type MadeContent, type Match, type ModelChoice, type ModelRef, type Models, type Place, type Problem, type ProblemCode, type Progress, type SentNews, type Settings, type Show, type Since, type Suggested, type Undone, type Wish, type Work, type WorkItem, type Working,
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

/** What there is to look at; nothing when it is missing, empty or of a kind this page does not know. */
function showOf(v: unknown): { show?: Show } {
  const kind = isObj(v) ? oneOf(SHOW_KINDS, v.kind) : null;
  return isObj(v) && kind && str(v.text).trim() !== '' ? { show: { kind, text: str(v.text), ...gapOf(v.gap) } } : {};
}
/** That of a question can come with its sum alone: then its text is read by itself. The number 0 is one like any other, and only a
 *  missing one means that there is nothing to show. */
function showAtOf(v: unknown): { show?: Show } {
  const kind = isObj(v) ? oneOf(SHOW_KINDS, v.kind) : null;
  if (!isObj(v) || !kind || str(v.text) !== '') return showOf(v);
  const { point } = v;
  return str(v.sum) !== '' && typeof point === 'number' ? { show: { kind, text: '', at: { sum: str(v.sum), point, n: num(v.n) }, ...gapOf(v.gap) } } : {};
}
/** Left out where it was not measured: a gap at 0 would stand at the top of the sheet. */
const gapOf = (v: unknown): { gap?: number } => (typeof v === 'number' && v >= 0 && v <= 1 ? { gap: v } : {});

/** The place in `files` is part of a file's address, so one that cannot be read keeps its place, as one without anything to show. */
const fileOf = (v: unknown): OutcomeFile => {
  const f = isObj(v) ? v : {};
  return { path: str(f.path), change: oneOf(FILE_CHANGES, f.change) ?? 'changed', kind: oneOf(FILE_KINDS, f.kind) ?? 'other', bytes: num(f.bytes), sum: str(f.sum), ...(f.measure === true ? { measure: true } : {}) };
};
/** Only the web's own addresses: anything else is no link. */
const webOf = (v: unknown): string => (/^https?:\/\//i.test(str(v).trim()) && URL.canParse(str(v)) ? str(v).trim() : '');
/** A page of a computer, exactly as the agent writes it: the computer by its name and the last twelve characters of its id, and one of
 *  five tabs. Any other path is no link. */
const HUB_PAGE = /^\/computers\?sel=([\w.-]+)\.[0-9a-f]{12}&tab=([a-z]+)$/;
function linkOf(v: unknown): CardLink | null {
  const [path = '', computer = '', tab] = HUB_PAGE.exec(str(v)) ?? [];
  const known = oneOf(HUB_TABS, tab);
  if (known) return { to: 'hub', path, computer, tab: known };
  const url = webOf(v);
  return url === '' ? null : { to: 'web', url };
}
/** What a question of the Bot asks for besides words. No other card has it. */
function asksForOf(v: Raw, kind: CardKind): Pick<Card, 'wants' | 'link'> {
  if (kind !== 'question' || v.from !== 'bot') return {};
  const wants = oneOf(WANTS, v.wants);
  const link = linkOf(v.link);
  return { ...(wants ? { wants } : {}), ...(link ? { link } : {}) };
}
/** One without a state this page knows is left out: it would else have to guess whether it is done. */
const outcomeOf = (v: unknown): Outcome | null => {
  const state = isObj(v) ? oneOf(OUTCOME_STATES, v.state) : null;
  if (!isObj(v) || state === null) return null;
  const link = webOf(v.link);
  return {
    point: num(v.point), state, question: str(v.question), value: str(v.value), title: str(v.title) || str(v.question), text: str(v.text), needs: str(v.needs),
    link, linkAnswers: link === '' ? null : oneOf(LINK_ANSWERS, v.link_answers) ?? 'not_checked', reply: num(v.reply) > 0 ? num(v.reply) : null, files: list(v.files).map(fileOf),
    ...(isObj(v.other) && str(v.other.choice) !== '' && str(v.other.text) !== '' ? { other: { choice: str(v.other.choice), text: str(v.other.text) } } : {}),
  };
};
/** One entry of `ready`. One that names no file of its own list is unreadable: there would be nothing to look at. */
const readyOf = (v: unknown): Ready | null => {
  const outcome = outcomeOf(v);
  if (!isObj(v) || outcome === null || str(v.card) === '' || typeof v.file !== 'number' || !outcome.files[v.file]) return null;
  return { card: str(v.card), name: str(v.name) || outcome.title, file: v.file, outcome };
};
const goesOnFromOf = (v: unknown): GoesOnFrom | null => {
  const what = isObj(v) ? oneOf(['answer', 'bot'] as const, v.what) : null;
  return isObj(v) && what ? { what, place: str(v.place), question: str(v.question), value: str(v.value) } : null;
};
/** What an older agent does not send is left out, never filled in. */
function newerOf(v: Raw, kind: CardKind, choices: Card['choices']): Pick<Card, 'outcomes' | 'answersPoint' | 'goesOnFrom' | 'recommended'> {
  const goesOnFrom = goesOnFromOf(v.goes_on_from);
  return {
    ...(kind === 'outcome' ? { outcomes: rows(v.outcomes, outcomeOf) } : {}),
    ...(num(v.answers_point) > 0 ? { answersPoint: num(v.answers_point) } : {}),
    ...(goesOnFrom ? { goesOnFrom } : {}),
    ...(choices.some((c) => c.id === v.recommended) ? { recommended: str(v.recommended) } : {}),
  };
}

/** null: it does not say which request it is, so nobody could answer it. */
const approvalOf = (v: unknown): Approval | null => (isObj(v) && str(v.session_id) !== '' && str(v.gate_id) !== ''
  ? { session: str(v.session_id), gate: str(v.gate_id), question: v.question === true, helper: str(v.helper), tool: str(v.tool), summary: str(v.summary), cut: v.cut === true, state: v.state === 'ended' ? 'ended' : 'open' }
  : null);

/** GET /feeds/{feed}/cards/{card}: one card, also one that was answered long ago. */
export function oneCardOf(v: unknown): Card {
  const card = cardOf(v);
  if (!card) throw bad('card');
  return card;
}

/** A card, or null for one this page cannot show. */
export function cardOf(v: unknown): Card | null {
  if (!isObj(v)) return null;
  const read = oneOf<CardKind>(CARD_KINDS, v.kind);
  const approval = read === 'approval' ? approvalOf(v.approval) : null;
  // A kind this page does not know, or a request that does not say which one it is: shown with its text and "Later", and with nothing to
  // answer, for what an answer would do is not known here. Never left out in silence: once a Bot waited eight minutes for a yes that way.
  if (read === null || (read === 'approval' && approval === null)) {
    const text = str(v.body) || (isObj(v.approval) ? str(v.approval.summary) : '');
    const can = strs(v.can).filter((k) => k === 'skip');
    return str(v.title) === '' && text === '' ? null : cardOf({ id: v.id, feed: v.feed, bot: v.bot, from: v.from, state: v.state, made_at: v.made_at, why: v.why, kind: 'notice', title: str(v.title) || text, body: str(v.title) ? text : '', can });
  }
  const kind = read;
  const state = oneOf(['waiting', 'answered', 'skipped', 'withdrawn'] as const, v.state);
  if (state === null || str(v.id) === '' || str(v.title) === '' || !Array.isArray(v.can)) return null;
  const choices = rows(v.choices, (x) => (isObj(x) && str(x.id) !== '' && str(x.text) !== '' ? { id: str(x.id), text: str(x.text), sub: str(x.sub), ...showOf(x.show) } : null));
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
    ...showAtOf(v.show),
    state,
    answer: answerOf(v.answer),
    unsure: v.unsure === true,
    suggesting: v.suggesting === true,
    small: v.small === true,
    items: rows(v.items, itemOf),
    suggested: suggestedOf(v.suggested),
    madeAt: at(v.made_at),
    progress: progressOf(v.progress),
    ...newerOf(v, kind, choices),
    ...asksForOf(v, kind),
    ...(approval ? { approval } : {}),
  };
}

/** GET /feeds/{feed}/cards/{card}/files/{point}/{n}. */
export function fileContentOf(v: unknown): FileContent {
  const o = obj(v, 'file');
  if (typeof o.content !== 'string') throw bad('file');
  return { path: str(o.path), kind: oneOf(FILE_KINDS, o.kind) ?? 'other', encoding: o.encoding === 'base64' ? 'base64' : 'utf-8', content: o.content, same: o.same !== false };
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
  // Both, or the agent has no such setting. A word this page does not know is shown as the model's own setting.
  const levels = typeof v.questions_effort === 'string' && typeof v.work_effort === 'string'
    ? { questions_effort: oneOf(agent.EFFORTS, v.questions_effort) ?? '' as const, work_effort: oneOf(agent.EFFORTS, v.work_effort) ?? '' as const } : {};
  return setup && questions && work ? { setup, questions, work, repair: refOf(v.repair), checks: v.checks === true, ...levels } : null;
}
/** The levels of each model a sign-in offers, a list of { model, efforts } in the answer; one that takes none is left out. */
const effortsOf = (v: unknown): ModelChoice['efforts'] =>
  Object.fromEntries((Array.isArray(v) ? v : []).filter(isObj).map((x) => [str(x.model), agent.EFFORTS.filter((e) => strs(x.efforts).includes(e))] as const).filter(([model, takes]) => model !== '' && takes.length > 0));

const settingsOf = (v: unknown): Settings => {
  const s = obj(v, 'settings');
  const dispatch = oneOf(DISPATCHES, s.dispatch);
  return {
    ...(dispatch ? { dispatch } : {}),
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
  return kind ? { kind, title: str(v.title), made: str(v.made), since: at(v.since), ...(Array.isArray(v.answers) ? { answers: strs(v.answers) } : {}) } : null;
};

const workItemOf = (v: unknown): WorkItem | null => {
  if (!isObj(v) || str(v.id) === '') return null;
  const state = oneOf(ITEM_STATES, v.state);
  return {
    id: str(v.id), what: str(v.what), question: str(v.question), value: str(v.value), before: str(v.before),
    ...(num(v.point) > 0 ? { point: num(v.point) } : {}), ...(state ? { state } : {}), ...(str(v.card) !== '' ? { card: str(v.card) } : {}), ...(str(v.note) !== '' ? { note: str(v.note) } : {}),
    ...(str(v.asked_again) !== '' ? { askedAgain: str(v.asked_again) } : {}),
  };
};
/** A message whose state this page does not know is left out: nothing is said about it then, and nothing guessed. */
const sentNewsOf = (v: unknown): SentNews | null => {
  const state = isObj(v) ? oneOf(SENT_STATES, v.state) : null;
  if (!isObj(v) || !state || str(v.id) === '') return null;
  return {
    id: str(v.id), at: at(v.at), state, reply: typeof v.reply === 'number' && v.reply > 0 ? v.reply : null, text: str(v.text), items: rows(v.items, workItemOf),
    ...(at(v.began_at) > 0 ? { beganAt: at(v.began_at) } : {}), ...(v.helps === true ? { helps: true } : {}), ...(state === 'over' ? { why: oneOf(OVER_WHYS, v.why) ?? '' } : {}),
  };
};
const noCardOf = (v: unknown): NoCard | null => (isObj(v) ? { answers: strs(v.answers), code: oneOf(NO_CARD_CODES, v.code) ?? 'other', message: str(v.message), at: at(v.at) } : null);
/** What is being made. Without its words or its number nothing can be said about it, or to it. */
const makingOf = (v: unknown): Making | null => {
  if (!isObj(v) || str(v.title) === '' || str(v.what) === '' || num(v.point) <= 0) return null;
  const { show } = v;
  const kind = isObj(show) ? oneOf(SHOW_KINDS, show.kind) : null;
  const isThere = isObj(show) && kind !== null && (str(show.text) !== '' || str(show.sum) !== '');
  return { title: str(v.title), what: str(v.what), point: num(v.point), show: isThere ? { kind, text: str(show.text), sum: str(show.sum) } : null, can: rows<AnswerKind>(v.can, (x) => oneOf(ANSWER_KINDS, x)) };
};
/** What the Feed tells its Bot. Missing, null, or in a state this page does not know: null, and nothing is shown. */
export function workOf(v: unknown): Work | null {
  const state = isObj(v) ? oneOf(WORK_STATES, v.state) : null;
  if (!isObj(v) || state === null) return null;
  const sends = at(v.sends_at);
  const making = makingOf(v.making);
  // Only a field that is not there at all is an older agent. Empty or unreadable, the agent knows of it, and names nothing.
  const forOthers = v.others === undefined ? undefined : rows(v.others, (o) => (isObj(o) ? rows(o.waiting, workItemOf) : null)).flat();
  return { ...(making ? { making } : {}), ...(forOthers ? { forOthers } : {}), state, bot: str(v.bot), sendsAt: state === 'waits' && sends > 0 ? sends : null, trouble: str(v.trouble), waiting: rows(v.waiting, workItemOf), sent: rows(v.sent, sentNewsOf), onTheWay: typeof v.on_the_way === 'number' ? v.on_the_way : null };
}

/** A row without a readable `cards_day` is left out: what is not said is never "no limit". */
const attachedOf = (v: unknown): Attached | null => {
  if (!isObj(v) || str(v.bot) === '') return null;
  const day = v.cards_day;
  if (day !== null && !(typeof day === 'number' && Number.isInteger(day) && day >= 0)) return null;
  return { bot: str(v.bot), cardsDay: day, cardsToday: num(v.cards_today), waiting: num(v.waiting) };
};

const LEVEL_ROWS = { 'models.questions_effort': 'small', 'models.work_effort': 'model' } as const;
function levelNotesOf(v: unknown): Pick<Feed, 'levelNotes'> {
  const notes = rows(v, (x): LevelNote | null => {
    const field = isObj(x) ? oneOf(Object.keys(LEVEL_ROWS) as (keyof typeof LEVEL_ROWS)[], x.field) : null;
    const asked = isObj(x) ? oneOf(agent.EFFORTS, x.asked) : null;
    return isObj(x) && field && asked ? { row: LEVEL_ROWS[field], asked, takes: strs(x.efforts).flatMap((e) => oneOf(agent.EFFORTS, e) ?? []) } : null;
  });
  return notes.length > 0 ? { levelNotes: notes } : {};
}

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
    work: workOf(f.work),
    ...('no_card' in f ? { noCard: noCardOf(f.no_card) } : {}),
    ...(Array.isArray(f.ready) ? { ready: rows(f.ready, readyOf) } : {}),
    problem: problemOf(f.problem),
    checksOut: isObj(f.checks_out) ? { until: at(f.checks_out.until) || null } : null,
    matchSmall: matchOf(f.match_small),
    ...(isObj(f.unread) && f.unread.folder === true ? { folderUnread: true as const } : {}),
    ...levelNotesOf(f.effort_notes),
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
  const feed = feedOf(p.feed);
  // The page is of one Feed. A card that does not name it is of that one as well: its files are asked for under it.
  const cards = rows(p.cards, cardOf).map((c) => (c.feed === '' ? { ...c, feed: feed.id } : c));
  return { revision: p.revision, feed, cards, withdrawn: strs(p.withdrawn), forYou: rows(p.for_you, itemOf), undone: undoneOf(p.undone), ...(typeof p.waiting_elsewhere === 'number' ? { waitingElsewhere: p.waiting_elsewhere } : {}) };
}

/** POST …/answer: the card as it is now, and the page. */
export function answeredOf(v: unknown): { card: Card | null; page: FeedPage } {
  const o = obj(v, 'answer');
  return { card: cardOf(o.card), page: pageOf(o.page) };
}

// ── map, made, models ─────────────────────────────────────────────────────────────

const placeOf = (v: unknown): Place | null => {
  if (!isObj(v) || str(v.id) === '' || str(v.question) === '') return null;
  const state = oneOf(['open', 'decided', 'for_you', 'made', 'ignored'] as const, v.state);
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
    ...(v.unchecked === true ? { unchecked: true as const } : {}),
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
    return via ? { via, provider: str(x.provider), ready: x.ready === true, code: str(x.code), why: str(x.why), pays: oneOf(['key', 'plan', 'free'] as const, x.pays), setups: { auto: modelsOf(setups.auto), thrifty: modelsOf(setups.thrifty), best: modelsOf(setups.best) }, efforts: effortsOf(x.efforts) } : null;
  });
}

// ── refusals ──────────────────────────────────────────────────────────────────────

/** What a refusal of the agent says beside its code. A detail it does not give is null or ''. */
export interface Refused {
  code: string;
  /** `bot_has_visitors`, `bot_visitors_unknown`: the Bot it is about. */
  bot: string;
  name: string;
  /** `bot_visitors_unknown`: waiting does not help, the agent has to be signed in to Hoody. */
  signIn: boolean;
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
    code: str(o.code), bot: str(d.bot), name: str(d.name), signIn: d.sign_in === true, reason: str(d.reason), state: str(d.state), field: str(d.field), file: str(d.file), now: typeof d.now === 'string' ? d.now : null, stale: d.stale === true, since: sinceOf(d.since),
    early: all.every((x) => typeof x === 'number') ? { of: num(d.of), same: num(d.same), needed: num(d.needed), neededSame: num(d.needed_same) } : null,
  };
}

/** GET /version: what the agent can do of a Feed. `none`: it does not name the capability `feeds`; an agent without the list is older
 *  than the Feed. `older`: it has Feeds, and finishes nothing in them yet (no `feed_effort`). A list that cannot be read is no answer. */
export type FeedsCap = 'none' | 'older' | 'all';
export function feedsCapOf(v: unknown): FeedsCap {
  const caps = isObj(v) ? v.capabilities : undefined;
  if (isObj(v) && caps === undefined && Array.isArray(v.supported)) return 'none';
  if (!Array.isArray(caps)) throw bad('capabilities');
  const has = (name: string): boolean => {
    const mine = caps.filter((c): c is Raw => isObj(c) && c.name === name);
    if (mine.length > 1 || mine.some((c) => typeof c.supported !== 'boolean' || typeof c.available !== 'boolean')) throw bad('capability');
    return mine[0]?.supported === true && mine[0]?.available === true;
  };
  return !has('feeds') ? 'none' : has('feed_effort') ? 'all' : 'older';
}

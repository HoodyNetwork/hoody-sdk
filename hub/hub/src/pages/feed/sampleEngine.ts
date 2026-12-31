// Fixture data only: a small scripted engine that answers as a real agent does, so that the
// sample can really be played: answers change the map, cards are withdrawn, drafts appear after a while, some questions
// have a suggested answer, a key sent twice gives its first result. It asks no model; the texts are example data about a
// command-line tool. It speaks the wire's own names, and the page reads it through the same parsers as a real agent.
import type { Chief, Growing } from './sample/chief/fixtures';
import { SampleDispatch, type Ended, type Matter } from './sample/dispatch';
import type { Laid, Step } from './sample/laid/fixtures';
import { MADE_TEXTS, SAYS, SCRIPT, saidOf, type ScriptCard } from './sample/fixtures';
import type { Reply, Tale, Work } from './sample/story/fixtures';

type Wire = Record<string, unknown>;

/** A refusal as the agent answers it: its HTTP status and code. */
export class EngineError extends Error {
  constructor(readonly status: number, readonly code: string, readonly details: Wire = {}) {
    super(code);
  }
}
const refuse = (status: number, code: string, details: Wire = {}): never => {
  throw new EngineError(status, code, details);
};

interface WCard {
  id: string; feed: string; bot: string; kind: string; from: string; title: string; body: string; why: string; topic: string; place: string;
  rests_on: string[]; made: string; can: string[]; choices: { id: string; text: string; sub: string; show?: Tale['show'] }[]; show?: Tale['show']; spoken: string; state: string;
  answer: Wire | null; unsure: boolean; suggesting: boolean; small: boolean; items: { card: string; place: string; question: string; value: string }[];
  suggested: Wire | null; made_at: string; model: string; cost_usd: number;
  /** Only an agent with the field sheet of 27 December sends these. */
  outcomes?: Wire[]; answers_point?: number; goes_on_from?: Wire | null; recommended?: string;
  /** Of a Bot's question: what it asks for besides words, and where it sends the person. */
  wants?: string; save_as?: string; link?: string;
}
/** Whether a waiting card asks something. A finished thing only shows itself. */
const asksIn = (c: WCard): boolean => !['result', 'outcome', 'for_you'].includes(c.kind);
interface WPlace { id: string; area: string; question: string; state: string; value: string; bot: string; card: string; rests_on: string[]; at: string; earlier: Wire[] }
interface WMade {
  id: string; title: string; kind: string; file: string; bytes: number; sum: string; state: string; version: number; before: string; rests_on: string[]; open: string[];
  stale: boolean; made_for: string; why: string; seen: boolean; at: string; put_in: { path: string; at: string } | null; model: string; cost_usd: number;
  /** The person said what they think of it. An older agent does not send it. */
  judged?: boolean;
  /** It could not be compared with what was decided. */
  unchecked?: boolean;
  /** What was decided for the first time after the draft was ordered. An older agent does not send it. */
  since?: { id: string; place: string; question: string; value: string; short: string }[];
}
interface Hint { choice: string; reason: string; source: string; proposal?: true }
/** `done`: what came of it. */
interface Job { kind: 'cards' | 'draft'; title: string; made: string; since: number; until: number; done?: WMade }
/** An answer one new card is to know. */
interface Heard { tale: Tale | undefined; r: Reply; key: string; from: Wire }
/** The card that was made for one answer, or for several quick ones. */
interface Known { by: Heard[]; card: WCard; undo: () => void }
/** The answer a finished thing came of. */
interface Finished { point: number; item: { question: string; value: string }; reply: number }
/** A told story (sample/chief/fixtures.ts), and what of it is on its cards. */
interface Told {
  by: Chief;
  /** What its Bot is told, and how far that is. */
  dispatch: SampleDispatch;
  tales: Map<string, Tale>;
  /** The answers the next card will know, the first of them, and when it is made. */
  asks: Heard[];
  asksSince: number;
  asksAt: number;
  made: Known[];
  /** The cards that were made because of an answer. */
  knows: Set<string>;
  /** Cards gone past, the one longest ago first: how many cards were gone past and how many answers given then, and how often it has
   *  come back. */
  left: Map<string, { passed: number; answered: number; times: number }>;
  /** Cards there was no room for, and that nobody has seen: they come before any new one, in the order of the story. */
  put: WCard[];
  /** What the Bot has made of answers from before the story, and after how many cards each is shown. */
  before: { after: number; ended: Ended }[];
  /** `passed` when one of them came back last. */
  back: number;
  /** New cards since the last answer. */
  anew: number;
  /** Until then the waiting cards are compared with what the Bot has answered, and a page names the first two alone. */
  comparesUntil: number;
  /** What the Bot has finished and no card tells of yet, and what it thinks of next. */
  finished: Ended[];
  nexts: string[];
  /** What there is to see on a finished card, by the number of the answer and the place in its list. */
  files: Map<string, Wire>;
  /** The Bot's own cards, and what it thought of behind them: they are never put off. */
  keeps: Set<string>;
  /** Laid out by hand: no card comes any more. */
  isStill?: boolean;
  laid?: Pick<Laid, 'making' | 'ready'>;
  /** How that goes on, and since when it stands as it does. */
  steps?: readonly Step[];
  stepAt?: number;
  /** What the Bot is making while no card waits, its number, and since when none does (0: one waits). */
  growing: Growing | null;
  growingPoint: number;
  emptySince: number;
  /** The finished things, the newest first and one per file. */
  ready: (Wire & { path: string })[];
}
/** `begun`: the drafts this press began. */
interface Last { key: string; card: string; begun: Job[]; undo: () => void }

export interface SampleFeed {
  wire: Wire & { id: string; name: string; state: string; revision: number; settings: Wire };
  cards: WCard[];
  places: WPlace[];
  made: WMade[];
  hints: Map<string, Hint>;
  jobs: Job[];
  script: ScriptCard[];
  gone: { id: string; revision: number }[];
  results: Map<string, { status: number; body: unknown }>;
  last: Last | null;
  skips: number;
  answered: number;
  /** Cards the person closed, in whatever way. */
  passed: number;
  /** Cards of drafts they went past: `passed` at that moment, and Infinity once the card has come back. */
  wentPast: Map<string, number>;
  takeAt: number;
  forYou: WCard['items'];
  match: { same: number; of: number };
  /** Questions a day per Bot; null is no limit, and one that is not here has the three it begins with. */
  days: Map<string, number | null>;
  /** How many it put in today. */
  asked: Map<string, number>;
  /** Searches for a suggested answer that are still going on. */
  asks: { card: string; until: number }[];
  /** How often the model was asked again in vain. */
  tries: number;
  /** What a state sets of today's costs, in place of what the sample counts. */
  today?: Wire;
  told?: Told;
  /** What a state sets of the Feed itself, and what that is after "Send again". */
  over?: Wire | undefined;
  again?: Wire | undefined;
}

export interface SampleOptions {
  now?: () => number;
  /** How long writing takes here, against a real one (1). 0: at once. */
  pace?: number;
}

const READY = 5;
const READY_MOST = 8;
// A told story, after the contract for version 1. New cards are made when so few are left. The story is told to its end also to somebody
// who gives no answer (a real agent makes ten without one); after it so many more come, and then those left for later.
const FEW = 3;
const ANEW_MOST = 10;
/** One that was left for later comes back after so many others, once: sooner where something was answered since. */
const LATER = 6;
const LATER_MOST = 15;
/** The card on the screen and the one whose edge is seen: nothing is put before or between them. */
const FIXED = 2;
/** How long the card that knows an answer takes, anew with each quick answer, and at most. (A real one takes some seconds.) */
const MAKE_MS = 700;
const MAKE_MOST = 2000;
const COMPARE_MS = 1200;
/** What the Bot is making is finished so long after the last card. */
const GROWN_MS = 8000;
/** So many finished things are listed. */
const READY_LIST = 12;
const CARDS_MS = 8000;
const DRAFT_MS = 12_000;
/** How long the search for a suggested answer takes. */
const ASK_MS = 1500;
const KEYS_KEPT = 200;
const QUESTION_CAN = ['choice', 'own', 'skip', 'unsure'];

export class SampleEngine {
  feeds: SampleFeed[] = [];
  enabled = true;
  /** Bots that are open to visitors, and those whose visitors cannot be read: a Feed takes neither. */
  readonly open = new Set<string>();
  readonly unread = new Set<string>();
  /** The agent is not signed in to Hoody: it cannot read any Bot's visitors, and says so. */
  agentOut = false;
  /** The agent as it was until 28 December: of what somebody went past it took an answer to a question only. */
  isBefore1228 = false;
  /** Files that lie in the folder and are not the Feed's: name to text. */
  readonly lying = new Map<string, string>();
  private readonly now: () => number;
  private readonly pace: number;
  private count = 0;
  /** What each made thing says. */
  private readonly texts = new Map<string, string>();

  constructor(o: SampleOptions = {}) {
    this.now = o.now ?? Date.now;
    this.pace = o.pace ?? 1;
  }

  private iso(t = this.now()): string {
    return new Date(t).toISOString();
  }

  private id(p: string): string {
    this.count++;
    return `${p}_${this.count.toString(36).padStart(4, '0')}`;
  }

  // ── feeds ───────────────────────────────────────────────────────────────────────

  create(body: Wire): Wire {
    if (typeof body.name !== 'string' || body.name === '') refuse(400, 'bad_request', { field: 'name' });
    if (typeof body.goal !== 'string' || body.goal === '') refuse(400, 'bad_request', { field: 'goal' });
    const { models } = body;
    if (typeof models !== 'object' || models === null) refuse(422, 'validation_error', { field: 'models' });
    for (const bot of (body.bots as string[] | undefined) ?? []) this.mayUse(bot);
    const f: SampleFeed = {
      wire: {
        id: this.id('feed'), name: String(body.name), goal: String(body.goal), folder: String(body.folder ?? ''), bots: (body.bots as string[] | undefined) ?? ['support-desk', 'release-notes'],
        settings: { tone: body.tone ?? 'lively', suggestions: body.suggestions ?? 'when_asked', models, limit: body.limit ?? 'auto', limit_usd: body.limit_usd ?? 0, wishes: [], ...(this.feeds.some((x) => x.told) ? { dispatch: 'auto' } : {}) },
        state: 'new', created_at: this.iso(), started_at: null, revision: 1, problem: null, checks_out: null, match: [],
      },
      cards: [], places: [], made: [], hints: new Map(), jobs: [], script: [...SCRIPT], gone: [], results: new Map(), last: null, skips: 0, answered: 0, passed: 0, wentPast: new Map(), takeAt: 5, forYou: [], match: { same: 0, of: 0 }, days: new Map(), asked: new Map(), asks: [], tries: 0,
    };
    this.feeds.push(f);
    return this.feedWire(f);
  }

  feed(id: string): SampleFeed {
    const f = this.feeds.find((x) => x.wire.id === id) ?? refuse(404, 'feed_not_found');
    this.tick(f);
    return f;
  }

  list(): Wire {
    for (const f of this.feeds) this.tick(f);
    return { feeds: this.feeds.map((f) => this.feedWire(f)) };
  }

  get(id: string): Wire {
    return this.feedWire(this.feed(id));
  }

  patch(id: string, body: Wire): Wire {
    const f = this.feed(id);
    if (body.suggestions === 'by_itself' && !enough(f)) refuse(409, 'too_early', { ...f.match, needed: 10, needed_same: 7 });
    for (const bot of (body.bots as string[] | undefined) ?? []) this.mayUse(bot);
    // A whole path, and not the home folder itself or what is above it.
    const folder = String(body.folder ?? '');
    if (folder !== '' && !/^\/(?!home(\/[^/]*)?$)./.test(folder)) refuse(400, 'bad_request', { field: 'folder' });
    for (const k of ['name', 'goal', 'folder', 'bots'] as const) if (body[k] !== undefined) (f.wire as Wire)[k] = body[k];
    for (const k of ['tone', 'suggestions', 'models', 'limit', 'limit_usd', 'dispatch'] as const) if (body[k] !== undefined) f.wire.settings[k] = body[k];
    if (body.dispatch === 'off') f.told?.dispatch.stop();
    if (body.suggestions === 'when_asked') for (const c of f.cards) if (!c.unsure) c.suggested = null;
    if (body.suggestions === 'every_card') f.cards.forEach((c, i) => { if (c.state === 'waiting' && i % 4 !== 3) c.suggested ??= this.suggestion(f, c); });
    this.bump(f);
    return this.feedWire(f);
  }

  private mayUse(bot: string): void {
    const details = { bot, name: bot.charAt(0).toUpperCase() + bot.slice(1).replace('-', ' ') };
    if (this.open.has(bot)) refuse(409, 'bot_has_visitors', details);
    if (this.agentOut || this.unread.has(bot)) refuse(409, 'bot_visitors_unknown', { ...details, sign_in: this.agentOut });
  }

  /** Questions a day of one attached Bot. */
  setBot(id: string, bot: string, body: Wire): Wire {
    const f = this.feed(id);
    if (!(f.wire.bots as string[]).includes(bot)) refuse(404, 'bot_not_attached', { bot });
    const day = body.cards_day;
    if (day !== null && !(typeof day === 'number' && Number.isInteger(day) && day >= 0)) refuse(400, 'bad_request', { field: 'cards_day' });
    f.days.set(bot, day as number | null);
    this.bump(f);
    return this.feedWire(f);
  }

  remove(id: string): void {
    this.feed(id);
    this.feeds = this.feeds.filter((f) => f.wire.id !== id);
  }

  start(id: string): Wire {
    const f = this.feed(id);
    f.wire.state = 'running';
    f.wire.started_at ??= this.iso();
    f.wire.problem = null;
    this.bump(f);
    if (f.told) this.goOn(f, f.told);
    this.write(f, 0);
    this.tick(f);
    return this.feedWire(f);
  }

  pause(id: string): Wire {
    const f = this.feed(id);
    f.wire.state = 'paused';
    this.bump(f);
    return this.feedWire(f);
  }

  // ── cards ───────────────────────────────────────────────────────────────────────

  /** `bot`: only its cards, finished ones too, and how many of the others ask something. All else is the whole Feed's. */
  page(f: SampleFeed, ahead: number, since = 0, bot?: string): Wire {
    const most = (f.told?.comparesUntil ?? 0) > this.now() ? FIXED : ahead;
    const waiting = f.cards.filter((c) => c.state === 'waiting');
    return {
      revision: f.wire.revision,
      feed: this.feedWire(f),
      ...(bot === undefined ? {} : { waiting_elsewhere: waiting.filter((c) => c.bot !== bot && asksIn(c)).length }),
      cards: structuredClone(waiting.filter((c) => bot === undefined || c.bot === bot).slice(0, most)).map((c) => ({ ...c, progress: progressOf(f, c.place) })),
      // As the agent does it: a card stands in `cards` or here, never in both. One that waits again is not put away.
      withdrawn: f.gone.filter((g) => g.revision > since && !(f.told && f.cards.some((c) => c.id === g.id && c.state === 'waiting'))).map((g) => g.id),
      for_you: structuredClone(f.forYou),
    };
  }

  cards(id: string, ahead: number, since: number, bot?: string): Wire {
    const f = this.feed(id);
    if (bot === '') refuse(400, 'bad_request', { field: 'bot' });
    if (bot !== undefined && !(f.wire.bots as readonly string[]).includes(bot)) refuse(404, 'bot_not_attached');
    return this.page(f, ahead, since, bot);
  }

  /** One press. The same key again gives the first result, whatever happened since. `name`: the key the page knows it by, where that is
   *  another one (fixtures.ts keyOf). */
  answer(id: string, cardId: string, key: string, body: Wire, name = key): Wire {
    const f = this.feed(id);
    const before = f.results.get(key);
    if (before) {
      if (before.status !== 200) throw new EngineError(before.status, String(before.body));
      return structuredClone(before.body) as Wire;
    }
    const keep = (status: number, value: unknown): void => {
      f.results.set(key, { status, body: structuredClone(value) });
      if (f.results.size > KEYS_KEPT) f.results.delete(f.results.keys().next().value!);
    };
    try {
      const c = f.cards.find((x) => x.id === cardId) ?? refuse(404, 'card_not_found');
      const isLate = this.takesLater(f, c, String(body.kind ?? ''));
      /** Undo of a late answer makes it gone past or ignored again; a question that was gone past waits again. */
      const past = isLate && (c.kind !== 'question' || c.answer?.kind === 'ignore') ? { state: c.state, answer: c.answer } : null;
      if (isLate) c.state = 'waiting';
      if (c.state === 'withdrawn') refuse(409, 'card_withdrawn');
      if (c.state !== 'waiting') refuse(409, 'card_closed', { state: c.state });
      const kind = String(body.kind ?? '');
      if (!c.can.includes(kind)) refuse(409, 'answer_not_allowed');
      this.apply(f, c, kind, body, name);
      const { last } = f;
      if (past && last) {
        const { undo } = last;
        last.undo = () => {
          undo();
          Object.assign(c, past);
        };
      }
      const out = { card: structuredClone(c), page: this.page(f, READY) };
      keep(200, out);
      return structuredClone(out);
    } catch (e) {
      if (e instanceof EngineError) keep(e.status, e.code);
      throw e;
    }
  }

  /** Whether a card somebody went past or ignored, and came back to, takes this answer: exactly as the agent decides it.
   *  Kinder than the agent, this sample once hid that a finished draft one had gone past could not be answered any more. */
  private takesLater(f: SampleFeed, c: WCard, kind: string): boolean {
    if (c.state !== 'skipped' || kind === 'skip') return false;
    // A question of a story has no place in this sample; at the agent every one has.
    const isOpen = (place: string): boolean => (f.places.find((p) => p.id === place)?.state ?? 'open') === 'open';
    if (c.answer?.kind === 'ignore') {
      if (c.kind === 'idea') return kind === 'good';
      return c.kind === 'question' && (kind === 'choice' || kind === 'own') && isOpen(c.place);
    }
    if (c.kind === 'question') return ['choice', 'own', 'unsure', ...(this.isBefore1228 ? [] : ['ignore'])].includes(kind) && isOpen(c.place);
    // What a watch noticed is kept at the Bot, which knows no going past: it takes its answers as long as the fault is open.
    if (c.kind === 'notice') return true;
    if (this.isBefore1228) return false;
    switch (c.kind) {
      case 'result': return f.made.some((m) => m.id === c.made && m.state === 'draft' && !m.stale);
      case 'idea': return isOpen(c.place);
      case 'take': return c.items.every((i) => isOpen(String(i.place)));
      case 'for_you': case 'outcome': return true;
      // An approval: its yes or no is given in the chat.
      default: return false;
    }
  }

  private apply(f: SampleFeed, c: WCard, kind: string, body: Wire, key: string): void {
    if (kind === 'unsure') {
      // Taken at once; the search goes on by itself (tick), and may end without a suggestion.
      c.unsure = true;
      c.suggesting = true;
      c.can = c.can.filter((k) => k !== 'unsure');
      // It is the last press now, and it cannot be taken back.
      f.last = null;
      f.asks.push({ card: c.id, until: this.now() + ASK_MS * this.pace });
      this.bump(f);
      return;
    }
    f.forYou = [];
    const choice = c.choices.find((x) => x.id === body.choice);
    if (kind === 'choice' && !choice) refuse(400, 'bad_request', { field: 'choice' });
    const files = Array.isArray(body.files) ? body.files.map(String) : [];
    if (files.length > 0 && !c.wants) refuse(409, 'answer_not_allowed');
    if (files.length > 0 && String(f.wire.folder ?? '') === '') refuse(409, 'no_folder');
    // As the agent: the names of the files stand for the words when there are none.
    const text = String(body.text ?? '') || files.join(', ');
    if (kind === 'own' && text.trim() === '') refuse(400, 'bad_request', { field: 'text' });
    const wasSkips = f.skips;
    const undos: (() => void)[] = [];
    /** Of "Take all": the answers that were taken. */
    const taken: string[] = [];
    // Neither of the two is an answer: the card still takes one.
    const isPassed = kind === 'skip' || kind === 'ignore';
    c.state = isPassed ? 'skipped' : 'answered';
    c.answer = { kind, choice: String(body.choice ?? ''), text, reason: String(body.reason ?? ''), at: this.iso(), by: 'person', said: '' };
    f.passed++;
    undos.push(() => { f.passed--; });
    if (isPassed) f.skips++;
    else {
      f.skips = 0;
      f.answered++;
    }
    if (kind === 'skip' && c.kind === 'result' && !f.wentPast.has(c.id)) {
      f.wentPast.set(c.id, f.passed);
      undos.push(() => { f.wentPast.delete(c.id); });
    }
    const was = { gone: f.gone.length, jobs: [...f.jobs] };
    const old = new Set(f.made.filter((m) => m.stale));
    const decide = (placeId: string, value: string, card: WCard): void => {
      const p = f.places.find((x) => x.id === placeId);
      if (!p) return;
      const before = { ...p };
      undos.push(() => Object.assign(p, before));
      // Taken back, the things that rest on it are what they were as well.
      for (const m of f.made.filter((x) => x.rests_on.includes(placeId))) {
        const { stale, made_for } = m;
        undos.push(() => Object.assign(m, { stale, made_for }));
      }
      this.settle(f, p, value, 'decided', card.id);
    };
    if (kind === 'choice' || kind === 'own') {
      const value = choice ? choice.text : text;
      if (c.small && !c.suggested && f.hints.has(c.id)) {
        f.match.of++;
        if (f.hints.get(c.id)?.choice === choice?.id) f.match.same++;
      }
      decide(c.place, value, c);
    }
    if (kind === 'take_all') {
      for (const i of c.items) {
        // What was answered since the card came keeps its answer.
        if (f.places.find((p) => p.id === i.place)?.state !== 'open') continue;
        const q = f.cards.find((x) => x.id === i.card);
        if (q) {
          const was = q.state;
          undos.push(() => { q.state = was; });
          q.state = 'answered';
        }
        decide(i.place, i.value, c);
        taken.push(i.value);
      }
    }
    if (kind === 'one_by_one') for (const i of c.items) this.again(f, i.card);
    if (kind === 'all_fine') f.forYou = [];
    if (f.told) this.hear(f, f.told, c, body, key, undos);
    // To go past the card of a draft says nothing about the draft.
    else if (c.kind === 'result' && kind !== 'skip') {
      const m = f.made.find((x) => x.id === c.made);
      if (m) {
        const before = { ...m };
        undos.push(() => Object.assign(m, before));
        m.seen = true;
        m.judged = true;
        if (kind === 'not_for_me') {
          m.state = 'rejected';
          this.job(f, { kind: 'draft', title: m.title, made: m.id });
        }
      }
    }
    if (!f.told && c.kind === 'idea' && kind === 'good') this.job(f, { kind: 'draft', title: c.title, made: 'idea' });
    f.last = c.kind === 'notice' ? null : {
      key, card: c.id, begun: [],
      undo: () => {
        for (const u of undos.reverse()) u();
        c.state = 'waiting';
        c.answer = null;
        f.skips = wasSkips;
        if (!isPassed) f.answered--;
        f.cards = [c, ...f.cards.filter((x) => x !== c)];
      },
    };
    this.bump(f);
    this.next(f);
    const drafts = f.jobs.filter((j) => j.kind === 'draft' && !was.jobs.includes(j));
    if (f.last) f.last.begun = drafts;
    Object.assign(c.answer, saidOf(kind, c.kind, choice?.text ?? text, {
      taken,
      begun: drafts[0]?.title ?? '',
      fell: f.gone.length - was.gone,
      stale: f.made.filter((m) => m.stale && !old.has(m)).map((m) => m.title),
      bot: f.told !== undefined,
    }));
  }

  undo(id: string, key: string): Wire {
    const f = this.feed(id);
    const since = f.wire.revision;
    if (!f.last || (key !== '' && f.last.key !== key)) refuse(409, 'nothing_to_undo');
    const { begun, undo } = f.last!;
    const kept = begun.find((j) => j.done && f.made.some((m) => m.id === j.done!.id && m.put_in));
    if (kept) refuse(409, 'nothing_to_undo', { reason: 'put_in', made: kept.done!.id, title: kept.title });
    undo();
    f.last = null;
    const undone = this.unmake(f, begun);
    // A card waits again: that no question came back is said only while none does.
    if (['busy', 'ask_failed', 'nothing_new'].includes(String((f.wire.problem as Wire | null)?.code))) f.wire.problem = null;
    this.bump(f);
    return { ...this.page(f, READY, since), undone };
  }

  /** The drafts an answer began go with it: one that is still being written stops, a finished one is thrown away. */
  private unmake(f: SampleFeed, begun: readonly Job[]): Wire {
    const stopped = begun.filter((j) => f.jobs.includes(j));
    f.jobs = f.jobs.filter((j) => !stopped.includes(j));
    const thrown = begun.filter((j) => j.done && f.made.some((m) => m.id === j.done!.id));
    for (const { done } of thrown) {
      f.made = f.made.filter((m) => m.id !== done!.id);
      for (const c of f.cards) if (c.made === done!.id && c.state === 'waiting') this.withdraw(f, c);
    }
    const first = stopped[0] ?? thrown[0];
    return { what: stopped.length > 0 ? 'stopped' : thrown.length > 0 ? 'discarded' : 'nothing', title: first?.title ?? '', count: stopped.length + thrown.length };
  }

  // ── map, made, wishes ───────────────────────────────────────────────────────────

  decide(id: string, place: string, value: string): Wire {
    const f = this.feed(id);
    const p = f.places.find((x) => x.id === place) ?? refuse(404, 'feed_not_found');
    if (value.trim() === '') refuse(400, 'bad_request', { field: 'value' });
    const since = f.wire.revision;
    this.settle(f, p, value, 'decided', p.card);
    f.last = null;
    for (const c of f.cards) if (c.place === place && c.state === 'waiting') this.withdraw(f, c);
    this.bump(f);
    this.next(f);
    return { place: structuredClone(p), page: this.page(f, READY, since) };
  }

  takeBack(id: string, place: string): Wire {
    const f = this.feed(id);
    const p = f.places.find((x) => x.id === place) ?? refuse(404, 'feed_not_found');
    if (p.state !== 'for_you') refuse(409, 'nothing_to_undo');
    p.state = 'open';
    p.value = '';
    f.last = null;
    f.forYou = f.forYou.filter((i) => i.place !== place);
    this.again(f, p.card);
    this.bump(f);
    return { place: structuredClone(p), page: this.page(f, READY) };
  }

  map(id: string): Wire {
    return { places: this.feed(id).places.map((p) => ({ ...structuredClone(p), short: short(p.value) })) };
  }

  madeList(id: string): Wire {
    return { made: structuredClone(this.feed(id).made) };
  }

  private thing(f: SampleFeed, made: string): WMade {
    return f.made.find((m) => m.id === made) ?? refuse(404, 'made_not_found');
  }

  content(id: string, made: string): Wire {
    const f = this.feed(id);
    const m = this.thing(f, made);
    if (m.state === 'writing' || m.state === 'not_finished') refuse(409, 'made_not_ready', { state: m.state, stale: m.stale });
    if (!m.seen) {
      m.seen = true;
      this.bump(f);
    }
    return { made: structuredClone(m), content: this.texts.get(m.id) ?? '' };
  }

  putIn(id: string, made: string, seen: readonly string[] = []): Wire {
    const f = this.feed(id);
    const m = this.thing(f, made);
    if (f.wire.folder === '') refuse(409, 'no_folder');
    if (m.state !== 'draft' || m.stale) refuse(409, 'made_not_ready', { state: m.state, stale: m.stale });
    if (m.since?.some((x) => !seen.includes(x.id))) refuse(409, 'decided_since', { since: structuredClone(m.since) });
    // Another version of it lies there under the same name.
    const other = f.made.find((x) => x !== m && x.state === 'put_in' && x.file === m.file);
    if (other || this.lying.has(m.file)) refuse(409, 'file_exists', { file: m.file, now: other ? this.texts.get(other.id) : this.lying.get(m.file) });
    m.state = 'put_in';
    m.seen = true;
    m.judged = true;
    m.put_in = { path: `${String(f.wire.folder)}/${m.file}`, at: this.iso() };
    // Its card asked whether it is good, and that is answered now.
    for (const c of f.cards) if (c.made === made && c.state === 'waiting') this.withdraw(f, c);
    this.bump(f);
    this.next(f);
    return structuredClone(m) as unknown as Wire;
  }

  takeOut(id: string, made: string): Wire {
    const f = this.feed(id);
    const m = this.thing(f, made);
    if (this.lying.has(m.file)) refuse(409, 'file_exists', { file: m.file, now: this.lying.get(m.file) });
    m.state = 'draft';
    m.put_in = null;
    this.bump(f);
    return structuredClone(m) as unknown as Wire;
  }

  remake(id: string, made: string): Wire {
    const f = this.feed(id);
    const m = this.thing(f, made);
    if (f.wire.state !== 'running') refuse(409, 'feed_not_started');
    if (m.state === 'writing') refuse(409, 'made_not_ready', { state: m.state, stale: m.stale });
    m.judged = true;
    this.job(f, { kind: 'draft', title: m.title, made: m.id });
    this.bump(f);
    return structuredClone(m) as unknown as Wire;
  }

  addWish(id: string, text: string): Wire {
    const f = this.feed(id);
    if (text.trim() === '') refuse(400, 'bad_request', { field: 'text' });
    const since = f.wire.revision;
    const wishes = f.wire.settings.wishes as Wire[];
    if (wishes.length >= 10) refuse(429, 'too_many');
    f.wire.settings.wishes = [...wishes, { id: this.id('wish'), text, at: this.iso() }];
    // The next cards follow the wish: bigger questions first, or ideas.
    const first = /bigger/i.test(text) ? (c: WCard) => c.topic === 'scope' : /ideas/i.test(text) ? (c: WCard) => c.kind === 'idea' : null;
    if (first) {
      const s = f.script.find((x) => (/ideas/i.test(text) ? x.kind === 'idea' : x.topic === 'scope'));
      if (s && !f.cards.some((c) => c.state === 'waiting' && first(c))) this.put(f, s);
      f.cards.sort((a, b) => Number(first(b)) - Number(first(a)));
    }
    this.bump(f);
    return this.page(f, READY, since);
  }

  removeWish(id: string, wish: string): Wire {
    const f = this.feed(id);
    f.wire.settings.wishes = (f.wire.settings.wishes as Wire[]).filter((w) => w.id !== wish);
    this.bump(f);
    return this.page(f, READY);
  }

  // ── inside ──────────────────────────────────────────────────────────────────────

  bump(f: SampleFeed): void {
    f.wire.revision++;
  }

  private feedWire(f: SampleFeed): Wire {
    const by = (s: string): number => f.places.filter((p) => p.state === s).length;
    const cents = f.answered * 0.004 + f.made.length * 0.03;
    const plan = ((f.wire.settings.models as Wire).work as Wire).via !== 'key';
    return structuredClone({
      ...f.wire,
      counts: { waiting: f.cards.filter((c) => c.state === 'waiting').length, new: f.made.filter((m) => !m.seen && m.state === 'draft').length, open: by('open'), decided: by('decided') },
      today: { day: this.iso().slice(0, 10), usd: cents, key_usd: plan ? 0 : cents, price_known: true, limit_usd: f.wire.settings.limit === 'amount' ? f.wire.settings.limit_usd : f.wire.settings.limit === 'auto' && !plan ? 0.5 : null, pays: plan ? 'plan' : 'key', ...f.today },
      working: f.jobs.map((j) => ({ kind: j.kind, title: j.title, made: j.made, since: this.iso(j.since) })),
      // The other states are of an agent that does not tell its Bots yet.
      ...(f.told ? {
        work: { ...f.told.dispatch.wire(f.wire.settings.dispatch === 'off' ? 'off' : f.wire.state === 'paused' ? 'paused' : ''), ...makingOf(f.told) }, no_card: null,
        ...(f.told.laid?.ready ? { ready: f.told.laid.ready } : f.told.by.growing ? { ready: f.told.ready.map(({ path: _, ...x }) => x) } : {}),
        working: f.told.asks.length === 0 ? [] : [{ kind: 'cards', title: SAYS.cards, answers: f.told.asks.map((x) => x.key), since: this.iso(f.told.asksSince) }],
      } : {}),
      ...f.over,
      match_small: { topic: '', ...f.match, enough: enough(f) },
      attached: (f.wire.bots as string[]).map((bot) => ({ bot, cards_day: f.days.has(bot) ? f.days.get(bot) : 3, cards_today: f.asked.get(bot) ?? 0, waiting: f.cards.filter((c) => c.state === 'waiting' && c.bot === bot && asksIn(c)).length })),
    });
  }

  private suggestion(f: SampleFeed, c: WCard): Wire | null {
    const h = f.hints.get(c.id);
    const choice = c.choices.find((x) => x.id === h?.choice);
    return h && choice ? { choice: choice.id, text: choice.text, reason: h.reason, source: h.source, by: h.proposal ? 'claude-code/claude-haiku-5-5' : 'Hoody AI', sure: h.proposal ? 0 : 0.9, proposal: h.proposal === true } : null;
  }

  private withdraw(f: SampleFeed, c: WCard): void {
    c.state = 'withdrawn';
    f.gone.push({ id: c.id, revision: f.wire.revision + 1 });
  }

  /** A place gets a value: what rested on another one is asked anew, and made things say what they were made for. */
  private settle(f: SampleFeed, p: WPlace, value: string, state: string, card: string): void {
    const was = p.state === 'open' ? '' : p.value;
    Object.assign(p, { value, state, card, at: this.iso(), earlier: was ? [...p.earlier, { state: p.state, value: was, at: p.at }] : p.earlier });
    // A draft that was written while this was still open says so, and the first answer makes it out of date as well.
    if (was === '') for (const m of f.made) if (m.open.includes(p.question) && m.state !== 'writing') Object.assign(m, { stale: true, made_for: 'open' });
    if (was === '' || was === value) return;
    for (const c of f.cards) if (c.state === 'waiting' && c.rests_on.includes(p.id)) this.withdraw(f, c);
    for (const m of f.made) if (m.rests_on.includes(p.id) && m.state !== 'writing') Object.assign(m, { stale: true, made_for: was });
  }

  private again(f: SampleFeed, card: string): void {
    const c = f.cards.find((x) => x.id === card);
    if (!c) return;
    Object.assign(c, { state: 'waiting', answer: null });
    f.cards = [...f.cards.filter((x) => x !== c), c];
  }

  private card(f: SampleFeed, o: Partial<WCard> & Pick<WCard, 'kind' | 'title' | 'can'>): WCard {
    return {
      id: this.id('card'), feed: f.wire.id, bot: 'support-desk', from: 'made', body: '', why: '', topic: 'other', place: '', rests_on: [], made: '', choices: [], spoken: '', state: 'waiting', answer: null,
      unsure: false, suggesting: false, small: false, items: [], suggested: null, made_at: this.iso(), model: 'hoody-ai/hoody-free', cost_usd: 0.0008, ...o,
    };
  }

  /** The next written card of the script joins the waiting ones. */
  put(f: SampleFeed, s: ScriptCard): WCard {
    f.script = f.script.filter((x) => x !== s);
    const places = (s.restsOn ?? []).filter((r) => f.places.some((p) => p.id === r));
    // Only a Bot of this Feed asks in it: beside the one Bot of a new Feed its first card would be missing otherwise.
    const bots = f.wire.bots as string[];
    const bot = bots.includes(s.bot) ? s.bot : bots[0] ?? s.bot;
    const c = this.card(f, {
      kind: s.kind, bot, title: s.title, body: s.body, why: s.why, topic: s.topic, place: s.place ?? '', rests_on: places, small: s.small === true,
      can: s.kind === 'idea' ? ['good', 'not_for_me', 'skip'] : s.kind === 'notice' ? ['repair', 'already', 'never', 'skip'] : [...QUESTION_CAN],
      from: s.kind === 'notice' ? 'noticed' : 'made',
      choices: s.choices?.map(([text, sub], i) => ({ id: s.kind === 'notice' ? ['repair', 'already', 'never'][i]! : 'abcd'[i]!, text, sub: sub ?? '' })) ?? [],
    });
    if (s.suggest) f.hints.set(c.id, { choice: s.suggest[0], reason: s.suggest[1], source: 'installs.csv' });
    if (s.place && s.area && !f.places.some((p) => p.id === s.place)) {
      f.places.push({ id: s.place, area: s.area, question: s.asks ?? s.title, state: 'open', value: '', bot, card: c.id, rests_on: places, at: this.iso(), earlier: [] });
    }
    if (f.wire.settings.suggestions === 'every_card' && f.cards.length % 4 !== 3) c.suggested = this.suggestion(f, c);
    if (f.wire.settings.suggestions === 'by_itself' && c.small && f.hints.has(c.id)) {
      const p = f.places.find((x) => x.id === c.place);
      const value = c.choices.find((x) => x.id === f.hints.get(c.id)?.choice)?.text ?? '';
      if (p && f.forYou.length < 5) {
        Object.assign(p, { state: 'for_you', value });
        c.state = 'answered';
        f.forYou = [...f.forYou, { card: c.id, place: p.id, question: p.question, value }];
      }
    }
    f.cards.push(c);
    return c;
  }

  private job(f: SampleFeed, j: Pick<Job, 'kind' | 'title' | 'made'>): void {
    const ms = (j.kind === 'cards' ? CARDS_MS : DRAFT_MS) * this.pace;
    f.jobs.push({ ...j, since: this.now(), until: this.now() + ms });
  }

  /** New questions are begun when fewer than five wait, and never after five skips in a row. */
  private write(f: SampleFeed, after?: number): void {
    if (f.wire.state !== 'running' || f.wire.problem || f.skips >= READY || f.script.length === 0 || f.jobs.some((j) => j.kind === 'cards')) return;
    if (f.cards.filter((c) => c.state === 'waiting').length >= READY) return;
    this.job(f, { kind: 'cards', title: SAYS.cards, made: '' });
    if (after !== undefined) f.jobs.at(-1)!.until = this.now() + after;
  }

  // ── a told story ────────────────────────────────────────────────────────────────

  /** From now on this Feed is told by `by`, card after card, without an end. `isSecondDay`: some answers were given the day before, and
   *  what the Bot has made of them is shown among the first cards. */
  tell(f: SampleFeed, by: Chief, isSecondDay = false): void {
    const dispatch = new SampleDispatch((f.wire.bots as string[])[0] ?? '');
    const known = isSecondDay ? dispatch.knew(by.before.map(({ question, value, work }, i) => ({ item: { id: `before_${i}`, what: 'decided', question, value, before: '' }, work })), this.now() - 14 * 3_600_000) : [];
    f.told = {
      by, dispatch, tales: new Map(), asks: [], asksSince: 0, asksAt: 0, made: [], knows: new Set(), left: new Map(), put: [], before: known.map((ended, i) => ({ after: by.before[i]!.after, ended })),
      back: 0, anew: 0, comparesUntil: 0, finished: [], nexts: [], files: new Map(), keeps: new Set(), growing: by.growing, growingPoint: 0, emptySince: 0, ready: [],
    };
    for (const work of by.ready) this.isReady(f.told, '', { point: dispatch.number(), item: { question: work.done, value: '' }, reply: 0 }, work);
    if (by.growing) f.told.growingPoint = dispatch.number();
    Object.assign(f, { script: [], cards: [], places: [], jobs: [] });
    f.wire.settings.dispatch = 'auto';
    this.next(f);
    this.bump(f);
  }

  /** A told Feed in one state that is laid out by hand (sample/laid/fixtures.ts). */
  lay(f: SampleFeed, { card, over, making, ready, files, again, isStill = false, steps = [] }: Laid): void {
    const told = f.told!;
    Object.assign(told, { isStill, laid: { making, ready }, steps: [...steps], stepAt: this.now() });
    if (isStill) f.cards = [];
    // A question whose work is done in this state was answered: the story has no card for it any more. The card's title ends with it.
    const sent = ((over?.work as Wire | undefined)?.sent ?? []) as { items: { state: string; question: string }[] }[];
    const done = sent.flatMap((n) => n.items).filter((i) => i.state === 'done').map((i) => i.question);
    f.cards = f.cards.filter((c) => c.state !== 'waiting' || !done.some((question) => c.title.endsWith(question)));
    if (card) f.cards = [this.card(f, { bot: (f.wire.bots as string[])[0] ?? '', kind: '', title: '', can: [], ...card }), ...f.cards];
    for (const [at, content] of Object.entries(files ?? {})) told.files.set(at, content);
    Object.assign(f, { over, again });
    this.bump(f);
  }
  /** What is laid out goes on by one step, when that is due. */
  private stepOn(f: SampleFeed, told: Told, isFaulty = false): void {
    const step = told.steps?.[0];
    if (!step || (step.after === 'faulty' ? !isFaulty : this.now() - (told.stepAt ?? 0) < step.after * this.pace)) return;
    told.steps = told.steps!.slice(1);
    told.stepAt = this.now();
    for (const c of f.cards) if (c.state === 'waiting') this.withdraw(f, c);
    if (step.card) f.cards.push(this.card(f, { bot: (f.wire.bots as string[])[0] ?? '', kind: '', title: '', can: [], ...step.card }));
    for (const [at, content] of Object.entries(step.files ?? {})) told.files.set(at, content);
    told.laid = { ...told.laid, making: step.making };
    f.over = step.over;
    this.bump(f);
  }
  /** What the page found when it looked a finished sheet over. The first time counts, and only for the text it has now. */
  measured(id: string, card: string, point: string, n: string, { sum, faults }: Wire): Wire {
    const f = this.feed(id);
    if (!Array.isArray(faults)) return refuse(400, 'bad_request');
    const c = f.cards.find((x) => x.id === card) ?? refuse(404, 'card_not_found');
    const file = (c.outcomes?.find((o) => String(o.point) === point)?.files as Wire[] | undefined)?.[Number(n)];
    if (file?.measure === true && file.sum === sum) {
      Object.assign(file, { measure: false, measured: faults.length > 0 ? 'still_faulty' : 'fine' });
      this.bump(f);
      if (f.told && faults.length > 0 && c.state === 'waiting') this.stepOn(f, f.told, true);
    }
    return this.page(f, READY);
  }

  private taleCard(f: SampleFeed, told: Told, tale: Tale): WCard {
    const c = this.card(f, {
      kind: tale.kind, bot: (f.wire.bots as string[])[0] ?? '', title: tale.title, body: tale.body ?? '', why: tale.why ?? '', topic: tale.topic ?? 'other',
      can: [tale.kind === 'idea' ? 'good' : 'choice', 'own', 'ignore', 'skip'],
      choices: tale.choices?.map(([text, sub, show], i) => ({ id: 'abcd'[i]!, text, sub: sub ?? '', ...(show ? { show } : {}) })) ?? [],
      ...(tale.show ? { show: tale.show } : {}),
    });
    c.recommended = c.choices.find((x) => x.id === tale.takes)?.id ?? '';
    // Every question has a place on the Map, and its answer is named by that.
    if (tale.kind === 'question') c.place = `place_${c.id}`;
    const was = tale.from === undefined ? undefined : told.by.answerTo(tale.from);
    if (was) c.goes_on_from = { what: 'answer', place: String(tale.from), question: was.question, value: was.reply.text };
    told.tales.set(c.id, tale);
    return c;
  }

  /** An answer to a card of the story: the Bot is told, and one new card is made that knows it (make). `key`: that of the press. */
  private hear(f: SampleFeed, told: Told, c: WCard, body: Wire, key: string, undos: (() => void)[]): void {
    const [kind, choice, reason] = [String(body.kind), String(body.choice ?? ''), String(body.reason ?? '')];
    // What is finished was seen once and does not come back.
    if (kind === 'skip') return c.kind === 'outcome' ? undefined : this.leave(f, told, c);
    const tale = told.tales.get(c.id);
    if (kind === 'ignore') return this.ignore(f, told, c, tale, undos);
    told.anew = 0;
    const text = kind === 'own' ? String(body.text) : kind === 'good' ? 'Good' : kind === 'not_for_me' ? reason || 'Not like this' : c.choices.find((x) => x.id === choice)?.text ?? '';
    const r: Reply = { id: (kind === 'choice' ? choice : kind) as Reply['id'], text };
    if (tale?.id !== undefined && kind !== 'not_for_me') {
      const { id } = tale;
      told.by.hears(tale, r);
      this.retell(f, told, id);
      undos.push(() => this.forget(f, told, id));
    }
    const matter = this.matterOf(told, c, body, tale, r);
    if (matter && f.wire.settings.dispatch !== 'off') {
      told.dispatch.tell(matter, this.now());
      undos.push(() => told.dispatch.takeBack(matter.item.id, this.now()));
    }
    if (tale?.fills) {
      // The answer is all that was missing: the finished thing is the next card, and the Bot only hears of it.
      const { ready } = told;
      const card = this.ownResult(f, told, 0, { point: told.dispatch.number(), item: { question: c.title, value: text }, reply: 0 }, tale.fills(r));
      undos.push(() => {
        this.withdraw(f, card);
        told.ready = ready;
      });
      return;
    }
    // What somebody says of a finished thing, or to what the Bot asked back about it, leads to the next finished one.
    if (c.kind === 'outcome' || c.answers_point || told.by.growing) return;
    const heard: Heard = { tale, r, key, from: { what: 'answer', place: c.place, question: c.title, value: text } };
    if (told.asks.length === 0) told.asksSince = this.now();
    told.asks.push(heard);
    told.asksAt = Math.min(this.now() + MAKE_MS * this.pace, told.asksSince + MAKE_MOST * this.pace);
    undos.push(() => this.unhear(f, told, heard));
  }

  /** It never comes back, the Bot hears nothing, and no card is made of it. After two of one sort the others of that sort come last. */
  private ignore(f: SampleFeed, told: Told, c: WCard, tale: Tale | undefined, undos: (() => void)[]): void {
    const left = told.left.get(c.id);
    told.left.delete(c.id);
    undos.push(() => { if (left) told.left.set(c.id, left); });
    if (!tale) return;
    told.by.ignores(tale, 1);
    undos.push(() => told.by.ignores(tale, -1));
    const isUnwanted = (x: WCard): boolean => { const of = told.tales.get(x.id); return of?.id !== undefined && !told.knows.has(x.id) && told.by.isUnwanted(of); };
    for (const x of [...f.cards.filter((w) => w.state === 'waiting').slice(FIXED), ...told.put].filter(isUnwanted)) {
      this.withdraw(f, x);
      told.by.untell(told.tales.get(x.id)!.id!);
    }
    told.put = told.put.filter((x) => !isUnwanted(x));
  }

  /** An answer has come: a chapter that waits already, that nobody has seen, and that goes on from it is told anew and says so. */
  private retell(f: SampleFeed, told: Told, id: string): void {
    const anew = (c: WCard): WCard | null => {
      const tale = told.tales.get(c.id);
      const now = tale?.id === undefined || tale.from !== undefined || told.knows.has(c.id) ? null : told.by.retold(tale.id);
      if (now?.from !== id) return null;
      const card = this.taleCard(f, told, now);
      if (told.keeps.has(c.id)) told.keeps.add(card.id);
      return card;
    };
    for (const c of f.cards.filter((x) => x.state === 'waiting').slice(FIXED)) {
      const card = anew(c);
      if (!card) continue;
      this.withdraw(f, c);
      f.cards = f.cards.flatMap((x) => (x === c ? [c, card] : [x]));
    }
    told.put = told.put.map((c) => anew(c) ?? c);
  }

  /** An answer was taken back: a chapter that goes on from it, and that nobody has seen, is told again in its turn. */
  private forget(f: SampleFeed, told: Told, id: string): void {
    told.by.forgets(id);
    const goesOn = (c: WCard): boolean => told.tales.get(c.id)?.from === id;
    for (const c of [...f.cards.filter((x) => x.state === 'waiting').slice(FIXED), ...told.put].filter(goesOn)) {
      this.withdraw(f, c);
      told.by.untell(told.tales.get(c.id)!.id!);
    }
    told.put = told.put.filter((c) => !goesOn(c));
  }

  /** What the Bot hears of a press: a decision, a yes to an idea, and what should be different about something it made. "Good" to
   *  that and "Not for me" stay here (null). */
  private matterOf(told: Told, c: WCard, body: Wire, tale: Tale | undefined, r: Reply): Matter | null {
    const [kind, choice, reason] = [String(body.kind), String(body.choice ?? ''), String(body.reason ?? '')];
    if (c.kind === 'outcome') {
      const o = c.outcomes?.find((x) => String(x.point) === choice) ?? c.outcomes?.[0];
      if (kind !== 'not_for_me' || !o) return null;
      const file = told.files.get(`${String(o.point)}/0`);
      const was = { file: String(file?.path ?? ''), text: String(file?.content ?? '') };
      return {
        item: { id: `outcome:${c.id}:${String(o.point)}`, what: 'wish', question: String(o.title), value: reason, before: '' },
        work: reason ? told.by.instead(String(body.instead ?? '')) ?? told.by.again(was, reason) : null, ...(reason ? {} : { back: told.by.different(String(o.title), was) }),
      };
    }
    if (kind === 'not_for_me') return null;
    const isWanted = kind === 'good';
    return { item: { id: isWanted ? `idea:${c.id}` : c.place, what: isWanted ? 'wanted' : 'decided', question: c.title, value: isWanted ? '' : r.text, before: '' }, work: tale?.starts?.(r) ?? null };
  }

  /** One new card that knows the answer, and only one for several quick ones. It stands third, also with a full stock: behind the card
   *  on the screen and the one whose edge is seen, and behind one that was promised a place there before. */
  private make(f: SampleFeed, told: Told): void {
    const by = told.asks;
    told.asks = [];
    const own = by.reduceRight<Tale | null>((found, { tale, r }) => found ?? tale?.heard?.(r) ?? null, null);
    const { from } = by.at(-1)!;
    const known = own ? this.ownCard(f, told, own) : this.nameIt(f, told, from);
    if (own) known.card.goes_on_from = from;
    told.made.push({ by, ...known });
    this.putOff(f, told);
  }

  /** Taken back: the card that knew it goes. If it knew others as well, a new one is made for them. */
  private unhear(f: SampleFeed, told: Told, heard: Heard): void {
    if (told.asks.includes(heard)) {
      told.asks = told.asks.filter((x) => x !== heard);
      return;
    }
    const known = told.made.find((x) => x.by.includes(heard));
    if (known?.card.state !== 'waiting') return;
    told.made = told.made.filter((x) => x !== known);
    known.undo();
    told.asks.unshift(...known.by.filter((x) => x !== heard));
    told.asksAt = this.now();
  }

  private ownCard(f: SampleFeed, told: Told, tale: Tale): Omit<Known, 'by'> {
    const card = this.taleCard(f, told, tale);
    this.insert(f, this.behindKnown(f, told), card);
    told.knows.add(card.id);
    return { card, undo: () => this.withdraw(f, card) };
  }

  /** A small answer brings no question of its own: the card that is due next, and that nobody has seen, is made anew and names it.
   *  If every answer brought one more card, whoever answers all of them would never come to what is finished. */
  private nameIt(f: SampleFeed, told: Told, from: Wire): Omit<Known, 'by'> {
    const all = f.cards.filter((c) => c.state === 'waiting').slice(FIXED).filter((c) => !told.knows.has(c.id) && c.from !== 'bot');
    const old = all[0] ?? this.oneMore(f, told, true)!;
    const { goes_on_from: before } = old;
    const anew = (goesOn: Wire | null): WCard => {
      const c: WCard = { ...old, id: this.id('card'), state: 'waiting', goes_on_from: goesOn };
      const tale = told.tales.get(old.id);
      if (tale) told.tales.set(c.id, tale);
      if (told.keeps.has(old.id)) told.keeps.add(c.id);
      this.insert(f, this.behindKnown(f, told), c);
      return c;
    };
    this.withdraw(f, old);
    told.left.delete(old.id);
    // One that goes on from an earlier answer says that one.
    const card = anew(before ?? from);
    told.knows.add(card.id);
    return {
      card,
      undo: () => {
        this.withdraw(f, card);
        anew(before ?? null);
      },
    };
  }

  /** One more card behind the others: one there was no room for before, or the next of the story. */
  private oneMore(f: SampleFeed, told: Told, mayGoOn: boolean): WCard | null {
    const tale = told.put.length > 0 ? null : told.by.next(mayGoOn);
    const card = told.put.shift() ?? (tale && this.taleCard(f, told, tale));
    if (!card) return null;
    if (tale) told.anew++;
    card.state = 'waiting';
    this.insert(f, READY_MOST, card);
    return card;
  }

  /** Gone past: it stands last among those that come back. */
  private leave(f: SampleFeed, told: Told, c: WCard): void {
    const times = told.left.get(c.id)?.times ?? 0;
    told.left.delete(c.id);
    told.left.set(c.id, { passed: f.passed, answered: f.answered, times });
  }
  /** It waits again, under its own name: behind the others, or at this place among them. */
  private comeBack(f: SampleFeed, told: Told, c: WCard, at = READY_MOST): void {
    const left = told.left.get(c.id);
    if (left) left.times++;
    told.back = f.passed;
    Object.assign(c, { state: 'waiting', answer: null });
    this.insert(f, at, c);
  }
  /** No room for all of them: the last ones wait until there is, so the story keeps its order. Never the first two, and never one that
   *  knows an answer. */
  private putOff(f: SampleFeed, told: Told): void {
    for (;;) {
      const waits = f.cards.filter((c) => c.state === 'waiting');
      const all = waits.slice(FIXED).filter((c) => !told.knows.has(c.id) && c.from !== 'bot');
      const last = all.findLast((c) => !told.keeps.has(c.id)) ?? all.at(-1);
      if (waits.length <= READY_MOST || !last) return;
      this.withdraw(f, last);
      last.state = 'skipped';
      told.put.unshift(last);
    }
  }

  /** Puts cards among those that wait, `at` places behind the first. */
  private insert(f: SampleFeed, at: number, ...cards: WCard[]): void {
    const waits = f.cards.filter((c) => c.state === 'waiting' && !cards.includes(c));
    f.cards = [...f.cards.filter((c) => c.state !== 'waiting' && !cards.includes(c)), ...waits.slice(0, at), ...cards, ...waits.slice(at)];
  }
  /** Behind the first two cards and behind those that know an answer: they were promised for that place. */
  private behindKnown(f: SampleFeed, told: Told): number {
    const waits = f.cards.filter((c) => c.state === 'waiting');
    let at = FIXED;
    while (at < waits.length && told.knows.has(waits[at]!.id)) at++;
    return at;
  }

  /** The Bot has replied. What it did comes on a finished card and what it asks back on one of its own, both right behind the card on
   *  the screen; of what it only took note of there is nothing to show. */
  private ended(f: SampleFeed, told: Told, all: readonly Ended[]): void {
    told.finished.push(...all.filter((e) => e.work));
    for (const e of all) {
      if (!e.back) continue;
      const card = this.taleCard(f, told, e.back);
      Object.assign(card, { from: 'bot', answers_point: e.point, can: [...card.can, 'unsure'] });
      told.dispatch.shows(e.point, card.id);
      this.cutIn(f, told, card);
    }
  }
  /** Right behind the card on the screen. The one in that place shows its edge, and somebody may be on the way to it: it keeps a place
   *  in front and is not made anew. */
  private cutIn(f: SampleFeed, told: Told, card: WCard): void {
    const edge = f.cards.filter((c) => c.state === 'waiting')[1];
    if (edge) told.knows.add(edge.id);
    told.keeps.add(card.id);
    this.insert(f, 1, card);
  }
  /** Never more than one finished card waits, and what is finished meanwhile is added to it. While one is on the screen the next one
   *  waits, so a question always stands between two. */
  private showEnded(f: SampleFeed, told: Told): void {
    if (told.by.growing) {
      for (const { point, item, work, reply } of told.finished.splice(0)) if (work) this.ownResult(f, told, 1, { point, item, reply }, work);
      return;
    }
    const waits = f.cards.filter((c) => c.state === 'waiting');
    if (told.finished.length === 0 || waits[0]?.kind === 'outcome') return;
    const all = told.finished;
    told.finished = [];
    let card = waits.find((c) => c.kind === 'outcome');
    if (!card) {
      card = this.card(f, { kind: 'outcome', from: 'bot', bot: (f.wire.bots as string[])[0] ?? '', title: all[0]!.work!.done, can: ['good', 'not_for_me', 'skip'], outcomes: [], answers_point: 0 });
      this.cutIn(f, told, card);
    }
    for (const { point, item, work, reply } of all) {
      if (!work) continue;
      card.outcomes!.push(this.result(told, { point, item, reply }, work));
      told.dispatch.shows(point, card.id);
      told.nexts.push(...(work.next ?? []));
    }
    this.putOff(f, told);
  }
  /** One finished thing as the agent sends it. Its file can be read from now on. */
  private result(told: Told, { point, item, reply }: Finished, work: Work): Wire {
    const kind = work.file.endsWith('.html') ? 'page' : work.file.endsWith('.svg') ? 'picture' : 'text';
    if (work.file !== '') told.files.set(`${point}/0`, { path: work.file, kind, encoding: 'utf-8', content: work.text, same: true });
    return {
      point, state: work.needs ? 'not_done' : 'done', question: item.question, value: item.value, title: work.done, text: work.body, needs: work.needs ?? '', link: '', link_answers: '', reply,
      files: work.file === '' ? [] : [{ path: work.file, change: 'changed', kind, bytes: work.text.length, sum: `sum_${point}` }], files_more: 0, ...(work.other === undefined ? {} : { other: work.other }),
    };
  }
  /** A finished thing on a card of its own, `at` places behind the first one that waits. */
  private ownResult(f: SampleFeed, told: Told, at: number, of: Finished, work: Work): WCard {
    const card = this.card(f, { kind: 'outcome', from: 'bot', bot: (f.wire.bots as string[])[0] ?? '', title: work.done, can: ['good', 'not_for_me', 'skip'], outcomes: [this.result(told, of, work)], answers_point: 0 });
    this.insert(f, at, card);
    told.dispatch.shows(of.point, card.id);
    this.isReady(told, card.id, of, work);
    return card;
  }
  private isReady(told: Told, card: string, of: Finished, work: Work): void {
    if (work.file === '') return;
    told.ready = [{ card: card || `card_${of.point}`, name: work.name ?? '', file: 0, path: work.file, ...this.result(told, of, work) }, ...told.ready.filter((x) => x.path !== work.file)].slice(0, READY_LIST);
  }
  /** What the Bot was making is finished, when no card has waited for a while. true: it is on its card now. */
  private isGrown(f: SampleFeed, told: Told): boolean {
    if (!told.growing || f.cards.some((c) => c.state === 'waiting')) {
      told.emptySince = 0;
      return false;
    }
    told.emptySince ||= this.now();
    if (this.now() - told.emptySince < GROWN_MS * this.pace) return false;
    this.ownResult(f, told, 0, { point: told.growingPoint, item: { question: '', value: '' }, reply: 0 }, told.growing.work);
    told.growing = null;
    return true;
  }
  /** What somebody says of a thing that is being made. It can be finished by now: it is told with the number it had, and nothing ever
   *  becomes of the number the words get themselves. */
  tellMaking(id: string, point: unknown, text: unknown): Wire {
    const f = this.feed(id);
    if (typeof point !== 'number' || typeof text !== 'string' || text.trim() === '') return refuse(400, 'bad_request');
    if (!f.told) return refuse(404, 'feed_not_found');
    const title = f.told.laid?.making?.title ?? f.told.growing?.title ?? '';
    f.told.dispatch.tell({ item: { id: `words:${this.id('words')}`, what: 'words', question: String(title), value: text, before: '' }, work: null }, this.now());
    this.bump(f);
    return this.page(f, READY);
  }
  /** What the Bot has in hand, as far as it is, for a state in which the Feed names only its sum. */
  making(id: string, point: string): Wire {
    return structuredClone(this.feed(id).told?.files.get(`making/${point}`) ?? refuse(404, 'file_gone'));
  }
  /** What the Bot thinks of next stands behind what led to it, as soon as all that must stay leaves it a place among the eight. */
  private thinkOn(f: SampleFeed, told: Told): void {
    for (;;) {
      const waits = f.cards.filter((c) => c.state === 'waiting');
      const stay = waits.filter((c, i) => i < FIXED || told.knows.has(c.id) || told.keeps.has(c.id));
      if (told.nexts.length === 0 || stay.length + 1 >= READY_MOST) return;
      const id = told.nexts.shift()!;
      // Its chapter may stand further down already: then that one comes forward.
      const isIt = (c: WCard): boolean => told.tales.get(c.id)?.id === id && !told.knows.has(c.id);
      const tale = told.by.called(id);
      const card = tale ? this.taleCard(f, told, tale) : waits.slice(FIXED).find(isIt) ?? told.put.find(isIt);
      if (!card) continue;
      told.put = told.put.filter((c) => c !== card);
      card.state = 'waiting';
      this.insert(f, Math.max(this.behindKnown(f, told), waits.findLastIndex((c) => told.keeps.has(c.id)) + 1), card);
      told.keeps.add(card.id);
      this.putOff(f, told);
    }
  }

  /** A file on a finished card. */
  file(id: string, point: string, n: string): Wire {
    return structuredClone(this.feed(id).told?.files.get(`${point}/${n}`) ?? refuse(404, 'file_gone'));
  }
  /** What the Bot could not answer goes to it once more (sample/laid/fixtures.ts). */
  sendNow(id: string): Wire {
    const f = this.feed(id);
    if (!f.again) refuse(409, 'nothing_to_send');
    f.over = f.again;
    f.again = undefined;
    this.bump(f);
    return this.feedWire(f);
  }

  /** There is always a next card: a new one, or one that was left for later. */
  private goOn(f: SampleFeed, told: Told): void {
    if (f.wire.state !== 'running' || told.isStill) return;
    if (told.before[0] && f.passed >= told.before[0].after) told.finished.push(told.before.shift()!.ended);
    this.showEnded(f, told);
    this.thinkOn(f, told);
    const waits = (): number => f.cards.filter((c) => c.state === 'waiting').length;
    const left = [...told.left].flatMap(([id, x]) => f.cards.filter((c) => c.id === id && c.state === 'skipped').map((card) => ({ card, ...x })));
    if (told.by.growing) {
      while (this.oneMore(f, told, false));
      // Nothing else waits: what was left for later comes back, once, and never right after itself.
      const again = left.find((x) => x.times === 0 && f.passed > x.passed);
      if (again && waits() === 0) this.comeBack(f, told, again.card);
      return;
    }
    const since = (x: { passed: number }, others: number): boolean => f.passed - Math.max(x.passed, told.back) >= others;
    const due = left.find((x) => x.times === 0 && since(x, f.answered > x.answered ? LATER : LATER_MOST));
    if (due && waits() < READY_MOST) {
      // Somebody left it for later: it is promised a place like those that know an answer, else the new ones would always be before it.
      this.comeBack(f, told, due.card, this.behindKnown(f, told));
      told.knows.add(due.card.id);
    }
    if (waits() > FEW) return;
    while (waits() < READY_MOST) if (!this.oneMore(f, told, told.anew < ANEW_MOST)) break;
    // Nothing new without an answer: those left for later come back, the one gone past longest ago first.
    for (const { card } of left) if (waits() < READY_MOST && card.state === 'skipped') this.comeBack(f, told, card);
  }

  /** What a press sets free. */
  private next(f: SampleFeed): void {
    if (f.told) return this.goOn(f, f.told);
    const has = (place: string): boolean => f.places.some((p) => p.id === place && p.state === 'decided');
    if (f.wire.state === 'running' && has('install') && !f.made.some((m) => m.file === 'landing.html') && !f.jobs.some((j) => j.made === 'landing.html')) this.job(f, { kind: 'draft', title: SAYS.page, made: 'landing.html' });
    if (f.wire.state === 'running' && f.answered >= 4 && !f.made.some((m) => m.file === 'quick-start.md') && !f.jobs.some((j) => j.made === 'quick-start.md')) this.job(f, { kind: 'draft', title: SAYS.quick, made: 'quick-start.md' });
    // Three small questions skipped: one card offers their suggested answers, never among the first five.
    const small = f.cards.filter((c) => c.state === 'skipped' && c.small && !c.unsure && f.hints.has(c.id) && f.places.some((p) => p.id === c.place && p.state === 'open'));
    const past = f.cards.filter((c) => c.state !== 'waiting').length;
    if (small.length >= 3 && past >= f.takeAt && !f.cards.some((c) => c.kind === 'take' && c.state === 'waiting')) {
      f.takeAt = past + 12;
      const items = small.slice(0, 3).map((c) => ({ card: c.id, place: c.place, question: f.places.find((p) => p.id === c.place)!.question, value: String(this.suggestion(f, c)!.text) }));
      f.cards.unshift(this.card(f, { kind: 'take', title: SAYS.take, can: ['take_all', 'one_by_one', 'skip'], items, model: '', cost_usd: 0 }));
    }
    this.write(f);
    // Nothing else waits: open questions come back, the one skipped longest ago first.
    if (f.cards.filter((c) => c.state === 'waiting').length < 2 && (f.skips >= READY || f.script.length === 0)) {
      const back = f.cards.filter((c) => c.state === 'skipped' && c.id !== f.last?.card && c.kind === 'question').slice(0, 2);
      for (const c of back) this.again(f, c.id);
    }
    // The card of a draft that was only gone past comes up once more, after five other cards and never as the only one.
    if (f.cards.some((c) => c.state === 'waiting')) {
      const due = f.cards.filter((c) => c.kind === 'result' && c.state === 'skipped' && f.passed - (f.wentPast.get(c.id) ?? Infinity) >= 5 && f.made.some((m) => m.id === c.made && m.state === 'draft' && !m.stale && !m.judged));
      for (const c of due) {
        f.wentPast.set(c.id, Infinity);
        this.again(f, c.id);
        f.cards = [c, ...f.cards.filter((x) => x !== c)];
      }
    }
    if (f.forYou.length >= 5 && !f.cards.some((c) => c.kind === 'for_you' && c.state === 'waiting')) f.cards.unshift(this.card(f, { kind: 'for_you', title: SAYS.forYou, can: ['all_fine', 'skip'], items: [...f.forYou], model: '', cost_usd: 0 }));
  }

  /** What was due since the last look: written cards and finished drafts. */
  tick(f: SampleFeed): void {
    const found = f.asks.filter((a) => a.until <= this.now());
    if (found.length > 0) {
      f.asks = f.asks.filter((a) => !found.includes(a));
      for (const a of found) {
        const c = f.cards.find((x) => x.id === a.card);
        if (c) Object.assign(c, { suggesting: false, suggested: this.suggestion(f, c) });
      }
      this.bump(f);
    }
    if (f.wire.state !== 'running') return;
    if (f.told) {
      const { told } = f;
      this.stepOn(f, told);
      const now = this.now();
      const { changed, ended } = told.dispatch.tick(now, this.pace);
      const answered = ended.length > 0;
      this.ended(f, told, ended);
      // Where three that were promised a place still stand there, it waits, and comes with the next answer: one card for both.
      const isMade = told.asks.length > 0 && told.asksAt <= now && !told.isStill && this.behindKnown(f, told) < FIXED + 3;
      if (isMade) this.make(f, told);
      const isCompared = !answered && told.comparesUntil > 0 && told.comparesUntil <= now;
      if (answered) told.comparesUntil = now + COMPARE_MS * this.pace;
      else if (isCompared) told.comparesUntil = 0;
      if (!told.isStill && this.isGrown(f, told)) this.bump(f);
      if (!changed && !isMade && !isCompared) return;
      this.bump(f);
      return this.next(f);
    }
    this.askAgain(f);
    const due = f.jobs.filter((j) => j.until <= this.now());
    if (due.length === 0) return;
    f.jobs = f.jobs.filter((j) => !due.includes(j));
    for (const j of due) {
      if (j.kind === 'cards') {
        const room = READY_MOST - 1 - f.cards.filter((c) => c.state === 'waiting').length;
        for (const s of f.script.filter((x) => !x.after || f.places.some((p) => p.id === x.after && p.state === 'decided') || f.answered >= 8).slice(0, Math.min(4, room))) this.put(f, s);
      } else this.finish(f, j);
    }
    this.bump(f);
    this.next(f);
  }

  /** "busy": the model is asked again after 5, 15, then every 60 s. Here the third time brings questions. */
  private askAgain(f: SampleFeed): void {
    const p = f.wire.problem as { code: string; until: string | null } | null;
    if (p?.code !== 'busy' || p.until === null || Date.parse(p.until) > this.now()) return;
    f.tries++;
    if (f.tries < 2) this.problem(f, 'busy', this.now() + 15_000);
    else {
      f.tries = 0;
      f.wire.problem = null;
      this.write(f, 0);
      this.bump(f);
    }
  }

  /** What a file rests on, what of it is still open, and its words, all with what is decided now. */
  private written(f: SampleFeed, file: string): { needs: string[]; open: string[]; text: string } {
    const needs = file === 'landing.html' ? ['install', 'price', 'demo', 'line', 'length'] : [];
    const decided = (id: string): WPlace | undefined => f.places.find((p) => p.id === id && p.state === 'decided');
    return {
      needs,
      open: needs.filter((n) => !decided(n)).map((n) => f.places.find((p) => p.id === n)?.question ?? OPEN_WORDS[n]!),
      text: (MADE_TEXTS[file] ?? MADE_TEXTS['idea.md']!).replace(/\{(\w+)\}/g, (_, p: string) => decided(p)?.value ?? 'still open'),
    };
  }

  /** For a prepared story (fixtures.ts): its drafts are as if they were written after its last answer. */
  upToDate(f: SampleFeed): void {
    for (const m of f.made.filter((x) => x.made_for === 'open')) {
      const { open, text } = this.written(f, m.file);
      Object.assign(m, { open, stale: false, made_for: '' });
      this.texts.set(m.id, text);
    }
  }

  /** `unchecked`: the agent could not compare the draft with what was decided, and its card warns of it. */
  finish(f: SampleFeed, j: Pick<Job, 'title' | 'made' | 'done'>, unchecked = false): WMade {
    const before = f.made.find((m) => m.id === j.made);
    const file = before?.file ?? (j.made === 'idea' ? 'idea.md' : j.made);
    const { needs, open, text } = this.written(f, file);
    const m: WMade = {
      id: this.id('made'), title: j.title, kind: file.endsWith('.html') ? 'page' : file.endsWith('.csv') ? 'table' : 'text', file, bytes: 900, sum: '', state: 'draft', version: (before?.version ?? 0) + 1, before: before?.id ?? '',
      rests_on: needs, open, stale: false, made_for: '', why: 'Your answers, and nine pages of your docs.', seen: false, judged: false, at: this.iso(), put_in: null, model: 'hoody-ai/hoody-free', cost_usd: 0.03, unchecked,
    };
    // Written once, with what was decided then: a later answer makes it out of date and does not change it.
    this.texts.set(m.id, text);
    // The one before stays as it is.
    f.made = [m, ...f.made];
    j.done = m;
    const from = f.places.filter((p) => needs.includes(p.id) && p.state === 'decided').map((p) => p.value);
    // What the person must not miss stands last, as the agent writes it.
    const body = [
      from.length === 0 ? 'Made from your goal; nothing was decided for it yet.' : `Made from ${from.length === 1 ? 'one' : from.length} of your answers.`,
      open.length > 0 ? `Still open: ${open.join('; ')}${open.at(-1)?.endsWith('?') ? '' : '.'}` : '',
    ].filter((x) => x !== '').join(' ');
    f.cards.unshift(this.card(f, { kind: 'result', bot: 'release-notes', title: j.title, spoken: `Ready to look at: ${j.title}.`, body, why: m.why, made: m.id, rests_on: needs, can: ['good', 'not_for_me', 'skip'] }));
    return m;
  }

  /** For a state of the sample: a refusal the agent names on the Feed itself. */
  problem(f: SampleFeed, code: string, until: number | null = null): void {
    f.wire.problem = { code, message: SAYS.stopped, until: until === null ? null : this.iso(until), at: this.iso() };
    f.jobs = [];
    this.bump(f);
  }
}

/** What the Bot is making, as far as it is. */
const makingOf = ({ laid, growing, growingPoint }: Told): Wire => (laid?.making ? { making: laid.making } : growing ? { making: { title: growing.title, what: growing.what, point: growingPoint, show: { ...growing.show, sum: `sum_${growingPoint}` }, can: ['own'] } } : {});

/** The first words of a value, at most 28 characters. */
const short = (v: string): string => (v.length <= 28 ? v : `${v.slice(0, 27).trimEnd()}…`);
/** How far the area of a card is, this one counted. */
const progressOf = (f: SampleFeed, place: string): Wire | null => {
  const own = f.places.find((p) => p.id === place);
  if (!own) return null;
  const all = f.places.filter((p) => p.area === own.area);
  return { area: own.area, done: all.filter((p) => p.state === 'decided').length, total: all.length };
};

/** "Answer by itself" opens at ten compared answers of which at least seven were the person's. */
const enough = (f: SampleFeed): boolean => f.match.of >= 10 && f.match.same >= 7;

const OPEN_WORDS: Record<string, string> = { install: 'Install command', price: 'Price', demo: 'Demo', line: 'First line', length: 'Length' };

const ref = (model: string, via: string): Wire => ({ model, via });
/** How hard each of the two rows thinks: '' is the model's own setting. */
const LEVELS = { questions_effort: '', work_effort: '' } as const;
/** The example person's sign-ins, each with models of its own. At Claude two of them have thinking levels: no price is made up. */
export const SAMPLE_MODELS = {
  auto: { setup: 'auto', questions: ref('claude-code/claude-haiku-5-5', 'claude-code'), work: ref('claude-code/claude-haiku-5-5', 'claude-code'), repair: null, checks: true, ...LEVELS },
  thrifty: { setup: 'thrifty', questions: ref('claude-code/claude-haiku-5-5', 'claude-code'), work: ref('claude-code/claude-haiku-5-5', 'claude-code'), repair: null, checks: true, ...LEVELS },
  best: { setup: 'best', questions: ref('claude-code/claude-sonnet-5-6', 'claude-code'), work: ref('claude-code/claude-opus-5-6', 'claude-code'), repair: null, checks: true, ...LEVELS },
} as const;

const via = (models: (typeof SAMPLE_MODELS)[keyof typeof SAMPLE_MODELS], v: string, model: string): Wire => ({ ...models, questions: ref(model, v), work: ref(model, v) });
const GOOGLE = 'google/gemini-4-neon';
export const SAMPLE_CHOICES: Wire = {
  choices: [
    {
      via: 'claude-code', provider: '', ready: true, why: '', pays: 'plan', setups: SAMPLE_MODELS,
      efforts: [{ model: 'claude-code/claude-sonnet-5-6', efforts: ['low', 'medium', 'high'] }, { model: 'claude-code/claude-opus-5-6', efforts: ['low', 'medium', 'high', 'max'] }],
    },
    { via: 'antigravity', provider: '', ready: true, why: '', pays: 'plan', setups: { auto: via(SAMPLE_MODELS.auto, 'antigravity', GOOGLE), thrifty: via(SAMPLE_MODELS.thrifty, 'antigravity', GOOGLE), best: { ...via(SAMPLE_MODELS.auto, 'antigravity', GOOGLE), setup: 'best' } } },
    { via: 'chatgpt', provider: '', ready: false, code: 'not_signed_in', why: 'You are not signed in to ChatGPT on this computer.', pays: 'plan', setups: {} },
    { via: 'hoody-ai', provider: '', ready: true, why: '', pays: 'free', setups: { auto: via(SAMPLE_MODELS.auto, 'hoody-ai', 'hoody-ai/hoody-free'), thrifty: null, best: null } },
  ],
};

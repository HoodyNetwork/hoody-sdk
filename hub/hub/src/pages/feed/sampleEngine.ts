// Fixture data only: a small scripted engine that answers as a real agent does, so that the
// sample can really be played: answers change the map, cards are withdrawn, drafts appear after a while, some questions
// have a suggested answer, a key sent twice gives its first result. It asks no model; the texts are example data about a
// candle shop. It speaks the wire's own names, and the page reads it through the same parsers as a real agent.
import { MADE_TEXTS, SAYS, SCRIPT, saidOf, type ScriptCard } from './sample/fixtures';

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
  rests_on: string[]; made: string; can: string[]; choices: { id: string; text: string; sub: string }[]; spoken: string; state: string;
  answer: Wire | null; unsure: boolean; suggesting: boolean; small: boolean; items: { card: string; place: string; question: string; value: string }[];
  suggested: Wire | null; made_at: string; model: string; cost_usd: number;
}
interface WPlace { id: string; area: string; question: string; state: string; value: string; bot: string; card: string; rests_on: string[]; at: string; earlier: Wire[] }
interface WMade {
  id: string; title: string; kind: string; file: string; bytes: number; sum: string; state: string; version: number; before: string; rests_on: string[]; open: string[];
  stale: boolean; made_for: string; why: string; seen: boolean; at: string; put_in: { path: string; at: string } | null; model: string; cost_usd: number;
  /** The person said what they think of it. An older agent does not send it. */
  judged?: boolean;
  /** What was decided for the first time after the draft was ordered. An older agent does not send it. */
  since?: { id: string; place: string; question: string; value: string; short: string }[];
}
interface Hint { choice: string; reason: string; source: string; proposal?: true }
/** `done`: what came of it. */
interface Job { kind: 'cards' | 'draft'; title: string; made: string; since: number; until: number; done?: WMade }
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
}

export interface SampleOptions {
  now?: () => number;
  /** How long writing takes here, against a real one (1). 0: at once. */
  pace?: number;
}

const READY = 5;
const READY_MOST = 8;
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
        settings: { tone: body.tone ?? 'lively', suggestions: body.suggestions ?? 'when_asked', models, limit: body.limit ?? 'auto', limit_usd: body.limit_usd ?? 0, wishes: [] },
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
    for (const k of ['tone', 'suggestions', 'models', 'limit', 'limit_usd'] as const) if (body[k] !== undefined) f.wire.settings[k] = body[k];
    if (body.suggestions === 'when_asked') for (const c of f.cards) if (!c.unsure) c.suggested = null;
    if (body.suggestions === 'every_card') f.cards.forEach((c, i) => { if (c.state === 'waiting' && i % 4 !== 3) c.suggested ??= this.suggestion(f, c); });
    this.bump(f);
    return this.feedWire(f);
  }

  private mayUse(bot: string): void {
    const details = { bot, name: bot.charAt(0).toUpperCase() + bot.slice(1).replace('-', ' ') };
    if (this.open.has(bot)) refuse(409, 'bot_has_visitors', details);
    if (this.unread.has(bot)) refuse(409, 'bot_visitors_unknown', details);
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

  page(f: SampleFeed, ahead: number, since = 0): Wire {
    return {
      revision: f.wire.revision,
      feed: this.feedWire(f),
      cards: structuredClone(f.cards.filter((c) => c.state === 'waiting').slice(0, ahead)).map((c) => ({ ...c, progress: progressOf(f, c.place) })),
      withdrawn: f.gone.filter((g) => g.revision > since).map((g) => g.id),
      for_you: structuredClone(f.forYou),
    };
  }

  cards(id: string, ahead: number, since: number): Wire {
    return this.page(this.feed(id), ahead, since);
  }

  /** One press. The same key again gives the first result, whatever happened since. */
  answer(id: string, cardId: string, key: string, body: Wire): Wire {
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
      if (c.state === 'withdrawn') refuse(409, 'card_withdrawn');
      if (c.state !== 'waiting') refuse(409, 'card_closed', { state: c.state });
      const kind = String(body.kind ?? '');
      if (!c.can.includes(kind)) refuse(409, 'answer_not_allowed');
      this.apply(f, c, kind, body, key);
      const out = { card: structuredClone(c), page: this.page(f, READY) };
      keep(200, out);
      return structuredClone(out);
    } catch (e) {
      if (e instanceof EngineError) keep(e.status, e.code);
      throw e;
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
    const text = String(body.text ?? '');
    if (kind === 'own' && text.trim() === '') refuse(400, 'bad_request', { field: 'text' });
    const wasSkips = f.skips;
    const undos: (() => void)[] = [];
    /** Of "Take all": the answers that were taken. */
    const taken: string[] = [];
    c.state = kind === 'skip' ? 'skipped' : 'answered';
    c.answer = { kind, choice: String(body.choice ?? ''), text, reason: String(body.reason ?? ''), at: this.iso(), by: 'person', said: '' };
    f.passed++;
    undos.push(() => { f.passed--; });
    if (kind === 'skip') f.skips++;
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
    // To go past the card of a draft says nothing about the draft.
    if (c.kind === 'result' && kind !== 'skip') {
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
    if (c.kind === 'idea' && kind === 'good') this.job(f, { kind: 'draft', title: c.title, made: 'idea' });
    f.last = c.kind === 'notice' ? null : {
      key, card: c.id, begun: [],
      undo: () => {
        for (const u of undos.reverse()) u();
        c.state = 'waiting';
        c.answer = null;
        f.skips = wasSkips;
        if (kind !== 'skip') f.answered--;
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
      match_small: { topic: '', ...f.match, enough: enough(f) },
      attached: (f.wire.bots as string[]).map((bot) => ({ bot, cards_day: f.days.has(bot) ? f.days.get(bot) : 3, cards_today: f.asked.get(bot) ?? 0 })),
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
    const c = this.card(f, {
      kind: s.kind, bot: s.bot, title: s.title, body: s.body, why: s.why, topic: s.topic, place: s.place ?? '', rests_on: places, small: s.small === true,
      can: s.kind === 'idea' ? ['good', 'not_for_me', 'skip'] : s.kind === 'notice' ? ['repair', 'already', 'quiet', 'never', 'skip'] : [...QUESTION_CAN],
      from: s.kind === 'notice' ? 'noticed' : 'made',
      choices: s.choices?.map(([text, sub], i) => ({ id: s.kind === 'notice' ? ['repair', 'already', 'quiet', 'never'][i]! : 'abcd'[i]!, text, sub: sub ?? '' })) ?? [],
    });
    if (s.suggest) f.hints.set(c.id, { choice: s.suggest[0], reason: s.suggest[1], source: 'orders.csv' });
    if (s.place && s.area && !f.places.some((p) => p.id === s.place)) {
      f.places.push({ id: s.place, area: s.area, question: s.asks ?? s.title, state: 'open', value: '', bot: s.bot, card: c.id, rests_on: places, at: this.iso(), earlier: [] });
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

  /** What a press sets free. */
  private next(f: SampleFeed): void {
    const has = (place: string): boolean => f.places.some((p) => p.id === place && p.state === 'decided');
    if (f.wire.state === 'running' && has('scent') && !f.made.some((m) => m.file === 'refills.html') && !f.jobs.some((j) => j.made === 'refills.html')) this.job(f, { kind: 'draft', title: SAYS.page, made: 'refills.html' });
    if (f.wire.state === 'running' && f.answered >= 4 && !f.made.some((m) => m.file === 'clean-the-glass.md') && !f.jobs.some((j) => j.made === 'clean-the-glass.md')) this.job(f, { kind: 'draft', title: SAYS.clean, made: 'clean-the-glass.md' });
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
    const needs = file === 'refills.html' ? ['scent', 'price', 'photo', 'line', 'pack'] : [];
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
      rests_on: needs, open, stale: false, made_for: '', why: 'Your answers, and nine pages of your shop.', seen: false, judged: false, at: this.iso(), put_in: null, model: 'hoody-ai/hoody-free', cost_usd: 0.03,
    };
    // Written once, with what was decided then: a later answer makes it out of date and does not change it.
    this.texts.set(m.id, text);
    // The one before stays as it is.
    f.made = [m, ...f.made];
    j.done = m;
    const from = f.places.filter((p) => needs.includes(p.id) && p.state === 'decided').map((p) => p.value);
    // What the person must not miss stands last, as the agent writes it.
    const body = [
      from.length > 0 ? `Made from ${from.length} of your decisions: ${from.join('; ')}.` : 'Made from your goal; nothing was decided for it yet.',
      open.length > 0 ? `Still open: ${open.join('; ')}.` : '',
      unchecked ? 'Not checked against your decisions.' : '',
    ].filter((x) => x !== '').join(' ');
    f.cards.unshift(this.card(f, { kind: 'result', bot: 'release-notes', title: `Ready to look at: ${j.title}`, body, why: m.why, made: m.id, rests_on: needs, can: ['good', 'not_for_me', 'skip'] }));
    return m;
  }

  /** For a state of the sample: a refusal the agent names on the Feed itself. */
  problem(f: SampleFeed, code: string, until: number | null = null): void {
    f.wire.problem = { code, message: SAYS.stopped, until: until === null ? null : this.iso(until), at: this.iso() };
    f.jobs = [];
    this.bump(f);
  }
}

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

const OPEN_WORDS: Record<string, string> = { scent: 'First scent', price: 'Price', photo: 'Photo', line: 'First line', pack: 'Wrapping' };

const ref = (model: string, via: string): Wire => ({ model, via });
/** The example person's sign-ins. The model names are the free one of this Hub: no price or name of another is made up. */
export const SAMPLE_MODELS = {
  auto: { setup: 'auto', questions: ref('hoody-ai/hoody-free', 'claude-code'), work: ref('hoody-ai/hoody-free', 'claude-code'), repair: null, checks: true },
  thrifty: { setup: 'thrifty', questions: ref('hoody-ai/hoody-free', 'claude-code'), work: ref('hoody-ai/hoody-free', 'claude-code'), repair: null, checks: true },
  best: { setup: 'best', questions: ref('hoody-ai/hoody-free', 'claude-code'), work: ref('hoody-ai/hoody-free', 'claude-code'), repair: null, checks: true },
} as const;

const via = (models: (typeof SAMPLE_MODELS)[keyof typeof SAMPLE_MODELS], v: string): Wire => ({ ...models, questions: { ...models.questions, via: v }, work: { ...models.work, via: v } });
export const SAMPLE_CHOICES: Wire = {
  choices: [
    { via: 'claude-code', provider: '', ready: true, why: '', pays: 'plan', setups: SAMPLE_MODELS },
    { via: 'antigravity', provider: '', ready: true, why: '', pays: 'plan', setups: { auto: via(SAMPLE_MODELS.auto, 'antigravity'), thrifty: via(SAMPLE_MODELS.thrifty, 'antigravity'), best: via(SAMPLE_MODELS.best, 'antigravity') } },
    { via: 'chatgpt', provider: '', ready: false, code: 'not_signed_in', why: 'You are not signed in to ChatGPT on this computer.', pays: 'plan', setups: {} },
    { via: 'hoody-ai', provider: '', ready: true, why: '', pays: 'free', setups: { auto: via(SAMPLE_MODELS.auto, 'hoody-ai'), thrifty: null, best: null } },
  ],
};

// Fake-API states of the Feed for hub:dev, hub:shots and tests. Each state is the scripted engine (sampleEngine.ts) led to
// one point and then left to the person: it can be played on from there.
// States: off, unread (the agent cannot read its settings file), old (the agent has no Feeds), none (no Feed yet), noModel (the same, and no sign-in is ready), noPrice (the
// model's price is not known, so the limit holds all), keyAndPlan (today a plan covered a part, a key paid another), new (made, not started), running (default: just started),
// played (a while in: decided, open and made things), writing (nothing waits, cards are being written), usedUp, dailyLimit,
// signedOut, modelMissing, paused, offline (the connection goes after the first cards), waiting (answers get lost: press
// three), rejected (a draft that was "Not for me"), stale (a draft made for an older answer), two (two Feeds), manyFeeds
// (eight of them), suggested (suggested answers on every card), take, forYou, notice, eight (a question among eight places
// with long values), fromBot (a Bot's own question), days (Questions a day: 0, 5, no limit), early and rests ("Answer by
// itself" not yet, and resting), nothingNew (the model has nothing more to ask), refusing (answers refused for a while),
// clash (another file lies where a draft goes), away (back after six days, with a draft nobody has opened) and awayNothing (after nine, with nothing new), since (four matters were decided after a draft was ordered), suggesting and noSuggestion ("Not sure" is answered at once, and 1.5 s later
// brings a suggested answer, or none), chief (the told story to try the Feed with, sample/chief/fixtures.ts), proposed(it brings one to start with, since nothing the person said points to one), checksOut (the quick checks of the day are used up), busy (no question came back, asked again by itself), askFailed (the same, and only
// Start asks again), draftFailed (a draft that is tried again, and one that is not any more), idea, draftCard
// (a finished draft), noBots (a Feed without a Bot), tooMany (the Map is full), strange (a
// problem this page has no word for), needs, needsMany and needsUnread (what waits at the Bots), needsIdea, needsDraft,
// needsNotice, needsWriting, needsPaused, needsLimit, needsUsedUp, needsSignedOut, needsOffline, needsNoCard and needsNew
// (one approval waits in each of these), visitors and visitorsUnread (a Bot open to visitors), failed (the list cannot be
// read), agentOut (the computer's agent is not signed in to Hoody).
import { defineFixtures } from '@app/fixtures';
import { agentSignInRoutes, aliasRoutes, answers, botsListRoute, chatListRoutes, fixtureWorld, reply, versionRoute, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { forgetInTab } from './keep';
import { Chief } from './sample/chief/fixtures';
import { Workshop, cardsOf, olderCard } from './sample/cards/fixtures';
import { laidOf, type Laid } from './sample/laid/fixtures';
import { EngineError, SAMPLE_CHOICES, SAMPLE_MODELS, SampleEngine, type SampleFeed } from './sampleEngine';
import { botUrlsRoute } from './bots';
import { keyOut } from './data';
import { keepTyped } from './own';
import { routes } from './routes';

interface Server {
  engine: SampleEngine;
  /** How far behind the real clock the sample's past plays. */
  back: number;
  /** Which answers a card got, to tell a repeated send from a new answer (see `keyOf`). */
  rounds: Map<string, number>;
  /** `offline`: from when on no call gets through. */
  goneAt?: number;
}
type Lead = (s: Server) => void;

const servers = new Map<string, Server>();
/** Ends every wait for news that is still out (a test's page is gone). */
let era = 0;

const LAUNCH = { name: 'CLI launch', goal: 'More people install my-cli', folder: '/home/user/my-cli', models: SAMPLE_MODELS.auto };

function serverOf(name: string, lead: Lead): Server {
  let s = servers.get(name);
  if (!s) {
    const made: Server = { engine: new SampleEngine({ now: () => Date.now() - made.back }), back: 0, rounds: new Map() };
    s = made;
    servers.set(name, s);
    lead(s);
    s.back = 0;
  }
  return s;
}

const pass = (s: Server, ms: number): void => {
  s.back -= ms;
  for (const f of s.engine.feeds) s.engine.tick(f);
};
const started = (s: Server): SampleFeed => {
  s.back = 3_600_000;
  const id = String(s.engine.create(LAUNCH).id);
  s.engine.start(id);
  return s.engine.feed(id);
};
/** Answers the next questions with their first answer, and passes over the third of each four. */
const play = (s: Server, f: SampleFeed, presses: number): void => {
  for (let i = 0; i < presses; i++) {
    const c = f.cards.find((x) => x.state === 'waiting');
    if (c) {
      const kind = i % 4 === 2 ? 'skip' : (['choice', 'good', 'quiet', 'take_all', 'all_fine'].find((k) => c.can.includes(k)) ?? 'skip');
      s.engine.answer(f.wire.id, c.id, `past-${i}`, { kind, ...(kind === 'choice' ? { choice: 'a' } : {}) });
      s.engine.upToDate(f);
    }
    pass(s, 20_000);
  }
};
/** As many waiting cards as the script still has, up to `n`. */
const stock = (s: Server, f: SampleFeed, n: number): void => {
  const waiting = (): number => f.cards.filter((c) => c.state === 'waiting').length;
  for (const x of f.script.filter((c) => c.kind === 'question')) if (waiting() < n) s.engine.put(f, x);
  s.engine.bump(f);
};
const played = (s: Server): SampleFeed => {
  const f = started(s);
  play(s, f, 11);
  return f;
};
/** A Feed whose last answer is `days` old, with one draft from the day after it and a question that waits. */
const longAgo = (s: Server, days: number): SampleFeed => {
  const f = played(s);
  stock(s, f, 6);
  f.jobs = [];
  s.back = 0;
  // The card of the draft was only gone past: the question stands first, as on a day when nobody came.
  for (const c of f.cards) if (c.kind === 'result' && c.state === 'waiting') c.state = 'skipped';
  const back = days * 86_400_000;
  const earlier = (iso: string, by: number): string => new Date(Date.parse(iso) - by).toISOString();
  for (const p of f.places) p.at = earlier(p.at, back);
  for (const m of f.made) Object.assign(m, m.file === 'landing.html' ? { at: earlier(m.at, back - 86_400_000), seen: false, judged: false } : { at: earlier(m.at, back), seen: true });
  s.engine.bump(f);
  return f;
};
const stopped = (code: string, until?: () => number): Lead => (s) => {
  const f = played(s);
  stock(s, f, 6);
  s.back = 0;
  if (code === 'daily_limit') s.engine.patch(f.wire.id, { limit: 'amount', limit_usd: 0.5 });
  s.engine.problem(f, code, until?.() ?? null);
};
/** A while in, no card is left and nothing is being written. */
const emptied = (s: Server): SampleFeed => {
  const f = played(s);
  for (const c of f.cards) if (c.state === 'waiting') c.state = 'skipped';
  f.skips = 0;
  s.back = 0;
  return f;
};
/** The next time a clock on this computer shows 21:40. */
const at2140 = (): number => {
  const d = new Date();
  d.setHours(21, 40, 0, 0);
  return d.getTime() > Date.now() ? d.getTime() : d.getTime() + 86_400_000;
};
/** One card in front of all others. */
const front = (s: Server, f: SampleFeed, kind: string): void => {
  const c = f.cards.find((x) => x.kind === kind && x.state === 'waiting');
  if (!c) throw new Error(`feed fixtures: no ${kind} card`);
  f.cards = [c, ...f.cards.filter((x) => x !== c)];
  s.engine.bump(f);
};

/** Bots besides those of the sample: a Feed takes eight. */
const named = (names: readonly string[]): { id: string; name: string }[] => names.map((name) => ({ id: name.toLowerCase().replace(/[^a-z]+/gu, '-'), name }));
const MORE_BOTS = named(['Issue desk', 'Newsletter', 'Screenshots', 'Bookkeeping', 'Docs search']);
const LONG_BOTS = named(['Questions and bug reports', 'Newsletter for early adopters', 'Releases and changelogs', 'Screenshots and texts for the page', 'Prices and paid plans', 'Bookkeeping and invoices', 'Meetups and conference talks', 'Packages the tool depends on']);

const twoFeeds: Lead = (s) => {
  played(s);
  s.engine.create({ name: 'API docs', goal: 'Every endpoint of acme-api has an example', models: SAMPLE_MODELS.auto });
  const second = s.engine.feeds[1]!;
  second.script = second.script.filter((x) => x.kind === 'idea');
  s.engine.start(second.wire.id);
};

const withChief = (s: Server, name: string, goal: string): SampleFeed => {
  const id = String(s.engine.create({ ...LAUNCH, name, goal, bots: ['chief'] }).id);
  s.engine.start(id);
  return s.engine.feed(id);
};
const chief = (s: Server): SampleFeed => {
  const f = withChief(s, 'my-cli', 'More people use my-cli');
  s.engine.tell(f, new Chief(), true);
  return f;
};
const workshop = (s: Server): SampleFeed => withChief(s, 'Bicycle workshop', 'More people bring their old bicycles');
/** One moment, laid out by hand. */
const lay = (s: Server, laid: Laid): void => {
  s.engine.lay(chief(s), laid);
  if (laid.typed !== undefined && typeof laid.card?.id === 'string') keepTyped(laid.card.id, laid.typed);
};

/** One Feed of three Bots with one waiting card for each name in `bots`, and no more to come: whose they are is all that counts. */
const waitingFor = (s: Server, bots: readonly string[]): void => {
  const f = played(s);
  stock(s, f, bots.length);
  (f.wire.bots as string[]).splice(0, 9, 'support-desk', 'release-notes', 'scout');
  const asking = f.cards.filter((c) => c.state === 'waiting' && c.kind === 'question');
  for (const c of f.cards) if (c.state === 'waiting' && !asking.slice(0, bots.length).includes(c)) c.state = 'skipped';
  asking.slice(0, bots.length).forEach((c, i) => { c.bot = bots[i]!; });
  f.script = [];
  f.jobs = [];
  s.engine.bump(f);
};

const leads = {
  none: () => undefined,
  /** The story to try the Feed with (sample/chief/fixtures.ts): one Bot, new cards without an end, and each answer leads to something. */
  chief: (s) => { chief(s); },
  new: (s) => { s.engine.create(LAUNCH); },
  running: (s) => { started(s); },
  played: (s) => { played(s); },
  writing: (s) => {
    const f = played(s);
    for (const c of f.cards) if (c.state === 'waiting') c.state = 'skipped';
    f.jobs = [];
    f.skips = 0;
    s.back = 0;
    f.jobs.push({ kind: 'cards', title: 'New questions', made: '', since: Date.now(), until: Date.now() + 3_600_000 }, { kind: 'draft', title: 'Your landing page', made: 'landing.html', since: Date.now(), until: Date.now() + 3_600_000 });
    s.engine.bump(f);
  },
  usedUp: stopped('used_up', at2140),
  dailyLimit: stopped('daily_limit', at2140),
  /** The limit cannot be kept, for the price of the model is not known: the agent then names no time. */
  noPrice: (s) => {
    stopped('daily_limit')(s);
    s.engine.feeds[0]!.today = { usd: 0, key_usd: 0, price_known: false };
  },
  /** Today a plan covered a part and the person's key paid another. */
  keyAndPlan: (s) => { played(s).today = { usd: 0.66, key_usd: 0.24 }; },
  signedOut: stopped('signed_out'),
  /** The Feed names a model that no sign-in has any more. */
  modelMissing: (s) => {
    stopped('feed_model_missing')(s);
    const gone = { model: 'hoody-ai/not-here-any-more', via: 'claude-code' };
    s.engine.patch(s.engine.feeds[0]!.wire.id, { models: { ...SAMPLE_MODELS.auto, setup: 'own', questions: gone, work: gone } });
  },
  paused: (s) => {
    const f = played(s);
    stock(s, f, 6);
    s.engine.pause(f.wire.id);
  },
  offline: (s) => { stock(s, started(s), 6); },
  waiting: (s) => { stock(s, started(s), 6); },
  refusing: (s) => { stock(s, started(s), 6); },
  rejected: (s) => {
    const m = played(s).made.find((x) => x.file === 'landing.html');
    if (m) m.state = 'rejected';
  },
  stale: (s) => {
    const f = played(s);
    s.engine.decide(f.wire.id, 'install', 'Homebrew');
  },
  two: twoFeeds,
  /** Beside a Bot: two Feeds, and "Not sure" finds an answer to the first question too. */
  beside: (s) => {
    twoFeeds(s);
    const f = s.engine.feeds[0]!;
    const first = f.cards.find((c) => c.state === 'waiting');
    if (first) f.hints.set(first.id, { choice: 'a', reason: 'Three people asked for one in December.', source: 'installs.csv' });
  },
  /** Beside Support desk: two of its own, and one each of two others. */
  besideOthers: (s) => { waitingFor(s, ['support-desk', 'scout', 'support-desk', 'release-notes']); },
  /** Beside Support desk: none of its own, three of others. */
  besideQuiet: (s) => { waitingFor(s, ['scout', 'release-notes', 'scout']); },
  manyFeeds: (s) => {
    played(s);
    for (const name of ['API docs', 'Move to Postgres 17', 'Faster CI builds', 'My website', 'Dark mode for all', 'Status page', 'Fewer open issues']) s.engine.create({ name, goal: 'An example', models: SAMPLE_MODELS.auto });
  },
  suggested: (s) => {
    const f = started(s);
    f.match = { same: 7, of: 10 };
    s.engine.patch(f.wire.id, { suggestions: 'every_card' });
  },
  take: (s) => {
    const f = started(s);
    for (let i = 0; i < 14 && !f.cards.some((c) => c.kind === 'take' && c.state === 'waiting'); i++) {
      const c = f.cards.find((x) => x.state === 'waiting');
      if (c) s.engine.answer(f.wire.id, c.id, `past-${i}`, c.small || !c.can.includes('choice') ? { kind: 'skip' } : { kind: 'choice', choice: 'a' });
      pass(s, 20_000);
    }
    front(s, f, 'take');
  },
  forYou: (s) => {
    s.back = 3_600_000;
    const f = s.engine.feed(String(s.engine.create(LAUNCH).id));
    f.match = { same: 9, of: 10 };
    // Switched on before the start, so the small questions of the first cards are answered as well.
    s.engine.patch(f.wire.id, { suggestions: 'by_itself' });
    s.engine.start(f.wire.id);
    for (const x of f.script.filter((c) => c.small && c.suggest)) s.engine.put(f, x);
    // Five that nobody has seen: the engine then makes the card that shows them.
    pass(s, 20_000);
    if (f.cards.some((x) => x.kind === 'for_you')) front(s, f, 'for_you');
  },
  notice: (s) => {
    const f = started(s);
    const x = f.script.find((c) => c.kind === 'notice');
    if (x) s.engine.put(f, x);
    front(s, f, 'notice');
  },
  idea: (s) => {
    const f = started(s);
    const x = f.script.find((c) => c.kind === 'idea');
    if (x) s.engine.put(f, x);
    front(s, f, 'idea');
  },
  /** The card that says a draft is ready, with the agent's warning in it. */
  draftCard: (s) => {
    const f = played(s);
    const page = f.made.find((m) => m.file === 'landing.html');
    s.engine.finish(f, { title: 'Your landing page', made: page?.id ?? 'landing.html' }, true);
    front(s, f, 'result');
  },
  /** A Feed without a Bot is a normal one: its cards name none, and the Feed's own name stands above them. */
  noBots: (s) => {
    const f = started(s);
    f.wire.bots = [];
    for (const c of f.cards) c.bot = '';
    s.engine.bump(f);
  },
  /** Three Bots, as many as a Feed takes, and as many with long names. */
  threeBots: (s) => { (played(s).wire.bots as string[]).push('scout'); },
  manyBots: (s) => { (played(s).wire.bots as string[]).push('scout', ...MORE_BOTS.map((b) => b.id)); },
  longBots: (s) => { (played(s).wire.bots as string[]).splice(0, 2, ...LONG_BOTS.map((b) => b.id)); },
  suggesting: (s) => { started(s); },
  /** "Not sure" finds nothing, for no card. */
  noSuggestion: (s) => { started(s).hints.clear(); },
  /** "Not sure" where nothing the person said points to an answer: one to start with. */
  proposed: (s) => {
    const f = started(s);
    f.hints.clear();
    f.hints.set(f.cards[0]!.id, { choice: 'b', reason: 'You can change it after the first week.', source: '', proposal: true });
  },
  /** The quick checks of the day are used up, and the Feed goes on. */
  checksOut: (s) => {
    const f = played(s);
    stock(s, f, 6);
    s.back = 0;
    f.wire.checks_out = { until: new Date(at2140()).toISOString() };
    s.engine.bump(f);
  },
  busy: (s) => {
    const f = emptied(s);
    s.engine.problem(f, 'busy', Date.now() + 5000);
  },
  askFailed: (s) => { s.engine.problem(emptied(s), 'ask_failed'); },
  /** The model has nothing more to ask; no failure. */
  nothingNew: (s) => { s.engine.problem(emptied(s), 'nothing_new'); },
  /** One draft that is tried again by itself, and one that failed for the third time. */
  draftFailed: (s) => {
    const f = played(s);
    const whys: Record<string, string> = { 'landing.html': 'It names a release day nobody decided. It is tried again by itself.', 'quick-start.md': 'It names a command that is in none of your notes.' };
    for (const m of f.made) if (whys[m.file]) Object.assign(m, { state: 'not_finished', why: whys[m.file], seen: true });
    for (const c of f.cards) if (c.kind === 'result' && c.state === 'waiting') c.state = 'skipped';
    s.engine.bump(f);
  },
  /** The Map is full; and something this page has no word for. */
  tooMany: stopped('too_many'),
  strange: stopped('something_new'),
  /** A question in an area of eight, with values a third longer than the English ones. */
  eight: (s) => {
    const f = started(s);
    const x = f.script.find((c) => c.place === 'install');
    if (x) s.engine.put(f, x);
    const c = f.cards.find((k) => k.place === 'install' && k.state === 'waiting');
    if (c) f.cards = [c, ...f.cards.filter((k) => k !== c)];
    const area = f.places.find((p) => p.id === 'install')?.area ?? '';
    const long: [string, string, string][] = [
      ['Installationsanleitung für Windows-Rechner', 'decided', 'Paketmanager zuerst, danach Direktdownload'], ['Programmbeispiele', 'decided', 'Drei kurze Terminalbefehle'],
      ['Ladegeschwindigkeit', 'open', ''], ['Aktualisierungshinweise', 'for_you', 'Einmal im Monat'], ['Versionsnummerierung', 'open', ''], ['Verweis auf den Quelltext', 'open', ''],
    ];
    f.places = f.places.filter((p) => p.area !== area || p.id === 'install' || p.id === 'price');
    long.forEach(([question, state, value], i) => f.places.push({ id: `long-${i}`, area, question, state, value, bot: 'support-desk', card: '', rests_on: [], at: new Date(Date.now() - 60_000 * (i + 1)).toISOString(), earlier: [] }));
    s.engine.bump(f);
  },
  /** A card an attached Bot put in itself, with its own suggested answer, and no place on the Map. */
  fromBot: (s) => {
    const f = played(s);
    const c = f.cards.find((x) => x.kind === 'question' && x.state === 'waiting');
    if (!c) throw new Error('feed fixtures: no question');
    Object.assign(c, { bot: 'release-notes', from: 'bot', title: 'Shall the November notes wait for the new photos?', body: 'Two of five are ready.', why: 'photos/november', place: '', rests_on: [], choices: [{ id: 'a', text: 'Wait for them', sub: '' }, { id: 'b', text: 'Send them without', sub: '' }], suggested: { choice: 'a', text: 'Wait for them', reason: 'The last notes with photos were read twice as often.', source: 'notes/october.md', by: 'Release notes', sure: 0.8 } });
    f.cards = [c, ...f.cards.filter((x) => x !== c)];
    f.asked.set('release-notes', 1);
    s.engine.bump(f);
  },
  days: (s) => {
    const f = played(s);
    (f.wire.bots as string[]).push('scout');
    f.days.set('support-desk', 0);
    f.days.set('release-notes', 5);
    f.days.set('scout', null);
    f.asked.set('release-notes', 1);
    s.engine.bump(f);
  },
  early: (s) => { played(s).match = { same: 5, of: 8 }; },
  rests: (s) => {
    const f = played(s);
    f.match = { same: 9, of: 10 };
    s.engine.patch(f.wire.id, { suggestions: 'by_itself' });
    f.match = { same: 6, of: 10 };
    s.engine.bump(f);
  },
  /** Decided while the draft was being written: the agent names all four. Everything else was decided before it. */
  since: (s) => {
    const f = played(s);
    const page = f.made.find((m) => m.file === 'landing.html')!;
    page.at = new Date(Date.now() - 120_000).toISOString();
    for (const p of f.places) if (p.at) p.at = new Date(Date.now() - 600_000).toISOString();
    page.since = [
      { id: 'since-4', place: 'days', question: 'On which days do you release my-cli?', value: 'Monday and Thursday', short: 'Monday and Thursday' },
      { id: 'since-3', place: 'config', question: 'Does the config file go in too?', value: 'Leave the config file out of the page for now', short: 'Leave the config file out' },
      { id: 'since-2', place: 'badge', question: 'Do you show the build badge?', value: 'Yes, beside the name', short: 'Yes, beside the name' },
      { id: 'since-1', place: 'support', question: 'Do you answer by email?', value: 'Only for the paid plan', short: 'Only for the paid plan' },
    ];
  },
  /** Decided after the draft was finished, and the agent names none of it: `since` stays empty. */
  later: (s) => {
    const f = played(s);
    f.made.find((m) => m.file === 'landing.html')!.at = new Date(Date.now() - 120_000).toISOString();
    f.places.filter((p) => p.state === 'decided').forEach((p, i) => { p.at = new Date(Date.now() - (i < 2 ? 60_000 : 600_000)).toISOString(); });
  },
  /** Back after six days: the page was finished a day after the last answer, and nobody has opened it. */
  away: (s) => { longAgo(s, 6); },
  /** Back after nine days, and nothing was made meanwhile. */
  awayNothing: (s) => {
    for (const m of longAgo(s, 9).made) m.seen = true;
  },
  /** Right after Start the questions are only being written: the agent's first page is empty for a while. */
  firstSlow: (s) => {
    const f = started(s);
    f.cards = [];
    f.jobs = [{ kind: 'cards', title: 'New questions', made: '', since: Date.now(), until: Date.now() + 1500 }];
  },
  /** Made again while the version before lies in the folder. */
  newer: (s) => {
    const f = played(s);
    const page = f.made.find((m) => m.file === 'landing.html')!;
    s.engine.content(f.wire.id, page.id);
    s.engine.putIn(f.wire.id, page.id);
    s.engine.finish(f, { title: page.title, made: page.id });
  },
  tenWishes: (s) => {
    const f = started(s);
    for (let i = 1; i <= 10; i++) s.engine.addWish(f.wire.id, `Ask me more about issue ${i}`);
  },
  clash: (s) => {
    played(s);
    s.engine.lying.set('landing.html', '<h1>my-cli, the first page</h1>\n<p>Written by hand in September.</p>\n');
  },
} as const satisfies Record<string, Lead>;

/** `caps`: what this agent names of a Feed (parse.ts feedsCapOf). */
const version = (...caps: readonly ('feeds' | 'feed_effort')[]): FixtureRule => reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: caps.map((name) => ({ name, supported: true, available: true })) }));

type Row = Record<string, unknown>;
/** The two Bots of the sample, and one that is in no Feed, in every realm of the fixture world. `more`: what else their rows say;
 *  `others`: Bots besides them. */
const botsNow = (more: Record<string, Row> = {}, others: readonly { id: string; name: string }[] = []): FixtureAnswer => answers.ok({
  items: fixtureWorld.realms.flatMap((r) => [{ id: 'support-desk', name: 'Support desk' }, { id: 'release-notes', name: 'Release notes' }, { id: 'scout', name: 'Scout' }, ...others]
    .map((b) => ({ ...b, realm: r.id, pending_gate: null, ...more[b.id] }))),
});
const botsOf = (more: Record<string, Row> = {}, others: readonly { id: string; name: string }[] = []): FixtureRule => reply(botsListRoute, botsNow(more, others));
/** Whoever sees the Feed for the first time is asked by a Bot of the project that the first answer is about. */
const FIRST_BOTS: FixtureRule = reply(botsListRoute, answers.ok({
  items: fixtureWorld.realms.flatMap((r) => [{ id: 'cli-helper', name: 'CLI helper' }, { id: 'release-notes', name: 'Release notes' }].map((b) => ({ ...b, realm: r.id, pending_gate: null }))),
}));
const GATE: Row = { pending_gate: { gate_id: 'gate-1', tool: 'send_email' } };
/** The public addresses of the account's Bots: those named here are open to visitors. */
const urlsOf = (open: readonly string[]): FixtureRule => reply(botUrlsRoute, (req) => answers.ok({
  bot_urls: fixtureWorld.realms.flatMap((r) => open.map((id) => ({ computer_id: req.query.computer_id, visitors_enabled: true, bot: { realm: r.id, id } }))), next_cursor: null,
}));

const HOUR = 3_600_000;
/** Chats that worked in folders: two of them can be a new Feed's, and the rest never may be offered (the home folder itself, a
 *  hidden one, one whose name says it is private, a Bot's own, and one of another realm). */
const chatsNow = (): FixtureAnswer => {
  const [here, other] = fixtureWorld.realms;
  const chat = (id: string, cwd: string, hours: number, more: Row = {}): Row => ({ id, realm: here!.id, cwd, started_at: new Date(Date.now() - (hours + 1) * HOUR).toISOString(), last_request_at: new Date(Date.now() - hours * HOUR).toISOString(), state: 'idle', ...more });
  const items = [
    chat('t-1', '/home/user', 1), chat('t-2', '/home/user/.config/tool', 2), chat('t-3', '/home/user/api-keys', 3),
    chat('t-4', '/home/user/other-client', 4, { realm: other!.id }), chat('t-5', '/home/user/bots/scout', 5, { origin: { kind: 'bot', bot_id: 'scout', bot_uid: 'u-scout', realm: here!.id } }),
    chat('t-6', '/home/user/my-cli', 26), chat('t-7', '/home/user/my-cli', 40), chat('t-8', '/home/user/acme-api', 96),
  ];
  return answers.ok({ items, meta: { total: items.length } });
};
/** What is on the computer besides its Bots: folders people chatted in, and one address of its own. */
const thingsOf = (any: boolean): FixtureRule[] => [
  reply(chatListRoutes.sessions, () => (any ? chatsNow() : answers.ok({ items: [], meta: { total: 0 } }))),
  reply(aliasRoutes.list, answers.ok({ data: { aliases: any ? [
    { id: 'al-term', alias: 'desk', url: 'https://desk.hoody.link/', index: 1, program: 'terminal', created_at: new Date(Date.now() - 50 * HOUR).toISOString() },
    { id: 'al-web', alias: 'acme-docs', url: 'https://acme-docs.hoody.link/', index: 3000, program: 'http', created_at: new Date(Date.now() - 26 * HOUR).toISOString() },
  ] : [] } })),
];

const wait = (ms: number): Promise<void> => new Promise((done) => { setTimeout(done, ms); });

/** `no_cards`: the first page of cards is still on its way. `answers_refused`: every answer is refused for a reason that passes. */
type How = 'ok' | 'offline' | 'answers_lost' | 'answers_refused' | 'no_cards';

interface Around {
  bots?: FixtureRule;
  /** Bots open to visitors; null: that cannot be read. */
  open?: readonly string[] | null;
  /** What the agent says about its sign-ins. */
  choices?: unknown;
  /** false: a computer with nothing on it yet. */
  things?: boolean;
  /** An agent that has Feeds and finishes nothing in them yet. */
  isOlder?: boolean;
}

function rulesOf(name: string, lead: Lead, how: How = 'ok', enabled = true, around: Around = {}): FixtureRule[] {
  const server = (): Server => serverOf(name, (s) => {
    s.engine.enabled = enabled;
    lead(s);
  });
  const run = (req: FixtureRequest, make: (e: SampleEngine, id: string, req: FixtureRequest) => unknown): FixtureAnswer => {
    const { engine } = server();
    try {
      if (!engine.enabled && req.route !== routes.switch && req.route !== routes.setSwitch) return answers.refused(409, 'feeds_off');
      return answers.ok(make(engine, part(req, 2), req));
    } catch (e) {
      if (e instanceof EngineError) return { status: e.status, body: { error: e.code, details: e.details } };
      throw e;
    }
  };
  const on = (route: FixtureRule['route'], make: (e: SampleEngine, id: string, req: FixtureRequest) => unknown): FixtureRule => reply(route, (req) => run(req, make));
  const lost = (rule: FixtureRule): FixtureRule => (how === 'ok' || how === 'no_cards' ? rule : reply(rule.route, how === 'answers_refused' ? answers.refused(429, 'too_many_requests') : answers.lost()));

  /** Core's fixtures do not hand an agent call's Idempotency-Key on (core/transport.ts FixtureRequest.idem: Hoody API routes
   *  only), so the sample tells a repeated send by its words: the same answer to the same card, until it was taken back. */
  const keyOf = (req: FixtureRequest): string => {
    const card = part(req, 4);
    const { kind, choice, text } = bodyOf(req);
    return JSON.stringify([card, server().rounds.get(card) ?? 0, kind, choice, text]);
  };
  const again = (card: string): void => { server().rounds.set(card, (server().rounds.get(card) ?? 0) + 1); };

  return [
    around.isOlder ? version('feeds') : version('feeds', 'feed_effort'),
    around.bots ?? botsOf(),
    ...thingsOf(around.things ?? true),
    around.open === null ? reply(botUrlsRoute, answers.pending5xx(503)) : urlsOf(around.open ?? []),
    on(routes.setBot, (e, id, req) => e.setBot(id, part(req, 4), bodyOf(req))),
    on(routes.switch, (e) => ({ enabled: e.enabled })),
    on(routes.setSwitch, (e, _id, req) => {
      e.enabled = bodyOf(req).enabled === true;
      return { enabled: e.enabled };
    }),
    on(routes.modelChoices, () => around.choices ?? SAMPLE_CHOICES),
    on(routes.list, (e) => e.list()),
    on(routes.create, (e, _id, req) => e.create(bodyOf(req))),
    on(routes.update, (e, id, req) => e.patch(id, bodyOf(req))),
    on(routes.remove, (e, id) => {
      e.remove(id);
      return {};
    }),
    on(routes.start, (e, id) => e.start(id)),
    on(routes.pause, (e, id) => e.pause(id)),
    reply(routes.cards, async (req) => {
      // The first cards still come; after that the connection is gone. (Not counted by calls: in development React starts the
      // page twice, and the first call is given up.)
      if (how === 'offline') server().goneAt ??= Date.now() + 400;
      const gone = (): boolean => Date.now() > (server().goneAt ?? Infinity);
      const since = Number(req.query.since ?? 0);
      const mine = era;
      while (how === 'no_cards' && mine === era) await wait(200);
      const until = Date.now() + Number(req.query.wait_seconds ?? 0) * 1000;
      const news = (): boolean => {
        const f = server().engine.feeds.find((x) => x.wire.id === part(req, 2));
        if (f) server().engine.tick(f);
        return !f || f.wire.revision !== since;
      };
      while (mine === era && !gone() && Date.now() < until && !news()) await wait(200);
      if (gone()) return answers.lost();
      return run(req, (e, id) => e.cards(id, Number(req.query.ahead ?? 5), since, typeof req.query.bot === 'string' ? req.query.bot : undefined));
    }),
    lost(on(routes.answer, (e, id, req) => {
      const card = part(req, 4);
      const was = e.feed(id).cards.find((c) => c.id === card)?.state;
      const out = e.answer(id, card, keyOf(req), bodyOf(req), keyOut(card));
      // Asked again later (a skipped question comes back): its next answer is a new one.
      if (was === 'waiting' && bodyOf(req).kind === 'skip') again(card);
      return out;
    })),
    lost(on(routes.undo, (e, id) => {
      const { last } = e.feed(id);
      const out = e.undo(id, '');
      if (last) again(last.card);
      return out;
    })),
    on(routes.file, (e, id, req) => e.file(id, part(req, 6), part(req, 7))),
    on(routes.measured, (e, id, req) => e.measured(id, part(req, 4), part(req, 6), part(req, 7), bodyOf(req))),
    on(routes.sendNow, (e, id) => e.sendNow(id)),
    on(routes.tellMaking, (e, id, req) => e.tellMaking(id, bodyOf(req).point, bodyOf(req).text)),
    on(routes.making, (e, id, req) => e.making(id, part(req, 4))),
    on(routes.map, (e, id) => e.map(id)),
    on(routes.decide, (e, id, req) => e.decide(id, part(req, 4), String(bodyOf(req).value ?? ''))),
    on(routes.takeBack, (e, id, req) => e.takeBack(id, part(req, 4))),
    on(routes.made, (e, id) => e.madeList(id)),
    on(routes.content, (e, id, req) => e.content(id, part(req, 4))),
    on(routes.putIn, (e, id, req) => {
      const { seen } = bodyOf(req);
      return e.putIn(id, part(req, 4), Array.isArray(seen) ? seen.map(String) : []);
    }),
    on(routes.takeOut, (e, id, req) => e.takeOut(id, part(req, 4))),
    on(routes.again, (e, id, req) => e.remake(id, part(req, 4))),
    on(routes.addWish, (e, id, req) => e.addWish(id, String(bodyOf(req).text ?? ''))),
    on(routes.removeWish, (e, id, req) => e.removeWish(id, part(req, 4))),
  ];
}

const NONE_READY = { choices: ['claude-code', 'chatgpt'].map((via) => ({ via, provider: '', ready: false, code: 'not_signed_in', why: 'You are not signed in on this computer.', pays: 'plan', setups: {} })) };

/** `/feeds/<2>/cards/<4>/answer`. */
const part = (req: FixtureRequest, n: number): string => decodeURIComponent(req.path.split('/')[n] ?? '');
const bodyOf = (req: FixtureRequest): Record<string, unknown> => (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {});

const state = (name: keyof typeof leads, how?: How) => ({ rules: rulesOf(name, leads[name], how) });
const with_ = (name: string, lead: Lead, around: Around, how: How = 'ok') => ({ rules: rulesOf(name, lead, how, true, around) });
/** The same state while one approval waits at a Bot of the Feed. */
const waits_ = (name: string, lead: Lead, how?: How) => with_(name, lead, { bots: botsOf({ 'support-desk': GATE }) }, how);

const CHIEF = botsOf({}, [{ id: 'chief', name: 'Chief' }]);

export default defineFixtures({
  default: 'running',
  states: {
    running: state('running'),
    chief: with_('chief', leads.chief, { bots: CHIEF }),
    // The same with "Send my answers to the Bot" off, as every Feed is that an older agent has made.
    onlyAsks: with_('onlyAsks', (s) => { s.engine.patch(chief(s).wire.id, { dispatch: 'off' }); }, { bots: CHIEF }),
    // What the Bot can say about its work, one state each (sample/laid/fixtures.ts): outPage, outPicture, outText, outNothing,
    // outNotDone, outSaid, outThree, outChanged, outGone, outFrame, outLink, outNoAnswer, outAsks, outWorks, outStill, outHelps, outStopped, outSignedOut,
    // outLimit, outFailed, noCardFell, noCardNothing, noCardFailed, coming, goesOn.
    // The sheets of a workshop (sample/cards/fixtures.ts): cards plays all of it; cardLook, cardChanged, cardFill, cardFilled, cardFillLong,
    // cardWaits, cardWaitsNoSheet and cardWaitsFirst are its moments, one state each. In cardGoesBack the slip is finished with words
    // that run over its edge: the page finds that out by itself, and it comes when it is right. cardFillAlone: nobody says where the gap is.
    // cardWords: a question with nothing to show. cardText: what is finished is a short text. cardSend: a letter on a question, with
    // cardSendLong and cardSendGone for a long one and one whose file is gone.
    cards: with_('cards', (s) => { s.engine.tell(workshop(s), new Workshop()); }, { bots: CHIEF }),
    ...Object.fromEntries(Object.entries({ ...laidOf, ...cardsOf }).map(([name, laid]) => [name, with_(name, (s) => { lay(s, laid()); }, { bots: CHIEF })])),
    off: { rules: rulesOf('off', leads.none, 'ok', false) },
    /** An agent from before finished cards: the page says why less is here. */
    olderAgent: with_('olderAgent', (s) => { lay(s, olderCard()); }, { bots: CHIEF, isOlder: true }),
    unread: { rules: [version('feeds', 'feed_effort'), reply(routes.switch, answers.ok({ enabled: false, unread: true }))] },
    old: { rules: [version()] },
    none: state('none'),
    /** The same in a whole Hub: there `none` also means "no computer", which another page answers. */
    firstFeed: with_('none', leads.none, { bots: FIRST_BOTS }),
    /** The first Feed on a computer with nothing on it yet: no folder, no address, no Bot. */
    firstEmpty: with_('firstEmpty', leads.none, { bots: reply(botsListRoute, answers.ok({ items: [] })), things: false }),
    noModel: with_('noModel', leads.none, { choices: NONE_READY }),
    noPrice: state('noPrice'),
    keyAndPlan: state('keyAndPlan'),
    new: state('new'),
    played: state('played'),
    writing: state('writing'),
    usedUp: state('usedUp'),
    dailyLimit: state('dailyLimit'),
    signedOut: with_('signedOut', leads.signedOut, { choices: NONE_READY }),
    /** It stopped at the sign-in, and that is there again. */
    signedIn: with_('signedIn', leads.signedOut, {}),
    modelMissing: state('modelMissing'),
    paused: state('paused'),
    offline: state('offline', 'offline'),
    waiting: state('waiting', 'answers_lost'),
    refusing: state('refusing', 'answers_refused'),
    rejected: state('rejected'),
    stale: state('stale'),
    two: state('two'),
    manyFeeds: state('manyFeeds'),
    suggested: state('suggested'),
    take: state('take'),
    forYou: state('forYou'),
    notice: state('notice'),
    eight: state('eight'),
    fromBot: state('fromBot'),
    days: state('days'),
    early: state('early'),
    rests: state('rests'),
    newer: state('newer'),
    tenWishes: state('tenWishes'),
    clash: state('clash'),
    since: state('since'),
    later: state('later'),
    away: state('away'),
    awayNothing: state('awayNothing'),
    firstSlow: state('firstSlow'),
    idea: state('idea'),
    draftCard: state('draftCard'),
    noBots: state('noBots'),
    threeBots: state('threeBots'),
    manyBots: with_('manyBots', leads.manyBots, { bots: botsOf({}, MORE_BOTS) }),
    longBots: with_('longBots', leads.longBots, { bots: botsOf({}, LONG_BOTS) }),
    suggesting: state('suggesting'),
    noSuggestion: state('noSuggestion'),
    proposed: state('proposed'),
    checksOut: state('checksOut'),
    busy: state('busy'),
    askFailed: state('askFailed'),
    nothingNew: state('nothingNew'),
    draftFailed: state('draftFailed'),
    tooMany: state('tooMany'),
    strange: state('strange'),
    needs: with_('needs', leads.running, { bots: botsOf({ 'support-desk': GATE, scout: GATE }) }),
    needsMany: with_('needsMany', leads.running, { bots: botsOf({ 'support-desk': { ...GATE, waiting_delegates: 1 }, 'release-notes': { waiting_delegates: 2 } }) }),
    needsIdea: waits_('needsIdea', leads.idea),
    needsDraft: waits_('needsDraft', leads.draftCard),
    needsNotice: waits_('needsNotice', leads.notice),
    needsWriting: waits_('needsWriting', leads.writing),
    needsPaused: waits_('needsPaused', leads.paused),
    needsLimit: waits_('needsLimit', leads.dailyLimit),
    needsUsedUp: waits_('needsUsedUp', leads.usedUp),
    needsSignedOut: with_('needsSignedOut', leads.signedOut, { bots: botsOf({ 'support-desk': GATE }), choices: NONE_READY }),
    // The Bots answer once, then nothing gets through: the last known number stays.
    needsOffline: with_('needsOffline', leads.offline, { bots: reply(botsListRoute, () => (Date.now() > (servers.get('needsOffline')?.goneAt ?? Infinity) ? answers.lost() : botsNow({ 'support-desk': GATE }))) }, 'offline'),
    needsNoCard: waits_('needsNoCard', leads.running, 'no_cards'),
    needsNew: waits_('needsNew', leads.new),
    needsUnread: with_('needsUnread', leads.running, { bots: reply(botsListRoute, answers.pending5xx(503)) }),
    visitors: with_('visitors', (s) => { leads.new(s); s.engine.open.add('scout'); }, { open: ['scout'] }),
    visitorsUnread: with_('visitorsUnread', (s) => { leads.new(s); s.engine.open.add('scout'); }, { open: null }),
    // Beside a Bot's conversation. The Bots page has states of the same names with the same Bots, so a whole Hub shows both: Support
    // desk in two Feeds, Release notes, Scout in none, Front desk open to visitors; and the same without any Feed.
    beside: with_('beside', leads.beside, { bots: botsOf({}, [{ id: 'front-desk', name: 'Front desk' }]), open: ['front-desk'] }),
    besideOthers: with_('besideOthers', leads.besideOthers, {}),
    besideQuiet: with_('besideQuiet', leads.besideQuiet, {}),
    besideNone: with_('besideNone', leads.none, { bots: botsOf({}, [{ id: 'front-desk', name: 'Front desk' }]), open: ['front-desk'] }),
    /** The same while the agent is not signed in to Hoody: no Bot can be put into a Feed until it is. */
    besideOut: with_('besideOut', (s) => { s.engine.agentOut = true; }, { bots: botsOf({}, []) }),
    failed: { rules: [version('feeds', 'feed_effort'), reply(routes.switch, answers.ok({ enabled: true })), reply(routes.list, answers.pending5xx(503))] },
    /** The agent has lost its Hoody sign-in: it answers, and refuses every read that needs a realm. */
    agentOut: { rules: [version('feeds', 'feed_effort'), reply(routes.switch, answers.ok({ enabled: true })), reply(routes.list, answers.refused(503, 'restriction_unknown', { cause: 'login_refused' })), reply(agentSignInRoutes.status, answers.ok({ auth_active: false }))] },
  },
});

/** The engine of a state, for a test that plays the second device. */
export const engineOf = (name: string): SampleEngine | undefined => servers.get(name)?.engine;

/** A new session starts: the sample forgets the last one. */
export function resetFixtureServer(): void {
  era++;
  servers.clear();
  forgetInTab();
}

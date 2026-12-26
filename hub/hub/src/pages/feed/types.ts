// The Feed's things as the page holds them: parse.ts makes them out of the agent's answers, and everything else on the
// page takes only these. No React, no I/O.

export const CARD_KINDS = ['question', 'idea', 'result', 'notice', 'take', 'for_you'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

/** What can be answered on a card. `card.can` alone says which of them a card takes now. */
export const ANSWER_KINDS = ['choice', 'own', 'skip', 'unsure', 'good', 'not_for_me', 'take_all', 'one_by_one', 'all_fine', 'repair', 'already', 'quiet', 'never'] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];
/** The answers of a notice card: no Undo works on them. */
export const NOTICE_ANSWERS: readonly AnswerKind[] = ['repair', 'already', 'quiet', 'never'];

export interface Choice {
  id: string;
  text: string;
  sub: string;
}

export interface Item {
  card: string;
  place: string;
  question: string;
  value: string;
}

export interface Suggested {
  choice: string;
  text: string;
  /** One sentence, '' when no source was found. */
  reason: string;
  source: string;
  by: string;
  /** Nothing the person said points to an answer: this is only one to start with, and `reason` speaks for the answer itself. */
  proposal: boolean;
}

export const LED_WHATS = ['started', 'waits', 'fell_away', 'out_of_date', 'on_map', 'draft', 'nothing', 'skipped', 'for_you'] as const;
/** What an answer led to, in parts. `title` is '' and `count` 0 where they say nothing. */
export interface Led {
  what: (typeof LED_WHATS)[number];
  title: string;
  count: number;
}

export interface Answer {
  kind: string;
  choice: string;
  text: string;
  reason: string;
  /** One finished English sentence on what it led to, with the answer's words in it; '' when the agent says none. */
  said: string;
  /** The same in parts, in that order; empty: not said, or nothing this page knows. An older agent says only the first. */
  led: Led[];
  /** From this answer on, answers about this topic are only suggested; '' for none. */
  onlySuggested: string;
}

export type CardState = 'waiting' | 'answered' | 'skipped' | 'withdrawn';

export interface Card {
  id: string;
  feed: string;
  bot: string;
  kind: CardKind;
  /** Who wrote it: the Feed itself, one of its Bots, or a check that noticed something. */
  from: 'made' | 'bot' | 'noticed';
  title: string;
  body: string;
  why: string;
  topic: string;
  place: string;
  /** The places on the Map this question rests on. */
  restsOn: string[];
  made: string;
  can: AnswerKind[];
  choices: Choice[];
  state: CardState;
  answer: Answer | null;
  unsure: boolean;
  /** After "Not sure": the agent still looks for a suggested answer. false with none: it found none. */
  suggesting: boolean;
  small: boolean;
  items: Item[];
  /** "Take all" was pressed when some of its items were decided already: `items` are the rest, and its title counts them all. */
  fewer?: boolean;
  suggested: Suggested | null;
  madeAt: number;
  /** How far its area is, this question counted; null: not said. */
  progress: Progress | null;
}

export interface Progress {
  area: string;
  done: number;
  total: number;
}

export type FeedState = 'new' | 'running' | 'paused';
export type Tone = 'lively' | 'plain' | 'warm' | 'expert';
export const TONES: readonly Tone[] = ['lively', 'plain', 'warm', 'expert'];
export type Suggestions = 'when_asked' | 'every_card' | 'by_itself';
export type LimitMode = 'auto' | 'off' | 'amount';
export type Setup = 'auto' | 'thrifty' | 'best' | 'own';
export type Via = 'claude-code' | 'antigravity' | 'chatgpt' | 'hoody-ai' | 'key';
export const VIAS: readonly Via[] = ['claude-code', 'antigravity', 'chatgpt', 'hoody-ai', 'key'];
export type Pays = 'key' | 'plan' | 'free';

export interface ModelRef {
  model: string;
  via: Via;
}

export interface Models {
  setup: Setup;
  questions: ModelRef;
  work: ModelRef;
  repair: ModelRef | null;
  checks: boolean;
}

export interface Wish {
  id: string;
  text: string;
  at: number;
}

/** null: a value this page does not know (a newer agent's). It is then shown as not chosen, never guessed. */
export interface Settings {
  tone: Tone | null;
  suggestions: Suggestions | null;
  models: Models | null;
  limit: LimitMode | null;
  limitUsd: number;
  wishes: Wish[];
}

export interface Working {
  kind: 'cards' | 'draft';
  title: string;
  made: string;
  since: number;
}

export const PROBLEM_CODES = ['feed_model_missing', 'signed_out', 'used_up', 'daily_limit', 'busy', 'ask_failed', 'nothing_new', 'too_many'] as const;
export type ProblemCode = (typeof PROBLEM_CODES)[number] | 'other';

export interface Problem {
  code: ProblemCode;
  /** The agent's own English sentence, for a code this page does not know. */
  message: string;
  /** When it ends by itself; null: not known. */
  until: number | null;
  /** When it began; 0: not said. The same trouble after a new try is another one. */
  at: number;
}

export interface Match {
  same: number;
  of: number;
  enough: boolean;
}

/** One Bot of a Feed, with how many questions a day it may put in. */
export interface Attached {
  bot: string;
  /** 0: none, it only reads. null: no limit. */
  cardsDay: number | null;
  cardsToday: number;
}

export interface Feed {
  id: string;
  name: string;
  goal: string;
  folder: string;
  bots: string[];
  /** null: the agent does not say it (an older one); then nothing about it is shown. */
  attached: Attached[] | null;
  settings: Settings;
  state: FeedState;
  /** 0: not said. A Feed that was deleted and made again can have the same id. */
  createdAt: number;
  revision: number;
  counts: { waiting: number; new: number; open: number; decided: number };
  /** `usd` counts all work of today at list price; `keyUsd` is the part of it a key paid (null: an older agent does not say).
   *  `priceKnown` false: some of the work has no known price and is in neither. */
  today: { usd: number; keyUsd: number | null; priceKnown: boolean; limitUsd: number | null; pays: Pays | null };
  working: Working[];
  problem: Problem | null;
  /** The quick checks of today are used up and the Feed goes on without them; `until` null: nobody said until when. */
  checksOut: { until: number | null } | null;
  matchSmall: Match;
}

export const UNDONE_WHATS = ['stopped', 'discarded', 'nothing'] as const;
/** What went with an answer taken back: work that was still being written, a finished draft, or nothing. Stopped work comes
 *  first; `count` is all of it, `title` one of them. */
export interface Undone {
  what: (typeof UNDONE_WHATS)[number];
  title: string;
  count: number;
}

/** What a device needs: the first waiting cards, and what no longer fits. */
export interface FeedPage {
  revision: number;
  feed: Feed;
  cards: Card[];
  withdrawn: string[];
  forYou: Item[];
  /** Only in the answer of Undo; null everywhere else. */
  undone: Undone | null;
}

export type PlaceState = 'open' | 'decided' | 'for_you' | 'made';

export interface Place {
  id: string;
  area: string;
  question: string;
  state: PlaceState;
  /** What was decided; it can be the person's whole sentence. */
  value: string;
  /** Its first words, for a row; '' when the agent does not say them. */
  short: string;
  bot: string;
  card: string;
  /** When it got what it holds now; 0: not said. */
  at: number;
}

export type MadeState = 'writing' | 'draft' | 'not_finished' | 'rejected' | 'put_in';

/** A matter decided for the first time after a draft was ordered. Its id stands for the matter and for what was decided. */
export interface Since {
  id: string;
  /** Its place on the Map; '' when the agent does not say it. */
  place: string;
  question: string;
  value: string;
}

export interface Made {
  id: string;
  title: string;
  kind: 'text' | 'table' | 'page';
  file: string;
  state: MadeState;
  version: number;
  /** The id of the thing this is a new version of; ''. */
  before: string;
  /** The places on the Map it was made from. */
  restsOn: string[];
  /** The questions it needed and nobody has answered yet. */
  open: string[];
  stale: boolean;
  /** What the draft does not know of, whole and in the agent's order: what most likely touches the draft comes first. */
  since: Since[];
  madeFor: string;
  why: string;
  /** Somebody opened it. */
  seen: boolean;
  /** Somebody said what they think of it: Good, Not for me, Put in, Make it again. Missing: this agent does not say. */
  judged?: boolean;
  at: number;
  putInPath: string;
}

export interface MadeContent {
  made: Made;
  content: string;
}

export interface ModelChoice {
  via: Via;
  /** Whose key it is when `via` is `key` (that sign-in is listed once per provider); '' for the others. */
  provider: string;
  ready: boolean;
  /** Why it is not ready: a word this page has a sentence for, and the agent's own English sentence. */
  code: string;
  why: string;
  pays: Pays | null;
  setups: { auto: Models | null; thrifty: Models | null; best: Models | null };
}

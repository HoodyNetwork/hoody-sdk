// The Feed's things as the page holds them: parse.ts makes them out of the agent's answers, and everything else on the
// page takes only these. No React, no I/O.
import type { agent } from '@core';

/** `outcome`: what the Bot made of answers, one result or several. `approval`: the Bot waits for the person's yes in its own chat, to pay,
 *  publish, write to others or delete, say. The Feed itself takes no such yes: the card shows that very request (parts/ApprovalCard.tsx). */
export const CARD_KINDS = ['question', 'idea', 'result', 'notice', 'take', 'for_you', 'outcome', 'approval'] as const;
export type CardKind = (typeof CARD_KINDS)[number];

export const SHOW_KINDS = ['page', 'picture', 'terminal', 'text'] as const;
/** The real thing a card or an answer is about: a page (HTML, always framed), a picture, lines of a terminal, or a text. */
export interface Show {
  kind: (typeof SHOW_KINDS)[number];
  /** '' only where `at` says what to read. */
  text: string;
  /** Its text did not come with it: it is read like a file of a finished card, by the number of the answer, which can be 0, and its place. */
  at?: { sum: string; point: number; n: number };
  /** How far down a sheet the middle of its gap is, from 0 to 1. Missing: nobody has measured it, which never means 0. */
  gap?: number;
}

/** What can be answered on a card. `card.can` alone says which of them a card takes now. */
export const ANSWER_KINDS = ['choice', 'own', 'skip', 'ignore', 'unsure', 'good', 'not_for_me', 'take_all', 'one_by_one', 'all_fine', 'repair', 'already', 'quiet', 'never'] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];
/** The answers of a notice card: no Undo works on them. */
export const NOTICE_ANSWERS: readonly AnswerKind[] = ['repair', 'already', 'quiet', 'never'];

export interface Choice {
  id: string;
  text: string;
  sub: string;
  /** What this answer would look like: a choice between two real versions has one on each. Today's agent sends none. */
  show?: Show;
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

export const LED_WHATS = ['started', 'waits', 'fell_away', 'out_of_date', 'on_map', 'draft', 'nothing', 'skipped', 'for_you', 'bot'] as const;
/** What an answer led to, in parts. `title` is '' and `count` 0 where they say nothing. `bot`: the Bot hears of it. */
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

export const OUTCOME_STATES = ['done', 'not_done', 'said'] as const;
export const LINK_ANSWERS = ['yes', 'no_frame', 'not_checked', 'no'] as const;
export const FILE_CHANGES = ['new', 'changed', 'deleted'] as const;
export const FILE_KINDS = ['page', 'picture', 'text', 'other'] as const;

/** A file the Bot named and that really differs from before its turn. */
export interface OutcomeFile {
  path: string;
  change: (typeof FILE_CHANGES)[number];
  kind: (typeof FILE_KINDS)[number];
  bytes: number;
  sum: string;
  /** A sheet of paper nobody has looked over yet (measured.ts). */
  measure?: true;
}
/** What became of one answer. `said`: the Bot replied and did not say what became of it, so it is never shown as done. */
export interface Outcome {
  point: number;
  state: (typeof OUTCOME_STATES)[number];
  question: string;
  value: string;
  title: string;
  /** For `done` a line about it, for `not_done` why, for `said` how the reply begins. */
  text: string;
  /** For `not_done`: what the Bot needs; ''. */
  needs: string;
  /** The address of the thing itself; ''. Only with `yes` it may stand in a frame, and with `no` it is no link either. */
  link: string;
  linkAnswers: (typeof LINK_ANSWERS)[number] | null;
  /** The Bot's line in the chat; null: not said. */
  reply: number | null;
  /** Empty says only that nothing is known about files. */
  files: OutcomeFile[];
  /** The other answer of a question that had exactly two: `choice` is its id. Missing: there is no such answer to offer. */
  other?: { choice: string; text: string };
}
/** Something finished, for the row "Ready so far". `file`: which of the files of `outcome` shows it. */
export interface Ready { card: string; name: string; file: number; outcome: Outcome }
/** `same` false: it changed again since the card was made. */
export interface FileContent { path: string; kind: OutcomeFile['kind']; encoding: 'utf-8' | 'base64'; content: string; same: boolean }

/** What a card goes on from: an answer of the person, or what the Bot wrote. */
export interface GoesOnFrom { what: 'answer' | 'bot'; place: string; question: string; value: string }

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
  /** What it is about, to look at. Today's agent sends none. */
  show?: Show;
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
  /** Of the kind `outcome`: what became of some answers, the oldest first. */
  outcomes?: Outcome[];
  /** A question of the Bot: the number of the answer it asks about. */
  answersPoint?: number;
  goesOnFrom?: GoesOnFrom;
  /** The id of the answer its writer would take. Not `suggested`, which comes after "Not sure". */
  recommended?: string;
  /** A question of the Bot that is answered with a photo or a file. */
  wants?: (typeof WANTS)[number];
  /** The page a question of the Bot sends the person to: an address of the web, or a page of a computer in the Hub. */
  link?: CardLink;
  /** Of the kind `approval`: what the Bot, or a task of it, waits for. */
  approval?: Approval;
}
/** A request that waits in a conversation: `session` is the Bot's own (`helper` '') or that of the task `helper` names. The yes is given to
 *  that conversation and never to the Feed. */
export interface Approval {
  session: string;
  gate: string;
  /** It asks for an answer, not for a yes. */
  question: boolean;
  helper: string;
  tool: string;
  /** In one line, without keys; `cut`: the conversation shows more. */
  summary: string;
  cut: boolean;
  state: 'open' | 'ended';
}
export const WANTS = ['photo', 'file'] as const;
export const HUB_TABS = ['permissions', 'ports', 'network', 'connect', 'programs'] as const;
export type CardLink = { to: 'web'; url: string } | { to: 'hub'; path: string; computer: string; tab: (typeof HUB_TABS)[number] };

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
export const DISPATCHES = ['auto', 'off'] as const;
/** Whether the Bot gets the answers by itself, or the Feed only asks. */
export type Dispatch = (typeof DISPATCHES)[number];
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
  /** How hard the model of the questions thinks, and the one of the work (a repair is work too); '' is the model's own setting. The
   *  names are the agent's: this list is sent as it stands. An agent without the setting (capability feed_effort) says neither. */
  questions_effort?: Effort;
  work_effort?: Effort;
}
export type Effort = agent.Effort | '';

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
  /** Missing: this agent has no such switch, or says a word this page does not know. Then none is shown. */
  dispatch?: Dispatch;
}

export interface Working {
  kind: 'cards' | 'draft';
  title: string;
  made: string;
  since: number;
  /** The keys of the answers these cards are made for. Missing: this agent does not say it. */
  answers?: string[];
}

export const NO_CARD_CODES = ['fell', 'nothing_new', 'failed'] as const;
/** Why the last answers got no card of their own. `message` is the agent's sentence, for a code this page does not know. */
export interface NoCard { answers: string[]; code: (typeof NO_CARD_CODES)[number] | 'other'; message: string; at: number }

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
  /** How many cards with its name ask the person something now. 0 also where an older agent does not say it. */
  waiting: number;
}

export const WORK_STATES = ['waits', 'sending', 'trouble', 'idle', 'paused', 'no_bot', 'off'] as const;
export const SENT_STATES = ['sent', 'working', 'answered', 'over'] as const;

/** One matter the Bot is told: something that was decided, wanted, taken back. */
export interface WorkItem {
  id: string;
  what: string;
  question: string;
  value: string;
  /** What the Bot was told before; ''. */
  before: string;
  /** Its number in the Feed, how far this one matter is, and the card that shows what became of it ('' for none). Missing: an older
   *  agent, which says it for a whole message only. */
  point?: number;
  state?: ItemState;
  card?: string;
  /** What the Bot says about one it only noted. */
  note?: string;
  /** The card on which it was answered, where the Bot had asked the question once more: `id` is then the place it was first asked under. */
  askedAgain?: string;
}
/** `noted`: the Bot keeps it in mind, and says so in `note`. `later`: the same, and its question is open again. `ignored`: the person did not
 *  want the question the Bot had about it. */
export const ITEM_STATES = ['waits', 'sent', 'working', 'done', 'not_done', 'question', 'said', 'noted', 'later', 'ignored', 'over'] as const;
export type ItemState = (typeof ITEM_STATES)[number];
/** Why a message stopped without an answer. '': stopped by hand, or nobody can tell. */
export const OVER_WHYS = ['signed_out', 'limit', 'failed'] as const;
export type OverWhy = (typeof OVER_WHYS)[number] | '';

/** One message of the Feed in the Bot's chat, and how far the Bot is with it. */
export interface SentNews {
  id: string;
  at: number;
  /** `over`: the turn ended without an answer. */
  state: (typeof SENT_STATES)[number];
  /** The line of the chat that answers it, for the link; null: none yet. */
  reply: number | null;
  /** How the answer begins. */
  text: string;
  items: WorkItem[];
  /** When the Bot began with it; 0: not yet, or not said. */
  beganAt?: number;
  /** The Bot has replied, and a helper of it is still at work. */
  helps?: boolean;
  why?: OverWhy;
}

/** What the Bot has in hand, as far as it is. */
export interface Making {
  title: string;
  /** What it is, for the words "is making ...". */
  what: string;
  /** The number of the answer it is made for. What somebody says about it goes out with this number. */
  point: number;
  /** null: there is nothing to look at yet. `sum` changes with its text, and an agent can send it without the text. */
  show: { kind: Show['kind']; text: string; sum: string } | null;
  can: AnswerKind[];
}

/** What the Feed tells its Bot. `idle` says only that nothing goes out now, never that the Bot rests. */
export interface Work {
  state: (typeof WORK_STATES)[number];
  bot: string;
  /** Until then Undo leaves no trace; null: nothing waits. */
  sendsAt: number | null;
  /** Words for the person; ''. */
  trouble: string;
  waiting: WorkItem[];
  /** What waits for the other Bots of the Feed, each about its own questions. Empty: the agent says that nothing does (or nothing in it
   *  could be read). Missing: an older agent, which never says it, so nothing is known (work.ts stillWaits). */
  forOthers?: WorkItem[];
  /** The newest first. */
  sent: SentNews[];
  /** How many answers wait, were sent or are being worked on; null: this agent does not count them. */
  onTheWay: number | null;
  /** Missing: nothing is being made, or this agent does not say what. */
  making?: Making;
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
  /** null: the agent reaches no Bots, or is too old to say it. Then nothing is shown about it. */
  work?: Work | null;
  /** null: every answer got its card, or one is being made. Missing: this agent does not say it, nor for which answer a card is
   *  being made. */
  noCard?: NoCard | null;
  /** What is finished and can be looked at, in the agent's own order: the newest first. Missing: this agent does not say it. */
  ready?: Ready[];
  problem: Problem | null;
  /** The quick checks of today are used up and the Feed goes on without them; `until` null: nobody said until when. */
  checksOut: { until: number | null } | null;
  matchSmall: Match;
  /** The opened folder is there and could not be read. */
  folderUnread?: true;
  /** The thinking levels that do not count, since the model does not take them. Missing: every one counts. */
  levelNotes?: LevelNote[];
}
/** `row`: which of the two levels. `asked`: the level that was chosen, `takes`: those the model has, of the ones this page knows. */
export interface LevelNote { row: 'small' | 'model'; asked: Effort; takes: Effort[] }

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
  /** Only where the cards of one Bot were asked for: how many cards of the others ask something. */
  waitingElsewhere?: number;
}

/** `ignored`: neither decided nor open. It can still be decided on the Map. */
export type PlaceState = 'open' | 'decided' | 'for_you' | 'made' | 'ignored';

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
  /** The agent could not compare it with what was decided. */
  unchecked?: true;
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
  /** The thinking levels each of its models takes, by the model's name; a model that takes none is not in it. */
  efforts: Readonly<Record<string, readonly agent.Effort[]>>;
}

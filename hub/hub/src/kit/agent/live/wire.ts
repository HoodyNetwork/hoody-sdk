// What the live status sends to the decision model, and how it reads the answer. Pure.
//
// Sent, and nothing else (SENT_FIELDS; wire.test.ts holds the list): the task's title with everything cut out that could be an
// address, a path, a command or a key; the names of the tools seen and how often; the kinds of files (".tsx"); counts and times.
// Never sent: message text, file contents, commands, addresses, paths, a workflow's or a step's name, any id, and who the Bot is.
import { agent } from '@core';
import { clean, scrubSecrets } from '../code';
import { activityIds, askable, isActivity, type ActivityId, type Family } from './activities';
import { fileKindOf, type FileKind } from './rules';

/** Every field of the state, by its path. */
export const SENT_FIELDS = ['title', 'doing', 'tools[].name', 'tools[].times', 'files[]', 'minutes_running', 'seconds_in_step', 'steps.done', 'steps.total'] as const;

export interface SentState {
  title: string;
  doing: 'model' | 'tool';
  tools: { name: string; times: number }[];
  files: FileKind[];
  minutes_running: number;
  seconds_in_step: number;
  steps?: { done: number; total: number };
}

export const TITLE_MAX = 80;
const TOOLS_MAX = 8;
const FILES_MAX = 6;

const HIDDEN = /\[hidden\]/g;
const COMMAND_WORD = /^\s*(?:[$#>]\s|(?:sudo|npm|npx|pnpm|yarn|bun|bunx|node|deno|python3?|pip3?|git|docker|kubectl|curl|wget|ssh|scp|rsync|bash|sh|zsh|make|cargo|apt|apt-get|brew|rm|mv|cp|cd|ls|cat|echo|chmod|chown|psql|mysql)\s)/;
const COMMAND_MARK = /&&|\|\||\s\|\s|\$\(|\$\{|<<|>>|(?:^|\s)--?[a-z][\w-]*(?==|\s|$)/;

/**
 * A task's title as it may leave this browser: one line, at most TITLE_MAX characters. Keys go first (scrubSecrets, the Hub's one
 * pattern), then whatever reads as code, a web or mail address, a computer's address, a path, or a long number or id. A file
 * leaves its kind. A title that reads as a command goes whole.
 */
export function sentTitle(raw: string): string {
  let t = clean(scrubSecrets(raw)).text.replace(HIDDEN, ' ').replace(/\s+/g, ' ');
  if (COMMAND_WORD.test(t) || COMMAND_MARK.test(t)) return '';
  t = t
    .replace(/`[^`]*`?/g, ' ')
    .replace(/\b[a-z][a-z0-9+.-]*:\/\/\S*/gi, ' ')
    .replace(/\b(?:mailto|tel|data|javascript):\S*/gi, ' ')
    .replace(/\S+@\S+/g, ' ')
    // A path, by a slash or a backslash inside a word or at its start ("and/or" goes too: a word lost is cheaper than a path sent).
    .replace(/\S*[\\/]\S*/g, (w) => ` ${fileKindOf(w.replace(/[)\]"'.,;:!?]+$/, '')) ?? ''} `)
    // A name with a dot inside: a file leaves its kind, a web address, a computer's address or a version goes.
    .replace(/[\p{L}\p{N}_-]+(?:\.[\p{L}\p{N}_-]+)+(?::\d+)?/gu, (w) => ` ${fileKindOf(w) ?? ''} `)
    // A phone number or another long one that stands by itself; then an id or what is left of a key, whole and never in pieces: a
    // long word with a digit in it, or a word with six digits.
    .replace(/(?<![\p{L}\p{N}_-])\+?\d[\d\s().-]{5,}\d(?![\p{L}\p{N}_-])/gu, ' ')
    .replace(/[\p{L}\p{N}_-]+/gu, (w) => ((w.length >= 12 && /\d/.test(w)) || w.replace(/\D/g, '').length >= 6 ? ' ' : w));
  t = t.replace(/\s+/g, ' ').trim();
  return [...t].slice(0, TITLE_MAX).join('').trim();
}

/** A tool's name as it may leave this browser: a plain identifier, else "other". */
export function sentTool(name: string): string {
  return /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(name) && scrubSecrets(name) === name && !/\d{6,}/.test(name) ? name : 'other';
}

export interface Known {
  title: string;
  doing: 'model' | 'tool';
  /** Each tool seen in this task and how often, the newest last. */
  tools: ReadonlyMap<string, number>;
  families: readonly Family[];
  files: readonly FileKind[];
  ranMs: number;
  stepMs: number;
  steps: { done: number; total: number } | null;
}

const whole = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0);

/** The state sent for these facts. Built field by field, never by spreading what the host gave. */
export function stateOf(k: Known): SentState {
  const tools = new Map<string, number>();
  for (const [name, times] of k.tools) tools.set(sentTool(name), (tools.get(sentTool(name)) ?? 0) + whole(times));
  return {
    title: sentTitle(k.title),
    doing: k.doing === 'model' ? 'model' : 'tool',
    tools: [...tools].slice(-TOOLS_MAX).map(([name, times]) => ({ name, times })),
    files: [...new Set(k.files)].slice(0, FILES_MAX),
    minutes_running: whole(k.ranMs / 60_000),
    seconds_in_step: whole(k.stepMs / 1000),
    ...(k.steps ? { steps: { done: whole(k.steps.done), total: whole(k.steps.total) } } : {}),
  };
}

export const NONE_LABEL = 'none_of_these';
/** The time scale, in minutes from start to end, low to high: what each level means, and its words for the model. */
export const TIME_LEVELS: readonly { lo: number; hi: number; words: string }[] = [
  { lo: 0, hi: 2, words: 'under 2 minutes' },
  { lo: 2, hi: 5, words: '2 to 5 minutes' },
  { lo: 5, hi: 15, words: '5 to 15 minutes' },
  { lo: 15, hi: 60, words: '15 to 60 minutes' },
  { lo: 60, hi: Infinity, words: 'longer than 60 minutes' },
];

/** The labels offered: only activities that can be true after the kinds of tool seen, and "none of these". */
export const labelsOf = (families: readonly Family[]): readonly ActivityId[] => activityIds().filter((id) => askable(id, families));

/** One request: which activity fits and, with `time`, how long the whole task takes. */
export function questionOf(k: Known, time: boolean): agent.DecideBody {
  return {
    state: { ...stateOf(k) },
    questions: {
      activity: {
        type: 'choice',
        instructions: `An AI agent works on the task named in "title" with the listed tools. Which activity best names what it is doing now? Choose ${NONE_LABEL} unless the title and the tools clearly support one.`,
        criteria: Object.fromEntries([...labelsOf(k.families), NONE_LABEL].map((l) => [l, null])),
      },
      ...(time
        ? { time: { type: 'score' as const, instructions: 'How long will the whole task take an AI agent, from its start to its end?', criteria: TIME_LEVELS.map((l) => l.words) } }
        : {}),
    },
  };
}

/** Under this confidence an answer is no answer: the rule's plain words stay. */
export const MIN_CONFIDENCE = 0.45;

export interface Reading {
  /** The chosen activity; null for "none of these" and for a choice that is hardly one. */
  activity: ActivityId | null;
  /** The share of each time level, when it was asked. */
  time: readonly number[] | null;
}
/** The answer to questionOf(k, time); null when it cannot be read (an error to the caller). */
export function readingOf(raw: unknown, k: Known, time: boolean): Reading | null {
  const d = agent.decisionOf(raw, questionOf(k, time).questions);
  const a = d?.answers.activity;
  if (!d || a?.type !== 'choice') return null;
  const id = a.choice;
  const at = d.answers.time;
  return {
    activity: a.confidence >= MIN_CONFIDENCE && isActivity(id) && askable(id, k.families) ? id : null,
    time: at?.type === 'score' ? at.levels : null,
  };
}

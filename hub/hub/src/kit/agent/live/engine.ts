// The live status of one Bot (or chat), without React, a network or a clock of its own: `look` says what the line shows for the
// facts at a moment, `ask` puts at most one question to the decision model when the rules leave a doubt and every brake lets it.
// Everything outside is handed in (LiveDeps), so each rule is tested with a made-up clock, asker and store.
import { hash53 } from '@core';
import type { agent } from '@core';
import type { ActivityId, Family } from './activities';
import { booked, bookOf, noted, notesOf, quieted, refusalOf, scored, type Notes, type Refusal } from './brakes';
import { calm, CALM, estimateOf, holds, stepped, type Calm, type EtaFrom, type Left, type Steps } from './eta';
import { fileKindOf, kindOf, kindsOf, familyOf, ruleOf, type FileKind, type Rule } from './rules';
import { questionOf, readingOf, type Known } from './wire';

/** An earlier task of the same Bot that has ended, as far as the page has it. */
export interface PastTask {
  id: string;
  title: string;
  /** From its start to its end. */
  minutes: number;
}

/** What the host knows, in plain values. Ids are compared and hashed here, never sent and never kept as they are. */
export interface LiveInput {
  /** The Bot or chat: the brake "one question in 30 seconds" is counted per this. */
  bot: string;
  task: string;
  title: string;
  /** When the task began (epoch ms); null when not known: then no running time and no time left is said. */
  startedAt: number | null;
  step: {
    kind: 'model' | 'tool' | 'gate' | 'idle';
    tool: string;
    /** When this step began (epoch ms). */
    since: number;
  } | null;
  /** Steps known: a workflow's, or the to-dos done of all; `since`: when the first of them began (epoch ms). */
  steps?: { done: number; total: number; since: number } | null;
  /** Names of files it works on, when the host has them: only their kind (".tsx") is ever used. */
  files?: readonly string[];
  /** What the running command does (rules.ts commandActivity): the host reads its command itself, it never comes here. */
  command?: ActivityId | null;
  past?: readonly PastTask[];
  /** The line is drawn and in sight. */
  onScreen: boolean;
}

export interface LiveText { read(): string | null; /** False: not kept. */ write(text: string): boolean }
export type AskResult = { ok: true; body: unknown } | { ok: false; /** Nothing was refused: the page moved on. */ gone: boolean; retryAfterMs: number | null };
export type LiveAsk = (body: agent.DecideBody) => Promise<AskResult>;
export interface LiveDeps {
  now(): number;
  /** The browser's day (YYYY-MM-DD). */
  today(now: number): string;
  on(): boolean;
  visible(): boolean;
  used(): { pct: number; at: number } | null;
  book: LiveText;
  notes: LiveText;
  /** Runs `fn` while no other tab runs one, and gives its answer; null, and not run, when another tab does. */
  alone<T>(fn: () => T): Promise<T | null>;
  /** null: nobody to ask (a sample Hub, a computer without the call). */
  ask: LiveAsk | null;
}

export interface LiveEta {
  /** Whole minutes since the task began. */
  ranMin: number;
  left: Left | null;
  /** Where `left` comes from, and on how much it rests; null with no `left`. */
  from: { by: EtaFrom; n: number; of: number } | null;
}
export interface LiveView {
  task: string;
  /** null: no words fit; the host's plain ones stay. */
  activity: ActivityId | null;
  eta: LiveEta | null;
}

/** Words stay at least this long, so a Bot that changes its tool every second does not flicker. */
export const PHRASE_HOLD_MS = 8_000;
/** Between two tools the model thinks for a moment: the words of the tool stay that long. */
export const THINK_AFTER_MS = 20_000;
/** The last tools that make up the situation. */
const SITUATION = 5;

const min = (ms: number): number => ms / 60_000;

export interface LiveEngine {
  look(input: LiveInput): LiveView;
  /** Asks when it may; the reason when it does not. 'asked': an answer came and is kept (look says it). */
  ask(input: LiveInput): Promise<'asked' | 'failed' | 'gone' | 'sure' | 'kept' | Refusal>;
}

interface Seen {
  task: string;
  /** The steps seen so far (their start and tool), so a poll that shows the same step again counts once. */
  lastStep: string;
  tools: Map<string, number>;
  recent: Family[];
  writes: number;
  toolAt: number;
  phrase: { id: ActivityId | null; at: number } | null;
  calm: Calm;
  from: LiveEta['from'];
  /** When the count of finished steps last grew, as seen here. */
  steps: { done: number; at: number } | null;
  /** The first range given for this task, to be judged at its end. */
  said: { from: EtaFrom; left: Left; ranMin: number } | null;
}
const fresh = (task: string): Seen => ({ task, lastStep: '', tools: new Map(), recent: [], writes: 0, toolAt: 0, phrase: null, calm: CALM, from: null, steps: null, said: null });

export function createLiveEngine(deps: LiveDeps): LiveEngine {
  let seen: Seen = fresh('');
  /** Ranges given for tasks that are no longer the one shown, by task: judged when the task turns up among the ended ones. */
  const open = new Map<string, NonNullable<Seen['said']>>();
  let asking = false;

  const readNotes = (): Notes => notesOf(deps.notes.read());
  const hashOf = (...parts: string[]): string => hash53(parts.join('\n')).toString(36);

  function follow(input: LiveInput, now: number): Seen {
    if (seen.task !== input.task) {
      if (seen.said) open.set(seen.task, seen.said);
      seen = fresh(input.task);
    }
    const st = input.step;
    if (st?.kind === 'tool') {
      const key = `${st.since}|${st.tool}`;
      if (key !== seen.lastStep) {
        seen.lastStep = key;
        seen.tools.set(st.tool, (seen.tools.get(st.tool) ?? 0) + 1);
        const family = familyOf(st.tool);
        if (family === 'write' || family === 'image') seen.writes++;
        if (seen.recent[seen.recent.length - 1] !== family) seen.recent = [...seen.recent, family].slice(-SITUATION);
      }
      seen.toolAt = now;
    }
    const s = input.steps;
    // Seen for the first time in the middle: when the last step ended is not known, so it counts as just ended (a little too long a
    // time per step, never too short).
    if (s && seen.steps?.done !== s.done) seen.steps = { done: s.done, at: now };
    return seen;
  }

  const filesOf = (input: LiveInput): FileKind[] => [...new Set((input.files ?? []).map(fileKindOf).filter((k): k is FileKind => k !== null))].sort();
  /** The task and what kind of work it is at: a new kind of tool, or another kind of file, is something new. */
  const situationOf = (input: LiveInput, s: Seen): string => hashOf(input.bot, input.task, [...new Set(s.recent)].sort().join(' '), filesOf(input).join(' '));
  const taskHash = (input: LiveInput): string => hashOf(input.bot, input.task);

  function ruled(input: LiveInput, s: Seen, now: number): Rule {
    const st = input.step;
    return ruleOf({
      kinds: kindsOf(input.title), step: st?.kind ?? null, tool: st?.tool ?? '', stepMs: st ? Math.max(0, now - st.since) : 0,
      files: filesOf(input), command: input.command ?? null, writes: s.writes,
    });
  }

  function stepsOf(input: LiveInput, s: Seen, now: number): Steps | null {
    const st = input.steps;
    if (!st || !s.steps || !(st.total > 0) || st.done > st.total || !(st.since <= now)) return null;
    const at = Math.max(st.since, Math.min(s.steps.at, now));
    return { done: st.done, total: st.total, doneMin: min(at - st.since), stepMin: min(now - at) };
  }

  /** The earlier tasks like this one, newest first as the host gives them. */
  const pastOf = (input: LiveInput): number[] => {
    const kind = kindOf(input.title);
    return kind === null ? [] : (input.past ?? []).filter((p) => p.id !== input.task && p.minutes > 0 && kindOf(p.title) === kind).map((p) => p.minutes);
  };

  /** Ranges given earlier, against how those tasks ended. */
  function judge(input: LiveInput): void {
    for (const p of input.past ?? []) {
      const said = open.get(p.id) ?? (seen.task === p.id ? seen.said : null);
      if (!said) continue;
      open.delete(p.id);
      if (seen.task === p.id) seen.said = null;
      deps.notes.write(JSON.stringify(scored(readNotes(), said.from, holds(said.left, Math.max(0, p.minutes - said.ranMin)))));
    }
  }

  function phraseOf(input: LiveInput, s: Seen, now: number, notes: Notes): ActivityId | null {
    const rule = ruled(input, s, now);
    // A model's answer is for the situation, never over a rule that is sure of this very step.
    const answer = rule.sure ? undefined : deps.on() ? notes.said[situationOf(input, s)]?.a : undefined;
    const next = answer ?? rule.id;
    const was = s.phrase;
    const kind = input.step?.kind;
    if (kind !== 'model' && kind !== 'tool') s.phrase = { id: next, at: now };
    else if (!was || was.id === null) s.phrase = { id: next, at: now };
    else if (next !== was.id && now - was.at >= PHRASE_HOLD_MS && !(kind === 'model' && s.toolAt > 0 && now - s.toolAt < THINK_AFTER_MS)) s.phrase = { id: next, at: now };
    return s.phrase?.id ?? null;
  }

  function etaOf(input: LiveInput, s: Seen, now: number, notes: Notes): LiveEta | null {
    if (input.startedAt === null || input.startedAt > now + 60_000 || input.step?.kind === 'idle') return null;
    const ranMin = Math.max(0, min(now - input.startedAt));
    const est = estimateOf({ ranMin, steps: stepsOf(input, s, now), past: pastOf(input), levels: deps.on() ? notes.time[taskHash(input)]?.p ?? null : null, score: notes.score });
    // The first range is the one that is judged: shown or not, so a source that was hidden can earn its place again.
    if (est && !s.said && est.left.kind !== 'late') s.said = { from: est.from, left: est.left, ranMin };
    // While it waits on the person nobody can say how long that takes.
    const next = est?.show && input.step?.kind !== 'gate' ? est : null;
    const before = s.calm.shown;
    s.calm = calm(s.calm, next?.left ?? null, now);
    if (s.calm.shown === null) s.from = null;
    else if (s.calm.shown !== before && next) s.from = { by: next.from, n: next.n, of: next.of };
    return { ranMin: Math.floor(ranMin), left: s.calm.shown, from: s.calm.shown ? s.from : null };
  }

  return {
    look(input) {
      const now = deps.now();
      const s = follow(input, now);
      judge(input);
      const notes = readNotes();
      return { task: input.task, activity: phraseOf(input, s, now, notes), eta: etaOf(input, s, now, notes) };
    },

    async ask(input) {
      const now = deps.now();
      const s = follow(input, now);
      if (ruled(input, s, now).sure) return 'sure';
      const notes = readNotes();
      const key = situationOf(input, s);
      if (notes.said[key]) return 'kept';
      if (!deps.ask) return 'noAsker';
      if (asking) return 'busy';
      const families = [...new Set(s.recent)];
      // The time rides along, once per task, and only while nothing better is known.
      const ranMin = input.startedAt === null ? null : Math.max(0, min(now - input.startedAt));
      const steps = stepsOf(input, s, now);
      const time = ranMin !== null && !stepped(steps) && !notes.time[taskHash(input)] && estimateOf({ ranMin, steps, past: pastOf(input), levels: null, score: {} }) === null;
      const known: Known = {
        title: input.title, doing: input.step?.kind === 'model' ? 'model' : 'tool', tools: s.tools, families, files: filesOf(input),
        ranMs: ranMin === null ? 0 : ranMin * 60_000, stepMs: input.step ? now - input.step.since : 0, steps: input.steps ? { done: input.steps.done, total: input.steps.total } : null,
      };
      const bot = hashOf(input.bot);
      const cost = time ? 2 : 1;
      const today = deps.today(now);
      const facts = (): Parameters<typeof refusalOf>[0] => ({ on: deps.on(), visible: deps.visible(), onScreen: input.onScreen, used: deps.used(), bot, cost });
      // The same check once without the lock: a refusal, by far the most common end, takes no lock from another tab.
      const glance = bookOf(deps.book.read(), today);
      const early = refusalOf(facts(), glance, now, today);
      if (early && !glance.broken) return early;
      asking = true;
      try {
        // Read, judged and written in one go while no other tab does the same; the question is in the book before it is sent.
        const verdict = await deps.alone((): Refusal | 'go' => {
          const book = bookOf(deps.book.read(), today);
          if (book.broken) deps.book.write(JSON.stringify({ day: book.day, n: book.n, quietUntil: 0, last: {} }));
          const no = refusalOf(facts(), book, now, today);
          if (no) return no;
          return deps.book.write(JSON.stringify(booked(book, bot, cost, now, today))) ? 'go' : 'unkept';
        });
        if (verdict !== 'go') return verdict ?? 'busy';
        let r: AskResult;
        try { r = await deps.ask(questionOf(known, time)); } catch { r = { ok: false, gone: false, retryAfterMs: null }; }
        const reading = r.ok ? readingOf(r.body, known, time) : null;
        if (!reading) {
          if (!r.ok && r.gone) return 'gone';
          const after = deps.now();
          deps.book.write(JSON.stringify(quieted(bookOf(deps.book.read(), deps.today(after)), after, r.ok ? null : r.retryAfterMs)));
          return 'failed';
        }
        deps.notes.write(JSON.stringify(noted(readNotes(), deps.now(), { key, a: reading.activity }, reading.time ? { key: taskHash(input), p: reading.time } : null)));
        return 'asked';
      } finally {
        asking = false;
      }
    },
  };
}

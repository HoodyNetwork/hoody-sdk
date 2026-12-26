// One question to the agent's decision model: POST /jev/decide. The model chooses among given labels and rates on a given
// scale; it writes nothing. One declared route, one settled Api and one parser of its answer.
//   - The model is always named (DECIDE_MODEL, Hoody's own: a call costs the person nothing and is bounded by the allowance of the
//     computer's server). Left out, the agent would use the model its settings name, which can be a paid one.
//   - It changes nothing, so it is settled as a read: sent once, never again by itself, and a lost answer is simply no answer.
//   - The route refuses a realm (it uses the agent's base settings), so none is sent.
import { defineRoute } from '../routes';
import type { Target } from '../ctx';
import type { CallInput, Route } from '../routes';
import { call } from '../providers/call';
import type { Settled } from '../providers/types';

export const DECIDE_MODEL = 'hoody-ai/hoody-decide';
/** The whole call's budget at the agent (its `timeout_ms`), and a little more for the way there and back. */
const DECIDE_BUDGET_MS = 10_000;

export const decideRoutes = {
  decide: defineRoute({ method: 'POST', path: '/jev/decide', scope: 'agent', realm: 'none', body: ['state', 'questions', 'model', 'timeout_ms'], timeoutMs: DECIDE_BUDGET_MS + 5_000 }),
} as const;

/** A choice among labels (1 to 255; a label's description may be null), or a score over levels, low to high (2 to 10). */
export type DecideQuestion =
  | { type: 'choice'; instructions: string; criteria: Readonly<Record<string, string | null>> }
  | { type: 'score'; instructions: string; criteria: readonly string[] };
export interface DecideBody {
  state: Readonly<Record<string, unknown>>;
  questions: Readonly<Record<string, DecideQuestion>>;
}

export interface DecideApi {
  decide(body: DecideBody, signal?: AbortSignal): Promise<Settled<unknown>>;
}
/** `target`: the computer whose agent is asked (default: the context's at each call). */
export function decideApi(target?: Target): DecideApi {
  return {
    decide: (body, signal) =>
      call(decideRoutes.decide as Route, { body: { ...body, model: DECIDE_MODEL, timeout_ms: DECIDE_BUDGET_MS }, ...(target ? { target } : {}), ...(signal ? { signal } : {}) } as CallInput, false),
  };
}

export type DecideAnswer =
  | { type: 'choice'; choice: string; confidence: number }
  /** `levels`: the probability of each level, low to high. */
  | { type: 'score'; score: number; confidence: number; levels: readonly number[] };
export interface Decision {
  answers: Readonly<Record<string, DecideAnswer>>;
  /** Tokens the call used, when the agent says. */
  tokens: { input: number; output: number } | null;
}

const rec = (x: unknown): Record<string, unknown> | null => (x !== null && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const share = (n: unknown): n is number => typeof n === 'number' && n >= 0 && n <= 1;
const count = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
/** The agent's own tolerance for a sum of probabilities. */
const SUM_SLACK = 0.02;

function probabilitiesOf(raw: unknown, names: readonly string[]): number[] | null {
  const p = rec(raw);
  if (!p || Object.keys(p).some((k) => !names.includes(k))) return null;
  // A name the answer leaves out has no share.
  const out = names.map((n) => p[n] ?? 0);
  if (!out.every(share)) return null;
  return Math.abs(out.reduce((a, b) => a + b, 0) - 1) <= SUM_SLACK ? out : null;
}

function answerOf(raw: unknown, q: DecideQuestion): DecideAnswer | null {
  const a = rec(raw);
  if (!a || (a.type !== undefined && a.type !== q.type) || !share(a.confidence)) return null;
  if (q.type === 'choice') {
    const labels = Object.keys(q.criteria);
    if (typeof a.choice !== 'string' || !labels.includes(a.choice)) return null;
    if (a.probabilities !== undefined) {
      const p = probabilitiesOf(a.probabilities, labels);
      if (!p || Math.max(...p) > (p[labels.indexOf(a.choice)] ?? 0)) return null;
    }
    return { type: 'choice', choice: a.choice, confidence: a.confidence };
  }
  const levels = probabilitiesOf(a.probabilities, q.criteria.map((_, i) => String(i)));
  if (!levels || typeof a.score !== 'number' || !(a.score >= 0 && a.score <= q.criteria.length - 1)) return null;
  return { type: 'score', score: a.score, confidence: a.confidence, levels };
}

/** The answer to exactly these questions; null when one is missing, of another type, or contradicts itself. */
export function decisionOf(raw: unknown, questions: DecideBody['questions']): Decision | null {
  const answers = rec(rec(raw)?.answers);
  if (!answers) return null;
  const out: Record<string, DecideAnswer> = {};
  for (const [name, q] of Object.entries(questions)) {
    const a = answerOf(answers[name], q);
    if (!a) return null;
    out[name] = a;
  }
  const u = rec(rec(raw)?.usage);
  return { answers: out, tokens: u && count(u.input_tokens) && count(u.output_tokens) ? { input: u.input_tokens, output: u.output_tokens } : null };
}

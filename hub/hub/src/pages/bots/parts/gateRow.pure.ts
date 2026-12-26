// A log row about a request (an approval or a question), read from the agent's own fields (capability bot_row_facts): the page says
// it in its own words, never by the row's text, which is written for the Bot.

const OUTCOMES = ['approved', 'allowed_session', 'denied', 'answered', 'auto_approved', 'timed_out', 'superseded'] as const;

export interface RowGate {
  id: string;
  /** Asked for an OK, or asked a question. */
  ask: 'ok' | 'question';
  /** Untrusted text: what it wanted to do, or the question. */
  text: string;
  /** How it stands: still waiting, how it ended, or only that it no longer waits. */
  end: 'open' | 'gone' | (typeof OUTCOMES)[number];
  /** The row's text says more than these fields (shortened, more questions, choices). */
  more: boolean;
}

const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Null when the row has no such fields, or some that do not say what was asked: it is then drawn from its text, as before. */
export function rowGateOf(raw: unknown): RowGate | null {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const g = raw as Record<string, unknown>;
  const id = str(g.gate_id);
  const ask = g.type === 'confirm' ? 'ok' : g.type === 'question' ? 'question' : null;
  const text = ask === 'ok' ? str(g.summary) || str(g.tool) : str(g.question);
  if (!id || !ask || !text.trim() || (g.state !== 'open' && g.state !== 'ended')) return null;
  const end = g.state === 'open' ? 'open' : (OUTCOMES.find((o) => o === g.outcome) ?? 'gone');
  return { id, ask, text, end, more: g.cut === true || Number(g.more_questions) > 0 || (Array.isArray(g.choices) && g.choices.length > 0) };
}

type Row = { seq: number; gate?: RowGate };

/** The rows without the open request whose card stands at the thread's end (`cardId`): it is not said twice. */
export function withoutCard<R extends Row>(rows: readonly R[], cardId: string | null): readonly R[] {
  return cardId !== null && rows.some((r) => r.gate?.end === 'open' && r.gate.id === cardId)
    ? rows.filter((r) => !(r.gate?.end === 'open' && r.gate.id === cardId))
    : rows;
}

/** The rows whose request a later row names again (how it ended): only the last of them says how it stands. */
export function toldLater(rows: readonly Row[]): ReadonlySet<number> {
  const last = new Map<string, number>();
  for (const r of rows) if (r.gate) last.set(r.gate.id, r.seq);
  return new Set(rows.filter((r) => r.gate && last.get(r.gate.id) !== r.seq).map((r) => r.seq));
}

// The whole call behind a Bot's approval. A Bot's read names its approval in one line (pending_gate.summary): at most 300
// characters, without line breaks, the first argument only. A person who allows a call must be able to read all of it, so the call
// itself is read from the Bot's own session (GET /sessions/{id}, whose pending_gate carries the tool and its params) and used only
// when both name the same approval: the same id and the same generation. When the session does not give it, the whole text of the
// Bot's own read (pending_gate.text) stands in.

/** The most characters of a call the agent puts into the line. */
const LINE_MAX = 300;

type Rec = Record<string, unknown>;
const rec = (v: unknown): Rec | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Rec) : undefined);

/** Whether the line is known to be only the beginning of the call: the agent says so (`cut`), or, for an agent that does not say
 *  it, the line ends in "…" at the limit. */
export function lineCut(gate: { cut?: unknown; summary?: unknown }): boolean {
  if (typeof gate.cut === 'boolean') return gate.cut;
  if (typeof gate.summary !== 'string' || !gate.summary.endsWith('…')) return false;
  return [...gate.summary].length >= LINE_MAX - 1;
}

/** The whole text of the call from the Bot's own read, or nothing: an older agent sends none, and one that says `text_cut` sends a
 *  part of it, which is never enough to decide on. */
export function lineText(gate: { text?: unknown; text_cut?: unknown }): string | undefined {
  return typeof gate.text === 'string' && gate.text.trim() !== '' && gate.text_cut === false ? gate.text : undefined;
}

/** The beginning of a call the agent does not send whole (`text_cut`), as the call is written, or nothing. Nothing is allowed from it.
 *  The card shows it in place of the one line, where the call's lines run into one another and two commands read as one. */
export function lineBegins(gate: { text?: unknown; text_cut?: unknown }): string | undefined {
  return typeof gate.text === 'string' && gate.text.trim() !== '' && gate.text_cut === true ? gate.text : undefined;
}

/** The lines and characters the card shows of such a beginning. */
const BEGINS = { lines: 12, chars: 1200 } as const;
/** Its first lines: all of it (up to 64 KB) would stand between the person and Deny. */
export function firstLines(text: string): string {
  const lines = text.replace(/^\s*\n/, '').split('\n').slice(0, BEGINS.lines).join('\n').trimEnd();
  const chars = [...lines];
  return chars.length > BEGINS.chars ? `${chars.slice(0, BEGINS.chars).join('')}…` : lines;
}

/** The tool a line names before its colon ("bash: npm test"). */
export function lineTool(summary: string): string | undefined {
  return /^([\w.-]{1,64}): /.exec(summary)?.[1];
}

export interface GateWholeParam {
  key: string;
  sid: string;
  gate: string;
  generation: number;
}

/** What the session says of the approval: the call itself; another approval (this one is not what the session waits on); or
 *  nothing that settles it (`none`: the session names no approval at all, as after a restart of the agent). */
export type GateWhole =
  | { k: 'call'; tool: string; params: Rec; risk: string }
  | { k: 'other' }
  | { k: 'unsaid'; none?: true };

/** The session's own answer about the approval asked for. */
export function gateWholeOf(raw: unknown, p: Pick<GateWholeParam, 'sid' | 'gate' | 'generation'>): GateWhole {
  const b = rec(raw);
  if (!b || rec(b.session)?.id !== p.sid) return { k: 'unsaid' };
  const same = (g: Rec | undefined): boolean => g?.id === p.gate && g.generation === p.generation;
  const own = rec(b.pending_gate);
  if (same(own)) {
    const params = rec(own?.params);
    return params && typeof own?.tool_name === 'string' && own.tool_name !== ''
      ? { k: 'call', tool: own.tool_name, params, risk: typeof own.risk === 'string' ? own.risk : '' }
      : { k: 'unsaid' };
  }
  // A helper's approval is listed without its call.
  if (Array.isArray(b.pending_helper_gates) && b.pending_helper_gates.some((g) => same(rec(g)))) return { k: 'unsaid' };
  if (own) return { k: 'other' };
  return 'pending_gate' in b && b.pending_gate !== null ? { k: 'unsaid' } : { k: 'unsaid', none: true };
}

/** What the card can show now: the whole call from the session, or its whole `text` from the Bot's own read; else why it cannot
 *  be allowed yet: it is `loading`, `other` (the session asks something else by now), only its `beginning` is known, or it is
 *  `unread` (nobody knows whether the line is all of it). */
export type GateRead = { k: 'call'; call: Extract<GateWhole, { k: 'call' }> } | { k: 'text'; text: string } | { k: 'loading' } | { k: 'other' } | { k: 'beginning' } | { k: 'unread' };

/** The card's state from the read of the session. Without its answer the Bot's own read is enough when it carries the whole text
 *  (an older agent sends none); its one line never is, nor a text the agent has cut. */
export function gateReadOf(gate: { text?: string | undefined; begins?: string | undefined; cut?: boolean | undefined }, read: { data?: GateWhole | undefined; loading: boolean }): GateRead {
  if (read.data?.k === 'call') return { k: 'call', call: read.data };
  if (read.data?.k === 'other' && !gate.text) return { k: 'other' };
  if (read.loading) return { k: 'loading' };
  if (gate.text) return { k: 'text', text: gate.text };
  return { k: gate.cut || gate.begins ? 'beginning' : 'unread' };
}

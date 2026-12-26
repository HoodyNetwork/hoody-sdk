// The dashboard agent (`hub-designer`, one session of the agent on the person's computer) as the Hub sees it: what a turn
// says to it, and which designs its session holds.
//
// The session itself is an ordinary conversation: it is started with the kit's starter (kit/agent/conversationsActive.ts,
// agent HUB_DESIGNER) and followed with its active source, which carries the one question, the approvals for a script,
// Stop, a reload and the next wish. Nothing of that is repeated here.
//
// A design is handed over as an accepted call of the agent's tool `hoody_hub_theme` with action `draft`. The Hub does not
// take the agent's word: it reads the calls from the session's own record and lays them on each other with the same
// function the tool uses (v3/draft.ts), so what a person is shown was accepted by this Hub's reader.
//
// Pure: values in, values out.
import { scanBounded } from '../json';
import { draft, PLACES, type Place } from '../v3/draft';
import { CURRENT } from '../v3/catalogue';
import { shorten } from '../v3/program';
import { isObj } from '../v3/short';
import type { Json } from '../v3/walk';

type O = Record<string, Json>;

/** The agent's name, which is also the tool ceiling its session reports, and the capability an agent lists when it has it. */
export const HUB_DESIGNER = 'hub-designer';
export const HUB_DESIGNER_CAP = 'hub_designer';
export const THEME_TOOL = 'hoody_hub_theme';
const HUB_LINE = 'HUB ';
/** Dashboards one conversation may make side by side. */
const DRAFTS_MAX = 3;

/** One design: the whole document, where it is shown, what stands behind its own data, and what could not be done. */
export interface Design {
  document: O;
  place: Place;
  bindings: O[];
  cannot: string[];
}
/** A design of the session, with what the reader says about it. `nr`: which dashboard, 1 unless several were asked for. */
export interface DraftOfSession extends Design {
  nr: number;
  unconnected: string[];
  warnings: O[];
}

export interface TurnInput {
  /** The person's words. */
  wish: string;
  /** 1 for the first message of the conversation, then counted up: it makes every data line a new one, so a turn that opens
   *  the same design again after a draft was thrown away starts from that design, not from the draft. */
  turn: number;
  /** The Hub's language, for words the wish does not settle. */
  language: string;
  /** The computer the session runs on. */
  computer: string;
  /** The design to change (the one the person sees now), or null for a new one. */
  open: Pick<Design, 'document' | 'place' | 'bindings'> | null;
}

/** A turn's text: one line of data, an empty line, the person's words as they are. */
export function turnText(t: TurnInput): string {
  const data: O = {
    cv: CURRENT.cv, turn: t.turn, language: t.language, computer: t.computer,
    current: t.open ? shorten(t.open.document) : null, place: t.open?.place ?? null, bindings: t.open?.bindings ?? [],
  };
  return `${HUB_LINE}${JSON.stringify(data)}\n\n${t.wish.trim()}`;
}

/** The person's words of a message `turnText` made, for showing it (never the data line); any other text as it is. */
export function wishOf(text: string): string {
  if (!text.startsWith(`${HUB_LINE}{`)) return text;
  const end = text.indexOf('\n');
  return end < 0 ? '' : text.slice(end + 1).trim();
}

/** A text of the session's record, read by the one bounded reader; null when it is refused. A turn's data line holds a
 *  whole document as one of its keys, so it is deeper than a document: 'v3-kept' has the room, and the document in it still
 *  goes through the v3 reader. */
const read = (text: string): Json | null => {
  const r = scanBounded(text, 'v3-kept');
  return r.ok ? r.value : null;
};
const parsed = (text: string): O | null => {
  const v = read(text);
  return isObj(v) ? v : null;
};

/** An argument of a recorded call. Some models send an object or a list as a JSON text; the tool reads it too. */
const decoded = (v: Json): Json => {
  if (typeof v !== 'string') return v;
  const out = read(v);
  return typeof out === 'object' && out !== null ? out : v;
};

/** The agent stores a session with the value of every key named `token` blacked out, which in a design is the word for a
 *  length ({"token":"topbar-h"}). Short documents say the plain word (v3/short.ts plainTrack), so this is for a design that
 *  was written out in full. Only one of those words is a height, so a row of the frame gets it back. In `cols` it
 *  could be any of several: such a design stays refused and shows as a gap. */
const HIDDEN = '[REDACTED]';
const HEIGHT: Json = { token: 'topbar-h' };
const isHidden = (v: Json): boolean => isObj(v) && v.token === HIDDEN && Object.keys(v).length === 1;
function heightsBack(v: Json, key = ''): Json {
  if (typeof v !== 'object' || v === null) return v;
  if (Array.isArray(v)) return v.map((x) => (key === 'rows' && isHidden(x) ? HEIGHT : heightsBack(x)));
  // A change names the place in its path: ".../rows" with the whole list, ".../rows/1" with one row.
  const [last, above] = typeof v.path === 'string' ? v.path.split(/[./]/).filter((p) => p !== '').reverse() : [];
  return Object.fromEntries(Object.entries(v).map(([k, x]) => {
    const inPath = k === 'value' || k === 'insert';
    if (inPath && isHidden(x) && (last === 'rows' || above === 'rows')) return [k, HEIGHT];
    return [k, heightsBack(x, inPath && last === 'rows' ? 'rows' : k)];
  }));
}

export interface SessionDrafts {
  /** The last accepted design of each dashboard made since the last wish, by `nr`. */
  drafts: DraftOfSession[];
  /** An accepted call could not be laid on what is there (an early part of the record is gone, or this Hub reads designs
   *  otherwise than the program on the computer): what is shown may be older than what the agent speaks of. */
  gap: boolean;
}

/**
 * The designs a session's record holds (`GET /sessions/{id}/transcript`), or null when it is no whole record. The rules are
 * the tool's own: a data line begins anew, from the design it opens or from none; `changes` build on the draft before of
 * the same `nr`; a refused call changes nothing.
 */
export function draftsOf(transcript: unknown): SessionDrafts | null {
  const t = transcript as { messages?: unknown } | null;
  if (typeof t !== 'object' || t === null || !Array.isArray(t.messages)) return null;
  const messages = t.messages as { role?: unknown; blocks?: unknown }[];
  if (!messages.every((m) => typeof m === 'object' && m !== null && Array.isArray(m.blocks))) return null;
  const blocks = messages.flatMap((m) => (m.blocks as unknown[]).filter((b): b is Record<string, unknown> => typeof b === 'object' && b !== null).map((b) => ({ role: m.role, b })));
  // A call counts by its result: only one that was accepted there.
  const accepted = new Set(blocks.filter(({ b }) => b.kind === 'tool_result' && b.is_error !== true && parsed(String(b.output ?? ''))?.ok === true).map(({ b }) => b.tool_id));
  let at = new Map<number, O>();
  let made = new Set<number>();
  let gap = false;
  for (const { role, b } of blocks) {
    if (role === 'user' && b.kind === 'text' && typeof b.text === 'string' && b.text.startsWith(`${HUB_LINE}{`)) {
      const data = parsed(b.text.slice(HUB_LINE.length).split('\n', 1)[0]!);
      if (!data) continue;
      at = new Map(isObj(data.current) ? [[1, { document: heightsBack(data.current), bindings: data.bindings ?? [], ...(PLACES.includes(data.place as Place) ? { place: data.place! } : {}) }]] : []);
      made = new Set();
      gap = false;
      continue;
    }
    if (b.kind !== 'tool_use' || b.tool_name !== THEME_TOOL || !accepted.has(b.tool_id)) continue;
    const input = b.input as O | undefined;
    if (!isObj(input) || input.action !== 'draft') continue;
    const nr = input.nr ?? 1;
    if (typeof nr !== 'number' || !Number.isInteger(nr) || nr < 1 || nr > DRAFTS_MAX) continue;
    const said = Object.fromEntries(['document', 'changes', 'place', 'bindings', 'cannot'].filter((key) => input[key] !== undefined && input[key] !== null).map((key) => [key, key === 'place' ? input[key]! : heightsBack(decoded(input[key]!))]));
    const before = at.get(nr) ?? null;
    const r = draft(said, before);
    if (r.ok !== true) { gap = true; continue; }
    // A whole new document ends a gap: nothing of what was missing is in it.
    if (Object.hasOwn(said, 'document')) gap = false;
    at.set(nr, r);
    made.add(nr);
  }
  return {
    drafts: [...made].sort((a, b) => a - b).map((nr) => {
      const r = at.get(nr)!;
      return { nr, document: r.document as O, place: r.place as Place, bindings: r.bindings as O[], cannot: r.cannot as string[], unconnected: r.unconnected as string[], warnings: r.warnings as O[] };
    }),
    gap,
  };
}

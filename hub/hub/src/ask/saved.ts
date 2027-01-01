// One complete projection from the computer. Empty turns can share a cut,
// including -1 before the first visible message. They are never action targets.
import * as C from './conv';
import { LEFT_WAITING, NOT_DECIDED_CODE, PERSON_REFUSED, isObj, resultOf, seg } from './logic';
import { scrubSecrets } from './code';
import { endedWithCode } from './ranFacts';

type Part = Record<string, unknown>;
interface Message { role: 'user' | 'assistant'; blocks: Part[]; provenance?: string }
export interface Transcript {
  session_id: string;
  after_turn: 0;
  turns_total: number;
  turns_returned: number;
  turn_boundaries: number[];
  messages: Message[];
}
export interface Saved {
  body: Transcript;
  closed: C.Block[];
  progress: C.Block[];
  cuts: number[];
  readonly version: object;
  turns: C.TurnBlock[];
  /** The agent turn ids this record proves it holds as the agent saved them (provenTurns). Absent or empty: none proven. */
  proven?: ReadonlySet<string>;
  /** Parallel to `turns`: each closed turn's prompt ('' for a turn started without one) and its answer (the last reply text). */
  said?: readonly { prompt: string; answer: string }[];
  /** Parallel to the boundaries: the agent turn id of each closed turn ('' unknown), as the read named them (turnIds). */
  ids?: readonly string[];
}

/** The agent turn ids of a full transcript read, parallel to its boundaries (`turn_boundary_ids`, '' for an unknown one); none when
 *  the field is missing or does not match the boundaries. */
export function turnIds(body: unknown, t: Transcript): readonly string[] {
  const ids: unknown = isObj(body) ? body.turn_boundary_ids : undefined;
  return Array.isArray(ids) && ids.length === t.turn_boundaries.length && ids.every((x) => typeof x === 'string') ? ids as string[] : [];
}

/** The saved record's revision as one word (`history` of a transcript, and of a session's state); '' when it is not told. */
export function revisionOf(history: unknown): string {
  return isObj(history) && Number.isSafeInteger(history.rev) && Number(history.rev) > 0 && Number.isSafeInteger(history.gen) && Number(history.gen) >= 0 ? `${history.gen}/${history.rev}` : '';
}

function validPart(p: unknown): p is Part {
  if (!isObj(p)) return false;
  switch (p.kind) {
    case 'text': return typeof p.text === 'string';
    case 'thinking':
    case 'outcome_claims': return true; // No display fields.
    case 'image': return (p.image_id === undefined || typeof p.image_id === 'string') &&
      (p.media_type === undefined || typeof p.media_type === 'string') &&
      (p.bytes === undefined || Number.isSafeInteger(p.bytes) && Number(p.bytes) >= 0);
    case 'tool_use': return typeof p.tool_name === 'string' && typeof p.tool_id === 'string' &&
      (p.input == null || isObj(p.input) && !Array.isArray(p.input));
    case 'tool_result': return typeof p.tool_id === 'string' && (p.is_error === undefined || typeof p.is_error === 'boolean') &&
      (p.output === undefined || typeof p.output === 'string');
    default: return typeof p.kind === 'string' && p.kind.trim().length > 0;
  }
}

/** Validates a transcript for the requested session. */
export function transcript(body: unknown, sid: string): Transcript | null {
  if (!isObj(body) || body.session_id !== sid || body.after_turn !== 0 || !Array.isArray(body.messages) ||
      !Array.isArray(body.turn_boundaries) || body.turns_total !== body.turn_boundaries.length ||
      body.turns_returned !== body.turns_total || body.truncated === true || body.has_more === true) return null;
  let last = -1;
  for (const cut of body.turn_boundaries as unknown[]) {
    if (typeof cut !== 'number' || !Number.isSafeInteger(cut) || cut < last || cut >= body.messages.length) return null;
    last = cut;
  }
  for (const m of body.messages as unknown[]) {
    if (!isObj(m) || (m.role !== 'assistant' && m.role !== 'user') || !Array.isArray(m.blocks) || !m.blocks.every(validPart)) return null;
    // Who wrote a user message when it was not the person (the review's findings, an end-of-turn check): a word, or absent.
    if (m.provenance !== undefined && (m.role !== 'user' || typeof m.provenance !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(m.provenance))) return null;
  }
  return { session_id: sid, after_turn: 0, turns_total: body.turns_total, turns_returned: body.turns_total,
    turn_boundaries: body.turn_boundaries as number[], messages: body.messages as Message[] };
}

/**
 * The turns a full transcript read proves the record holds, as the agent saved them: each id of `saved_turns` (the turn id
 * with its confirmed saved revision, a positive integer) that `turn_boundary_ids` (parallel to the boundaries, '' for an
 * unknown id) names. Missing, malformed or contradictory fields prove nothing (an empty set); an id that cannot be a turn id
 * is never proven. Kept beside the transcript, never in it, so the stored preview does not hold it.
 */
export function provenTurns(body: unknown, t: Transcript): ReadonlySet<string> {
  const none = new Set<string>();
  if (!isObj(body)) return none;
  const ids: unknown = body.turn_boundary_ids, saved: unknown = body.saved_turns;
  if (!Array.isArray(ids) || ids.length !== t.turn_boundaries.length || !ids.every(x => typeof x === 'string')) return none;
  if (!isObj(saved) || Array.isArray(saved)) return none;
  const named = new Set<unknown>(ids), out = new Set<string>();
  for (const [id, rev] of Object.entries(saved)) {
    if (!id || !named.has(id) || typeof rev !== 'number' || !Number.isSafeInteger(rev) || rev <= 0) return none;
    if (seg(id)) out.add(id);
  }
  return out;
}

// No tool arguments, output, attachment bytes, file addresses or daemon metadata. A refused or waiting step keeps the agent's
// constant text alone, never a reason a person gave.
export function previewOf(t: Transcript): Transcript {
  const tools = new Map<unknown, string>(), names = new Map<unknown, string>();
  return { ...t, messages: t.messages.map(m => ({ role: m.role, ...(m.provenance ? { provenance: m.provenance } : {}), blocks: m.blocks.filter(p => p.kind !== 'thinking' && p.kind !== 'outcome_claims').map(p => {
    if (p.kind === 'text') return { kind: p.kind, text: scrubSecrets(String(p.text)) };
    if (p.kind === 'image') return { kind: p.kind };
    if (p.kind !== 'tool_use' && p.kind !== 'tool_result') return { kind: 'unsupported' };
    if (!tools.has(p.tool_id)) tools.set(p.tool_id, String(tools.size + 1));
    const tool_id = tools.get(p.tool_id)!;
    if (p.kind === 'tool_use') names.set(p.tool_id, String(p.tool_name));
    const result = p.kind === 'tool_result' ? resultOf(p) : undefined;
    // Of what a command wrote only the code it ended with is kept, a number: without it the copy would call the command failed, or done.
    const code = result && !result.held && !result.unknown ? endedWithCode(names.get(p.tool_id) ?? '', p) : undefined;
    if (code !== undefined) return { kind: p.kind, tool_id, is_error: false, exit_code: code };
    return p.kind === 'tool_use' ? { kind: p.kind, tool_id, tool_name: scrubSecrets(String(p.tool_name)).slice(0, 128) }
      : { kind: p.kind, tool_id, is_error: p.is_error, ...(result?.denied ? { output: PERSON_REFUSED } : result?.waits ? { output: LEFT_WAITING } : result?.notDecided ? { error_code: NOT_DECIDED_CODE } : {}) };
  }) })) };
}

/** Converts a checked transcript into saved conversation state. */
export function savedOf(body: Transcript, at: number, proven?: ReadonlySet<string>, ids?: readonly string[]): Saved {
  const end = (body.turn_boundaries.at(-1) ?? -1) + 1;

  const project = (messages: Message[], bounds: number[], prefix: string, open = false) => {
    // Replace only the unsupported part. Keep message offsets intact and
    // never render fields of unknown shape or put them in the preview.
    const known = new Set(['text', 'image', 'tool_use', 'tool_result', 'thinking', 'outcome_claims']);
    const display = messages.map(m => ({ ...m, blocks: m.blocks.map(p =>
      known.has(String(p.kind)) ? p : { kind: 'unsupported' }) }));
    // The record date is not the time each prompt was sent.
    const h = C.historyFrom({ messages: display, turn_boundaries: bounds }, { liveTail: false, idOf: i => prefix + i, at: 0, ...(open ? { open: true } : {}) });
    const users = Object.fromEntries(h.users.map(u => [u.id, u]));
    const blocks = C.blocks({ ...C.emptyConv(body.session_id), users, turns: h.turns }, at);
    const said = h.turns.map(t => ({ prompt: t.noPrompt ? '' : users[t.users[0] ?? '']?.text ?? '', answer: t.s.segs.at(-1) ?? '' }));
    return { turns: h.turns, said, blocks: blocks.map(b => ({ ...b, key: prefix + b.key })) };
  };
  const bounds = body.turn_boundaries;
  const closed = project(body.messages.slice(0, end), bounds, 'saved-');
  const progress = project(body.messages.slice(end), [], 'progress-', true);
  const clear = end === body.messages.length && bounds.length === closed.turns.length &&
    bounds.every((v, i) => v > (bounds[i - 1] ?? -1) && closed.turns[i]?.idx === i);
  return { body, closed: closed.blocks, progress: progress.blocks, turns: closed.turns, said: closed.said, cuts: clear ? bounds : [], version: {}, ...(proven?.size ? { proven } : {}), ...(ids?.length ? { ids } : {}) };
}

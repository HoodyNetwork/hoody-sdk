// The agent's automatic-review settings as its file keeps them: the one line `auto_review: {enabled: true, ...}` of its
// settings block (frontmatter.ts), read by the agent's own rules and changed one member at a time. Pure: no React, no
// requests.
//
//   - The read is the agent's runtime loader: braces optional, members split at every
//     comma, each `key: value` (or `key=value`, whichever comes first), a value may be quoted. A member it cannot use is
//     skipped by it without a word, so here it reads as ignored, and the agent's default applies.
//   - Six members are edited here: enabled, the two models, how hard each of them thinks (on an agent that knows it,
//     ReviewThink.tsx) and max_rounds. Every other member of the
//     line (min_severity, verify, max_cost_usd, max_wall_ms, or one the agent does not know) stays as written.
//   - A write changes the one member's part of the line and nothing else; a member written in two parts is never edited
//     here. The written line is read back as the agent would: a write after which any other part reads differently, or
//     the member does not read as intended (a brace that moves to an edge, say), is refused. Back to its default (off, Automatic, the default rounds) removes the part, and a line left with no member
//     goes. A new line is written as the agent writes it: `{key: value, ...}`, a model in
//     double quotes.
//   - What may be written is the agent's authoring rule: rounds 1 to 5, a model with no
//     space, comma, quote, brace or backslash, at most 200 bytes, never the bot agent. A Model Fusion composite cannot
//     review either; the model chooser does not offer one (`canReview`).
import { agent, providers } from '@core';
import { DECIDE } from '../logic';
import { goTrim, lastValue, readKey, splitFile, writeLine, type Written } from './frontmatter';

/** The frontmatter key. */
export const REVIEW_KEY = 'auto_review';
/** The members edited here, in the agent's order. */
export const REVIEW_MEMBERS = ['enabled', 'reviewer_model', 'verifier_model', 'reviewer_effort', 'verifier_effort', 'max_rounds'] as const;
export type ReviewMember = (typeof REVIEW_MEMBERS)[number];

/** Review rounds per turn: the agent's bounds and default. */
export const ROUNDS_MIN = 1;
export const ROUNDS_MAX = 5;
export const ROUNDS_DEFAULT = 2;
/** The longest model spec, in bytes, as the agent counts them. */
export const MODEL_MAX_BYTES = 200;

/** One member's value: on/off, a model spec ('' = Automatic), a thinking level ('' = the model's own setting) or a round count. */
export type MemberValue = boolean | string | number;

export type MemberRead =
  /** Not in the line (or no line): the agent's default. */
  | { state: 'default' }
  | { state: 'set'; value: MemberValue }
  /** In the line with a value the agent skips (its default applies). `raw` is cut for showing. */
  | { state: 'ignored'; raw: string }
  /** In two parts of the line, or the line is in the file twice: not edited here. `uses` is what the agent takes (the last
   *  line; in it, the last part it can use; else the default). */
  | { state: 'twice'; uses: MemberValue };

export type ReviewRead = { ok: true; members: Record<ReviewMember, MemberRead> } | { ok: false; why: 'none' | 'unclosed' };

const SHOW_MAX = 64;
const cut = (raw: string): string => (raw.length > SHOW_MAX ? `${raw.slice(0, SHOW_MAX - 1)}…` : raw);

/** The line's value without the braces the agent strips (one `{` at its start, one `}` at its end), and which it had. */
function unbrace(raw: string): { open: boolean; body: string; close: boolean } {
  let body = goTrim(raw);
  const open = body.startsWith('{');
  if (open) body = body.slice(1);
  const close = body.endsWith('}');
  if (close) body = body.slice(0, -1);
  return { open, body, close };
}

/** A part's key and value as the agent cuts it (at its first `:` or `=`, whichever comes first), quotes stripped; null
 *  when the part has neither or is empty. */
function partOf(part: string): { key: string; value: string } | null {
  const p = goTrim(part);
  if (p === '') return null;
  const c = p.indexOf(':');
  const e = p.indexOf('=');
  const at = e >= 0 && (c < 0 || e < c) ? e : c;
  if (at < 0) return null;
  const key = goTrim(p.slice(0, at));
  let value = goTrim(p.slice(at + 1));
  const n = value.length;
  if (n >= 2 && (value[0] === '"' || value[0] === "'") && value[n - 1] === value[0]) value = value.slice(1, n - 1);
  return { key, value };
}

const bytes = (s: string): number => new TextEncoder().encode(s).length;
// What a model spec may hold, as the agent checks it: printable characters only (Go's strconv.IsPrint: letters, marks,
// numbers, punctuation, symbols), none of these, no replacement character.
const PRINTABLE = /^[\p{L}\p{M}\p{N}\p{P}\p{S}]*$/u;
const FORBIDDEN = /[,{}"'\\ \uFFFD]/;

/** Whether `spec` is a model value the agent takes ('' is Automatic): its shape, and never the bot agent. */
export function modelTaken(spec: string): boolean {
  const v = goTrim(spec);
  if (bytes(v) > MODEL_MAX_BYTES || FORBIDDEN.test(v) || !PRINTABLE.test(v)) return false;
  const lower = v.toLowerCase();
  return lower !== 'bot' && !lower.startsWith('bot/');
}

/** Whether a picked model may review at all: never a Model Fusion composite (its members cannot report), never Hoody
 *  Decide or the bot agent, and only a spec the line can hold. */
export function canReview(spec: string): boolean {
  return spec !== '' && !spec.startsWith('fusion/') && spec !== DECIDE && modelTaken(spec);
}

/** The agent's reading of one member's text: its value, or null when it skips it. */
function valueOf(member: ReviewMember, text: string): MemberValue | null {
  switch (member) {
    case 'enabled': {
      const l = text.toLowerCase();
      return l === 'true' ? true : l === 'false' ? false : null;
    }
    case 'reviewer_model':
    case 'verifier_model':
      return modelTaken(text) ? goTrim(text) : null;
    case 'reviewer_effort':
    case 'verifier_effort':
      return text === '' ? '' : agent.EFFORTS.find((e) => e === text) ?? null;
    case 'max_rounds': {
      // The agent's integer parse takes a plus sign and any number of leading zeros; of what it takes, only the bounds are kept.
      const m = /^\+?0*([0-9]+)$/.exec(text);
      const n = m ? Number(m[1]) : NaN;
      return Number.isInteger(n) && n >= ROUNDS_MIN && n <= ROUNDS_MAX ? n : null;
    }
  }
}

const isMember = (k: string): k is ReviewMember => (REVIEW_MEMBERS as readonly string[]).includes(k);

/** The agent's default for a member. */
const defaultOf = (member: ReviewMember): MemberValue => (member === 'enabled' ? false : member === 'max_rounds' ? ROUNDS_DEFAULT : '');

/** Every part of a line's value the agent cuts, in order (a part with no key is left out). */
const partsOf = (raw: string) => unbrace(raw).body.split(',').flatMap((p) => { const x = partOf(p); return x ? [x] : []; });

/** Each member's texts in one line's value, in order. */
function textsOf(raw: string): Record<ReviewMember, string[]> {
  const out = Object.fromEntries(REVIEW_MEMBERS.map((m) => [m, [] as string[]])) as Record<ReviewMember, string[]>;
  for (const p of partsOf(raw)) if (isMember(p.key)) out[p.key].push(p.value);
  return out;
}

/** What the agent takes of a member's texts: the last one it can use (it merges the parts in order), else its default. */
function usesOf(member: ReviewMember, texts: readonly string[]): MemberValue {
  for (let i = texts.length - 1; i >= 0; i--) {
    const v = valueOf(member, texts[i]!);
    if (v !== null) return v;
  }
  return defaultOf(member);
}

/** The members as the file's auto_review line holds them. */
export function reviewValues(content: string): ReviewRead {
  const split = splitFile(content);
  if (!split.ok) return split;
  const members = Object.fromEntries(REVIEW_MEMBERS.map((m) => [m, { state: 'default' }])) as Record<ReviewMember, MemberRead>;
  const line = readKey(split, REVIEW_KEY);
  if (line.state === 'absent') return { ok: true, members };
  if (line.state === 'twice') {
    // The agent takes the last line whole; nothing is edited here until the person keeps one of them.
    const texts = textsOf(lastValue(split, REVIEW_KEY) ?? '');
    for (const m of REVIEW_MEMBERS) members[m] = { state: 'twice', uses: usesOf(m, texts[m]) };
    return { ok: true, members };
  }
  const texts = textsOf(line.raw);
  for (const m of REVIEW_MEMBERS) {
    const all = texts[m];
    if (all.length === 0) continue;
    if (all.length > 1) { members[m] = { state: 'twice', uses: usesOf(m, all) }; continue; }
    const v = valueOf(m, all[0]!);
    members[m] = v === null ? { state: 'ignored', raw: cut(all[0]!) } : { state: 'set', value: v };
  }
  return { ok: true, members };
}

/** What the agent uses for a member (its default when the file does not set one it takes). */
export function effective(read: MemberRead, member: ReviewMember): MemberValue {
  if (read.state === 'set') return read.value;
  if (read.state === 'twice') return read.uses;
  return defaultOf(member);
}

/** A member's text as the agent writes it; null when the value is not one it takes. */
function format(member: ReviewMember, value: MemberValue): string | null {
  switch (member) {
    case 'enabled':
      return typeof value === 'boolean' ? String(value) : null;
    case 'reviewer_model':
    case 'verifier_model':
      return typeof value === 'string' && value !== '' && value === value.trim() && modelTaken(value) ? `"${value}"` : null;
    case 'reviewer_effort':
    case 'verifier_effort':
      return agent.EFFORTS.find((e) => e === value) ?? null;
    case 'max_rounds':
      return typeof value === 'number' && Number.isInteger(value) && value >= ROUNDS_MIN && value <= ROUNDS_MAX ? String(value) : null;
  }
}

/** Whether `value` is the agent's default for `member`: it is written as no part. */
const isDefault = (member: ReviewMember, value: MemberValue | null): boolean =>
  value === null || (member === 'enabled' ? value === false : member === 'max_rounds' ? false : value === '');

/** `content` with one member of the auto_review line set to `value` and every other byte as it was. `null`, off and
 *  Automatic remove the member's part (the default applies; a part that already says the default is kept); rounds are
 *  always written. A line left with no member is removed. Refused (`value`) for a value the agent does not take; `twice`
 *  for a member in two parts or a line in the file twice. */
export function writeMember(content: string, member: ReviewMember, value: MemberValue | null): Written {
  const out = writeMemberRaw(content, member, value);
  if (!out.ok || out.content === content) return out;
  return readsAsMeant(content, out.content, member, value) ? out : { ok: false, why: 'value' };
}

/** The line's parts the agent reads, but `member`'s: what a write must leave as it was. */
function othersOf(content: string, member: ReviewMember): string | null {
  const split = splitFile(content);
  if (!split.ok) return null;
  const raw = lastValue(split, REVIEW_KEY);
  return JSON.stringify(raw === null ? [] : partsOf(raw).filter((p) => p.key !== member));
}

/** Whether `after` reads, as the agent reads it, like `before` in every other part and with `member` at `value`. */
function readsAsMeant(before: string, after: string, member: ReviewMember, value: MemberValue | null): boolean {
  const was = othersOf(before, member);
  if (was === null || was !== othersOf(after, member)) return false;
  const now = reviewValues(after);
  if (!now.ok) return false;
  const r = now.members[member];
  if (r.state === 'twice' || r.state === 'ignored') return false;
  return effective(r, member) === (value === null ? defaultOf(member) : value);
}

function writeMemberRaw(content: string, member: ReviewMember, value: MemberValue | null): Written {
  const remove = isDefault(member, value);
  const text = remove ? null : format(member, value!);
  if (!remove && text === null) return { ok: false, why: 'value' };
  const split = splitFile(content);
  if (!split.ok) return split;
  const line = readKey(split, REVIEW_KEY);
  if (line.state === 'twice') return { ok: false, why: 'twice' };
  const mine = `${member}: ${text}`;
  if (line.state === 'absent') return remove ? { ok: true, content } : writeLine(content, REVIEW_KEY, `{${mine}}`);
  const { open, body, close } = unbrace(line.raw);
  const parts = body.split(',');
  const at = parts.flatMap((p, i) => (partOf(p)?.key === member ? [i] : []));
  if (at.length > 1) return { ok: false, why: 'twice' };
  let next: string[];
  if (at.length === 1) {
    const i = at[0]!;
    const was = partOf(parts[i]!)!;
    // A part that already says the default (enabled: false, an empty model) is left as written.
    if (remove && valueOf(member, was.value) !== null && isDefault(member, valueOf(member, was.value))) return { ok: true, content };
    next = remove ? parts.filter((_, j) => j !== i) : parts.map((p, j) => (j === i ? p.replace(/^(\s*).*?(\s*)$/s, (_, lead: string, trail: string) => `${lead}${mine}${trail}`) : p));
  } else {
    if (remove) return { ok: true, content };
    next = body.trim() === '' ? [mine] : [body.replace(/\s+$/, ''), ` ${mine}`];
  }
  const joined = next.join(',').trim();
  // Nothing but empty parts left: the line says nothing, so it goes.
  if (joined.split(',').every((p) => p.trim() === '')) return writeLine(content, REVIEW_KEY, null);
  return writeLine(content, REVIEW_KEY, `${open ? '{' : ''}${joined}${close ? '}' : ''}`);
}

/** The review model chooser's rules: the agent's own (purpose agent; inherit is Automatic), narrowed to models that can review.
 *  A pick is judged with the same rules (judgeReviewPick). */
export function reviewRules(current: string): providers.JudgeRules {
  // A held model that cannot review is never offered back as a fallback row.
  const r = providers.rulesFor('agent', { inherit: true, fallback: current && canReview(current) ? [current] : [] });
  return { ...r, eligible: (spec, ev) => canReview(spec) && r.eligible(spec, ev) };
}

/** A pick judged on the evidence the chooser showed: '' is Automatic; `unknown` when its readiness could not be proven; a
 *  refusal says whether the evidence was not read in this scope or the model cannot review. Automatic names no model, so
 *  it needs no evidence: it is taken while the computer's models are still being read, or cannot be. */
export type ReviewPick = { ok: true; spec: string; unknown: boolean } | { ok: false; spec: string; why: 'unread' | 'cannot' };
export function judgeReviewPick(c: providers.Choice, ev: providers.Evidence | null, scope: providers.Scope | null, rules: providers.JudgeRules): ReviewPick {
  if (c.kind === 'inherit' && rules.inherit) return { ok: true, spec: '', unknown: false };
  const spec = c.kind === 'model' ? c.spec : '';
  const v = providers.judge(c, spec, ev, scope, rules);
  if (!v.ok) return { ok: false, spec, why: v.why === 'unread' || v.why === 'scope' ? 'unread' : 'cannot' };
  if (spec !== '' && !canReview(spec)) return { ok: false, spec, why: 'cannot' };
  return { ok: true, spec, unknown: v.readiness === 'unknown' };
}

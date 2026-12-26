// Pure functions of the Support page: one parser per wire shape, the thread merge,
// the status words, the limits rows, the error words, the nav count and the port of the server's text cleaning
// (the API's single cleaning pass). No React, no I/O. Ticket subjects and message bodies are untrusted
// text written by a person: they stay strings here and are rendered as text nodes only.
import { cleanedBodySize as bodySize, cleanText, hubLocale } from '@kit/pure';
import type { Translate } from '@kit';
import type strings from './strings.en.json';

export type TicketStatus = 'open' | 'waiting_user' | 'closed';
export const STATUSES: readonly TicketStatus[] = ['open', 'waiting_user', 'closed'];
/** The ticket categories, in the server's order. */
export const CATEGORIES = ['account', 'billing', 'servers', 'sales', 'computers', 'files', 'networking', 'ai', 'bots', 'affiliates', 'security', 'bug', 'other'] as const;
export type Category = (typeof CATEGORIES)[number];
/** A category an older API does not take yet, and the one a create sends instead after that API refused it (once, only
 *  on a definite refusal of the category: data.pure.ts sendCreate). Check again looks for a ticket under either. */
export const CATEGORY_FALLBACK: Readonly<Partial<Record<Category, Category>>> = Object.freeze(
  Object.assign(Object.create(null) as Partial<Record<Category, Category>>, { sales: 'servers' as const }),
);
/** The fallback of `category`, or null. Own keys only: a name such as `toString` or `__proto__` has none. */
export const categoryFallback = (category: string): Category | null =>
  Object.hasOwn(CATEGORY_FALLBACK, category) ? (CATEGORY_FALLBACK[category as Category] ?? null) : null;
/** The categories a create of `category` may have been saved under: its own, then its fallback. */
export const savedCategories = (category: string): readonly string[] => {
  const fallback = categoryFallback(category);
  return fallback ? [category, fallback] : [category];
};
/** The string key of a ticket's category label: a category this page does not know reads as Other. */
export const categoryKey = (c: string): `category.${Category}` => `category.${(CATEGORIES as readonly string[]).includes(c) ? (c as Category) : 'other'}`;
export const LIMIT_ROWS = ['open', 'tickets_day', 'tickets_30d', 'messages_day', 'retained'] as const;
export type LimitRow = (typeof LIMIT_ROWS)[number];

/** The real field rules (the schemas' maxLength values are transport bounds only). */
export const SUBJECT_MAX = 200;
export const BODY_MAX = 4000;
export const BODY_MAX_LINES = 200;
/** The longest one line of a message may be, in code points (the API's support_body maxLineCodePoints). */
export const BODY_MAX_LINE = 2000;

/** The screen as New ticket reads it: its height and whether it is phone-narrow. */
export interface Room {
  /** At least 820 px tall. */
  tall: boolean;
  /** At least 1000 px tall. */
  roomy: boolean;
  /** Narrower than 768 px. */
  phone: boolean;
}
/**
 * Rows of New ticket's Message box: taller where the screen has room under the fields. A phone keeps a modest box (its
 * keyboard takes half the screen); a short screen keeps the old eight.
 */
export function messageRows(room: Room): number {
  if (room.phone) return room.tall ? 10 : 8;
  if (room.roomy) return 18;
  return room.tall ? 14 : 8;
}
export const LIST_LIMIT = 20;
/** GET /support/tickets publishes `limit` maximum 50: the list read clamps every page size to it. */
export const PAGE_MAX = 50;
/** Nav count: pages of `limit` 50, at most 4. */
export const COUNT_LIMIT = 50;
export const COUNT_PAGES = 4;

export interface Ticket {
  id: string;
  subject: string;
  category: string;
  status: TicketStatus;
  terminal: boolean;
  unread: boolean;
  createdAt: string;
  lastMessageAt: string;
  closedAt: string | null;
  reopenable: boolean;
}
export interface Message {
  id: string;
  seq: number;
  from: 'you' | 'support';
  body: string;
  createdAt: string;
}
export interface TicketPage {
  tickets: Ticket[];
  nextCursor: string | null;
  /** Rows the parser could not read: they are left out, and the list says some could not be shown. */
  dropped: number;
}
export interface Thread {
  ticket: Ticket;
  /** Oldest first (the wire sends newest first). */
  messages: Message[];
  hasOlder: boolean;
}
export type Limits = { tier: 'free' | 'paid' | 'banned' | null } & Record<LimitRow, { used: number; max: number } | null>;

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
const int = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 ? v : null);
/** The answer's `data` (core hands the body or its data; both are read). */
const dataOf = (raw: unknown): Record<string, unknown> | null => {
  const o = obj(raw);
  if (!o) return null;
  return obj(o.data) ?? o;
};

export function parseTicket(v: unknown): Ticket | null {
  const o = obj(v);
  if (!o) return null;
  const id = str(o.id), subject = str(o.subject), category = str(o.category), status = str(o.status);
  const createdAt = str(o.created_at), lastMessageAt = str(o.last_message_at);
  if (!id || subject === null || !category || !createdAt || !lastMessageAt) return null;
  if (!STATUSES.includes(status as TicketStatus)) return null;
  if (typeof o.terminal !== 'boolean' || typeof o.unread !== 'boolean' || typeof o.reopenable !== 'boolean') return null;
  const closedAt = o.closed_at === null || o.closed_at === undefined ? null : str(o.closed_at);
  if (o.closed_at !== null && o.closed_at !== undefined && closedAt === null) return null;
  return { id, subject, category, status: status as TicketStatus, terminal: o.terminal, unread: o.unread, createdAt, lastMessageAt, closedAt, reopenable: o.reopenable };
}

export function parseMessage(v: unknown): Message | null {
  const o = obj(v);
  if (!o) return null;
  const id = str(o.id), seq = int(o.seq), body = str(o.body), createdAt = str(o.created_at);
  if (!id || seq === null || body === null || !createdAt || (o.from !== 'you' && o.from !== 'support')) return null;
  return { id, seq, from: o.from, body, createdAt };
}

/** GET /support/tickets. Throws when the answer has no ticket list at all (the read failed). */
export function selectList(raw: unknown): TicketPage {
  const d = dataOf(raw);
  if (!d || !Array.isArray(d.tickets)) throw new Error('support list: no tickets');
  const tickets: Ticket[] = [];
  let dropped = 0;
  for (const row of d.tickets) {
    const t = parseTicket(row);
    if (t) tickets.push(t);
    else dropped++;
  }
  const next = d.next_cursor === null || d.next_cursor === undefined ? null : str(d.next_cursor);
  return { tickets, nextCursor: next && next.length > 0 ? next : null, dropped };
}

/** GET /support/tickets/:id, read against the id asked for: a thread of another ticket is unreadable (its actions and a
 *  held close's recovery would otherwise act on the wrong ticket). Each page arrives newest first: sorted ascending by
 *  seq here, never reversed blindly. */
export function selectThread(raw: unknown, id: string): Thread {
  const d = dataOf(raw);
  const ticket = parseTicket(d?.ticket);
  if (!d || !ticket || ticket.id !== id || !Array.isArray(d.messages)) throw new Error('support thread: unreadable');
  const messages = d.messages.map(parseMessage).filter((m): m is Message => m !== null);
  return { ticket, messages: mergeMessages([], messages), hasOlder: d.has_older === true };
}

/** Pages merged by seq, duplicates dropped (a page may overlap after a new message), oldest first. */
export function mergeMessages(a: readonly Message[], b: readonly Message[]): Message[] {
  const by = new Map<number, Message>();
  for (const m of a) by.set(m.seq, m);
  for (const m of b) by.set(m.seq, m);
  return [...by.values()].sort((x, y) => x.seq - y.seq);
}

/** POST /support/tickets/:id/close answers the ticket itself, not {ticket}. Null when it is not that ticket. */
export function selectClosed(raw: unknown, id: string | null): Ticket | null {
  const t = parseTicket(dataOf(raw));
  return t && (id === null || t.id === id) ? t : null;
}

export function selectLimits(raw: unknown): Limits {
  const d = dataOf(raw);
  if (!d) throw new Error('support limits: unreadable');
  const tier = d.tier === 'free' || d.tier === 'paid' || d.tier === 'banned' ? d.tier : null;
  const row = (k: LimitRow) => {
    const r = obj(d[k]);
    const used = int(r?.used), max = int(r?.max);
    return used === null || max === null ? null : { used, max };
  };
  return { tier, open: row('open'), tickets_day: row('tickets_day'), tickets_30d: row('tickets_30d'), messages_day: row('messages_day'), retained: row('retained') };
}

/** The rows the limits line names: any row with used >= max - 1. */
export function nearLimits(l: Limits | undefined): LimitRow[] {
  if (!l) return [];
  return LIMIT_ROWS.filter((k) => {
    const r = l[k];
    return r !== null && r.max > 0 && r.used >= r.max - 1;
  });
}

export type StatusWord = 'waitingYou' | 'waitingSupport' | 'closed' | 'closedForGood';
/** Closed for good: terminal, or closed and no longer reopenable. */
export function closedForGood(t: Ticket): boolean {
  return t.terminal || (t.status === 'closed' && !t.reopenable);
}
export function statusWord(t: Ticket): StatusWord {
  if (t.status === 'waiting_user') return 'waitingYou';
  if (t.status === 'open') return 'waitingSupport';
  return closedForGood(t) ? 'closedForGood' : 'closed';
}

/** The ids of the unread tickets over the pages read so far (what Mark all read covers): null while a page is pending,
 *  failed, or the bound was reached with more still to read. */
export function unreadIds(pages: readonly (TicketPage | undefined)[], bound = COUNT_PAGES): readonly string[] | null {
  const ids: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const p = pages[i];
    if (!p) return null;
    if (p.dropped > 0) return null;
    for (const t of p.tickets) if (t.unread) ids.push(t.id);
    if (p.nextCursor === null) return ids;
    if (i + 1 >= bound) return null;
  }
  return null;
}

/** The nav count over the same pages: null (no badge) wherever unreadIds is. It never shows a number it could not
 *  complete. */
export function unreadCount(pages: readonly (TicketPage | undefined)[], bound = COUNT_PAGES): number | null {
  return unreadIds(pages, bound)?.length ?? null;
}

// The API's text cleaning and its size rules (one copy, shared with the abuse notice reply): kit/data/apiText.ts.
export { cleanOnce, cleanText, cleanedBodySize as bodySize, MAX_CLEAN_PASSES, textSize } from '@kit/pure';

/** How far a possible match may sit before the attempt started (the clocks of the Hub and the API differ). */
export const MATCH_SLACK_MS = 2 * 60_000;

/** A possible match for a lost send: an own message whose body equals the draft after the server's cleaning, created
 *  at or after the attempt's start minus the slack. A HINT ONLY: an earlier identical message, another ticket with the
 *  same text or another tab's send all match too, so a match never settles the attempt. */
export function possibleMatch(messages: readonly Message[], draft: string, startedAt: number): Message | null {
  const want = cleanText(draft, false);
  const from = startedAt - MATCH_SLACK_MS;
  let found: Message | null = null;
  for (const m of messages) {
    const at = Date.parse(m.createdAt);
    if (m.from !== 'you' || !Number.isFinite(at) || at < from) continue;
    if (m.body === want) found = m;
  }
  return found;
}

/** A create's possible match: the tickets with the same category (or the fallback an older API saved it under) and
 *  subject (after cleaning), newest first. */
export function candidateTickets(tickets: readonly Ticket[], category: string, subject: string, startedAt: number): Ticket[] {
  const want = cleanText(subject, true);
  const from = startedAt - MATCH_SLACK_MS;
  const categories = savedCategories(category);
  return tickets.filter((t) => {
    const at = Date.parse(t.createdAt);
    return categories.includes(t.category) && t.subject === want && Number.isFinite(at) && at >= from;
  });
}

/** True when the message is empty as the server stores it: nothing but spaces, line breaks and the characters cleaning
 *  removes (zero-width marks and the like). Send needs a message that keeps at least one character. */
export function bodyEmpty(raw: string): boolean {
  return bodySize(raw).chars === 0;
}

/** What keeps a message from being sent, as its words' key: over the characters, the lines or one line's length. */
export function bodyProblem(size: { chars: number; lines: number; longestLine: number }): 'text.tooLong' | 'text.tooManyLines' | 'text.lineTooLong' | null {
  if (size.chars > BODY_MAX) return 'text.tooLong';
  if (size.lines > BODY_MAX_LINES) return 'text.tooManyLines';
  if (size.longestLine > BODY_MAX_LINE) return 'text.lineTooLong';
  return null;
}

// Assigned ISO 3166-1 alpha-2 codes. Stock can be empty, and Intl also names regions such as EU and ZZ.
const countries = new Set((
  'AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL ' +
  'BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV ' +
  'CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD ' +
  'GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM ' +
  'IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK ' +
  'LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW ' +
  'MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR ' +
  'PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ' +
  'ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY ' +
  'UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW'
).split(' '));

// Support triages these tickets in English, independently of the drawer's language.
const SERVER_SUBJECT = 'Custom server request';
const BROWSING = 'Browsing: ';

function regionName(code: string, locale: string): string | undefined {
  try {
    return new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' }).of(code);
  } catch {
    return undefined;
  }
}

/** Freeze the localized label and the English ticket note together on open. */
export function browsingCountry(t: Translate<typeof strings>, code: string) {
  if (!countries.has(code)) return null;
  const english = regionName(code, 'en');
  const locale = hubLocale();
  const name = locale === 'en' ? english : regionName(code, locale);
  return {
    label: name ? t('server.place', { name, code }) : code,
    note: BROWSING + (english ? `${english} (${code})` : code),
  };
}

/** A one-field form's ticket body: the message, then the note of where it was written. `size` measures only the person's
 *  message; the API limits apply to the entire body. */
function withNote(text: string, note: string | undefined) {
  const message = text.trim().replace(/\r\n?/g, '\n');
  const size = bodySize(message);
  const body = size.chars > 0 && note ? message + '\n\n' + note : message;
  const problem = size.chars === 0 ? 'new.need.message'
    : Array.from(body).length > 16_000 ? 'text.tooLong'
    : bodyProblem(body === message ? size : bodySize(body));
  return { message, body, size, problem } as const;
}

export function serverRequest(text: string, place: ReturnType<typeof browsingCountry>) {
  const { body, size, problem } = withNote(text, place?.note);
  return { draft: { category: 'sales', subject: SERVER_SUBJECT, body } as const, size, problem } as const;
}

/** Where "Ask the team" was pressed: the page, by its id, its title in the Hub's language and in English, and the chosen
 *  computer's name. */
export interface AskedFrom {
  readonly pageId: string;
  readonly page: string;
  readonly pageEnglish: string;
  readonly computer?: string;
}

/** The category of a question asked on a page; any other page's is Other. */
const PAGE_CATEGORY: ReadonlyMap<string, Category> = new Map([
  ['account', 'account'], ['notifications', 'account'],
  ['billing', 'billing'], ['referrals', 'affiliates'],
  ['computers', 'computers'], ['programs', 'computers'], ['vms', 'computers'],
  ['files', 'files'], ['domains', 'networking'], ['tunnels', 'networking'],
  ['ai', 'ai'], ['bots', 'bots'],
]);

const ASK_SUBJECT_WORDS = 60;
/** The first words of a message on one line, as a ticket's subject can hold them: no control or hidden characters, no pile
 *  of accent marks. */
function firstWords(message: string): string {
  const line = cleanText(message, true).replace(/\s+/gu, ' ').replace(/\p{C}+/gu, '').replace(/(\p{M}{3})\p{M}+/gu, '$1').trim();
  const chars = Array.from(line);
  if (chars.length <= ASK_SUBJECT_WORDS) return line;
  const cut = chars.slice(0, ASK_SUBJECT_WORDS).join('');
  return `${cut.replace(/\s+\S*$/u, '')}…`;
}

/** The ticket "Ask the team" sends. Support triages in English, so the page stands in English in the subject and note. */
export function askTeam(text: string, from: AskedFrom) {
  const { message, body, size, problem } = withNote(text, `Page: ${from.pageEnglish}${from.computer ? `\nComputer: ${from.computer}` : ''}`);
  const words = firstWords(message);
  const subject = words ? `${from.pageEnglish}: ${words}` : from.pageEnglish;
  return { draft: { category: PAGE_CATEGORY.get(from.pageId) ?? 'other', subject, body } as const, size, problem } as const;
}

/** The cursors a paged list reads, put right after a refresh: each later page must continue from the cursor its
 *  page before answers now. A ticket that moved (a new message lifts it to the head) changes where page one ends, and
 *  a later page read with the old cursor would leave a gap or repeat rows. The first page whose next cursor no longer
 *  matches keeps its pages up to it and continues from its new cursor (or ends, without one). `depth` is how many
 *  pages the person loaded: a chain rebuilt shorter grows back to it one page at a time, each from the cursor its page
 *  before answers, until the list ends. Null: nothing to change (a page not answered yet is not compared). */
export function reconcileCursors(cursors: readonly (string | null)[], pages: readonly (TicketPage | undefined)[], depth = cursors.length): (string | null)[] | null {
  for (let i = 0; i + 1 < cursors.length; i++) {
    const p = pages[i];
    if (!p) return null;
    if (p.nextCursor !== cursors[i + 1]) return [...cursors.slice(0, i + 1), ...(p.nextCursor ? [p.nextCursor] : [])];
  }
  const tail = pages[cursors.length - 1];
  if (cursors.length < depth && tail?.nextCursor && !cursors.includes(tail.nextCursor)) return [...cursors, tail.nextCursor];
  return null;
}

/** The next UTC midnight after `now` (SUPPORT_BUSY's daily budget resets then). */
export function nextUtcMidnight(now: number): number {
  const d = new Date(now);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
}

/** The words of SUPPORT_TEXT_INVALID's `rule`: a string key, or null for an unknown rule. */
export function textRuleKey(rule: unknown): string | null {
  switch (rule) {
    case 'empty':
      return 'text.empty';
    case 'too_long':
      return 'text.tooLong';
    case 'too_many_lines':
      return 'text.tooManyLines';
    case 'line_too_long':
      return 'text.lineTooLong';
    case 'multiline':
      return 'text.multiline';
    case 'nul':
    case 'escape':
    case 'c0_control':
    case 'c1_control':
    case 'lone_surrogate':
      return 'text.control';
    case 'bidi_control':
    case 'invisible_char':
    case 'tag_char':
      return 'text.hidden';
    case 'private_use':
    case 'noncharacter':
      return 'text.cantShow';
    case 'combining_flood':
      return 'text.marks';
    default:
      return null;
  }
}

/** A SUPPORT_TEXT_INVALID refusal's facts, read from the error's data (never its message). */
export interface TextRefusal {
  field: 'subject' | 'body';
  key: string;
  index: number | null;
  cleaned: boolean;
}
/** The field a SUPPORT_FIELD_INVALID refusal names (its `data.field`), whichever shape core handed (the body or its data). */
export function refusedField(data: unknown): string | null {
  const d = dataOf(data);
  return str((obj(d?.data) ?? d)?.field);
}

export function textRefusal(data: unknown): TextRefusal | null {
  const d = dataOf(data);
  const inner = obj(d?.data) ?? d;
  if (!inner) return null;
  const field = inner.field === 'subject' || inner.field === 'body' ? inner.field : null;
  const key = textRuleKey(inner.rule);
  if (!field || !key) return null;
  return { field, key, index: int(inner.index), cleaned: inner.at === 'cleaned' };
}

/** A SUPPORT_QUOTA_REACHED refusal's facts. */
export interface QuotaRefusal {
  limit: LimitRow | null;
  banned: boolean;
  retryAfterS: number | null;
}
export function quotaRefusal(data: unknown): QuotaRefusal {
  const d = dataOf(data);
  const inner = obj(d?.data) ?? d;
  const limit = LIMIT_ROWS.includes(inner?.limit as LimitRow) ? (inner?.limit as LimitRow) : null;
  return { limit, banned: inner?.tier === 'banned', retryAfterS: int(inner?.retry_after_s) };
}

/** SUPPORT_DUPLICATE's facts: the ticket that holds the saved copy, and how long the same text stays refused. */
export function duplicateRefusal(data: unknown): { ticketId: string | null; retryAfterS: number | null } {
  const d = dataOf(data);
  const inner = obj(d?.data) ?? d;
  const id = inner?.ticket_id;
  return { ticketId: typeof id === 'string' && id ? id : null, retryAfterS: int(inner?.retry_after_s) };
}

/** What a send's refusal means for the page. */
export type SendVerdict =
  | 'sent'
  | 'unknown'
  | 'text'
  | 'field'
  | 'quota'
  | 'messageCap'
  | 'closedForGood'
  | 'keyConflict'
  | 'duplicate'
  | 'notFound'
  | 'busy'
  | 'unavailable'
  | 'rate'
  | 'other';
export function sendVerdict(outcome: string, code: string | undefined): SendVerdict {
  if (outcome === 'done') return 'sent';
  switch (code) {
    case 'SUPPORT_BUSY':
      return 'busy';
    case 'SUPPORT_STORAGE_FULL':
    case 'SUPPORT_UNAVAILABLE':
      return 'unavailable';
  }
  // Even on an answer core calls pending (the context died meanwhile): the API refused this request because a matching
  // earlier copy is saved, so nothing about this send is unknown.
  if (code === 'SUPPORT_DUPLICATE') return 'duplicate';
  if (outcome === 'pending') return 'unknown';
  switch (code) {
    case 'SUPPORT_TEXT_INVALID':
      return 'text';
    case 'SUPPORT_FIELD_INVALID':
      return 'field';
    case 'SUPPORT_QUOTA_REACHED':
      return 'quota';
    case 'SUPPORT_TICKET_LIMIT':
      return 'messageCap';
    case 'SUPPORT_TICKET_FULL':
    case 'SUPPORT_TICKET_EXPIRED':
      return 'closedForGood';
    case 'SUPPORT_IDEMPOTENCY_CONFLICT':
      return 'keyConflict';
    case 'SUPPORT_TICKET_NOT_FOUND':
      return 'notFound';
    case 'RATE_LIMIT_EXCEEDED':
      return 'rate';
  }
  return 'other';
}

/** The three hook refusals and the member-account check: which NoAccessState the page shows, or null. */
export type NoAccess = 'signIn' | 'token' | 'member';
export function noAccessOf(code: string | null | undefined, status: number | null | undefined): NoAccess | null {
  if (code === 'SUPPORT_NOT_FOR_ACCOUNT') return 'member';
  if (code === 'INSUFFICIENT_PERMISSIONS') return 'token';
  // Core refuses every /support call of a token session unsent (BASE_ONLY): the same words as the page's own check.
  if (code === 'TOKEN_SESSION_REFUSED') return 'signIn';
  if (status === 403) return 'signIn';
  return null;
}

/** A wait as one unit, rounded up: seconds under 90 s, minutes under 90 min, else hours. */
export function waitUnit(ms: number): { unit: 'seconds' | 'minutes' | 'hours'; count: number } {
  const s = Math.max(1, Math.ceil(ms / 1000));
  if (s < 90) return { unit: 'seconds', count: s };
  const m = Math.ceil(s / 60);
  if (m < 90) return { unit: 'minutes', count: m };
  return { unit: 'hours', count: Math.ceil(m / 60) };
}

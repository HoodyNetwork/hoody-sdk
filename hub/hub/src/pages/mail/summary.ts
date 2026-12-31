// The summary answer (unread and the account's standing) and the small readers every parser of this page uses. A file of its own:
// the left menu and Home read only this, and logic.ts, with every other parser, is not loaded for them.

export type Obj = Record<string, unknown>;
export const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
export const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);
export const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
export const bool = (v: unknown): boolean | null => (typeof v === 'boolean' ? v : null);
/** One of a list the API may grow: a value this page does not know yet reads as `other` (a generic row), so a new
 *  value never breaks the page; anything but a string is still malformed (null). */
export function oneOrOther<T extends string>(v: unknown, set: readonly T[]): T | 'other' | null {
  return typeof v !== 'string' ? null : (set as readonly string[]).includes(v) ? (v as T) : 'other';
}

export interface Summary {
  readonly mailboxes: readonly { readonly id: string; readonly address: string | null; readonly inbox: number; readonly held: number; readonly spam: number }[];
  readonly unreadTotal: number;
  readonly sendsToday?: number;
  readonly sendsMax?: number;
  readonly held: boolean;
  readonly forwardingPaused: boolean;
  readonly domainsFailing: number;
}
export function parseSummary(raw: unknown): Summary | null {
  if (!isObj(raw) || !Array.isArray(raw.mailboxes)) return null;
  const total = num(raw.unread_total);
  const state = oneOrOther(raw.sending_state, ['ok', 'held'] as const);
  const fp = bool(raw.forwarding_paused);
  const df = num(raw.domains_failing);
  if (total === null || state === null || fp === null || df === null) return null;
  const mailboxes = [];
  for (const m of raw.mailboxes) {
    if (!isObj(m) || !isObj(m.unread)) return null;
    const id = str(m.id);
    const address = m.address === null ? null : str(m.address);
    const inbox = num(m.unread.inbox), held = num(m.unread.held), spam = num(m.unread.spam);
    if (id === null || (m.address !== null && address === null) || inbox === null || held === null || spam === null) return null;
    mailboxes.push({ id, address, inbox, held, spam });
  }
  const st = raw.sends_today === undefined ? undefined : num(raw.sends_today);
  const sm = raw.sends_max === undefined ? undefined : num(raw.sends_max);
  if (st === null || sm === null) return null;
  // A total that disagrees with its own rows is a contradiction: unknown.
  if (mailboxes.reduce((n, m) => n + m.inbox, 0) !== total) return null;
  return { mailboxes, unreadTotal: total, held: state === 'held', forwardingPaused: fp, domainsFailing: df, ...(st !== undefined ? { sendsToday: st } : {}), ...(sm !== undefined ? { sendsMax: sm } : {}) };
}

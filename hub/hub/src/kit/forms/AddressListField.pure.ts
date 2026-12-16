// AddressListField's rules, shared by the web field and its terminal sibling (no imports, so @kit/pure may carry them).
//   - isMailAddress: the shape check a chip is marked by (the API stays the authority on what it accepts).
//   - splitAddresses: what a person typed or pasted, cut at commas, semicolons, spaces and line ends; a
//     "Name <address>" entry gives its address.
//   - takeAddresses: adds what was typed to the list: no repeats (whatever the case), never more than the room left;
//     what is still being typed stays the draft unless the entry is final.

/** The longest address (RFC 5321 path limit) and its local part. */
const MAX_ADDRESS = 254;
const MAX_LOCAL = 64;
const LOCAL = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/;
const LABEL = /^(?!-)[A-Za-z0-9-]{1,63}(?<!-)$/;

/** True when `address` has an email address's shape: one `@`, a dot-atom local part, a domain of two or more labels
 *  with a letter-only top label of two or more letters (or an ASCII `xn--` one). No quoted local parts, IP literals or
 *  non-ASCII. */
export function isMailAddress(address: string): boolean {
  if (address.length > MAX_ADDRESS) return false;
  const at = address.lastIndexOf('@');
  if (at <= 0 || at !== address.indexOf('@')) return false;
  const local = address.slice(0, at);
  const domain = address.slice(at + 1);
  if (local.length > MAX_LOCAL || !LOCAL.test(local)) return false;
  const labels = domain.split('.');
  if (labels.length < 2 || !labels.every((l) => LABEL.test(l))) return false;
  return /^(?:[A-Za-z]{2,63}|xn--[A-Za-z0-9-]{1,59})$/.test(labels[labels.length - 1]!);
}

const SEPARATOR = /[\s,;]/;
/** A quoted name, with its backslash escapes (`"Ada \"Al\" L"`). */
const QUOTED = /"(?:\\.|[^"\\])*"/g;
/** A quoted name right before a `<address>`: its commas and semicolons are part of the name, not cuts. */
const QUOTED_NAME = /"(?:\\.|[^"\\])*"(?=\s*<)/g;

/** The entries in `text`: cut at commas, semicolons and line ends. Inside one cut that holds a `<address>` (a "Name
 *  <address>" pasted from a mail program), each `<address>` is an entry and so is each bare word with an `@` beside
 *  them ("Ada <ada@…> bob@…" gives both), in the order written; the name's words and a quoted name (escapes and all, its
 *  commas too) are not. A cut with no `<address>` gives each space-separated word. Empty cuts go. */
export function splitAddresses(text: string): string[] {
  const out: string[] = [];
  for (const part of text.replace(QUOTED_NAME, ' ').split(/[,;\r\n]+/)) {
    if (/<[^<>\s]+>/.test(part)) {
      const unquoted = part.replace(QUOTED, ' ');
      for (const m of unquoted.matchAll(/<([^<>\s]+)>|([^\s<>]+)/g)) {
        if (m[1] !== undefined) out.push(m[1]);
        else if (m[2]!.includes('@')) out.push(m[2]!);
      }
    } else out.push(...part.split(/\s+/).filter((w) => w !== ''));
  }
  return out.map((a) => a.replace(/^mailto:/i, '').trim()).filter((a) => a !== '');
}

export interface TakeResult {
  /** The list with what was taken. */
  next: string[];
  /** What stays in the box (the entry still being typed). */
  draft: string;
  /** How many entries were left out for want of room. */
  left: number;
}

/**
 * Adds the entries of `draft` to `value`. `final`: the whole draft is taken (Enter, a paste, leaving the field);
 * otherwise only the cuts a separator closed are, and the open end stays the draft. `room`: how many more the list may
 * take (Infinity for no limit). An address already listed (in any case) is not added twice.
 */
export function takeAddresses(value: readonly string[], draft: string, o: { final: boolean; room: number }): TakeResult {
  let open = '';
  let closed = draft;
  if (!o.final) {
    // A comma, semicolon or line end closes what is before it. After the last one, a space closes a word only while
    // every word so far is an address: a name being typed ("Ada Lovelace <ada@…") stays the draft until it is closed.
    let hard = draft.length;
    while (hard > 0 && !/[,;\r\n]/.test(draft[hard - 1]!)) hard--;
    const seg = draft.slice(hard);
    let i = seg.length;
    while (i > 0 && !SEPARATOR.test(seg[i - 1]!)) i--;
    const words = seg.slice(0, i).split(/\s+/).filter((w) => w !== '');
    const named = seg.includes('<') || words.some((w) => !w.includes('@'));
    const cut = named ? 0 : i;
    open = seg.slice(cut);
    closed = draft.slice(0, hard) + seg.slice(0, cut);
  }
  const next = [...value];
  const seen = new Set(value.map((a) => a.toLowerCase()));
  let room = Math.max(0, o.room);
  let left = 0;
  for (const a of splitAddresses(closed)) {
    const key = a.toLowerCase();
    if (seen.has(key)) continue;
    if (room <= 0) { left++; continue; }
    seen.add(key);
    next.push(a);
    room--;
  }
  return { next, draft: open, left };
}

/** How many more addresses a field may take: its own `max` and the shared count (used across every field, this one's
 *  included), whichever is less. */
export function addressRoom(length: number, max?: number, count?: { used: number; max: number }): number {
  const own = max === undefined ? Infinity : max - length;
  const shared = count === undefined ? Infinity : count.max - count.used;
  return Math.max(0, Math.min(own, shared));
}

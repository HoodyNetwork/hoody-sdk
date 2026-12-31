// streamMd: the markdown of a reply that is still being written. Two things a plain parse of what has come so far does not give:
//   - what stands is not read or drawn again: everything before the last blank line (outside a fence) is final, its blocks stay the
//     same objects, and only the paragraph that grows is parsed at each step;
//   - what is half written is never shown as signs that change their form a moment later: an open `**` is closed, an address that is
//     still coming shows its words, and a line that is only a marker yet (`#`, `-`, `1.`, a fence, a table's first rows) waits.
// The finished reply is parsed whole (parseMd), so nothing here decides what a reply says.
import { fenceOf } from './code';
import { parseMd, type MdBlock } from './md';

export interface LiveMd { done: string; blocks: readonly MdBlock[] }
export const LIVE_NONE: LiveMd = { done: '', blocks: [] };

/** Where the text that can no longer change ends: after the last blank line outside a fence, or after a closed fence. `from`: a place
 *  this answered before. `open`: the rest is inside a fence. */
function settledTo(text: string, from: number): { at: number; open: boolean } {
  let at = from, i = from, fence: { ch: string; len: number } | null = null;
  for (;;) {
    const e = text.indexOf('\n', i);
    // The last line may still grow.
    if (e < 0) break;
    const line = text.slice(i, e), f = fenceOf(line);
    i = e + 1;
    if (fence) {
      if (f && f.ch === fence.ch && f.len >= fence.len && f.rest === '') { fence = null; at = i; }
    } else if (f) fence = { ch: f.ch, len: f.len };
    else if (!line.trim()) at = i;
  }
  return { at, open: fence !== null };
}

/** One line of text with what is open in it closed, or left out when nothing follows it yet. */
export function closedLine(line: string): string {
  let s = line, i = 0;
  const open: string[] = [];
  const end = (t: string): string => (open.length ? t.trimEnd() + open.reverse().join('') : t);
  while (i < s.length) {
    const ch = s[i] as string;
    if (ch === '\\') { i += 2; continue; }
    if (ch === '`') {
      const e = s.indexOf('`', i + 1);
      if (e < 0) return i === s.length - 1 ? end(s.slice(0, i)) : end(`${s}\``);
      i = e + 1;
      continue;
    }
    if (ch === '[') {
      const from = i > 0 && s[i - 1] === '!' ? i - 1 : i;
      const mid = s.indexOf('](', i + 1);
      if (mid >= 0) {
        const to = s.indexOf(')', mid + 2);
        if (to >= 0) { i = to + 1; continue; }
        // The address is still coming: its words alone.
        return end(s.slice(0, from) + s.slice(i + 1, mid));
      }
      const shut = s.indexOf(']', i + 1);
      if (shut < 0 || shut === s.length - 1) { s = s.slice(0, from) + (shut < 0 ? s.slice(i + 1) : s.slice(i + 1, shut)); i = from; continue; }
      i += 1;
      continue;
    }
    if (ch === '*' || ch === '_') {
      const top = open.at(-1);
      const mark = s[i + 1] === ch && !(top === ch && s[i + 2] === ch) ? ch + ch : ch;
      const next = s[i + mark.length];
      if (top === mark) { open.pop(); i += mark.length; continue; }
      // Half of a closing `**`, or a marker with nothing after it.
      if (next === undefined) return end(s.slice(0, i));
      if (/\s/.test(next) || (ch === '_' && i > 0 && /\w/.test(s[i - 1] as string))) { i += mark.length; continue; }
      open.push(mark);
      i += mark.length;
      continue;
    }
    i += 1;
  }
  return end(s);
}

const MARKER_ONLY = /^\s{0,3}(?:#{1,6}|[-*_+]+|\d{1,9}[.)]?|>|`{1,2}|~{1,2})\s*$/;
const TABLE_LINE = /^\s*\|/;
const TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

/** The unsettled end of a reply, as far as it can be shown now. */
export function heldTail(tail: string): string {
  const cut = tail.lastIndexOf('\n') + 1;
  const before = tail.slice(0, cut), last = tail.slice(cut);
  // The lines since the last blank one: a table shows its head once its rule stands, and each row once it is whole.
  const lines = before.split('\n').filter((l) => l.trim());
  const table = lines.findIndex((l) => TABLE_LINE.test(l));
  if (table >= 0 && lines.length === table + 1) return lines.slice(0, table).join('\n');
  if (table >= 0 && TABLE_RULE.test(lines[table + 1] ?? '')) return before;
  if (TABLE_LINE.test(last) || MARKER_ONLY.test(last) || fenceOf(last)) return before;
  return before + closedLine(last);
}

/** The blocks to draw of a reply that is still being written. `was`: the answer for its earlier, shorter text. */
export function liveMd(text: string, was: LiveMd): { live: LiveMd; blocks: readonly MdBlock[] } {
  const on = was.done !== '' && text.startsWith(was.done) ? was : LIVE_NONE;
  const { at, open } = settledTo(text, on.done.length);
  const live = at > on.done.length ? { done: text.slice(0, at), blocks: [...on.blocks, ...parseMd(text.slice(on.done.length, at))] } : on;
  const tail = text.slice(live.done.length);
  return { live, blocks: [...live.blocks, ...parseMd(open ? tail.replace(/\n {0,3}(?:`+|~+)$/, '\n') : heldTail(tail))] };
}

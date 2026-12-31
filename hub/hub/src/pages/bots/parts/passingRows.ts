// passingRows: a message is one element of the thread from the moment it is there. The person's own stands in the log as soon as it is
// sent, and the Bot's reply while it is written, each as a row that the log's own row then takes over: same place, same element, nothing
// leaves the page and comes again. `passing` is pure; the hook keeps what was drawn last.
import { useLayoutEffect, useRef } from 'react';
import type { LogRow } from '../data';
import { ownWords } from '../../mention/links';
import { isOwnerRow, messageText } from '../logic';
import type { Leaving } from './Say';

/** What a row of the log is besides its record. */
export interface RowMark {
  /** The element's key: a row that took over a passing one keeps that one's. */
  key: string;
  /** The stretch of the log the row was first drawn in; null: its own number says it. */
  part: number | null;
  /** The reply being written, or one that has ended and whose row is on its way. */
  live?: 'on' | 'done';
  leaving?: Leaving;
  /** The files the person sent with it, while the row itself names none: on its way, and until the log tells them. */
  files?: Leaving['files'];
  /** It came while the thread was on screen. */
  fresh: boolean;
}
interface Live { key: string; after: number; row: LogRow }
export interface PassingState {
  /** The keys rows of the log took over, by the row's number. */
  taken: ReadonlyMap<number, string>;
  /** The files such a message was sent with, by the row's number. */
  files: ReadonlyMap<number, NonNullable<Leaving['files']>>;
  /** The stretch each such key was first drawn in. */
  parts: ReadonlyMap<string, number>;
  live: Live | null;
  /** The reply that is still told although its row is here: it is not drawn a second time. */
  over: string | null;
  /** The number of the row that is known to be the reply still being told from its start; null: none is. */
  begun: number | null;
  /** The newest row as the thread was first drawn; null: not yet. */
  opened: number | null;
  count: number;
}
export const PASSING_NONE: PassingState = { taken: new Map(), files: new Map(), parts: new Map(), live: null, over: null, begun: null, opened: null, count: 0 };

const newestOf = (rows: readonly LogRow[]): number => rows.reduce((m, r) => Math.max(m, r.seq), -1);
const rowOf = (seq: number, kind: 'user' | 'bot', text: string, at: string): LogRow => ({ seq, kind, text, at, raw: null, delegateTitle: null, sender: null });

/** The same message, its words written a little differently by the Bot: other spaces, or a few characters around a long text. Two
 *  messages that only begin alike are two. */
const nearly = (a: string, b: string): boolean => {
  const [short, long] = [a.replace(/\s+/g, ''), b.replace(/\s+/g, '')].sort((x, y) => x.length - y.length) as [string, string];
  return short !== '' && (short === long || (short.length >= 40 && short.length >= long.length * 0.95 && long.includes(short)));
};
/** The log's row of a message of the person's own, sent after the row `after`: the one with its words (of one `found`
 *  again by its key none are known: then the newest); null: it is not there yet. */
export function rowOfSent(rows: readonly LogRow[], sent: { text: string; after: number; found?: boolean }): LogRow | null {
  const own = rows.filter((r) => r.seq > sent.after && r.kind === 'user' && !r.peer && isOwnerRow(r));
  if (sent.text === '' && sent.found) return own.at(-1) ?? null;
  const said = own.map((r) => messageText(ownWords(r.text)));
  const at = said.lastIndexOf(sent.text);
  return own[at < 0 ? said.findLastIndex((x) => nearly(x, sent.text)) : at] ?? null;
}

export interface PassingIn { rows: readonly LogRow[]; leaving: readonly Leaving[]; tail: string | null; done: boolean; now: string }

/** The rows to draw, each one's mark, and what to keep for the next time. */
export function passing(was: PassingState, { rows, leaving, tail, done, now }: PassingIn): { rows: LogRow[]; markOf: (r: LogRow) => RowMark; next: PassingState } {
  const taken = new Map(was.taken), files = new Map(was.files);
  const marks = new Map<number, Pick<RowMark, 'live' | 'leaving'> & { key: string }>();
  const sent: LogRow[] = [];
  const held = new Set(taken.values());
  leaving.forEach((m, i) => {
    const key = `out:${m.id}`;
    if (held.has(key)) return;
    const own = m.state === 'failed' ? [] : rows.filter((r) => r.seq > m.after && r.kind === 'user' && !r.peer && isOwnerRow(r) && !taken.has(r.seq));
    // (Once the Bot has it, a row whose words the Bot wrote a little differently is it too. Another message's row never is.)
    const mine = own.find((r) => messageText(ownWords(r.text)) === m.text)
      ?? (m.state === 'in' ? own.find((r) => nearly(messageText(ownWords(r.text)), m.text)) : undefined);
    if (mine) { taken.set(mine.seq, key); if (m.files?.length) files.set(mine.seq, m.files); return; }
    // Below what the log has, the second of two sent together after the first.
    const row = rowOf(m.after + 0.1 + i / 100, 'user', m.text, m.at);
    marks.set(row.seq, { key, leaving: m });
    sent.push(row);
  });
  let live = was.live, count = was.count;
  // It ended (its row is here), or another reply began in its place: its row takes over its element.
  if (live && (tail === null || !tail.startsWith(live.row.text.slice(0, 24)))) {
    const after = live.after;
    const row = rows.findLast((r) => r.seq > after && r.kind === 'bot' && !r.peer && !taken.has(r.seq));
    if (row) taken.set(row.seq, live.key);
    live = null;
  }
  // Its row is here while the reply is still told as being written (the log was sooner): one of them is enough, the row.
  let over = tail !== null && tail === was.over ? tail : null;
  // At first sight: the words told so far are how the log's last row begins, so it is that row's reply, whatever comes below it later.
  // Another one shows with the first word that differs, or with its own row.
  let begun: number | null = null;
  if (tail !== null && over === null && tail.trim() !== '') {
    const words = tail.trim();
    const free = (r: LogRow | undefined): r is LogRow => r?.kind === 'bot' && !r.peer && !taken.has(r.seq);
    if (live) {
      const { after, key } = live;
      const row = rows.findLast((r) => r.seq > after && free(r) && r.text.trim() === words);
      if (row) { taken.set(row.seq, key); over = tail; live = null; }
    } else {
      const row = was.begun !== null ? rows.find((r) => r.seq === was.begun)
        : leaving.every((m) => m.state === 'failed') ? rows.reduce<LogRow | undefined>((m, r) => (m && m.seq > r.seq ? m : r), undefined) : undefined;
      if (free(row) && row.text.trim().startsWith(words)) begun = row.seq;
    }
  }
  if (tail !== null && over === null && begun === null) {
    if (!live) {
      count += 1;
      const after = newestOf(rows);
      live = { key: `live:${count}`, after, row: rowOf(after + 0.9, 'bot', tail, now) };
    } else if (live.row.text !== tail) live = { ...live, row: { ...live.row, text: tail } };
    marks.set(live.row.seq, { key: live.key, live: done ? 'done' : 'on' });
  }
  // A message sent while a reply is being written stands below it, where the log will have both; so does one that waits its turn.
  const out = [...rows], since = live?.row.at;
  const below = since === undefined ? 0 : sent.findIndex((r) => marks.get(r.seq)?.leaving?.queued || r.at > since);
  const line = live ? [...sent] : sent;
  if (live) line.splice(below < 0 ? line.length : below, 0, live.row);
  out.push(...line);
  const opened = was.opened ?? newestOf(rows);
  const parts = was.parts;
  const markOf = (r: LogRow): RowMark => {
    const m = marks.get(r.seq);
    const key = m?.key ?? taken.get(r.seq) ?? String(r.seq);
    const gave = r.files === undefined ? m?.leaving?.files ?? files.get(r.seq) : undefined;
    return { ...m, key, part: parts.get(key) ?? null, fresh: r.seq > opened, ...(gave?.length ? { files: gave } : {}) };
  };
  return { rows: out, markOf, next: { taken, files, parts, live, over, begun, opened, count } };
}

/** `on`: the thread draws passing rows (the Messages tab in a browser). `drawn` is told each passing row's stretch as it is drawn. */
export function usePassing(on: boolean, rows: readonly LogRow[] | undefined, leaving: readonly Leaving[], tail: string | null, done: boolean): { rows: readonly LogRow[] | undefined; markOf: ((r: LogRow) => RowMark) | null; drawn: (key: string, part: number) => void } {
  const was = useRef<PassingState>(PASSING_NONE);
  const said = new Map<string, number>();
  const x = on && rows ? passing(was.current, { rows, leaving, tail, done, now: new Date().toISOString() }) : null;
  useLayoutEffect(() => {
    if (!x) return;
    was.current = said.size > 0 ? { ...x.next, parts: new Map([...x.next.parts, ...said]) } : x.next;
  });
  return { rows: x ? x.rows : rows, markOf: x ? x.markOf : null, drawn: (key, part) => { said.set(key, part); } };
}

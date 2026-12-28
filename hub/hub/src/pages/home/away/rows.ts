// "While you were away": what happened since the last visit, as lines, from the answers the Hub reads. Pure: no React, no
// request, and the clock is handed in.
//
// Contract, in plain words:
//   - A line says only what an answer holds. A run with exit code 0 "finished"; what it did is not known, so it is not said.
//     A Bot's line is its own reply, quoted. A program's line is its last end, with the exit code.
//   - The account's events (one read, computers that are off too): mail that came in, links made or switched on, computers
//     that started, stopped or failed. The names are those of docs.hoody.com, `GET /api/v1/events`. Mail is counted only: the
//     fields of its payload are not documented there.
//   - Per running computer: its schedules (`last_run` of each) and its programs (`last_result`). Both hold the LAST end only,
//     so an earlier one of the same evening is not counted: such a line has no count.
//   - The same thing again is one line with a count and the time of the newest.
//   - What did not answer is named (`missing`), never read as "nothing happened".
import { isoTime, programModel, recordOrEmpty, stringOrEmpty, type Rec } from '@core';

export type AwayKind = 'mail' | 'linkNew' | 'linkOn' | 'stopped' | 'started' | 'failed' | 'runDone' | 'runFailed' | 'runLost' | 'ended' | 'said';

export interface AwayRow {
  /** What makes two of them the same thing again. */
  readonly id: string;
  readonly kind: AwayKind;
  /** The newest time of it, epoch ms. */
  readonly at: number;
  /** Whose line it is: a Bot, a schedule, a program, a computer, a link. '' where its name is not known. */
  readonly who: string;
  /** The computer it was on, for lines whose name is not the computer's own. */
  readonly computer?: string;
  /** How often. 1 where the source holds the last one only. */
  readonly count: number;
  /** There were more than the read held. */
  readonly more?: boolean;
  readonly exit?: number;
  /** A Bot's own words, as it wrote them, cut to one line's length. */
  readonly quote?: string;
}

const rows = (v: unknown): Rec[] => (Array.isArray(v) ? v.map(recordOrEmpty) : []);
/** The first answer that has this list, or null: an answer without it says nothing. */
const listIn = (raw: unknown, key: string): unknown[] | null => {
  const list = recordOrEmpty(raw)[key];
  return Array.isArray(list) ? list : null;
};

/** The same thing again: one line, its count, the newest time and what was newest. */
export function merged(all: readonly AwayRow[]): AwayRow[] {
  const out = new Map<string, AwayRow>();
  for (const r of all) {
    const was = out.get(r.id);
    if (!was) { out.set(r.id, r); continue; }
    const newer = r.at > was.at ? r : was;
    out.set(r.id, { ...newer, count: was.count + r.count, ...(was.more || r.more ? { more: true } : {}) });
  }
  return [...out.values()].sort((a, b) => b.at - a.at || (a.id < b.id ? -1 : 1));
}

// ── The account's events ───────────────────────────────────────────────────────────────────────────────────────────

const COMPUTER: Readonly<Record<string, AwayKind>> = { 'computer.stopped': 'stopped', 'computer.running': 'started', 'computer.failed': 'failed' };
const LINK: Readonly<Record<string, AwayKind>> = { 'proxy.alias.created': 'linkNew', 'proxy.alias.enabled': 'linkOn' };

/** What the events are named by: the Hub's own lists, by id. A name that is in none of them stays unsaid. */
export interface Names {
  readonly computers: ReadonlyMap<string, string>;
  readonly links: ReadonlyMap<string, string>;
}

/** One page of `GET /events`, newest first; null: the answer has no list. */
export function eventRows(raw: unknown, names: Names, since: number): AwayRow[] | null {
  const list = listIn(recordOrEmpty(raw).data, 'events');
  if (!list) return null;
  const seen = new Set<string>();
  const out: AwayRow[] = [];
  for (const e of rows(list)) {
    const id = stringOrEmpty(e.id);
    const at = isoTime(e.created_at);
    if (!id || seen.has(id) || at === undefined || at <= since) continue;
    seen.add(id);
    const type = stringOrEmpty(e.event_type);
    const of = stringOrEmpty(e.resource_id);
    const computer = Object.hasOwn(COMPUTER, type) ? COMPUTER[type] : undefined;
    const link = Object.hasOwn(LINK, type) ? LINK[type] : undefined;
    if (type === 'mail.received') out.push({ id: 'mail', kind: 'mail', at, who: '', count: 1 });
    else if (computer) {
      const said = stringOrEmpty(recordOrEmpty(recordOrEmpty(e.payload).computer).name);
      const who = names.computers.get(of) ?? said;
      // A computer without a name helps nobody.
      if (who) out.push({ id: `${computer}:${of}`, kind: computer, at, who, count: 1 });
    } else if (link) {
      const who = names.links.get(of) ?? '';
      out.push({ id: `${link}:${who ? of : ''}`, kind: link, at, who, count: 1 });
    }
  }
  // A link that was made is on from the start: "switched on" beside "new" would say it twice.
  const made = new Set(out.filter((r) => r.kind === 'linkNew').map((r) => r.who));
  return merged(out.filter((r) => r.kind !== 'linkOn' || !r.who || !made.has(r.who)));
}

// ── One computer ───────────────────────────────────────────────────────────────────────────────────────────────────

/** `GET /api/v1/cron/entries`: each schedule with its last run. null: the answer has no list. */
export function scheduleRows(raw: unknown, computer: string, since: number): AwayRow[] | null {
  const list = listIn(raw, 'entries');
  if (!list) return null;
  return rows(list).flatMap((e): AwayRow[] => {
    const run = recordOrEmpty(e.last_run);
    const lost = run.status === 'lost';
    // A lost run has no finish: when it ended is not known, only when it began.
    const at = isoTime(lost ? run.started_at : run.finished_at);
    const id = stringOrEmpty(e.id);
    if (!id || at === undefined || at <= since || !(lost || run.status === 'finished')) return [];
    const exit = typeof run.exit_code === 'number' ? run.exit_code : null;
    if (!lost && exit === null) return [];
    const who = stringOrEmpty(e.name).trim() || stringOrEmpty(e.comment).trim();
    return [{ id: `run:${computer}:${id}`, kind: lost ? 'runLost' : exit === 0 ? 'runDone' : 'runFailed', at, who, computer, count: 1, ...(exit !== null && exit !== 0 ? { exit } : {}) }];
  });
}

export interface Programs {
  readonly rows: AwayRow[];
  /** How many programs need a look now, whenever that began: the number the Programs page shows. */
  readonly look: number;
}
/** `GET /api/v1/daemon/programs/overview`, as the Programs page reads it. null: unreadable. */
export function programRows(raw: unknown, computer: string, since: number, now: number): Programs | null {
  const model = programModel(raw, now);
  if (!model) return null;
  const own = model.rows.filter((r) => r.scope === 'yours');
  return {
    look: model.counts.attention,
    rows: own.flatMap((r): AwayRow[] => {
      const end = r.stop;
      if (r.state !== 'ended' || !end || end.at === null || end.at <= since || end.exit === null || end.exit === 0) return [];
      return [{ id: `end:${computer}:${r.id}`, kind: 'ended', at: end.at, who: r.name, computer, count: 1, exit: end.exit }];
    }),
  };
}

// ── A Bot ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** How much of a reply a line quotes. */
export const QUOTE_MAX = 140;

/** The first sentence or two of a reply, as plain words on one line. Nothing is put in its place: '' when it has none. */
export function quoteOf(text: string): string {
  // The marks of a written page are not words: a heading's #, a list's dash, a code fence, stars round a word.
  const plain = text
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/^[ \t]*(?:#{1,6}|[-*+]|\d+\.|>)[ \t]+/gm, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
  if (plain.length <= QUOTE_MAX) return plain;
  const cut = plain.slice(0, QUOTE_MAX);
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (end >= QUOTE_MAX / 3) return cut.slice(0, end + 1);
  const word = cut.lastIndexOf(' ');
  return `${cut.slice(0, word > 0 ? word : QUOTE_MAX)}…`;
}

export interface BotRef {
  readonly id: string;
  readonly name: string;
  readonly computer: string;
}
/** The newest rows of a Bot's log (`tail=true`): its newest reply, quoted, and how many it wrote since. null: no list. */
export function botRows(raw: unknown, bot: BotRef, since: number): AwayRow[] | null {
  const list = listIn(raw, 'items');
  if (!list) return null;
  const log = rows(list);
  const said = log.flatMap((r) => {
    const at = isoTime(r.at);
    // A reply that did not reach its chat stands in the log with a kind of its own: it is no result.
    const quote = r.role === 'bot' && r.kind === undefined ? quoteOf(stringOrEmpty(r.text)) : '';
    return at !== undefined && at > since && quote ? [{ at, quote }] : [];
  }).sort((a, b) => b.at - a.at);
  const [newest] = said;
  if (!newest) return [];
  // Older rows than the read holds may be newer than the last visit too: then the count is only a least.
  const first = log[0] ? isoTime(log[0].at) : undefined;
  const more = recordOrEmpty(raw).has_more === true && first !== undefined && first > since;
  return [{ id: `said:${bot.id}`, kind: 'said', at: newest.at, who: bot.name, computer: bot.computer, count: said.length, quote: newest.quote, ...(more ? { more: true } : {}) }];
}

// ── All of it ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** One source's answer: its rows, still on its way, no answer, or not this session's to ask (a token without that right). */
export type Part = readonly AwayRow[] | 'loading' | 'failed' | 'denied';

/** An answer that is one page of more: events, or schedules. What the page leaves out is not in the list. */
export function cutIn(raw: unknown): boolean {
  const top = recordOrEmpty(raw);
  const entries = listIn(top, 'entries');
  if (entries) return typeof top.total === 'number' && top.total > entries.length;
  return recordOrEmpty(recordOrEmpty(top.data).pagination).has_more === true;
}
/** An event here is about a link, so the names of the links are wanted. */
export const namesLinks = (raw: unknown): boolean => rows(listIn(recordOrEmpty(raw).data, 'events')).some((e) => Object.hasOwn(LINK, stringOrEmpty(e.event_type)));

export interface AwayInput {
  /** The last visit, or null: Home was never seen in this browser. `from` is then where the list begins. */
  readonly last: number | null;
  readonly from: number;
  /** The account has nothing yet: no computer. */
  readonly fresh: boolean;
  readonly account: Part;
  /** Per running computer, everything that was asked of it. */
  readonly computers: readonly { readonly name: string; readonly parts: readonly Part[] }[];
  /** Lines of Bots that wait for the person now: their question stands above, so they are left out here. */
  readonly waiting?: ReadonlySet<string>;
  /** Lines wait for the answers still on their way, so that they come at once. */
  readonly hold?: boolean;
  /** A source had more than was read. */
  readonly cut?: boolean;
}
export interface Away {
  /** `hidden`: nothing to say to somebody new. `reading`: nothing yet, and not everything answered. */
  readonly state: 'hidden' | 'reading' | 'nothing' | 'rows';
  readonly rows: readonly AwayRow[];
  /** null: there was no visit before ("Recent activity"). */
  readonly since: number | null;
  /** The computers that could not be asked. */
  readonly missing: readonly string[];
  /** The account's own events could not be read (mail, links, computers). */
  readonly noAccount: boolean;
  /** An answer is still on its way. */
  readonly reading: boolean;
  /** Only the newest were read: there may be more. */
  readonly cut: boolean;
  /** Every source has answered. */
  readonly whole: boolean;
}

export function awayOf(o: AwayInput): Away {
  const missing = o.computers.filter((c) => c.parts.includes('failed')).map((c) => c.name);
  const every = [o.account, ...o.computers.flatMap((c) => c.parts)];
  const reading = every.includes('loading');
  const noAccount = o.account === 'failed';
  const found = merged(every.flatMap((p) => (typeof p === 'string' ? [] : [...p])).filter((r) => !o.waiting?.has(r.id)));
  const held = reading && (o.hold === true || found.length === 0);
  const state = o.fresh ? 'hidden' : held ? 'reading' : found.length > 0 ? 'rows' : o.last === null && missing.length === 0 && !noAccount ? 'hidden' : 'nothing';
  const whole = !reading && !noAccount && o.account !== 'denied' && missing.length === 0;
  return { state, rows: state === 'rows' ? found : [], since: o.last, missing: held ? [] : missing, noAccount: noAccount && !held, reading, cut: o.cut === true && state === 'rows', whole };
}

// A Bot's report nobody has looked at yet: work a timer started has ended, and its chat was not opened since. The agent holds it in the
// Bot's row (`unseen_report`) until a Hub says the chat was on the screen, so it goes on every device at once. Nothing here is a
// guess of the Hub's: no field, or one that is not whole, is no report.
import { useSyncExternalStore } from 'react';
import { isoTime } from './shape';

export interface BotReport {
  /** The row in the Bot's log; a later report has a higher one. */
  readonly seq: number;
  /** When the run ended (ms). */
  readonly at: number;
  /** Untrusted text: what the report is called, and its first line (of a failed run: what the Bot said of it, or the reason). */
  readonly title: string;
  readonly firstLine: string;
  readonly failed: boolean;
  /** Not a report of finished work but the Bot's own words (`unseen_messages`): an answer, or why none came. It has no title. */
  readonly message?: true;
}

const line = (v: unknown): string | undefined => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : undefined);

/** The report in a row of GET /bots or in GET /bots/:id; undefined when there is none, or when the answer does not say it whole. */
export function botReportOf(raw: unknown): BotReport | undefined {
  const r = (raw as { unseen_report?: unknown } | null | undefined)?.unseen_report as Record<string, unknown> | null | undefined;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return undefined;
  const at = isoTime(r.at), title = line(r.title), firstLine = line(r.first_line);
  if (typeof r.seq !== 'number' || !Number.isSafeInteger(r.seq) || r.seq < 0) return undefined;
  if (typeof at !== 'number' || title === undefined || firstLine === undefined || typeof r.failed !== 'boolean') return undefined;
  return { seq: r.seq, at, title, firstLine, failed: r.failed };
}

/** What the Bot has written and its owner has not seen (`unseen_messages`, agent capability bot_unseen_messages; an older agent never
 *  sends it). A question of the Bot is none here: it waits for the person, and that is said by its own sign. An unknown kind is an answer. */
export function botMessageOf(raw: unknown): BotReport | undefined {
  const m = (raw as { unseen_messages?: unknown } | null | undefined)?.unseen_messages as Record<string, unknown> | null | undefined;
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.kind === 'question') return undefined;
  const at = isoTime(m.at);
  if (typeof m.seq !== 'number' || !Number.isSafeInteger(m.seq) || m.seq < 0 || typeof at !== 'number') return undefined;
  return { seq: m.seq, at, title: '', firstLine: line(m.first_line) ?? '', failed: m.kind === 'error', message: true };
}

// What this window has shown already. A list that was on its way while the chat was opened still carries the report: without this the
// mark would come back until the next read. The Bot's uid is part of the name: one made anew under the same name counts from the start.
const shown = new Map<string, number>();
const listeners = new Set<() => void>();
let rev = 0;
const nameOf = (key: string, uid: string): string => `${key}|${uid}`;

/** The chat of this Bot was on the screen with everything up to `seq`. */
export function noteReportSeen(key: string, uid: string, seq: number): void {
  const name = nameOf(key, uid);
  if ((shown.get(name) ?? -1) >= seq) return;
  shown.set(name, seq);
  rev++;
  for (const l of [...listeners]) l();
}

/** The report, unless this window has shown it already. */
export function stillUnseen(key: string, uid: string, report: BotReport | undefined): BotReport | undefined {
  return report && report.seq > (shown.get(nameOf(key, uid)) ?? -1) ? report : undefined;
}

const listen = (l: () => void): (() => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
const revNow = (): number => rev;
/** Draws again when a report was shown here (stillUnseen). */
export const useReportsSeenRev = (): number => useSyncExternalStore(listen, revNow, revNow);

const attempts = new Map<string, { seq: number; retryAfter?: number }>();

/** Keep the send across pane changes. A late answer cannot cross a reset or a newer report. */
export function sendReportSeen(key: string, uid: string, seq: number, readAt: number, send: () => Promise<unknown>): void {
  const name = nameOf(key, uid);
  const last = attempts.get(name);
  if (last && (last.seq > seq || (last.seq === seq && (last.retryAfter === undefined || readAt <= last.retryAfter)))) return;
  const attempt: { seq: number; retryAfter?: number } = { seq };
  attempts.set(name, attempt);
  const finish = (retry: boolean) => {
    if (attempts.get(name) !== attempt) return;
    if (retry) attempt.retryAfter = readAt;
    noteReportSeen(key, uid, seq);
  };
  void send().then(
    (raw) => finish(typeof (raw as { cleared?: unknown } | null)?.cleared !== 'boolean'),
    (error: unknown) => {
      if ((error as { code?: unknown } | null)?.code !== 'bot_changed') finish(true);
    },
  );
}

/** Tests only: a window that has shown nothing. */
export function resetReportsSeen(): void {
  attempts.clear();
  shown.clear();
  rev++;
  for (const l of [...listeners]) l();
}

/** One Bot with a report nobody has looked at. */
export interface UnseenReport { readonly key: string; readonly name: string; readonly report: BotReport }
/** `atLeast`: a running computer did not answer, or lists more Bots than were read, so there may be more. */
export interface UnseenReports {
  readonly rows: readonly UnseenReport[];
  /** The other Bots that have written something (`botMessageOf`), the newest first; left out when there is none. A Bot with a report is
   *  not here too: no place counts it twice. */
  readonly wrote?: readonly UnseenReport[];
  readonly atLeast: boolean;
}

/** Every Bot with something new, each once. */
export const unseenBots = (u: UnseenReports | undefined): readonly UnseenReport[] => (u?.wrote ? [...u.rows, ...u.wrote] : u?.rows ?? []);

/** The same, the newest first whatever it is: the order of a list of what is new (the bell's window, the Notifications page). */
export const newestUnseen = (u: UnseenReports | undefined): readonly UnseenReport[] => newestFirst(unseenBots(u));
export const newestFirst = (rows: readonly UnseenReport[]): readonly UnseenReport[] => [...rows].sort((a, b) => b.report.at - a.report.at || (a.key < b.key ? -1 : 1));

/** The order they stand in where one is picked or counted: failed runs first, then the newest. */
export const byReport = (a: UnseenReport, b: UnseenReport): number =>
  Number(b.report.failed) - Number(a.report.failed) || b.report.at - a.report.at || (a.key < b.key ? -1 : 1);

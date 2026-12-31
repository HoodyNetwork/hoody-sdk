// activityState: what happens in the Bot's conversation now, in ONE place (the line at the end of the conversation; the header's
// status stays the view's own). Pure: the facts the pane already reads go in (the Bot's view, its live reply, its tasks, the
// connection), one line comes out, or null for nothing in flight. It is the only place that says the Bot works: neither the
// message just sent nor the chat box says it again, and the Bot's tasks are said on the same line (ActivityTab lineWords names
// the one at work, or counts them; BackgroundWork opens their list from there).
//
// The order (first that holds wins): no trustworthy connection (offline, the computer not answering, reconnecting), a Stop
// on its way, the Bot's own card waiting for the person, the Bot writing its reply, the Bot at work, its tasks at work or
// waiting while it is idle itself, messages queued.
import type { LogRow } from './data';

/** The kinds of line, each with its own words (strings.en.json `line.<k>`; waiting: the status's own, `status.waiting`; tasks:
 *  the task's name, or how many: ActivityTab lineWords). */
export type LineKind = 'offline' | 'unreachable' | 'reconnecting' | 'stopping' | 'waiting' | 'writing' | 'working' | 'tasks' | 'queued';

/** The line's mark: the Bot's moving picture (`busy`), the same picture still (`wait`: something waits on the person, or messages
 *  wait their turn), the warning mark (`warn`). */
export type LineTone = 'busy' | 'wait' | 'warn';

export interface LineTarget {
  k: LineKind;
  tone: LineTone;
  /** The count the words name (messages queued). */
  count?: number;
  /** Messages queued behind the Bot's work, said after the words. */
  queued?: number;
  /** `working`: the Bot has just taken the person's message, and nothing is known of its work on it yet. */
  reading?: boolean;
  /** Work was going on when the connection went: the words say it may still run. */
  work?: boolean;
  /** Why the computer cannot be reached, where that is known. It runs nothing then, so the words never say that work may go on. */
  why?: 'stopped' | 'paused';
}

export type Conn = 'ok' | 'offline' | 'unreachable' | 'reconnecting';

export interface ActivityFacts {
  conn: Conn;
  /** The view says a turn runs (`turn_running`), or the Bot has just taken a message and no read since says otherwise. */
  turnRunning: boolean;
  /** That turn is known only from the message just taken: the Bot reads it. */
  reading?: boolean;
  /** The Bot's reply text is being written (the live reply). */
  writing: boolean;
  /** The Bot's own approval or question waits (its card shows it). */
  gate: boolean;
  /** A Stop of the Bot's reply is on its way. */
  stopping: boolean;
  /** The view's queued count. */
  queued: number;
  /** Tasks are at work or wait, as last read: said while the Bot itself is idle; with the connection gone, the words say work
   *  may go on. Never said otherwise. */
  tasksBusy: boolean;
  /** Every one of those tasks waits on the person: none works, so nothing moves. */
  tasksWait?: boolean;
}

export function lineOf(f: ActivityFacts): LineTarget | null {
  const work = f.turnRunning || f.writing || f.tasksBusy;
  if (f.conn === 'offline') return { k: 'offline', tone: 'warn', work };
  if (f.conn === 'unreachable') return { k: 'unreachable', tone: 'warn', work };
  if (f.conn === 'reconnecting') return { k: 'reconnecting', tone: 'busy' };
  const extra = f.queued > 0 ? { queued: f.queued } : {};
  if (f.stopping) return { k: 'stopping', tone: 'busy', ...extra };
  // The Bot's own question or approval: its card says what waits and the chat box says what Send does to it (an ordinary
  // message declines it, or skips the question). The line says only that it waits, never a "working" under the card.
  if (f.gate) return { k: 'waiting', tone: 'wait' };
  if (f.writing) return { k: 'writing', tone: 'busy', ...extra };
  if (f.turnRunning) return { k: 'working', tone: 'busy', ...extra, ...(f.reading ? { reading: true } : {}) };
  if (f.tasksBusy) return { k: 'tasks', tone: f.tasksWait ? 'wait' : 'busy', ...extra };
  if (f.queued > 0) return { k: 'queued', tone: 'wait', count: f.queued };
  return null;
}

/** Where the running turn's Stop is, decided once: on the line, on the header, or nowhere (no turn the view names, or offline,
 *  where it could not be sent). A running turn has exactly one, whatever the line says: on the Messages tab it is the line's,
 *  also while the line's words wait (activityTiming) or are empty (a reply just ended, the view not read since), so neither it
 *  nor the header's main button comes and goes with the words. The Bot waiting for the person keeps it in the same place. It is
 *  the header's on the other tabs, while the line says a connection that cannot be trusted, and while it says "Stopping…" (a
 *  Stop that matched while the turn still runs can be asked again). */
export function stopPlace(o: { online: boolean; turn: boolean; messages: boolean; stopping: boolean; line: LineKind | null }): 'line' | 'header' | null {
  if (!o.online || !o.turn) return null;
  if (!o.messages || o.stopping) return 'header';
  return o.line === null || o.line === 'working' || o.line === 'writing' || o.line === 'waiting' || o.line === 'tasks' || o.line === 'queued' ? 'line' : 'header';
}

/** The identity of what the line says (its words), for the timing rules: a new count is the same line. */
export const lineKey = (l: LineTarget): string => (l.k === 'offline' || l.k === 'unreachable' ? `${l.k}:${l.work ? 1 : 0}` : l.reading ? 'reading' : l.k);

/** Says something that must be seen at once (never held back by the timing rules): the person must act or cannot trust the chat. */
export const lineUrgent = (l: LineTarget): boolean => l.tone !== 'busy' || l.k === 'stopping';

/** When the running turn began, as the thread's rows say it (epoch ms): the person's first message since the Bot last answered,
 *  else the newest task report that woke it; null when the rows do not say (the Bot answered already in this turn, or none is
 *  read). */
export function turnStartOf(rows: readonly LogRow[] | undefined): number | null {
  let asked: LogRow | undefined;
  let woke: LogRow | undefined;
  for (let i = (rows?.length ?? 0) - 1; i >= 0; i -= 1) {
    const r = rows?.[i];
    if (!r || r.kind === 'bot' || r.messageIds?.length) break;
    if (r.kind === 'user') asked = r;
    else if (r.kind === 'report') woke ??= r;
  }
  const at = Date.parse((asked ?? woke)?.at ?? '');
  return Number.isFinite(at) ? at : null;
}

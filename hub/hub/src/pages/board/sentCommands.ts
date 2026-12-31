// The commands that programs sent to a terminal, and what each of them printed (its terminal program keeps both for a while).
//
// Contract, in plain words:
//   - Only commands sent through the terminal's API are kept there. What a person typed into the terminal is not among them.
//   - sentOf(body) → the commands, the newest first; null when the answer is no such list.
//   - How a command ended is said only as far as the program knows it: no exit code is "unknown", never "finished".
//   - What a command printed is read when its row is opened, and again when the command has gone on to another state.
import { coreSource, defineRoute, subjectOf, targetOf, type SourceTable, type Subject } from '@core';
import type { BoardComputer } from './computers';

/** Asked at the terminal's own address: the number there is the one that counts. */
const own = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 65535;
const terminal = { method: 'GET', scope: 'kit', kit: 'terminal', index: own, timeoutMs: 15000, maxBytes: 4 << 20 } as const;
export const sentRoutes = {
  list: defineRoute({ ...terminal, path: '/api/v1/terminal/history/:id' }),
  result: defineRoute({ ...terminal, path: '/api/v1/terminal/result/:id', query: ['terminal_id'] }),
} as const;

export type SentState = 'waiting' | 'running' | 'ok' | 'code' | 'timeout' | 'stopped' | 'notRun' | 'unknown';
export interface SentCommand {
  readonly id: string;
  readonly command: string;
  /** Epoch milliseconds; null when the program gave none. */
  readonly at: number | null;
  readonly state: SentState;
  readonly code: number | null;
}
export interface Printed { readonly out: string; readonly note: string; readonly cut: boolean }

const text = (v: unknown): string => (typeof v === 'string' ? v : '');

function stateOf(r: Record<string, unknown>): SentState {
  if (r.status === 'queued') return 'waiting';
  if (r.status === 'running') return 'running';
  if (r.timed_out === true || r.status === 'timed_out') return 'timeout';
  if (r.cancelled === true || r.status === 'cancelled') return 'stopped';
  if (r.started === false) return 'notRun';
  if (typeof r.exit_code !== 'number') return 'unknown';
  return r.exit_code === 0 ? 'ok' : 'code';
}

export function sentOf(body: unknown): SentCommand[] | null {
  const rows = (body as { commands?: unknown } | null)?.commands;
  if (!Array.isArray(rows)) return null;
  return rows.flatMap((x: unknown): SentCommand[] => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const id = text(r.command_id), command = text(r.command).replace(/[\u0000-\u001f\u007f]+/g, ' ').trim();
    if (!/^\d{1,5}$/.test(id) || !command) return [];
    const at = typeof r.start_time === 'number' && r.start_time > 0 ? r.start_time * 1000 : null;
    return [{ id, command, at, state: stateOf(r), code: typeof r.exit_code === 'number' ? r.exit_code : null }];
  }).reverse();
}

export function printedOf(body: unknown): Printed | null {
  const b = body as { stdout?: unknown; stderr?: unknown; stdout_truncated?: unknown } | null;
  return typeof b?.stdout === 'string' ? { out: b.stdout, note: text(b.stderr), cut: b.stdout_truncated === true } : null;
}

type ListVars = Subject & { n: number };
type ResultVars = ListVars & { command: string; at: number | null; state: SentState };
const known = (v: Subject): boolean => !!v.id && !!v.project && !!v.server;

const table: SourceTable = {
  reads: {
    sent: {
      route: sentRoutes.list,
      input: (v: ListVars) => (known(v) ? { target: targetOf(v), index: v.n, params: { id: String(v.n) } } : {}),
      select: (raw) => ({ list: sentOf(raw) }),
    },
    printed: {
      route: sentRoutes.result,
      input: (v: ResultVars) => (known(v) ? { target: targetOf(v), index: v.n, params: { id: v.command }, query: { terminal_id: v.n } } : {}),
      select: (raw) => ({ printed: printedOf(raw) }),
    },
  },
  changes: {},
};
const source = coreSource('board-terminal-sent', table);

/** Read again every few seconds while the window is open: a command that runs ends by itself. */
const AGAIN_MS = 5000;

export function useSentCommands(computer: BoardComputer, n: number) {
  const subject = subjectOf(computer);
  const q = source.useQuery<{ list: SentCommand[] | null }, ListVars>('sent', { ...subject, n }, { enabled: known(subject), refetchInterval: AGAIN_MS });
  return { ...q, list: q.data?.list };
}

export function usePrinted(computer: BoardComputer, n: number, c: SentCommand) {
  const subject = subjectOf(computer);
  const q = source.useQuery<{ printed: Printed | null }, ResultVars>('printed', { ...subject, n, command: c.id, at: c.at, state: c.state }, { enabled: known(subject), refetchInterval: c.state === 'running' ? AGAIN_MS : false });
  return { ...q, printed: q.data?.printed };
}

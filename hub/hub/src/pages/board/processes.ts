// What runs on a computer right now, and stopping, pausing or continuing one of it (its terminal program answers all of it).
//
// Contract, in plain words:
//   - processesOf(body) → the programs the terminal program lists, or null when the answer is no such list. The kernel's own
//     threads (no command line) and what has ended already (state Z) are left out.
//   - A signal names one pid. A pid is given again once its program has ended, so the caller reads the list again right before the
//     send and compares (sameProcess): never a signal for a program the person did not choose.
//   - "done" means that the signal was sent. That a program has ended is said only by a list without it.
//   - An unknown outcome holds that one change; a fresh list settles it: gone for a stop, state T for a pause, not T for going on.
import { coreSource, defineRoute, subjectOf, targetOf, type SourceTable, type Subject } from '@core';
import type { BoardComputer } from './computers';

const terminal = { scope: 'kit', kit: 'terminal', index: 0, timeoutMs: 15000 } as const;
export const processRoutes = {
  list: defineRoute({ method: 'GET', path: '/api/v1/system/processes', ...terminal, query: ['sort', 'limit'], maxBytes: 4 << 20 }),
  signal: defineRoute({ method: 'POST', path: '/api/v1/system/process/signal', ...terminal, body: ['pid', 'signal', 'force'] }),
  freeze: defineRoute({ method: 'POST', path: '/api/v1/system/processes/freeze', ...terminal, body: ['pid', 'include_descendants'] }),
  unfreeze: defineRoute({ method: 'POST', path: '/api/v1/system/processes/unfreeze', ...terminal, body: ['pid', 'include_descendants'] }),
} as const;

export interface Process {
  readonly pid: number;
  readonly ppid: number;
  readonly name: string;
  readonly command: string;
  readonly user: string;
  /** Percent of one core, on average since it started (what the terminal program reports; not its use right now). */
  readonly cpu: number;
  /** Bytes in memory. */
  readonly memory: number;
  readonly paused: boolean;
  /** One of Hoody's own programs: the Programs page restarts those, a signal from here would only break the Hub's reach. */
  readonly hoody: boolean;
  /** Where what it prints goes: a terminal of its own, a file, or where nobody can read along (another program, nowhere). */
  readonly prints: 'terminal' | 'file' | 'away' | 'unknown';
}
const PRINTS: Readonly<Record<string, Process['prints']>> = { pty: 'terminal', file: 'file', pipe: 'away', null: 'away', other: 'away' };
export type ProcessAct = 'stop' | 'force' | 'pause' | 'go';
type Vars = Subject & { pid: number };
interface Listed { readonly id: string; readonly list: readonly Process[] | null }

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0);
const text = (v: unknown): string => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim() : '');

export function processesOf(body: unknown): Process[] | null {
  const rows = (body as { processes?: unknown } | null)?.processes;
  if (!Array.isArray(rows)) return null;
  return rows.flatMap((x: unknown): Process[] => {
    const r = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const pid = r.pid, command = text(r.cmdline), name = text(r.name);
    if (typeof pid !== 'number' || !Number.isInteger(pid) || pid < 1 || !command || !name || r.state === 'Z') return [];
    return [{ pid, ppid: num(r.ppid), name, command, user: text(r.user), cpu: num(r.cpu_percent), memory: num(r.rss), paused: r.state === 'T', hoody: name.startsWith('hoody-'), prints: PRINTS[text(r.output_type)] ?? 'unknown' }];
  });
}

export const sameProcess = (a: Process, b: Process | undefined): boolean => !!b && a.pid === b.pid && a.ppid === b.ppid && a.name === b.name && a.command === b.command && a.user === b.user;

/** What a fresh list proves about a change that may have gone through; undefined: nothing. */
const proved = (ok: (p: Process | undefined) => boolean) => (identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined => {
  const v = identity as { computer?: unknown; pid?: unknown } | null;
  const got = (answers[0] ?? []).filter((a): a is Listed => (a as Listed | null)?.id === v?.computer && Array.isArray((a as Listed).list));
  return got.length > 0 && got.every((a) => ok(a.list?.find((p) => p.pid === v?.pid))) ? 'applied' : undefined;
};
const change = (route: (typeof processRoutes)[keyof typeof processRoutes], body: (pid: number) => Record<string, unknown>, ok: (p: Process | undefined) => boolean) => ({
  route,
  input: (v: Vars) => ({ target: targetOf(v), body: body(v.pid) }),
  reads: ['processes'],
  lock: 'computer.process',
  lockKey: (v: Vars) => ({ computer: v.id, pid: v.pid }),
  proves: proved(ok),
});

const table: SourceTable = {
  reads: {
    processes: {
      route: processRoutes.list,
      input: (p: Subject) => (p.id && p.project && p.server ? { target: targetOf(p), query: { sort: 'memory', limit: 1000 } } : {}),
      select: (raw, p: Subject): Listed => ({ id: p.id, list: processesOf(raw) }),
    },
  },
  changes: {
    stop: change(processRoutes.signal, (pid) => ({ pid, signal: 'SIGTERM' }), (p) => !p),
    force: change(processRoutes.signal, (pid) => ({ pid, force: true }), (p) => !p),
    pause: change(processRoutes.freeze, (pid) => ({ pid, include_descendants: true }), (p) => !p || p.paused),
    go: change(processRoutes.unfreeze, (pid) => ({ pid, include_descendants: true }), (p) => !p || !p.paused),
  },
};
const source = coreSource('board-processes', table);

/** Read again every five seconds while it is shown. */
export function useProcesses(computer: BoardComputer | null) {
  const subject = subjectOf(computer ?? { id: '', project_id: '' });
  const q = source.useQuery<Listed, Subject>('processes', subject, { enabled: !!computer && !!subject.id && !!subject.project && !!subject.server, refetchInterval: 5000 });
  return { ...q, subject, list: q.data?.list };
}

/** One change per act; each asks its own lock, which all four share per program. */
export function useProcessActs() {
  return {
    stop: source.useMutation<unknown, Vars>('stop'),
    force: source.useMutation<unknown, Vars>('force'),
    pause: source.useMutation<unknown, Vars>('pause'),
    go: source.useMutation<unknown, Vars>('go'),
  } as const;
}

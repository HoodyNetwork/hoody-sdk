// What "Keep a program running" works out without a computer: the examples, a free name, which part of the form a field is in.
import type { PixelSignName } from '@kit';

/** The folds. The last four stand inside `more`. */
export type KeepPart = 'stops' | 'port' | 'more' | 'vars' | 'output' | 'started' | 'limits';
export type KeepWhen = 'always' | 'hand' | 'once';

/** What people keep running most. A card writes its command, and the port that command names. */
export const EXAMPLES = [
  { id: 'website', sign: 'web', command: 'bun start', port: '' },
  { id: 'api', sign: 'plug', command: 'uvicorn main:app --host 0.0.0.0 --port 8000', port: '8000' },
  { id: 'bot', sign: 'chat', command: 'python3 bot.py', port: '' },
  // No database card: the daemon keeps your own programs, and leaves Postgres and the like to systemctl (its openapi, addProgram).
  { id: 'job', sign: 'server', command: 'node worker.js', port: '' },
] as const satisfies readonly { id: string; sign: PixelSignName; command: string; port: string }[];

/** The rest, behind "More examples". */
export const MORE_EXAMPLES = [
  { command: 'node server.js', port: '' },
  { command: 'jupyter lab --ip 0.0.0.0 --port 8888', port: '8888' },
  { command: 'cargo run --release', port: '' },
  { command: './start.sh', port: '' },
] as const;

/** `name`, or the first of name-2, name-3 ... that is not in use. */
export function freeName(name: string, taken: ReadonlySet<string>): string {
  if (!taken.has(name)) return name;
  const base = name.replace(/-\d+$/, '') || name;
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
}

/** The folds a field stands in, all of them; none: it is in sight at all times. */
export function partsOf(field: string): KeepPart[] {
  if (field === 'command' || field === 'directory') return [];
  if (field === 'port' || field === 'rangeStart' || field === 'rangeEnd' || field === 'portParam') return ['port'];
  if (field === 'name' || field === 'user') return ['more'];
  if (field === 'env') return ['more', 'vars'];
  if (field === 'logSizeMb' || field === 'logBackups') return ['more', 'output'];
  if (field === 'startSecs') return ['more', 'started'];
  return ['more', 'limits'];
}

/** What a full log does, for the row: its size in MB (5 when nothing is typed), null when it never ends. */
export const logSize = (typed: string): string | null => (typed.trim() === '' ? '5' : Number(typed) === 0 ? null : typed.trim());
/** How long it must run before the start counts: 1 second when nothing or 0 is typed. */
export const startSeconds = (typed: string): string => (typed.trim() === '' || Number(typed) === 0 ? '1' : typed.trim());

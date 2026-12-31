// The settings of a storage that is open as a folder (the program's vfs_config of a mount): what each may be, what a read says, what
// a change sends and what proves it. Every choice is a value the program takes, so none can be typed wrong; a value set elsewhere
// that is not among them stands in its list as it is. auto_deliver is left out: the program says it has no effect today.
export type SettingKey = 'read_only' | 'write_back' | 'poll_interval' | 'cache_mode' | 'cache_max_size' | 'cache_max_age' | 'dir_cache_time' | 'read_chunk_size' | 'timeout' | 'contimeout' | 'low_level_retries';
export type SettingValue = string | number | boolean;
export type FolderSettings = Partial<Record<SettingKey, SettingValue>>;
export interface Setting { readonly key: SettingKey; readonly kind: 'yes' | 'seconds' | 'bytes' | 'mode' | 'count'; readonly options: readonly (string | number)[]; /** What the program uses when a read leaves it out. */ readonly unset?: number; readonly more?: true }

const M = 1024 ** 2, G = 1024 ** 3, MIN = 60, H = 3600, DAY = 86_400;
export const SETTINGS: readonly Setting[] = [
  { key: 'read_only', kind: 'yes', options: [] },
  { key: 'write_back', kind: 'seconds', options: [0, 1, 5, 30, MIN, 5 * MIN, H] },
  { key: 'poll_interval', kind: 'seconds', options: [0, 10, 30, MIN, 5 * MIN, H] },
  { key: 'cache_mode', kind: 'mode', options: ['off', 'minimal', 'writes', 'full'], more: true },
  { key: 'cache_max_size', kind: 'bytes', options: [G, 5 * G, 10 * G, 20 * G, 50 * G, 0], more: true },
  { key: 'cache_max_age', kind: 'seconds', options: [5 * MIN, H, 12 * H, DAY, 7 * DAY], more: true },
  { key: 'dir_cache_time', kind: 'seconds', options: [0, 30, MIN, 5 * MIN, H, DAY], more: true },
  { key: 'read_chunk_size', kind: 'bytes', options: [8 * M, 32 * M, 64 * M, 128 * M, 256 * M, G], more: true },
  { key: 'timeout', kind: 'seconds', options: [30, MIN, 5 * MIN, 10 * MIN], unset: 5 * MIN, more: true },
  { key: 'contimeout', kind: 'seconds', options: [10, 30, MIN, 2 * MIN], unset: MIN, more: true },
  { key: 'low_level_retries', kind: 'count', options: [0, 1, 3, 5, 10], unset: 10, more: true },
];

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const fits = (s: Setting, v: unknown): v is SettingValue =>
  s.kind === 'yes' ? typeof v === 'boolean' : s.kind === 'mode' ? typeof v === 'string' && s.options.includes(v) : typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

/** The settings of a mount's own answer; null when it has none that can be read. A setting that is absent or odd is left out, so it is
 *  never shown as something it isn't, except where the program says what absent means. */
export function settingsOf(raw: unknown): FolderSettings | null {
  const c = obj(obj(raw)?.vfs_config ?? obj(obj(raw)?.data)?.vfs_config);
  if (!c) return null;
  const out: FolderSettings = {};
  for (const s of SETTINGS) {
    const v = c[s.key] ?? s.unset;
    if (fits(s, v)) out[s.key] = v;
  }
  return Object.keys(out).length ? out : null;
}

/** What differs from what was read: only that is sent. */
export function changedOf(was: FolderSettings, now: FolderSettings): FolderSettings {
  return Object.fromEntries(SETTINGS.filter((s) => now[s.key] !== undefined && now[s.key] !== was[s.key]).map((s) => [s.key, now[s.key]!])) as FolderSettings;
}

/** A setting's choices, with its present value among them, the ones without a limit last. */
export function choicesOf(s: Setting, value: SettingValue | undefined): (string | number)[] {
  if (value === undefined || typeof value === 'boolean' || s.options.includes(value)) return [...s.options];
  const last = s.kind === 'bytes' && s.options.includes(0);
  return [...s.options, value].sort((a, b) => (last && a === 0 ? 1 : last && b === 0 ? -1 : Number(a) - Number(b)));
}

/** A length of time in its largest whole unit. */
export function spanOf(seconds: number): { unit: 'second' | 'minute' | 'hour' | 'day'; count: number } {
  for (const [unit, n] of [['day', DAY], ['hour', H], ['minute', MIN]] as const) if (seconds >= n && seconds % n === 0) return { unit, count: seconds / n };
  return { unit: 'second', count: seconds };
}

/** Proved by a fresh read of the same folder that has every value that was sent. */
export function settingsProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = obj(identity);
  const sent = obj(i?.sent);
  if (!sent || !Object.keys(sent).length) return undefined;
  return (answers[0] ?? []).some((a) => {
    const r = obj(a);
    const now = obj(r?.settings);
    return !!now && r?.computer === i?.computer && r?.mount === i?.mount && Object.entries(sent).every(([k, v]) => now[k] === v);
  }) ? 'applied' : undefined;
}

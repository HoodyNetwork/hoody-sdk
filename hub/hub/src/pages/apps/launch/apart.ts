// A second copy of an app that keeps to one copy per data folder. Tried on a real computer (29 Dec 2026): a second Firefox
// shows only "Close Firefox: already running", a second VSCodium puts its window on the FIRST copy's screen and ends. With a
// data folder of its own each of them opens a real second window; GIMP, Mousepad and PCManFM do so without one. (A settings
// home by environment is no way for Firefox: with an older ~/.mozilla there it is ignored.) Firefox also refuses a folder
// that is not there, so the folder is made right before the start.
// The copy is named "Firefox 2": the number tells the rows apart, survives a reload with the row, and picks the folder, so
// the same number finds its settings and sign-ins again.
import { api, capture, defineRoute, type Target } from '@core';
import { heldOpen, type Item, type OpenApp } from '../logic';

const HOME = '/home/user/.local/share/hoody-apps';
const ARGS: Readonly<Record<string, (dir: string) => string[]>> = {
  firefox: (dir) => ['--new-instance', '--profile', dir],
  vscodium: (dir) => ['--user-data-dir', dir],
};
const NUMBER = / (\d{1,4})$/;

export interface Apart {
  n: number;
  /** Its data folder on the computer. */
  dir: string;
  args: string[];
}

const plain = (name: string): string => name.replace(NUMBER, '');
const idOf = (o: { id?: string | undefined; name: string }): string => o.id ?? plain(o.name).toLowerCase();
const itemId = (item: Pick<Item, 'type' | 'id' | 'name'>): string => idOf({ id: item.type === 'starter' ? item.id : undefined, name: item.name });

/** Whether a second copy of it gets a data folder of its own. */
export const keepsApart = (item: Pick<Item, 'type' | 'id' | 'name'>): boolean => Object.hasOwn(ARGS, itemId(item));

/** The name without its number, for an app that has numbered copies. */
export const baseName = (item: Pick<Item, 'type' | 'id' | 'name'>): string => (keepsApart(item) ? plain(item.name) : item.name);

/** Whether an opened app is such a second copy. */
export const isApart = (r: Pick<OpenApp, 'catalogId' | 'name'>): boolean => Object.hasOwn(ARGS, idOf({ id: r.catalogId, name: r.name })) && NUMBER.test(r.name);

// ── What runs on the computer, whoever opened it ──
/** Its main program's file names; its helpers carry one of HELPER. */
const PROGRAMS: Readonly<Record<string, { find: string; is: RegExp }>> = {
  firefox: { find: 'firefox', is: /^\.?firefox(-bin|-wrapped)?$/ },
  vscodium: { find: 'codium', is: /^\.?(vs)?codium(-wrapped)?$/ },
};
const HELPER = /(^|\s)(-contentproc|--type=)/;
/** The person's own data folder or profile: that copy is in nobody's way. */
const ELSEWHERE = /(^|\s)(--?profile|-P|--user-data-dir)(=|\s|$)/;

/** The numbers taken, by the command lines of what runs: 1 for one on the usual data folder. */
export function takenBy(id: string, raw: unknown): number[] {
  const is = Object.hasOwn(PROGRAMS, id) ? PROGRAMS[id]?.is : undefined;
  const list = (raw as { processes?: unknown } | null | undefined)?.processes;
  if (!is || !Array.isArray(list)) return [];
  const out = new Set<number>();
  for (const p of list as readonly { cmdline?: unknown; state?: unknown }[]) {
    const line = typeof p?.cmdline === 'string' ? p.cmdline : '';
    if (p?.state === 'Z' || HELPER.test(line) || !is.test(line.split(/\s/, 1)[0]?.split('/').at(-1) ?? '')) continue;
    const ours = new RegExp(`${HOME}/${id}-(\\d{1,4})(\\s|$)`).exec(line);
    if (ours) out.add(Number(ours[1]));
    else if (!ELSEWHERE.test(line)) out.add(1);
  }
  return [...out];
}

const processesRoute = defineRoute({ method: 'GET', path: '/api/v1/system/processes', scope: 'kit', kit: 'terminal', index: 0, query: ['filter'], maxBytes: 4 << 20, timeoutMs: 2500 });

/** Asks the computer which copies run. No answer: none known, and the list of opened apps decides alone. */
export async function takenOn(target: Target, item: Pick<Item, 'type' | 'id' | 'name'>): Promise<number[]> {
  const id = itemId(item);
  if (!Object.hasOwn(PROGRAMS, id)) return [];
  try {
    return takenBy(id, await api(processesRoute, { ctx: capture(target), target, query: { filter: PROGRAMS[id]?.find } } as never));
  } catch {
    return [];
  }
}

/** What the next copy needs: nothing while the first place is free, else the lowest free number and its folder. `taken`:
 *  the numbers the computer says are in use (takenOn), also those opened from another browser. An item that carries a number
 *  (a row opened again or restarted) keeps it while it is free: its settings are there. */
export function apartOf(item: Pick<Item, 'type' | 'id' | 'name'>, rows: readonly Pick<OpenApp, 'catalogId' | 'name' | 'state'>[], taken: readonly number[] = []): Apart | undefined {
  const id = itemId(item);
  const args = Object.hasOwn(ARGS, id) ? ARGS[id] : undefined;
  if (!args) return undefined;
  const used = new Set(rows.filter((r) => idOf({ id: r.catalogId, name: r.name }) === id && (r.state === 'ready' || r.state === 'running' || heldOpen(r))).map((r) => Number(NUMBER.exec(r.name)?.[1] ?? 1)));
  for (const n of taken) used.add(n);
  const own = Number(NUMBER.exec(item.name)?.[1] ?? 1);
  let n = own > 1 && !used.has(own) ? own : 1;
  while (used.has(n)) n += 1;
  if (n === 1) return undefined;
  const dir = `${HOME}/${id}-${n}`;
  return { n, dir, args: args(dir) };
}

/** POST ?mkdir: makes the folder and those above it; one that is there already is fine. */
const makeRoute = defineRoute({ method: 'POST', path: '/api/v1/files/*parts', scope: 'kit', kit: 'files', index: 1, query: ['mkdir'] });

/** Makes the folder; false when that is not certain, and then nothing is started. */
export async function makeFolder(target: Target, dir: string): Promise<boolean> {
  try {
    await api(makeRoute, { ctx: capture(target), target, params: { parts: dir.split('/').filter(Boolean) }, query: { mkdir: '' } } as never);
    return true;
  } catch {
    return false;
  }
}

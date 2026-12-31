import { BOARD_BROWSER_IDS, computerSel, isRecord, isoTime, outsideUrl, routingNode } from '@core';
import type { ComputerChoice } from '@kit';
import { atWork, type AtWork } from './agent/atWork';
import type { Entry } from './data';

export interface Machine { id: string; name: string; project_id: string; server_name: string; status: string }
export interface Address { computer: Machine; index: number }
export const validIndex = (n: number) => Number.isInteger(n) && n >= BOARD_BROWSER_IDS[0] && n <= BOARD_BROWSER_IDS[1];
export const selection = ({ computer, index }: Address) => computerSel(computer) + ':' + index;
export const targetOf = ({ computer: c }: Address) => ({ project: { id: c.project_id }, container: { id: c.id, server_name: c.server_name } });
export const keyOf = ({ computer: c, index }: Address) => JSON.stringify([c.project_id, c.id, c.server_name, index]);

export function machine(row: unknown): Machine[] {
  if (!isRecord(row)) return [];
  const { id, name, project_id, status } = row;
  if (typeof id !== 'string' || !id || typeof name !== 'string' || !name || typeof project_id !== 'string' || !project_id || typeof status !== 'string') return [];
  return [{ id, name, project_id, status, server_name: routingNode({ server_name: row.server_name }) }];
}

export const phases = ['running', 'starting', 'restarting', 'stopping', 'stopped', 'quarantined'] as const;
export type Phase = typeof phases[number];
export interface Tab { id: number; site: string; active: boolean; /** Only of the open tab, only for its address field. */ url?: string }
export interface Session {
  state: Phase;
  generation: string | null;
  engine: 'chromium' | 'firefox' | null;
  seconds: number | null;
  visible: boolean;
  attached: boolean;
  handoff: { id: string; challenge: boolean; approval: boolean; private: boolean; expires: number; tab: number } | null;
  cdp: string | null;
  count: number;
  use: Use | null;
}
/** Whether something uses the browser now. Null: this program does not say. */
export interface Use {
  /** A request is being answered, or an agent is connected. */
  held: boolean;
  /** Agents connected at its address. */
  agents: number;
  /** Seconds since the last use; null while in use. */
  unused: number | null;
}
export function useOf(raw: unknown): Use | null {
  if (!isRecord(raw) || typeof raw.held !== 'boolean') return null;
  const { held, cdpClients, maxIdleMinutes, remainingSec } = raw;
  const unused = !held && typeof maxIdleMinutes === 'number' && natural(remainingSec) ? Math.max(0, Math.round(maxIdleMinutes * 60) - remainingSec) : null;
  return { held, agents: natural(cdpClients) ? cdpClients : 0, unused };
}
export function requireShape(ok: unknown): asserts ok {
  if (!ok) throw { code: 'BAD_RESPONSE' };
}
export const natural = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0;
export const generationOf = (v: unknown): v is string => typeof v === 'string' && /^gen_[0-9a-f]{16}$/.test(v);
export function statusOf(raw: unknown, index: number): Session {
  requireShape(isRecord(raw));
  const { state, instanceGeneration: generation, uptimeSec: seconds, browserName: engine, headless, tabs,
    // An older program leaves these out: it can't share a browser, hand one over, or give an address for tools.
    attached = false, handoff = null, cdpUrl = null } = raw;
  const phase = phases.find(p => p === state);
  requireShape(phase && raw.routed === true && typeof attached === 'boolean' && natural(tabs));
  requireShape(engine === null || engine === 'chromium' || engine === 'firefox');
  requireShape(generation === null || generationOf(generation));
  requireShape(seconds === null || natural(seconds));
  requireShape(headless === null || typeof headless === 'boolean');
  if (phase === 'running') requireShape(generation && engine && seconds !== null && headless !== null);
  if (phase === 'stopped') requireShape(!generation && tabs === 0);
  let transfer: Session['handoff'] = null;
  if (handoff !== null) {
    requireShape(isRecord(handoff) && phase === 'running' && !headless);
    const { handoffId, tabId, challengeId, expiresAt, reason } = handoff;
    const expires = isoTime(expiresAt);
    requireShape(typeof handoffId === 'string' && /^hof_[0-9a-f]{48}$/.test(handoffId) && natural(tabId) && tabId > 0 && expires !== undefined);
    requireShape(typeof handoff.private === 'boolean' && (reason === 'verification' || reason === 'approval' || reason === 'other'));
    requireShape(challengeId === undefined || (typeof challengeId === 'string' && challengeId.startsWith('ch_' + generation + ':') && /^ch_gen_[0-9a-f]{16}:[1-9][0-9]{0,15}$/.test(challengeId)));
    transfer = { id: handoffId, tab: tabId, private: handoff.private, challenge: !!challengeId, approval: reason === 'approval', expires };
  }
  let cdp = null;
  if (cdpUrl !== null) {
    requireShape(typeof cdpUrl === 'string');
    const url = new URL(cdpUrl);
    if (url.protocol === 'https:' && !url.username && !url.password && url.hostname.split('.')[0]?.endsWith('-cdp-' + index)) cdp = url.origin + '/';
  }
  return { state: phase, generation, seconds, engine, visible: headless === false, attached, count: tabs, handoff: transfer, cdp, use: useOf(raw.idle) };
}

// Never keep page paths, user information, queries or titles in the list.
export function siteOf(value: unknown): string {
  requireShape(typeof value === 'string');
  if (value === 'about:blank') return value;
  try {
    const url = new URL(value);
    if (!/^https?:$/.test(url.protocol)) return '';
    // An address of one's own computer holds its ids: only the port or the program is shown, ":8080" or "notes-1".
    const own = /^[a-f\d]{24}-[a-f\d]{24}-([a-z]+)-(\d+)\./i.exec(url.hostname);
    if (own) return /^https?$/i.test(own[1]!) ? ':' + own[2] : own[1] + '-' + own[2];
    return /[a-f\d]{24}/i.test(url.hostname) ? '' : url.hostname;
  } catch { return ''; }
}
/** The whole address, for the address field of the tab that is open and nothing else; a name and password in it are left out. */
function addressOf(value: unknown): string {
  const url = new URL(String(value));
  url.username = '';
  url.password = '';
  return url.href;
}
export function tabsOf(value: unknown): Tab[] {
  requireShape(Array.isArray(value));
  const seen = new Set<number>();
  const tabs = value.map(row => {
    requireShape(isRecord(row) && natural(row.id) && row.id > 0 && !seen.has(row.id) && typeof row.isActive === 'boolean');
    seen.add(row.id);
    const site = siteOf(row.url);
    return { id: row.id, active: row.isActive, site, ...(row.isActive && site && site !== 'about:blank' && !/[a-f\d]{24}/i.test(String(row.url)) ? { url: addressOf(row.url) } : {}) };
  });
  requireShape(tabs.filter(tab => tab.active).length <= 1);
  return tabs;
}
/** The proxy a browser was started with. `at`: its host and port; '' where there is one but its address is not to be shown.
 *  Null: it said it has none. Undefined: it did not say (an older program, or not asked yet). */
export type Proxy = { at: string } | null | undefined;
export function proxyIn({ proxy, launchArguments, profileKeys }: Readonly<Record<string, unknown>>): Proxy {
  if (isRecord(proxy)) {
    // Only a plain host and port get through: a name and password, or the ids in an address of one's own computer, never do.
    const [, host = '', port] = /^(?:[a-z][a-z\d+.-]*:\/\/)?([a-z\d._-]+|\[[a-f\d:.]+\])(?::(\d{1,5}))?\/?$/i.exec(typeof proxy.server === 'string' ? proxy.server : '') ?? [];
    return { at: !host || /[a-f\d]{24}/i.test(host) ? '' : port ? host + ':' + port : host };
  }
  // One set by a launch argument is no `proxy` in the answer, and the argument comes without its value.
  if (Array.isArray(launchArguments) && launchArguments.some(arg => typeof arg === 'string' && /^--?proxy-(?:server|pac-url|auto-detect)\b/.test(arg))) return { at: '' };
  // Firefox can take one from its profile's own preferences, and of those only the key is told.
  if (Array.isArray(profileKeys) && profileKeys.includes('launch.firefoxUserPrefs')) return undefined;
  return proxy === null ? null : undefined;
}
/** The same of a row. Null as well for one that does not run or could not be read: its state says that already. */
export function proxyOf({ available, entry }: Pick<Item, 'available' | 'entry'>): Proxy {
  return available && entry?.session?.state === 'running' && !entry.hold && !entry.error ? entry.proxy : null;
}
export function metadataOf(value: unknown, generation: string) {
  requireShape(isRecord(value) && value.instanceGeneration === generation);
  const { sessionName, checkpointId } = value;
  requireShape(sessionName === undefined || typeof sessionName === 'string');
  requireShape(checkpointId == null || (typeof checkpointId === 'string' && /^cp_[0-9a-f]{32}$/.test(checkpointId)));
  // Without a name of its own the program answers with its inner id: that is no name.
  return { name: sessionName === value.sessionId ? '' : sessionName?.replace(/[a-f\d]{24}/gi, '…') ?? '', checkpoint: !!checkpointId, proxy: proxyIn(value), version: versionIn(value) };
}
/** "143.0.7499.40", or undefined: an older program does not say it. */
function versionIn({ browserFullVersion: full, renderingEngineVersion: engine }: Readonly<Record<string, unknown>>): string | undefined {
  return [full, engine].map(v => typeof v === 'string' ? /\d{1,4}(?:\.\d{1,5}){1,3}/.exec(v)?.[0] : undefined).find(Boolean);
}
export const recordingId = (id: unknown): id is string => typeof id === 'string' && /^rec_[0-9a-f]{48}$/.test(id);
export function recordingOf(value: unknown, generation: string) {
  requireShape(isRecord(value) && value.instanceGeneration === generation && recordingId(value.recordingId) && value.mode === 'events');
  const { state, recordingId: id, eventCount } = value;
  requireShape(natural(eventCount) && (state === 'starting' || state === 'active' || state === 'paused' || state === 'stopping' || state === 'stopped'));
  return { id, state, eventCount } as const;
}
export function filesOf(value: unknown, generation: string) {
  requireShape(isRecord(value) && value.instanceGeneration === generation && Array.isArray(value.artifacts) && value.count === value.artifacts.length);
  return value.artifacts.map(row => {
    requireShape(isRecord(row) && row.state === 'ready' && typeof row.artifactId === 'string' && /^art_[0-9a-f]{32}$/.test(row.artifactId));
    const expires = isoTime(row.expiresAt);
    requireShape(typeof row.name === 'string' && natural(row.size) && expires !== undefined);
    return { id: row.artifactId, name: row.name.replace(/[a-f\d]{24}/gi, '…'), size: row.size, expires };
  });
}

/** The first Board a browser stands on. */
export interface OnBoard { id: string; name: string }
/** One browser of the page: its address and what is known about it now. */
export interface Item extends Address {
  id: string;
  host: ComputerChoice;
  country: string | null;
  entry: Entry | undefined;
  available: boolean;
  tone: 'on' | 'wait' | 'bad' | 'off' | 'soon' | 'unsure';
  /** What needs the person comes first. */
  rank: number;
  state: string;
  site: string;
  time: string;
  board: OnBoard | undefined;
}
/** What a browser of the farm does now. `off`: it does not run. */
export type Doing = 'waits' | 'works' | 'free' | 'failed' | 'off';
/** The agent that works in it now, by the chat it was given to; the browser itself only counts programs that stay connected. */
export const agentIn = (entry: Entry | undefined): AtWork | undefined => {
  const now = atWork();
  return entry && now.size > 0 ? now.get(selection(entry)) : undefined;
};
/** Seconds since somebody else called it, within the last minute: an agent of a chat the page doesn't know pauses between two calls, so
 *  the browser isn't called free that soon. */
export function usedAgo(entry: Entry | undefined): number | undefined {
  if (entry?.used === undefined || entry.checked === undefined || entry.session?.use?.held !== false) return undefined;
  const ago = Math.round((entry.checked - entry.used) / 1000);
  return ago < 60 ? Math.max(1, ago) : undefined;
}
export function doingOf({ available, entry }: Pick<Item, 'available' | 'entry'>): Doing {
  if (!available) return 'off';
  if (entry?.hold || entry?.error) return 'failed';
  const session = entry?.session;
  if (!session || session.state === 'stopped') return 'off';
  if (session.handoff) return 'waits';
  if (agentIn(entry) || usedAgo(entry) !== undefined) return 'works';
  return session.state === 'running' && session.use && !session.use.held && !session.attached ? 'free' : 'works';
}
const ORDER: Readonly<Record<Doing, number>> = { waits: 0, failed: 1, works: 2, free: 3, off: 4 };
/** One order for the menu, the wall and the list: what waits first, then by name and number, so nothing jumps about. */
export const byDoing = (a: Pick<Item, 'available' | 'entry' | 'computer' | 'index'>, b: Pick<Item, 'available' | 'entry' | 'computer' | 'index'>) =>
  ORDER[doingOf(a)] - ORDER[doingOf(b)] || a.computer.name.localeCompare(b.computer.name) || a.index - b.index;

/** The job a browser was started for: its name without the number that starting several puts behind it. */
export const jobOf = (row: Pick<Item, 'entry'>) => row.entry?.name?.replace(/-\d+$/, '') ?? '';

/** Unused this long, a browser counts as forgotten: an agent between two steps is not. */
export const IDLE_SECONDS = 600;
export const isIdle = (row: Pick<Item, 'available' | 'entry'>) => doingOf(row) === 'free' && (row.entry?.session?.use?.unused ?? 0) >= IDLE_SECONDS;

/** Whether somebody else used a browser after this page's own last request to it (`ours`). `unused` in seconds, read at `checked`. */
export const usedSince = (unused: number, checked: number, ours: number) => checked - unused * 1000 > ours + 5000;

/** The tab and site a browser shows: a picture belongs to them. */
export function pageOf(tabs: readonly Tab[] | undefined): string {
  const open = tabs?.find(tab => tab.active);
  return open ? open.id + ' ' + open.site : '';
}

/** A free browser gets new pictures for this long after somebody else used it. */
const FRESH_FOR = 10 * 60_000;
/** Whether a new still picture of a browser is due. Asking for one counts as use, also when it is refused. So a free browser gets
 *  them only for ten minutes after its last use, and later when another page opens or the person points at it: it must still stop by
 *  itself when it is forgotten, at most ten minutes late. */
export function stillDue({ doing, pointed, changed, wrong, kept, used, tried }: {
  doing: Doing; pointed: boolean;
  /** Another page was opened since the last try. */ changed: boolean;
  /** The picture shows another page than the one named, and no try failed since. */ wrong: boolean;
  /** The person had this page to themselves: it gives no picture until another one opens. */ kept: boolean;
  /** When somebody else last used it. */ used: number | undefined; tried: number | undefined;
}, now: number): boolean {
  if (doing !== 'works' && doing !== 'free') return false;
  if (tried !== undefined && now - tried <(changed ? 2000 : kept ? 30_000 : pointed ? 3000 : 10_000)) return false;
  return changed || wrong || pointed || doing === 'works' || (used !== undefined && now - used < FRESH_FOR);
}

/** The numbers worth asking on one computer: four, and four more for as long as one of the last four is not stopped. */
export function numbersToAsk(stateAt: (index: number) => 'on' | 'off' | undefined, step = 4, most = 32): number[] {
  let top = step;
  while (top < most && Array.from({ length: step }, (_, i) => top - i).some(n => stateAt(n) === 'on')) top += step;
  return Array.from({ length: top }, (_, i) => i + 1);
}

/** The lowest number where nothing is known to run, for a question that starts nothing. With all of them in use, the first. */
export function freeNumber(rows: readonly Item[]): number {
  const used = new Set(rows.filter(row => row.entry?.session?.state !== 'stopped').map(row => row.index));
  let index: number = BOARD_BROWSER_IDS[0];
  while (used.has(index)) index++;
  return validIndex(index) ? index : BOARD_BROWSER_IDS[0];
}

/** The web addresses in a pasted list, each once, and the lines that are none. */
export function addressList(text: string): { urls: string[]; wrong: string[] } {
  const urls = new Set<string>();
  const wrong: string[] = [];
  for (const word of text.split(/[\s,]+/).filter(Boolean)) {
    const url = typedUrl(word);
    if (url) urls.add(url); else wrong.push(word);
  }
  return { urls: [...urls], wrong };
}

/** The kept sign-ins a name stands for. The browser program takes an id from the caller, so the same name on the same
 *  computer always opens the same ones, and nothing has to be stored for it. */
export async function keptId(name: string): Promise<string> {
  const sum = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('hub:' + name.trim().toLowerCase()));
  return 'cp_' + Array.from(new Uint8Array(sum).slice(0, 16), n => n.toString(16).padStart(2, '0')).join('');
}

/** A computer's memory in bytes, or null when it does not say. */
export interface Memory { used: number; total: number }
export function memoryOf(raw: unknown): Memory | null {
  const memory = isRecord(raw) && isRecord(raw.data) && isRecord(raw.data.memory) ? raw.data.memory : null;
  return memory && natural(memory.usage) && natural(memory.total) && memory.total > 0 ? { used: memory.usage, total: memory.total } : null;
}
/** What one browser takes with a page or two open, in bytes: nine of them took 11.7 GB on 29 December. */
export const EACH = 1.3 * 1024 ** 3;
/** Less left than these browsers take, or less than a tenth. */
export const memoryTight = ({ used, total }: Memory, more = 1) => total - used < Math.max(more * EACH, total / 10);

/** Runs plans one after the other on each server and on four servers at most at the same time. Once `run` says false, the
 *  other plans of that server are skipped. `run` gets the number of browsers planned before this one. */
export async function byServer<P extends { computer: Pick<Machine, 'server_name'>; count: number }>(plans: readonly P[], run: (plan: P, before: number) => Promise<boolean>, skip: (plan: P) => void) {
  const servers = new Map<string, { plan: P; before: number }[]>();
  let before = 0;
  for (const plan of plans) {
    const row = { plan, before };
    const there = servers.get(plan.computer.server_name);
    if (there) there.push(row); else servers.set(plan.computer.server_name, [row]);
    before += plan.count;
  }
  const queue = servers.values();
  const worker = async () => {
    for (const line of queue) {
      let well = true;
      for (const row of line) {
        if (well) well = await run(row.plan, row.before); else skip(row.plan);
      }
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
}

/** The part of an agent's address a person can remember. */
export const address = (index: number) => 'cdp-' + index;
/** What a person types into the address line: a name without https:// gets it. */
export const typedUrl = (text: string) => {
  const value = text.trim();
  if (!value) return undefined;
  return outsideUrl(/^[a-z][a-z\d+.-]*:\/\//i.test(value) ? value : 'https://' + value)?.url;
};

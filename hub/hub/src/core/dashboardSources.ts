// dashboardSources.ts: where the values of a dashboard's tiles come from (kit/tiles/tile.read.ts TileSources): the Hub's own
// reads, one chosen computer's readings, and the person's own data (ownData.ts).
//
// Contract, in plain words:
//   - Only what the given tiles name is read (needsOf), and only while the page is seen. The computers, the Bots, the unread
//     counts are the Hub's shared reads: a dashboard sends no second one for them.
//   - A value is said only when its read answered. A count over computers of which some did not answer carries `part`, and
//     a count nothing is known about is a trouble, never 0.
//   - A failed refresh keeps the last value with its time (`late`).
//   - It names no page address but the Hub's own public ones, and nothing here changes anything.
import { useMemo, useSyncExternalStore } from 'react';
import { useQueries } from '@tanstack/react-query';
import { compareNatural } from '../kit/lang';
import { makeT } from '../kit/strings';
import rowWords from '../kit/data/ComputerRow.strings.en.json';
import { ACTIONS, type ActionId, type OwnEntry, type StateWord, type Tile } from '../kit/theme/v3/tiles';
import { shownOf } from '../kit/tiles/example.read';
import { ownOf, type HubButton, type HubFigure, type HubRow, type HubWord, type Reading, type TileSources, type Trouble } from '../kit/tiles/tile.read';
import type { HubError } from './api';
import { botKeyOf, useDashboardBots } from './bots';
import { computerDisplayState, computerSel, type ComputerDisplayState } from './computer';
import { commerceRoutes } from './commerce';
import type { ActionTarget, DashboardActions } from './dashboardActions';
import words from './dashboardSources.strings.en.json';
import { buildPortUrl } from './hosts';
import { mailSummary, onMailSummary, refreshMailSummary } from './mail-summary';
import { notificationListRoute, notificationRow, notificationSummary, onNotificationSummary } from './notifications';
import { goneFor, troubleOf, useOwnComputers, useOwnData, type OwnConnection, type OwnConnections } from './ownData';
import { useComputersAll, type ComputerWire } from './power';
import { programModel, type Row as ProgramRow, type StateKey } from './program-model';
import { programRoutes } from './programs';
import { defineQuery, prefix, queryClient, useCore } from './query';
import { api } from './api';
import { capture, type Target } from './ctx';
import { isPlainRecord, isoTime } from './shape';
import { computerStatsRoute } from './sharedReads';

const t = makeT(words);
const row = makeT(rowWords);
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const obj = (v: unknown): Record<string, unknown> => (isPlainRecord(v) ? v : {});
const text = (v: unknown): string => (typeof v === 'string' ? v : '');

const REFRESH_MS = 30_000;

/** Which of the Hub's reads the tiles need. */
export interface Needs {
  computers: boolean;
  bots: boolean;
  mail: boolean;
  unread: boolean;
  notices: boolean;
  balance: boolean;
  /** Own data entries of the shape `computer` whose use, and whose programs, are shown. */
  stats: ReadonlySet<string>;
  programs: ReadonlySet<string>;
}
export function needsOf(tiles: readonly Tile[]): Needs {
  const hub = new Set<string>();
  const stats = new Set<string>();
  const programs = new Set<string>();
  const visit = (v: unknown): void => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!isPlainRecord(v)) return;
    if (typeof v.hub === 'string') hub.add(v.hub);
    if (v.do === 'bot.write') hub.add('bots');
    if (typeof v.computer === 'string' && typeof v.reads === 'string') ofComputer(v.computer, v.reads);
    // A `computers` tile: every row's computer, the same values of each.
    if (Array.isArray(v.rows) && Array.isArray(v.reads)) {
      for (const row of v.rows) for (const what of v.reads) if (isPlainRecord(row) && typeof row.computer === 'string' && typeof what === 'string') ofComputer(row.computer, what);
    }
    Object.values(v).forEach(visit);
  };
  const ofComputer = (id: string, what: string): void => {
    if (what.startsWith('programs')) programs.add(id);
    else if (what !== 'state') stats.add(id);
  };
  visit(tiles);
  const any = (...names: string[]) => names.some((n) => hub.has(n));
  return {
    computers: any('computers', 'computers.all', 'computers.running'), bots: any('bots', 'bots.all', 'bots.waiting'), mail: any('mail.unread'),
    unread: any('notifications.unread'), notices: any('notifications'), balance: any('account.balance'), stats, programs,
  };
}

const balanceQuery = defineQuery(commerceRoutes.balancesRoute, {
  // The API's amount in dollars, a number or its text; absent is unknown, never 0.
  select: (r): number | null => {
    const g = obj(obj(r).data).general_balance;
    const n = typeof g === 'string' && g.trim() !== '' ? Number(g) : g;
    return num(n);
  },
  staleTime: 60_000,
});
const noticesQuery = defineQuery(notificationListRoute, {
  input: () => ({ query: { limit: 20 } }),
  select: (r) => {
    const list = obj(r).data;
    if (!Array.isArray(list)) throw new Error('notices: not a list');
    return list.map((n) => notificationRow(n));
  },
  staleTime: REFRESH_MS,
});

/** The use of one computer from its stats answer. A part that is missing stays missing. */
export function usageOfStats(raw: unknown): { cpu: number | null; memory: { used: number; most: number } | null; disk: { used: number; most: number } | null } {
  const x = obj(obj(raw).data);
  const pair = (v: unknown) => {
    const o = obj(v);
    const used = num(o.usage), most = num(o.total);
    return used !== null && most !== null && most > 0 ? { used, most } : null;
  };
  return { cpu: num(obj(x.cpu).current_usage_percent), memory: pair(x.memory), disk: pair(obj(x.disk).root) };
}

const COMPUTER_STATE: Record<ComputerDisplayState, StateWord | undefined> = { running: 'fine', starting: undefined, stopped: undefined, paused: undefined, failed: 'down', gone: 'down', reinstalled: 'look', attention: 'look' };
/** The same for one computer that was chosen and does not run (ownData.ts); it stands alone, so paused asks for a look. */
const NOT_ON: Record<Extract<Trouble, { w: 'notOn' }>['state'], StateWord | null> = { starting: null, paused: 'look', failed: 'down', reinstalled: 'look', unknown: 'look' };
function computerRow(c: ComputerWire): HubRow {
  const id = text(c.id), name = text(c.name);
  const state = computerDisplayState(c.status);
  const tone = COMPUTER_STATE[state];
  return { id, name, ...(tone ? { state: tone } : {}), word: row(`state.${state === 'attention' ? 'unknown' : state}`), to: `/computers?sel=${encodeURIComponent(computerSel({ id, name }))}` };
}
const isFault = (c: ComputerWire): boolean => { const s = computerDisplayState(c.status); return s === 'failed' || s === 'gone' || s === 'reinstalled'; };

function programWord(state: StateKey): { word: string; state?: StateWord } {
  switch (state) {
    case 'running': return { word: t('program.running'), state: 'fine' };
    case 'starting': return { word: t('program.starting') };
    case 'stopping': return { word: t('program.stopping') };
    case 'fatal': case 'restarting': case 'ended': case 'failed': return { word: t('program.fault'), state: 'down' };
    case 'unknown': return { word: t('program.unknown'), state: 'look' };
    default: return { word: t('program.stopped') };
  }
}

/** The parts of a query's result a reading is made of. */
interface Asked<V> { data: V | undefined; error: HubError | null | unknown; isError: boolean; dataUpdatedAt: number }
/** A query as a tile reads it: loading, its value, its last value with why the newest try failed, or why there is none. */
export function readingOf<V>(q: Asked<V>): Reading<V> {
  const why = q.isError ? troubleOf(q.error, false) : null;
  if (q.data !== undefined) return { s: 'ok', v: q.data, at: q.dataUpdatedAt, ...(why ? { late: why } : {}) };
  return why ? { s: 'no', why } : { s: 'loading' };
}
export function mapReading<V, W>(r: Reading<V>, f: (v: V) => W | null, none: Trouble = { w: 'unreachable' }): Reading<W> {
  if (r.s !== 'ok') return r;
  const v = f(r.v);
  return v === null ? { s: 'no', why: none } : { ...r, v };
}
const count = (v: number, most?: number): HubFigure => ({ v, form: { as: 'number', unit: '' }, ...(most !== undefined ? { most } : {}) });

export interface DashboardData {
  sources: TileSources;
  /** Whether this tile shows an example now, and so offers nothing to press. */
  showsExample: (tile: Tile) => boolean;
  /** Reads these own data entries again now. */
  again: (own: readonly string[]) => void;
  /** What a button of this entry works on now, or null when it cannot be carried out. `held`: for settling the change that
   *  holds it, while nothing can be pressed. */
  targetOf: (own: string, act: ActionId, held?: boolean) => ActionTarget | null;
}

/** What the person put behind the entries: read, on its way, or not to be read just now. */
export type Behind = 'read' | 'loading' | 'failed';

/** The example an entry shows, or null: the one place that decides it. Only while nothing was ever connected to the entry. What
 *  is connected now counts as connected, of whatever shape and however it answers, and so does what was removed again
 *  (`everConnected`, the entries' ids). Before that is read, nothing is known to be unconnected. */
export function exampleOf(entry: OwnEntry | undefined, connections: OwnConnections, everConnected: readonly string[], behind: Behind): Exclude<NonNullable<OwnEntry['example']>, 'none'> | null {
  if (!entry || behind !== 'read' || connections[entry.id] !== undefined || everConnected.includes(entry.id)) return null;
  return entry.example === undefined || entry.example === 'none' ? null : entry.example;
}
const NEVER: readonly string[] = [];

/** Everything a dashboard's tiles read. `open`: the Hub address of a destination, or null (the host knows the pages).
 *  `shown`: how a button's last press ended and what holds it (dashboardActions.ts); this file never carries one out.
 *  `behind`: whether `connections` is read already; until then an entry is on its way, never "not connected".
 *  `everConnected`: the entries something was connected to at any time, also when it was removed (exampleOf). */
export function useDashboardSources(tiles: readonly Tile[], own: readonly OwnEntry[], connections: OwnConnections, open: (destination: string) => string | null, shown: DashboardActions['shown'] = () => ({}), behind: Behind = 'read', everConnected: readonly string[] = NEVER): DashboardData {
  const s = useCore();
  const signedIn = s.account !== null && !s.loggingOut;
  const needs = useMemo(() => needsOf(tiles), [tiles]);
  const used = useMemo(() => { const ids = new Set(tiles.flatMap(ownOf)); return own.filter((e) => ids.has(e.id)); }, [tiles, own]);
  const chosen = used.filter((e) => connections[e.id] !== undefined);

  const all = useComputersAll({ enabled: signedIn && needs.computers });
  const find = useOwnComputers(signedIn && chosen.length > 0);
  const { read: bots, off, again: botsAgain } = useDashboardBots(signedIn && needs.bots);
  // Every Bot, not only those that may wait: one on a computer that is off is missing from it.
  const everyBot: typeof bots = off && bots.s === 'ok' ? { ...bots, part: true } : bots;
  // Listening starts the mail poller, so only a tile that shows the count listens.
  const mail = useSyncExternalStore((l) => (needs.mail ? onMailSummary(l) : () => undefined), mailSummary, mailSummary);
  const unread = useSyncExternalStore((l) => (needs.unread ? onNotificationSummary(() => l()) : () => undefined), () => (needs.unread ? notificationSummary() : null), () => null);
  const notices = noticesQuery.use(undefined, { enabled: signedIn && needs.notices, refetchInterval: 60_000 });
  const balance = balanceQuery.use(undefined, { enabled: signedIn && needs.balance, refetchInterval: 300_000 });
  const data = useOwnData(used, connections, find);

  // The chosen computers' use and programs, each read once however many tiles show it.
  const computerOf = (entry: string): { target: Target } | { r: Reading<never> } => {
    const e = used.find((x) => x.id === entry);
    const c = connections[entry];
    if (!e) return { r: { s: 'no', why: { w: 'gone' } } };
    if (c?.shape !== 'computer') return { r: { s: 'no', why: { w: 'connect', id: entry, says: e.says, shape: e.shape } } };
    const at = find(c.computer);
    if ('target' in at) return at;
    return { r: at.why === 'loading' ? { s: 'loading' } : { s: 'no', why: goneFor(at.why, e) } };
  };
  const targets = (ids: ReadonlySet<string>): Target[] => {
    const out = new Map<string, Target>();
    for (const id of ids) { const c = computerOf(id); if ('target' in c) out.set(c.target.container.id, c.target); }
    return [...out.values()];
  };
  const statTargets = targets(needs.stats);
  const programTargets = targets(needs.programs);
  // A program a button is for: its computer's programs tell its name and whether it runs.
  for (const e of used) {
    const c = connections[e.id];
    if (e.shape !== 'program' || c?.shape !== 'program') continue;
    const at = find(c.computer);
    if ('target' in at && !programTargets.some((x) => x.container.id === c.computer)) programTargets.push(at.target);
  }
  const reads = useQueries({
    queries: [
      ...statTargets.map((x) => ({ kind: 'stats', x, get: (ctx: ReturnType<typeof capture>, signal: AbortSignal) => api(computerStatsRoute, { params: { id: x.container.id }, ctx, signal }) })),
      ...programTargets.map((x) => ({ kind: 'programs', x, get: (ctx: ReturnType<typeof capture>, signal: AbortSignal) => api(programRoutes.overview, { target: x, ctx, signal }) })),
    ].map(({ kind, x, get }) => ({
      queryKey: [...prefix(s), 'dashboard', kind, x.container.id],
      queryFn: ({ signal }: { signal: AbortSignal }): Promise<unknown> => get(capture(x), signal),
      enabled: signedIn,
      staleTime: REFRESH_MS / 2,
      refetchInterval: REFRESH_MS,
      retryOnMount: false,
    })),
  });
  const statsAt = (id: string) => reads[statTargets.findIndex((x) => x.container.id === id)];
  const programsAt = (id: string) => reads[statTargets.length + programTargets.findIndex((x) => x.container.id === id)];

  // The computers as one reading: their rows, and whether some may be missing.
  const listed: Reading<readonly ComputerWire[]> = all.rows === null
    ? (all.failed ? { s: 'no', why: troubleOf(all.error, false) ?? { w: 'unreachable' } } : { s: 'loading' })
    : { s: 'ok', v: all.rows, ...(all.failed ? { late: troubleOf(all.error, false) ?? { w: 'unreachable' } } : {}), ...(all.more || all.capped ? { part: true as const } : {}) };

  const sources: TileSources = {
    own: data.values,
    page: data.page,
    number: (what) => {
      switch (what) {
        case 'computers.all': return mapReading(listed, (rows) => count(rows.length));
        case 'computers.running': return mapReading(listed, (rows) => count(rows.filter((c) => computerDisplayState(c.status) === 'running').length, rows.length));
        case 'bots.all': return mapReading(everyBot, (b) => count(b.length));
        case 'bots.waiting': return mapReading(bots, (b) => count(b.filter((x) => x.waits).length, b.length));
        case 'mail.unread': {
          const n = mail.data === null ? null : num(obj(mail.data).unread_total);
          if (n !== null) return { s: 'ok', v: count(n), ...(mail.error ? { late: troubleOf(mail.error, false) ?? { w: 'unreachable' } } : {}) };
          return mail.data === null && !mail.error ? { s: 'loading' } : { s: 'no', why: (mail.error && troubleOf(mail.error, false)) ?? { w: 'unreachable' } };
        }
        case 'notifications.unread':
          return unread ? { s: 'ok', v: { ...count(unread.unread_count), ...(unread.is_capped ? { atLeast: true as const } : {}) } } : { s: 'loading' };
        case 'account.balance': return mapReading(readingOf(balance), (v) => (v === null ? null : { v, form: { as: 'money', unit: 'USD' } }));
      }
    },
    list: (what) => {
      if (what === 'computers') return mapReading(listed, (rows) => rows.map(computerRow));
      if (what === 'bots') {
        // Those that wait for the person first; the rest by name.
        return mapReading(everyBot, (b) => [...b].sort((x, y) => Number(y.waits) - Number(x.waits) || compareNatural(x.name, y.name)).map((x): HubRow => ({
          id: x.key, name: x.name, state: x.waits ? 'look' : 'fine', ...(x.asks ? { small: x.asks } : {}), ...(x.waits ? { word: t('bot.waits') } : { word: '' }), to: `/bots?sel=${encodeURIComponent(x.key)}`,
        })));
      }
      return mapReading(readingOf(notices), (rows) => rows.map((n): HubRow => {
        const at = isoTime(n.at) === undefined ? NaN : Date.parse(n.at!);
        const state: StateWord | undefined = n.severity === 'ERROR' ? 'down' : n.severity === 'WARNING' ? 'look' : undefined;
        return { id: n.id, name: n.title, ...(state ? { state, word: '' } : {}), ...(Number.isNaN(at) ? {} : { at }), to: `/notifications?sel=${encodeURIComponent(n.id)}` };
      }));
    },
    state: (what) => {
      if (what === 'computers') {
        return mapReading(listed, (rows): HubWord => {
          const bad = rows.filter(isFault).length;
          return bad > 0 ? { state: 'down', says: t('computers.fault', { count: bad }) } : { state: 'fine', says: t('computers.fine', { count: rows.length }) };
        });
      }
      return mapReading(bots, (b): HubWord => {
        const n = b.filter((x) => x.waits).length;
        return n > 0 ? { state: 'look', says: t('bots.waits', { count: n }) } : { state: 'fine', says: t('bots.fine') };
      });
    },
    computerNumber: (id, what) => {
      const c = computerOf(id);
      if ('r' in c) return c.r;
      if (what === 'programs.running' || what === 'programs.failed') {
        const q = programsAt(c.target.container.id);
        if (!q) return { s: 'loading' };
        // The person's own programs: Hoody's are not theirs to count.
        return mapReading(readingOf<unknown>(q), (raw) => {
          const mine = programModel(raw)?.rows.filter((r) => r.scope !== 'system');
          if (!mine) return null;
          if (what === 'programs.running') return count(mine.filter((r) => r.state === 'running').length, mine.length);
          // Which ones: a person who reads that one failed asks for its name first.
          const failed = mine.filter((r) => r.attention);
          return { ...count(failed.length, mine.length), names: failed.map((r) => r.name) };
        });
      }
      const q = statsAt(c.target.container.id);
      if (!q) return { s: 'loading' };
      return mapReading(readingOf<unknown>(q), (raw): HubFigure | null => {
        const use = usageOfStats(raw);
        if (what === 'cpu') return use.cpu === null ? null : { v: use.cpu, form: { as: 'percent', unit: '' }, most: 100 };
        const p = what === 'memory' ? use.memory : use.disk;
        return p && { v: p.used, form: { as: what === 'memory' ? 'memory' : 'bytes', unit: '' }, most: p.most };
      });
    },
    computerList: (id) => {
      const c = computerOf(id);
      if ('r' in c) return c.r;
      const q = programsAt(c.target.container.id);
      if (!q) return { s: 'loading' };
      return mapReading(readingOf<unknown>(q), (raw) => {
        const model = programModel(raw);
        // In the model's order: what is broken first, so a short list never leaves it out.
        return model && model.rows.filter((r) => r.scope !== 'system').map((r): HubRow => ({ id: r.key, name: r.name, ...programWord(r.state) }));
      });
    },
    computerState: (id) => {
      const c = computerOf(id);
      if ('target' in c) return { s: 'ok', v: { state: 'fine', word: row('state.running') } };
      // A computer that does not run is this tile's answer, not a trouble of it.
      const why = c.r.s === 'no' ? c.r.why : null;
      if (why?.w === 'asleep') return { s: 'ok', v: { state: 'down', word: row('state.stopped'), says: why.computer } };
      if (why?.w === 'notOn') return { s: 'ok', v: { state: NOT_ON[why.state], word: row(`state.${why.state}`), says: why.computer } };
      return c.r;
    },
    // Filled in below.
    button: () => ({ s: 'loading' }),
    open,
    example: (id) => exampleOf(used.find((e) => e.id === id), connections, everConnected, behind),
  };

  const programOf = (c: Extract<OwnConnection, { shape: 'program' }>): Reading<ProgramRow> => {
    const q = programsAt(c.computer);
    if (!q) return { s: 'loading' };
    return mapReading(readingOf<unknown>(q), (raw) => programModel(raw)?.rows.find((r) => r.id === c.program && r.scope !== 'temporary') ?? null, { w: 'gone' });
  };
  // Until it is read what stands behind the entries, none of them can say what it lacks.
  const notRead: Reading<never> | null = behind === 'read' ? null : behind === 'loading' ? { s: 'loading' } : { s: 'no', why: { w: 'unread' } };
  // A button and what it stands for. It only says so: carrying it out is dashboardActions.ts, from a press.
  sources.button = (id, act) => {
    const e = used.find((x) => x.id === id);
    const c = connections[id];
    if (!e) return { s: 'no', why: { w: 'gone' } };
    // What was chosen counts for the shape it was chosen for, and a button only takes the shape it is for.
    if (!c || c.shape !== e.shape || c.shape !== ACTIONS[act]) return { s: 'no', why: { w: 'connect', id, says: e.says, shape: e.shape } };
    const pressed = shown(id, act, c);
    const ok = (b: HubButton): Reading<HubButton> => ({ s: 'ok', v: { ...b, ...pressed } });
    const at = find(c.computer);
    if ('why' in at) {
      if (at.why === 'loading') return { s: 'loading' };
      // Off: it can be started and looked at, nothing else. On its way or on a reinstalled server there is nothing to start.
      if (at.why.w === 'asleep' || at.why.w === 'notOn') {
        const { computer: name, to } = at.why;
        if (act === 'computer.start') return ok({ name, can: at.why.w === 'asleep' || at.why.state === 'paused' || at.why.state === 'failed' });
        if (act === 'computer.open' && to) return ok({ name, to, can: true });
        // Its last press still says how it ended: a restart is over when the computer is back.
        if ((pressed.last || pressed.held) && (act === 'computer.restart' || act === 'computer.stop')) return ok({ name, can: false });
      }
      return { s: 'no', why: goneFor(at.why, e) };
    }
    const sel = encodeURIComponent(at.sel);
    const { project, container } = at.target;
    switch (act) {
      case 'computer.open': return ok({ name: at.name, to: `/computers?sel=${sel}`, can: true });
      case 'computer.desktop': return ok({ name: at.name, to: `/computers?sel=${sel}&tab=desktop`, can: true });
      case 'computer.files': return ok({ name: at.name, to: `/files?computer=${sel}`, can: true });
      case 'computer.terminal': {
        const url = buildPortUrl(project, container, 'terminal', 1);
        return ok({ name: at.name, ...(url ? { url } : {}), can: url !== '' });
      }
      case 'computer.start': return ok({ name: at.name, can: false });
      case 'computer.stop': case 'computer.restart': return ok({ name: at.name, can: true });
      case 'page.open': {
        const p = data.page(id);
        return p.s !== 'ok' ? p : ok({ name: c.shape === 'page' ? c.path : '', computer: at.name, url: p.v.url, can: true });
      }
      case 'program.start': case 'program.stop': case 'program.restart': {
        if (c.shape !== 'program') return { s: 'no', why: { w: 'gone' } };
        const p = programOf(c);
        if (p.s !== 'ok') return p.s === 'no' ? { s: 'no', why: goneFor(p.why, e) } : p;
        const op = act === 'program.start' ? 'start' : act === 'program.stop' ? 'stop' : 'restart';
        return ok({ name: p.v.name, computer: at.name, can: p.v.can[op] });
      }
      case 'bot.write': {
        if (c.shape !== 'bot') return { s: 'no', why: { w: 'gone' } };
        const key = botKeyOf(c.computer, c.realm, c.bot);
        // Some computers did not answer: a Bot that is not in the list may be on one of them.
        const b = mapReading(bots, (all) => all.find((x) => x.key === key) ?? null, bots.s === 'ok' && bots.part ? { w: 'unreachable' } : goneFor({ w: 'gone' }, e));
        return b.s !== 'ok' ? b : ok({ name: b.v.name, to: `/bots?sel=${encodeURIComponent(key)}`, can: true });
      }
      case 'script.run': return ok({ name: c.shape === 'script' ? c.path.replace(/^\//, '') : '', computer: at.name, can: true });
    }
  };
  if (notRead) {
    const none = () => notRead;
    Object.assign(sources, { own: none, page: none, computerNumber: none, computerList: none, computerState: none, button: none } satisfies Partial<TileSources>);
  }
  const targetOf = (id: string, act: ActionId, held = false): ActionTarget | null => {
    const connection = connections[id];
    const b = sources.button(id, act);
    if (!connection || b.s !== 'ok' || b.v.to || b.v.url || (held ? !b.v.held : !b.v.can || b.v.held)) return null;
    const at = find(connection.computer);
    const p = connection.shape === 'program' ? programOf(connection) : null;
    return { connection, target: 'target' in at ? at.target : null, ...(p?.s === 'ok' && p.v.range ? { range: true } : {}) };
  };

  const again = (ids: readonly string[]): void => {
    data.again(ids);
    // Nothing of the person's own: the tile showed the Hub's reads.
    if (ids.length === 0) {
      if (all.failed) all.retry();
      if (notices.isError) void notices.refetch();
      if (balance.isError) void balance.refetch();
      if (needs.mail && mail.error) refreshMailSummary();
      if (needs.bots) botsAgain();
      return;
    }
    for (const id of ids) {
      const c = computerOf(id);
      if ('target' in c) void queryClient.refetchQueries({ predicate: (q) => q.queryKey[4] === 'dashboard' && q.queryKey[6] === c.target.container.id && q.state.fetchStatus === 'idle' });
      else if (all.failed) all.retry();
    }
  };
  return { sources, showsExample: (tile) => shownOf(tile, sources).example, again, targetOf };
}

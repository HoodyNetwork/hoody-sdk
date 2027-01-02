// The computer's time zone: the one its Schedules program (hoody-cron) says it keeps, and the one change of it. Not the
// person's own zone, which Bots and agents count in: that one is never read or written here.
import { coreSource, defineRoute, type HeldChange, type SourceTable } from '@core';
import { clockText, offsetText, zoneOffset, zoneToday } from '@kit';
import { targetOf, type Subject } from '../data';
import { routes } from '../routes';

export const ZONE_LOCK = 'computer.timezone';

export const zoneRoutes = Object.freeze({
  info: defineRoute({ method: 'GET', path: '/api/v1/cron/info', scope: 'kit', kit: 'cron', index: 1 }),
  set: defineRoute({ method: 'PUT', path: '/api/v1/cron/timezone', scope: 'kit', kit: 'cron', index: 1, body: ['timezone'], codes: ['INVALID_TIMEZONE'],
    // It answers after the agent has moved its timers, which may have to wake up for it: up to 25 seconds.
    timeoutMs: 40_000 }),
});

const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** `zone` null: the system does not name it, and its offset alone is known. `can`: the program is new enough to change it. */
export interface ZoneState { computer: string; zone: string | null; offset: number; can: boolean }

/** An answer without an offset is no answer: it throws, and the read shows as failed. */
export function zoneStateOf(raw: unknown, computer: string): ZoneState {
  const d = rec(raw);
  if (typeof d.utc_offset_seconds !== 'number') throw new Error('info without an offset');
  return {
    computer,
    zone: typeof d.timezone === 'string' && d.timezone ? zoneToday(d.timezone) : null,
    offset: d.utc_offset_seconds,
    can: Array.isArray(d.features) && d.features.includes('set_timezone'),
  };
}

/** "Europe/Paris", or "UTC+1" where the system does not name its zone. */
export const zoneName = (z: Pick<ZoneState, 'zone' | 'offset'>): string => z.zone ?? offsetText(z.offset);
/** What the computer's clock shows: by its zone, which summer time may have moved since it was read, else by its own offset, as this
 *  browser may not know the zone. */
export const zoneClock = (z: Pick<ZoneState, 'zone' | 'offset'>, now: number): string => clockText((z.zone ? zoneOffset(z.zone, now) : null) ?? z.offset, now);

/** A lost change is shown by a fresh read of that computer that names the zone asked for. Another zone proves nothing. */
export function zoneProved(identity: unknown, answers: readonly (readonly unknown[])[]): 'applied' | undefined {
  const i = rec(identity);
  const read = (answers[0] ?? []).map(rec).filter((a) => a.computer === i.computer).at(-1);
  return read && typeof i.zone === 'string' && read.zone === i.zone ? 'applied' : undefined;
}

export interface ZoneVars extends Subject { zone: string }

/** What Save answered of the agent's timers: those that may ring at the wrong time, and whether there can be more. */
export interface TimersLeft { names: string[]; more: boolean }
export const timersLeftOf = (raw: unknown): TimersLeft => {
  const d = rec(raw);
  return { names: Array.isArray(d.timers_left) ? d.timers_left.filter((n): n is string => typeof n === 'string') : [], more: d.timers_unread === true };
};

/** The commands a new zone moves: how many have a set hour, and the names of those that run only once. `all` off: not every entry was read. */
export interface Moving { fixed: number; once: string[]; all: boolean }
const TIMER = /^sh \/\S*\/\.hoody\/timers\/[a-z0-9][a-z0-9-]{0,31}-[0-9a-f]{12}\/timer\.sh run$/;
const ONCE = /^\d+ \d+ \d+ \d+ \*$/;
/** An hour of the clock: named, listed, a range or steps in one, or a word for midnight. */
const HOUR = /^(?:\S+\s+\d[\d,/-]*\s|@(?:daily|midnight|weekly|monthly|yearly|annually)$)/;
/** Its name; without one its program, and where the first word is not plainly one (it can hold a key) its schedule. */
function calledOf(e: Record<string, unknown>): string {
  const name = typeof e.name === 'string' ? e.name.trim() : '';
  const program = (typeof e.command === 'string' ? e.command : '').trim().split(/\s+/)[0]!;
  const last = /[:@$'"`=]/.test(program) ? '' : program.replace(/^.*\//, '');
  return name || (/^[A-Za-z0-9._+-]{1,40}$/.test(last) ? last : String(e.schedule).trim());
}
export function movingOf(raw: unknown): Moving {
  const d = rec(raw);
  const rows = (Array.isArray(d.entries) ? d.entries : []).map(rec);
  const mine = rows.filter((e) => e.enabled !== false && e.expired !== true && !e.tz_override && typeof e.schedule === 'string'
    && HOUR.test(e.schedule.trim()) && !TIMER.test(typeof e.command === 'string' ? e.command : ''));
  // A command that runs once is one day of one month with an end; its line alone is one of every year.
  const once = mine.filter((e) => typeof e.expires_at === 'string' && ONCE.test((e.schedule as string).trim()));
  // What the service itself could not read: users, and job lines it cannot split into a time and a command.
  const unread = (Array.isArray(d.unreadable_users) ? d.unreadable_users.length : 0) + (Number(d.job_lines) || 0);
  return { fixed: mine.length, once: once.map(calledOf), all: typeof d.total === 'number' && d.total <= rows.length && unread === 0 };
}

export const zoneTable: SourceTable = {
  reads: {
    moving: { route: routes.cronEntries, input: (p: Subject) => ({ target: targetOf(p), query: { page: 1, limit: 200 } }), select: movingOf, staleTime: 0 },
    zone: { route: zoneRoutes.info, input: (p: Subject) => ({ target: targetOf(p) }), select: (raw, p: Subject): ZoneState => zoneStateOf(raw, p.id), staleTime: 0 },
  },
  changes: {
    set: {
      route: zoneRoutes.set,
      input: (v: ZoneVars) => ({ target: targetOf(v), body: { timezone: v.zone } }),
      select: timersLeftOf,
      reads: ['zone'],
      lock: ZONE_LOCK,
      lockKey: (v: ZoneVars) => ({ computer: v.id }),
      identity: (v: ZoneVars) => ({ computer: v.id, zone: v.zone }),
      // A computer is the same computer in every realm view.
      acrossRealms: true,
      proves: zoneProved,
    },
  },
};

const source = coreSource('computers', zoneTable);
export const useZone = (x: Subject, enabled: boolean) => source.useQuery<ZoneState, Subject>('zone', x, { enabled: enabled && !!(x.id && x.project && x.server) });
/** `unread`: the commands could not be read, which is not "none"; `again` asks once more. `reading`: an answer is on its way, and the one
 *  from before it (the drawer was open earlier) may miss a command made since. */
export function useMoving(x: Subject, enabled: boolean): { moving: Moving | undefined; unread: boolean; reading: boolean; again: () => void } {
  const q = source.useQuery<Moving, Subject>('moving', x, { enabled });
  return { moving: q.isError ? undefined : q.data, unread: q.isError, reading: q.isFetching, again: () => void q.refetch() };
}
export const useZoneSet = () => source.useMutation<unknown, ZoneVars>('set');
export const zoneHeldBy = (h: HeldChange): 'self' | 'other' | undefined => source.heldBy('set', h);

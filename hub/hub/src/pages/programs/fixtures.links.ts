// Fixtures only: what the sample computer remembers of this visit, so that every page's sample list of programs tells the
// same story: a program that was added stands in it, one that was started, stopped or restarted says so.
// hub/page-boundaries allows this file only from a page's fixtures.ts and test/spec files.
import { answers, programRoutes, reply, type FixtureRequest, type FixtureRule } from '@core';
import type { RawInstance, RawOverview, RawProgram } from './logic';
import { addedId, addedOn, defaultAdds } from './sandbox/fixtures';

/** How long a started program says that it is starting. */
export const STARTS_MS = 1600;

interface Pressed { act: 'start' | 'stop' | 'restart'; at: number; port: number | null }
const pressed = new Map<string, Pressed[]>();
const boots = new Map<string, boolean>();
const ended = new Set<string>();

const idOf = (r: FixtureRequest): string => decodeURIComponent(/\/([^/]+)\/(?:start|stop|restart|boot)$/.exec(r.path)?.[1] ?? '');
const portOf = (r: FixtureRequest): number | null => {
  const port = (r.body as { port?: unknown } | null)?.port;
  return typeof port === 'number' ? port : null;
};
const press = (act: Pressed['act']) => (r: FixtureRequest) => {
  const id = idOf(r);
  pressed.set(id, [...(pressed.get(id) ?? []), { act, at: Date.now(), port: portOf(r) }]);
  return answers.ok({ ok: true });
};

/** Start, stop, restart, the startup switch: answered with yes, and kept. */
export const pressRules: FixtureRule[] = [
  reply(programRoutes.start, press('start')),
  reply(programRoutes.stop, press('stop')),
  reply(programRoutes.restart, press('restart')),
  reply(programRoutes.boot, (r) => { boots.set(idOf(r), (r.body as { boot?: unknown } | null)?.boot === true); return answers.ok({ ok: true }); }),
  reply(programRoutes.tempStop, (r) => { ended.add(idOf(r)); return answers.ok({ ok: true }); }),
];

function after(i: RawInstance, p: Pressed): RawInstance {
  const port = i.port === undefined ? {} : { port: i.port };
  if (p.act === 'stop') return { ...port, status: 'stopped' };
  const ms = Date.now() - p.at;
  return ms < STARTS_MS ? { ...port, status: 'starting' } : { ...port, status: 'running', pid: 6000 + (i.port ?? 0), uptime_s: Math.floor(ms / 1000) };
}

function played(p: RawProgram): RawProgram {
  const boot = boots.get(String(p.id));
  const base = boot === undefined ? p : { ...p, boot };
  return (pressed.get(String(p.id)) ?? []).reduce<RawProgram>((was, one) => {
    const had: readonly RawInstance[] = was.instances?.length ? was.instances : [{ status: 'stopped' }];
    const known = one.port === null || had.some((i) => i.port === one.port) ? had : [...had, { port: one.port, status: 'stopped' }];
    const instances = known.map((i) => (one.port === null || i.port === one.port ? after(i, one) : i));
    const { last_result: _over, ...rest } = was;
    const status = instances.some((i) => i.status === 'running') ? 'running' : instances.some((i) => i.status === 'starting') ? 'starting' : 'stopped';
    return { ...rest, status, states_known: true, instances };
  }, base);
}

/** The two answers of a computer about its programs, in the form of a real one; `of` gets the computer (its id) that is asked. The
 *  overview names a port only for the ports of a range, null for every other program; that one's port stands in the program
 *  itself, beside what must never reach the page.
 *  (Hoody's own programs have a range of one port there; the samples leave the range out, the port is named all the same.) */
export function programAnswers(of: (on?: string) => { programs?: readonly object[] }): FixtureRule[] {
  const rows = (on?: string) => (of(on).programs ?? []).map((p) => p as Omit<RawProgram, 'instances'> & { instances?: readonly RawInstance[] });
  return [
    reply(programRoutes.overview, (req) => answers.ok({ ...of(req.target?.container.id), programs: rows(req.target?.container.id).map((p) => (p.port_range || p.hoody_kit ? p : { ...p, instances: (p.instances ?? []).map((i) => ({ ...i, port: null })) })) })),
    reply(programRoutes.list, (req) => answers.ok({ success: true, programs: rows(req.target?.container.id).map((p) => {
      const port = p.port_range ? undefined : p.instances?.[0]?.port;
      return { id: p.id, name: p.name, command: `/home/user/${p.name}/start`, environment: { TOKEN: 'never-on-the-page' }, hoody_kit: p.hoody_kit === true, ...(p.port_range ? { port_range: p.port_range } : {}), ...(port ? { ready_port: port } : {}) };
    }) })),
  ];
}

/** What was added in this visit; `on`: without what is known to have gone to another computer. Ids count every add, as the
 *  answers to them do. */
function added(on?: string): { kept: RawProgram[]; once: NonNullable<RawOverview['temporary']>[number][] } {
  const here = (a: { of: object }): boolean => on === undefined || (addedOn.get(a.of) ?? on) === on;
  const sent = defaultAdds.map((a) => ({ of: a, route: a.route, body: a.body as { name?: string; boot?: boolean; autorestart?: string; ready_port?: number } }));
  const kept = sent.filter((a) => a.route === 'add').map(({ of, body }, i) => ({ of, row: {
    id: addedId(i + 1), name: body.name ?? 'program', status: body.boot ? 'running' : 'stopped', states_known: true, boot: !!body.boot, autorestart: body.autorestart === 'true' ? 'always' : body.autorestart === 'false' ? 'never' : 'unexpected', hoody_kit: false,
    instances: body.boot ? [{ ...(body.ready_port ? { port: body.ready_port } : {}), status: 'running', pid: 5000 + i, uptime_s: 2 }] : [],
  } satisfies RawProgram }));
  const once = sent.filter((a) => a.route === 'quickStart').map(({ of, body }, i) => ({ of, row: { temporary_id: `quick_1791370000000_${i}`, name: body.name ?? 'run-once', status: 'running', expires_at: Date.now() + 10 * 60000 } }));
  return { kept: kept.filter(here).map((a) => a.row), once: once.filter(here).map((a) => a.row) };
}

/** Another page's sample list with what was added to this computer in this visit, each once. */
export function withAdded(ov: RawOverview, on: string): RawOverview {
  const { kept, once } = added(on);
  const programs = ov.programs ?? [], temporary = ov.temporary ?? [];
  const newKept = kept.filter((p) => !programs.some((q) => String(q.id) === String(p.id)));
  const newOnce = once.filter((x) => !ended.has(String(x.temporary_id)) && !temporary.some((y) => y.temporary_id === x.temporary_id));
  if (!newKept.length && !newOnce.length) return ov;
  return { ...ov, programs: [...newKept.map(played), ...programs], temporary: [...newOnce, ...temporary] };
}

/** A sample list as it stands after what was done in this visit; `on`: the computer (its id) that is asked. */
export function asLeft(ov: RawOverview, on?: string): RawOverview {
  const { kept, once } = added(on);
  if (!kept.length && !once.length && !pressed.size && !boots.size && !ended.size) return ov;
  return {
    ...ov,
    programs: [...kept, ...(ov.programs ?? [])].map(played),
    temporary: [...once, ...(ov.temporary ?? [])].filter((x) => !ended.has(String(x.temporary_id))),
  };
}

/** A new visit: nothing was pressed yet (what was added is forgotten with the sandbox sample). */
export function resetPressed(): void {
  pressed.clear();
  boots.clear();
  ended.clear();
}

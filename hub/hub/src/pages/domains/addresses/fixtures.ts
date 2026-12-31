// A fake address API for the pages that show free addresses: one in-memory account per state, changed by its own writes, with
// the API's checks and wire shapes (a repeated Idempotency-Key answers the first address; off, detach and delete always
// work). Names sit under an example ending. A new address gets ready after a few reads of it, `still-…` never.
import { answers, computerRuntimeRoute, fixtureWorld, reply, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { addressRoutes as routes } from './routes';

const MIN = 60_000;
const HOUR = 60 * MIN;
const fromNow = (ms: number) => new Date(Date.now() + ms).toISOString();
const ATLAS = fixtureWorld.computer('atlas').id;
/** In the same realm as atlas, so both are named whichever realm is open. */
const CEDAR = fixtureWorld.computer('cedar').id;
/** The address domain of the samples: the real one, so a picture shows what people get. The names before it are made up. */
export const SAMPLE_DOMAIN = 'hoody.link';

type Target = { protocol: string; port?: number; path?: string };
interface Move { phase: string; from_computer_id: string; to_computer_id: string; started_at: string; grace_until: string | null; can_cancel: boolean; reason: string | null }
interface Row {
  id: string; label: string; enabled: boolean; computer: string | null; target: Target; move: Move | null; frozen: string | null;
  /** Reads left until it is ready (Infinity: never). */
  pending: number; asleep: boolean; domainOff: boolean; created: string;
  /** What it opened before its move: a move that is called off brings it back. */
  before?: Target;
}
interface World { rows: Row[]; deleted: Row[]; next: number; changesLeft: number; namesLeft: number }

const row = (n: number, label: string, o: Partial<Row> = {}): Row => ({
  id: `ad_${n.toString(16).padStart(24, '0')}`, label, enabled: true, computer: ATLAS, target: { protocol: 'http', port: 3000 }, move: null, frozen: null,
  pending: 0, asleep: false, domainOff: false, created: fromNow(-n * HOUR), ...o,
});
const moveTo = (phase: string, o: Partial<Move> = {}): Move => ({
  phase, from_computer_id: CEDAR, to_computer_id: ATLAS, started_at: fromNow(-2 * MIN), grace_until: null, can_cancel: phase === 'preparing', reason: null, ...o,
});
/** One address in every state. */
const everyState = (): Row[] => [
  row(1, 'release-notes'),
  row(2, 'still-river-falcon-42', { target: { protocol: 'http', port: 8001 }, pending: Infinity }),
  row(3, 'team-dashboard', { target: { protocol: 'https', port: 8443 }, move: moveTo('preparing') }),
  row(4, 'signup-form', { target: { protocol: 'exec', path: '/hooks/signup' }, computer: CEDAR }),
  row(5, 'status-page', { enabled: false }),
  row(6, 'build-logs', { computer: null }),
  row(7, 'login-helper', { frozen: 'It looked like a sign-in page of another company.' }),
];

export interface AddressFakeOptions {
  readonly rows?: () => Row[];
  readonly plan?: string;
  readonly total?: number;
  readonly changesLeft?: number;
  readonly namesLeft?: number;
  /** Answers every change instead of doing it. */
  readonly write?: FixtureAnswer;
  /** Does the change, then answers this: it went through and the answer was lost. */
  readonly lostAfter?: FixtureAnswer;
  readonly list?: FixtureAnswer;
  /** None: every domain is closed to new addresses (`enabled` false), and the ones there keep working. */
  readonly domains?: readonly { name: string; usable: boolean; reason: string | null; min_plan: string }[];
  /** The whole feature is off: no domain, every address reads as switched off by Hoody, and only a stop is taken. */
  readonly switchedOff?: boolean;
  /** What every read of the limits after the first one answers. */
  readonly limitsAfter?: FixtureAnswer;
}

const ok = (data: unknown, status = 200, message = 'OK'): FixtureAnswer => ({ status, body: { statusCode: status, message, data } });
const refused = (status: number, code: string, data?: unknown): FixtureAnswer => ({ status, body: { statusCode: status, error: code, message: code, ...(data !== undefined ? { data } : {}) } });
const stateOf = (r: Row): [state: string, reason: string | null] =>
  r.frozen ? ['frozen', null] : r.domainOff ? ['off', 'domain_off'] : r.computer === null ? ['detached', null] : !r.enabled ? ['off', 'owner'] : r.asleep ? ['suspended', null] : r.pending > 0 ? ['getting_ready', null] : ['live', null];
const json = (r: Row) => {
  const [state, reason] = stateOf(r);
  return {
    id: r.id, url: `https://${r.label}.${SAMPLE_DOMAIN}/`, domain: SAMPLE_DOMAIN, label: r.label, state, state_reason: reason, frozen_reason: r.frozen, enabled: r.enabled,
    dns: state === 'getting_ready' ? 'pending' : state === 'detached' || state === 'frozen' ? 'none' : 'ready', target: r.target,
    computer_id: r.computer, project_id: r.computer ? fixtureWorld.computers.find((c) => c.id === r.computer)?.project_id ?? null : null,
    move: r.move, created_at: r.created, changed_at: r.created,
  };
};
/** The API's own list (ports of built-in programs), kept apart from the form's: a test compares what the two say. */
export const RESERVED_PORTS: readonly (readonly [number, number])[] = [
  [4, 5], [44, 46], [48, 48], [50, 50], [55, 55], [59, 62], [74, 78], [500, 500], [3971, 3971], [3998, 3999], [4000, 4099], [4501, 4550], [5601, 5650], [8501, 8550],
  [12001, 13999], [23333, 23333], [30000, 30000], [30001, 39999], [60001, 65535],
];
const SUGGESTED = ['amber-falcon-river-42', 'quiet-otter-meadow-17', 'brisk-heron-harbor-85', 'coral-lynx-valley-63'] as const;
const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const nameOk = (v: string) => v.length >= 6 && v.length <= 48 && NAME.test(v);

const resets: (() => void)[] = [];
/** The rules of one fake account, made when its state is first used. */
export function addressFake(o: AddressFakeOptions = {}): FixtureRule[] {
  let world: World | null = null;
  let turn = 0;
  let limitReads = 0;
  const keys = new Map<string, { id: string; body: string }>();
  resets.push(() => { world = null; turn = 0; limitReads = 0; keys.clear(); });
  const w = (): World => (world ??= { rows: (o.rows ?? everyState)().map((r) => (o.switchedOff ? { ...r, domainOff: true } : r)), deleted: [], next: 100, changesLeft: o.changesLeft ?? 21, namesLeft: o.namesLeft ?? 8 });
  const total = o.total ?? 25;
  const used = () => w().rows.length;
  const retryAt = () => fromNow(5 * HOUR);
  const limitRefusal = (limit: string): FixtureAnswer => refused(429, 'ADDRESS_CHANGE_LIMIT', { limit, max: 25, retry_at: retryAt(), retry_after_seconds: 5 * 3600 });
  const idOf = (req: FixtureRequest) => decodeURIComponent(req.path.split('?')[0]!.split('/addresses/')[1]?.split('/')[0] ?? '');
  const find = (req: FixtureRequest) => w().rows.find((r) => r.id === idOf(req));
  /** Each read brings an address that is on its way one step nearer. */
  const step = (r: Row): Row => {
    if (r.pending > 0) r.pending -= 1;
    return r;
  };
  const write = (f: (req: FixtureRequest) => FixtureAnswer) => (req: FixtureRequest): FixtureAnswer => {
    if (o.write) return o.write;
    const a = f(req);
    return o.lostAfter && (a.status ?? 200) < 300 ? o.lostAfter : a;
  };
  const count = () => { w().changesLeft = Math.max(0, w().changesLeft - 1); };
  /** The API's answer to a target it does not take, or null. */
  const badTarget = (x: Target | undefined): FixtureAnswer | null => {
    const field = (name: string) => refused(400, 'ADDRESS_FIELD_INVALID', { field: name });
    if (!x) return field('target');
    if (x.protocol === 'exec') {
      if (!x.path || !/^\/[^\s%?#]*$/.test(x.path) || x.path.includes('//')) return field('target.path');
      return /^\/api\/v1\/exec(?:\/|$)/i.test(x.path) ? refused(400, 'ADDRESS_TARGET_NOT_ALLOWED', { field: 'target.path' }) : null;
    }
    const port = x.port ?? 0;
    if (port < 1 || port > 65535) return field('target.port');
    return RESERVED_PORTS.some(([from, to]) => port >= from && port <= to) ? refused(400, 'ADDRESS_PORT_RESERVED', { field: 'target.port' }) : null;
  };
  const domains = o.switchedOff ? [] : o.domains ?? [{ name: SAMPLE_DOMAIN, usable: true, reason: null, min_plan: 'free' }];
  /** What a check, a random name and a create answer while the domain takes no new address. */
  const closed = (): FixtureAnswer | null => {
    if (domains.length === 0) return refused(503, 'ADDRESSES_DISABLED');
    const reason = domains.find((d) => d.name === SAMPLE_DOMAIN)?.reason;
    return reason === 'full' ? refused(503, 'ADDRESS_DOMAIN_FULL') : reason === 'unavailable' ? refused(409, 'ADDRESS_DOMAIN_UNAVAILABLE') : reason === 'plan' ? refused(403, 'ADDRESS_PLAN_REQUIRED', { min_plan: 'pro', plan: o.plan ?? 'pro' }) : null;
  };
  return [
    reply(routes.limits, () => ((limitReads += 1) > 1 && o.limitsAfter) || ok({
      enabled: domains.length > 0, domains, plan: o.plan ?? 'pro', total, used: used(),
      changes_per_day: 25, changes_left: w().changesLeft, next_change_at: w().changesLeft > 0 ? null : retryAt(),
      new_names_per_month: 10, new_names_left: w().namesLeft, next_new_name_at: w().namesLeft > 0 ? null : fromNow(9 * 24 * HOUR),
    })),
    reply(routes.list, (req) => o.list ?? ok({ addresses: w().rows.filter((r) => !req.query.computer_id || r.computer === req.query.computer_id).map((r) => json(step(r))), next_cursor: null })),
    reply(routes.availability, (req) => {
      const no = closed();
      if (no) return no;
      const label = req.query.label ?? '';
      const own = w().rows.find((r) => r.label === label);
      const reason = !nameOk(label) ? 'invalid' : own ? (own.frozen ? 'frozen' : 'yours') : w().deleted.some((r) => r.label === label) ? 'yours_deleted' : label.startsWith('taken') ? 'taken' : /^(login|admin)/.test(label) ? 'reserved' : null;
      return ok({ domain: SAMPLE_DOMAIN, label, url: `https://${label}.${SAMPLE_DOMAIN}/`, available: reason === null || reason === 'yours_deleted', reason, message: null });
    }),
    reply(routes.suggest, () => {
      const no = closed();
      if (no) return no;
      const label = SUGGESTED[turn++ % SUGGESTED.length]!;
      return ok({ domain: SAMPLE_DOMAIN, label, url: `https://${label}.${SAMPLE_DOMAIN}/` });
    }),
    reply(routes.one, (req) => {
      const r = find(req);
      return r ? ok(json(step(r))) : refused(404, 'ADDRESS_NOT_FOUND');
    }),
    reply(routes.create, write((req) => {
      const b = req.body as { computer_id: string; target: Target; label: string };
      const seen = req.idem ? keys.get(req.idem) : undefined;
      if (seen) {
        if (seen.body !== JSON.stringify(b)) return refused(422, 'IDEMPOTENCY_KEY_REUSED');
        const r = w().rows.find((x) => x.id === seen.id);
        return r ? ok(json(r), 200, 'Address already created') : refused(410, 'ADDRESS_DELETED');
      }
      if (!nameOk(b.label)) return refused(400, 'ADDRESS_NAME_INVALID');
      const no = badTarget(b.target) ?? closed();
      if (no) return no;
      if (used() >= total) return refused(409, 'ADDRESS_LIMIT_REACHED', { total, used: used() });
      if (w().changesLeft === 0) return limitRefusal('day');
      if (b.label.startsWith('taken') || w().rows.some((r) => r.label === b.label)) return refused(409, 'ADDRESS_NAME_TAKEN');
      const old = w().deleted.find((r) => r.label === b.label);
      if (!old && w().namesLeft === 0) return limitRefusal('new_names');
      const made: Row = { ...(old ?? row(w().next++, b.label)), created: old?.created ?? fromNow(0), computer: b.computer_id, target: b.target, enabled: true, move: null, pending: b.label.startsWith('still-') ? Infinity : 4 };
      w().deleted = w().deleted.filter((r) => r !== old);
      w().rows.unshift(made);
      if (!old) w().namesLeft -= 1;
      count();
      if (req.idem) keys.set(req.idem, { id: made.id, body: JSON.stringify(b) });
      return ok(json(made), 201, 'Address created');
    })),
    reply(routes.update, write((req) => {
      const r = find(req);
      if (!r) return refused(404, 'ADDRESS_NOT_FOUND');
      const b = req.body as { target?: Target; enabled?: boolean; computer_id?: string | null };
      const stops = b.target === undefined && b.enabled !== true && (b.computer_id === undefined || b.computer_id === null);
      if (!stops) {
        if (r.frozen) return refused(409, 'ADDRESS_FROZEN');
        if (o.switchedOff) return refused(503, 'ADDRESSES_DISABLED');
        const no = b.target ? badTarget(b.target) : null;
        if (no) return no;
        const open = r.move !== null && r.move.phase !== 'cancelled';
        // Another app only with another computer; another computer only while the move is prepared.
        if (open && (b.computer_id === undefined ? b.target !== undefined : r.move!.phase !== 'preparing')) return refused(409, 'ADDRESS_MOVE_IN_PROGRESS');
        if (w().changesLeft === 0) return limitRefusal('day');
      }
      if (b.computer_id && r.move?.phase === 'preparing' && b.computer_id === r.move.from_computer_id) {
        r.computer = b.computer_id;
        r.move = null;
        r.target = b.target ?? r.before ?? r.target;
        count();
        return ok(json(r), 200, 'Address updated');
      }
      if (b.target) {
        r.before = r.target;
        r.target = b.target;
      }
      if (b.enabled !== undefined) r.enabled = b.enabled;
      if (b.computer_id === null) { r.computer = null; r.move = null; } else if (b.computer_id !== undefined && b.computer_id !== r.computer) {
        r.move = r.computer ? moveTo('preparing', { from_computer_id: r.computer, to_computer_id: b.computer_id, started_at: fromNow(0) }) : null;
        if (!r.computer) r.pending = 4;
        r.computer = b.computer_id;
      }
      count();
      return ok(json(r), 200, 'Address updated');
    })),
    reply(routes.cancelMove, write((req) => {
      const r = find(req);
      if (!r) return refused(404, 'ADDRESS_NOT_FOUND');
      if (r.move?.phase !== 'preparing') return refused(409, 'ADDRESS_MOVE_NOT_CANCELLABLE');
      r.computer = r.move.from_computer_id;
      r.move = null;
      count();
      return ok(json(r));
    })),
    reply(routes.remove, write((req) => {
      const r = find(req);
      if (!r) return refused(404, 'ADDRESS_NOT_FOUND');
      w().rows = w().rows.filter((x) => x !== r);
      w().deleted.push(r);
      count();
      return ok({ id: r.id, deleted: true }, 200, 'Address deleted');
    })),
  ];
}

const few = (n: number) => () => everyState().slice(0, n);
/** The named accounts both pages show. */
export const addressStates = {
  /** One address in every state. */
  every: addressFake(),
  /** The same, with four on a computer the list does not hold: whether it runs is not known. Two of them are published. */
  elsewhere: addressFake({ rows: () => [...everyState(), row(8, 'team-notes', { computer: 'f'.repeat(24) }), row(9, 'team-files', { computer: 'f'.repeat(24) }),
    row(10, 'team-login', { computer: 'f'.repeat(24), frozen: 'It looked like a sign-in page of another company.' }), row(11, 'team-board', { computer: 'f'.repeat(24), asleep: true })] }),
  /** None yet. */
  none: addressFake({ rows: () => [], plan: 'free', total: 1 }),
  /** Every address of the plan in use. */
  full: addressFake({ rows: few(1), plan: 'free', total: 1 }),
  /** More than the plan includes now, all still working. */
  over: addressFake({ rows: few(4), plan: 'free', total: 1 }),
  /** No change left for the next hours. */
  noChanges: addressFake({ rows: () => everyState().filter((r) => r.label !== 'login-helper'), changesLeft: 0 }),
  /** Every change may have gone through (it did not). */
  held: addressFake({ write: answers.pending5xx(502) }),
  /** Every change goes through and its answer is lost. */
  lost: addressFake({ lostAfter: answers.pending5xx(502) }),
  /** The list can't be read. */
  failed: addressFake({ list: answers.pending5xx(503) }),
  /** The one domain takes no new address for now; the ones there are keep working. */
  closed: addressFake({ rows: few(1), domains: [{ name: SAMPLE_DOMAIN, usable: false, reason: 'full', min_plan: 'free' }] }),
  /** Every domain is closed to new addresses: the ones there show and can still be turned off, moved and deleted. */
  noNew: addressFake({ rows: few(5), domains: [] }),
  /** Two web apps run on the computer, one on a port a built-in program uses. */
  apps: [
    reply(computerRuntimeRoute, answers.ok({ data: { runtime_info: { network_services: [
      { port: 8501, program: 'streamlit', protocol: 'tcp', ip: '0.0.0.0' }, { port: 3000, program: 'node', protocol: 'tcp', ip: '0.0.0.0' },
    ], terminals: [], displays: [] } } })),
    ...addressFake(),
  ] as FixtureRule[],
  /** The limits were read once and then too often: the first numbers stay. */
  limited: addressFake({ limitsAfter: { ...refused(429, 'RATE_LIMIT_EXCEEDED'), headers: { 'retry-after': '60' } } }),
  /** The whole feature switched off for an account with addresses: they show as off, to be turned off or deleted. */
  offHave: addressFake({ rows: few(5), switchedOff: true }),
  /** An API from before free addresses: it knows none of the routes. */
  old: [reply(routes.limits, answers.refused(404, 'NOT_FOUND')), reply(routes.list, answers.refused(404, 'NOT_FOUND'))] as FixtureRule[],
  /** Switched off, and the account has none: nothing of it shows. */
  off: [reply(routes.limits, answers.ok({ statusCode: 200, data: { enabled: false, domains: [], plan: 'free', total: 1, used: 0, changes_per_day: 5, changes_left: 5, next_change_at: null, new_names_per_month: 3, new_names_left: 3, next_new_name_at: null } }))] as FixtureRule[],
} as const;

export function resetAddressFixtures(): void {
  for (const r of resets) r();
}

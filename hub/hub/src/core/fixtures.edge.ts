// fixtures.edge.ts: the sample world with access rules in front of its computers (hub:dev, hub:shots and tests). It stands before
// a page's own fixture rules (transport.ts FixtureOptions.edge): it answers the account's rules routes from the documents it
// holds, and refuses the calls to a computer that those documents refuse; every other call goes on to the page's rules. Who gets in
// is decided by fixtures.edge.model.ts.
//
// In hub:dev and hub:shots the address asks for a scene: `?fxshut=six` (EDGE_SCENES below).
import { callerOf, edgeDecides, mergeRules, noRules, ruleProgram, type EdgeCell, type EdgeDoc, type EdgeGroup } from './fixtures.edge.model';
import { botsListRoute } from './bots';
import type { FixtureAnswer, FixtureEdge, FixtureRequest } from './transport';
import { fixtureWorld } from './world';

const W = fixtureWorld;
// Pure: read bare, this line keeps the whole sample world in the live program (app/core-boot.ts imports this file).
const HOME = /* @__PURE__ */ (() => W.projects[0]!.id)();
/** The account that owns the project in the scenes `member` (nobody of the sample world). */
export const EDGE_OTHER_ACCOUNT = '64f0be000000000000000002';
/** The address this Hub's calls come from (an address for documentation). */
export const EDGE_IP = '198.51.100.24';

export type EdgeScene = 'six' | 'one' | 'own' | 'both' | 'off' | 'script' | 'member' | 'second' | 'asks' | 'open' | 'person' | 'moved';
export const EDGE_SCENES: readonly EdgeScene[] = ['six', 'one', 'own', 'both', 'off', 'script', 'member', 'second', 'asks', 'open', 'person', 'moved'];

const ADMIN: EdgeGroup = { type: 'token', header: 'x-fixture-group', value: 'fixture-secret-not-shown' };
const EVERYTHING: Record<string, EdgeCell> = { '*': true, logs: true };
const doc = (d: Partial<EdgeDoc>): EdgeDoc => ({ ...noRules(), file_version: 3, ...d });
const adminOnly = (): EdgeDoc => doc({ groups: { admin: ADMIN }, permissions: { admin: EVERYTHING }, default: 'deny', file_version: 7 });

interface Stored { doc: EdgeDoc; /** In force from then on. */ at: number; before: EdgeDoc | null }
export interface EdgeWorldOptions {
  /** How long a saved rule takes until it is in force. */
  lagMs?: number;
  /** So much earlier the API says that it is in force, as the real one did. */
  earlyMs?: number;
}
export interface EdgeWorld extends FixtureEdge {
  /** The computers of the scene, in the order of its list. */
  readonly computers: readonly string[];
  readonly project: string;
  ownDoc(computer: string): EdgeDoc | null;
  projectDoc(): EdgeDoc | null;
  /** Somebody else saves a computer's rules, or the project's: one version on. */
  saveOwn(computer: string, change: (d: EdgeDoc) => EdgeDoc): void;
  saveProject(change: (d: EdgeDoc) => EdgeDoc): void;
  /** The next write of a rule: its answer is lost (`stored` or not), or it is refused. */
  next(how: 'lostStored' | 'lost' | { status: number; code: string } | null, after?: number): void;
  /** Every request to the rules routes, as it was sent (never a password: `body` keeps the names of its fields). */
  readonly sent: { method: string; path: string; ifMatch: string | undefined; body: Record<string, unknown> }[];
  /** Every call to a computer's program: its label, whether a login came with it, and what was said. */
  readonly calls: { computer: string; program: string; login: boolean; says: string }[];
}

const PASSWORD_FIELDS = ['password', 'salt', 'value'];
/** The agent's answer to "which Bots are here", from the sample world's. */
function botsOn(id: string): Record<string, unknown> {
  const name = W.computers.find((c) => c.id === id)?.name;
  const items = W.bots.filter((b) => b.computer === name).map((b) => ({ id: b.name, realm: W.realms[0]!.id, name: b.name, pending_gate: null, autonomy: { used: 2, max: 20 } }));
  return { items, suspended_count: 0, meta: { total: items.length } };
}

export function edgeWorld(scene: EdgeScene = 'six', o: EdgeWorldOptions = {}): EdgeWorld {
  const lag = o.lagMs ?? 0, early = o.earlyMs ?? 0;
  const six = ['atlas', 'borealis', 'cedar', 'fjord', 'granite', 'harbor'].map((n) => W.computers.find((c) => c.name === n)!.id);
  const ids = scene === 'one' || scene === 'person' || scene === 'moved' ? six.slice(0, 1) : scene === 'own' || scene === 'off' || scene === 'script' ? six.slice(0, 2) : six;
  const now = (): number => Date.now();
  const at = (d: EdgeDoc | null): Stored | null => (d ? { doc: d, at: 0, before: null } : null);
  let project: Stored | null = at(scene === 'own' || scene === 'script' || scene === 'open' || scene === 'moved' ? null : scene === 'off' ? doc({ enable_proxy: false, default: 'allow' }) : adminOnly());
  const own = new Map<string, Stored>();
  const put = (id: string, d: EdgeDoc): void => { own.set(id, { doc: d, at: 0, before: null }); };
  if (scene === 'six' || scene === 'member') {
    put(six[1]!, doc({ groups: { admin: ADMIN }, permissions: { admin: { terminal: true } } }));
    put(six[4]!, doc({ groups: { reports: { ...ADMIN, header: 'x-fixture-reports' } }, permissions: { reports: { http: 8080 } } }));
  }
  // "Only my IP", saved at another address than the one this Hub has now.
  if (scene === 'moved') for (const id of ids) put(id, doc({ groups: { 'hub-my-ip': { type: 'ip', range: '203.0.113.9/32' } }, permissions: { 'hub-my-ip': EVERYTHING }, default: 'deny' }));
  if (scene === 'own' || scene === 'script') for (const id of ids) put(id, adminOnly());
  if (scene === 'both') for (const id of six) put(id, doc({ groups: { team: { type: 'token', header: 'x-fixture-team', value: 'fixture-team-not-shown' } }, permissions: { team: { files: true } }, default: 'deny' }));
  if (scene === 'second') for (const id of six) put(id, doc({ groups: { Hoody_Hub_Safari_on_iPhone_3_Dec: { type: 'password', username: 'hub-iphone', password: 'fixture-other-device-not-shown' } }, permissions: { Hoody_Hub_Safari_on_iPhone_3_Dec: { ...EVERYTHING } } }));
  if (scene === 'asks' || scene === 'person') for (const id of ids) put(id, doc({ groups: { 'hub-person-jane': { type: 'password', username: 'jane', password: 'fixture-person-not-shown' } }, permissions: { 'hub-person-jane': { ...EVERYTHING } } }));

  const inForce = (s: Stored | null | undefined): EdgeDoc | null => (!s ? null : now() >= s.at ? s.doc : s.before);
  const rulesOf = (id: string): EdgeDoc => mergeRules(inForce(project), inForce(own.get(id)));
  const save = (s: Stored | null | undefined, d: EdgeDoc): Stored => ({ doc: { ...d, file_version: (s?.doc.file_version ?? 0) + 1 }, at: now() + lag, before: inForce(s) });
  let nexts: { after: number; how: 'lostStored' | 'lost' | { status: number; code: string } }[] = [];
  const sent: EdgeWorld['sent'] = [], calls: EdgeWorld['calls'] = [];

  // A stored password comes back in the API's answers, as the real one does: whoever reads it must drop it.
  const shown = (d: EdgeDoc, id: string | null, on: number) => ({
    data: { project: HOME, ...(id ? { computer: id } : {}), groups: d.groups, permissions: d.permissions, default: d.default, ...(d.enable_proxy === undefined ? {} : { enable_proxy: d.enable_proxy }), file_version: d.file_version, etag: `file:v${d.file_version}` },
    propagation: { committed: false, complete: now() >= on - early, state: now() >= on - early ? 'applied' : 'pending', pending_count: now() >= on - early ? 0 : 1, failed_count: 0, target_count: 1 },
  });
  const scopeOf = (id: string): string => (own.has(id) ? (project ? 'both' : 'computer') : project ? 'project' : 'none');
  const rowOf = (c: (typeof W.computers)[number]): Record<string, unknown> => {
    const mine = ids.includes(c.id);
    return mine
      ? { ...c, status: 'running', project_id: HOME, realm_ids: [W.realms[0]!.id], has_proxy_permissions: scopeOf(c.id) !== 'none', proxy_permissions_scope: scopeOf(c.id) }
      : { ...c, has_proxy_permissions: false, proxy_permissions_scope: 'none' };
  };
  const refused = (status: number, code: string): FixtureAnswer => ({ status, body: { error: code } });

  function write(r: FixtureRequest, id: string, rest: string): FixtureAnswer {
    const s = own.get(id) ?? null, d = s?.doc ?? noRules();
    const body = (r.body ?? {}) as Record<string, unknown>;
    sent.push({ method: r.method, path: r.path, ifMatch: r.ifMatch, body: Object.fromEntries(Object.entries(body).map(([k, v]) => [k, PASSWORD_FIELDS.includes(k) ? '(not kept)' : v])) });
    const n = nexts.find((x) => x.after <= 0);
    nexts = nexts.filter((x) => x !== n).map((x) => ({ ...x, after: x.after - 1 }));
    if (n && typeof n.how === 'object') return refused(n.how.status, n.how.code);
    if (n?.how === 'lost') return { network: true, delayMs: 5 };
    if (r.ifMatch === undefined) return refused(428, 'PRECONDITION_REQUIRED');
    if (r.ifMatch !== `file:v${d.file_version}`) return refused(412, 'PRECONDITION_FAILED');
    const m = /^\/(groups|permissions)\/([^/]+)(?:\/(password|ip))?$/.exec(rest), name = m ? decodeURIComponent(m[2]!) : '';
    let next: EdgeDoc;
    if (m?.[1] === 'groups' && m[3] === 'password' && r.method === 'PUT') {
      if (!/^[A-Za-z0-9_-]{1,50}$/.test(name) || typeof body.username !== 'string' || typeof body.password !== 'string' || typeof body.salt !== 'string' || !body.username || !body.password || !body.salt) return refused(422, 'VALIDATION_ERROR');
      next = { ...d, groups: { ...d.groups, [name]: { type: 'password', username: body.username, password: body.password } } };
    } else if (m?.[1] === 'groups' && m[3] === 'ip' && r.method === 'PUT') {
      if (!/^[A-Za-z0-9_-]{1,50}$/.test(name) || typeof body.range !== 'string' || !/^\d+(\.\d+){3}\/\d+$/.test(body.range)) return refused(422, 'INVALID_IP_RANGE');
      next = { ...d, groups: { ...d.groups, [name]: { type: 'ip', range: body.range } } };
    } else if (m?.[1] === 'permissions' && r.method === 'PUT') {
      if (!d.groups[name] && !project?.doc.groups[name]) return refused(404, 'RESOURCE_NOT_FOUND');
      const program = String(body.program), access = body.access as EdgeCell;
      if ((program === 'http' || program === 'https') && typeof access === 'boolean') return refused(422, 'VALIDATION_ERROR');
      if (ruleProgram(`${program}-1`).program !== program) return refused(422, 'VALIDATION_ERROR');
      next = { ...d, permissions: { ...d.permissions, [name]: { ...d.permissions[name], [program]: access } } };
    } else if (m?.[1] === 'groups' && r.method === 'DELETE') {
      if (!d.groups[name]) return refused(404, 'RESOURCE_NOT_FOUND');
      // Its programs stay behind: the published description does not say that they go with the group.
      const { [name]: _g, ...groups } = d.groups;
      next = { ...d, groups };
    } else if (m?.[1] === 'permissions' && r.method === 'DELETE') {
      const { [name]: _p, ...permissions } = d.permissions;
      next = { ...d, permissions };
    } else if (rest === '' && r.method === 'PUT') next = { ...noRules(), ...(body as Partial<EdgeDoc>), default: (body.default as EdgeDoc['default'] | undefined) ?? 'deny' };
    else if (rest === '/default') next = { ...d, default: body.default as EdgeDoc['default'] };
    else return refused(404, 'NOT_FOUND');
    const stored = save(s, next);
    own.set(id, stored);
    return n?.how === 'lostStored' ? { network: true, delayMs: 5 } : { status: 200, body: shown(stored.doc, id, stored.at) };
  }

  return {
    livePages: ['bots', 'notes', 'scripts'],
    computers: ids, project: HOME, sent, calls,
    ownDoc: (id) => own.get(id)?.doc ?? null,
    projectDoc: () => project?.doc ?? null,
    saveOwn: (id, change) => { own.set(id, save(own.get(id), change(own.get(id)?.doc ?? noRules()))); },
    saveProject: (change) => { project = save(project, change(project?.doc ?? noRules())); },
    next: (how, after = 0) => { nexts = how === null ? [] : [...nexts, { how, after }]; },
    hoody(r) {
      if (r.method === 'GET' && r.path === '/computers') return { status: 200, body: { data: { computers: W.computers.map(rowOf) } } };
      if (r.method === 'GET' && r.path === '/ip') return { status: 200, body: { data: { ip: EDGE_IP, version: 4 } } };
      const one = r.method === 'GET' ? W.computers.find((c) => ids.includes(c.id) && r.path === `/computers/${c.id}`) : undefined;
      if (one) return { status: 200, body: { data: { ...rowOf(one), proxy_permissions_computer_state: own.has(one.id) ? 'applied' : 'missing' } } };
      const p = /^\/projects\/([^/]+)(\/proxy\/permissions)?$/.exec(r.path);
      if (p && p[1] === HOME && r.method === 'GET') {
        if (p[2] === undefined) return { status: 200, body: { data: { id: HOME, alias: W.projects[0]!.name, user_id: scene === 'member' ? EDGE_OTHER_ACCOUNT : W.account.id, realm_ids: [W.realms[0]!.id] } } };
        sent.push({ method: 'GET', path: r.path, ifMatch: undefined, body: {} });
        return { status: 200, body: shown(project?.doc ?? { ...noRules(), default: 'allow' }, null, project?.at ?? 0) };
      }
      if (p && p[1] === HOME && p[2] !== undefined && r.method === 'PUT') {
        const d = project?.doc ?? { ...noRules(), default: 'allow' as const }, body = (r.body ?? {}) as Partial<EdgeDoc>;
        sent.push({ method: 'PUT', path: r.path, ifMatch: r.ifMatch, body: { ...body } });
        if (r.ifMatch !== `file:v${d.file_version}`) return refused(412, 'PRECONDITION_FAILED');
        project = save(project, { ...noRules(), ...body, file_version: d.file_version, default: body.default ?? 'deny' });
        return { status: 200, body: shown(project.doc, null, project.at) };
      }
      const c = /^\/computers\/([^/]+)\/proxy\/permissions(\/.*)?$/.exec(r.path);
      if (!c || !ids.includes(c[1]!)) return null;
      const id = c[1]!, s = own.get(id);
      if (r.method !== 'GET') return write(r, id, c[2] ?? '');
      sent.push({ method: 'GET', path: r.path, ifMatch: undefined, body: {} });
      if (c[2] === '/effective') {
        const is = (x: Stored | null | undefined): string => (!x ? 'none' : now() >= x.at ? 'in_force' : 'on_the_way');
        const e = mergeRules(project?.doc ?? null, s?.doc ?? null);
        return { status: 200, body: { data: { computer: id, default: e.default, enable_proxy: e.enable_proxy !== false, groups: [], computer_rules: is(s), project_rules: is(project) } } };
      }
      return { status: 200, body: shown(s?.doc ?? noRules(), id, s?.at ?? 0) };
    },
    toProgram(r, program, authorization) {
      const id = r.target?.container.id ?? '';
      if (!ids.includes(id)) return null;
      const says = edgeDecides(rulesOf(id), program, { ...callerOf(authorization), ip: EDGE_IP });
      calls.push({ computer: id, program, login: authorization !== null, says });
      // The Bots of a computer that lets the Hub in: the sample page's own Bots stand on other computers.
      if (says === 'in') return r.route === botsListRoute ? { status: 200, body: botsOn(id) } : r.path.endsWith('/health') ? { status: 200, body: { status: 'ok' } } : null;
      const code = says === 'asks' ? 'AUTH_REQUIRED' : scene === 'script' ? 'ACCESS_DENIED_BY_RULE' : 'ACCESS_DENIED';
      return { status: says === 'asks' ? 401 : 403, headers: { 'x-hoody-error-code': code }, body: { error: says === 'asks' ? 'Sign in to open this.' : 'Access denied.', errorCode: code } };
    },
  };
}

let shown: EdgeWorld | null = null;
/** The world of the page that `?fxshut=` asks for (hub:dev, hub:shots); null without it. */
export function edgeOfAddress(search: string): EdgeWorld | null {
  const q = new URLSearchParams(search), scene = q.get('fxshut') as EdgeScene | null;
  shown = scene !== null && EDGE_SCENES.includes(scene) ? shown ?? edgeWorld(scene, { lagMs: Number(q.get('fxlag') ?? 2500) }) : null;
  return shown;
}

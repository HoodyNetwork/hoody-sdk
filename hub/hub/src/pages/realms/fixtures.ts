import { buyerFixtures } from '@core';
// Fake-API states of New realm for hub:dev, hub:shots, tests and specs. Names come from core's fixtureWorld. The
// vault and the computers keep what was written (a PUT changes the next GET), so a lost answer can be checked.
// Tests call resetRealmsWorld() first: the states are built once and share one world.
import { answers, defineFixtures, fixtureSession, fixtureWorld, realmsFixture, reply, vaultKeyPutRoute, vaultKeyRoute, vaultNamesRoute, worldColours, type FixtureAnswer, type FixtureRequest, type FixtureRule } from '@core';
import { routes } from './routes';

const W = fixtureWorld;
const projectOf = (id: string) => W.projects.find((p) => p.id === id)?.name ?? '';

// failNext: the next names read fails (set by a name write under namesRead 'failAfterPut'). namesVer: the names
// map's version, in the read's ETag as the API sends it (a name write moves it).
// movedBeforePut: per computer id, the realms someone else gives it right before its next realm write is judged (once).
const world = { names: {} as Record<string, string>, namesVer: 1, realms: {} as Record<string, string[]>, failNext: false, movedBeforePut: {} as Record<string, string[]>, unreadable: new Set<string>(), joined: false };
/** A test's computer whose stored realm list the API cannot read: a write naming expected_realm_ids is refused 409
 *  REALM_IDS_UNREADABLE and saves nothing; a whole-set write without it lands and repairs the list. */
export const markUnreadable = (computer: string): void => { world.unreadable.add(computer); };
/** A test's change by someone else, landing between this page's read of a computer's realms and its write. */
export const moveBeforePut = (computer: string, realms: string[]): void => { world.movedBeforePut[computer] = realms; };
/** Every write this page sent (method, path, body), for tests. */
export const realmSends: { method: string; path: string; body: unknown }[] = [];
export function resetRealmsWorld(): void {
  world.names = Object.fromEntries(W.realms.map((r) => [r.id, r.name]));
  world.realms = Object.fromEntries(W.computers.map((c) => [c.id, [...c.realm_ids]]));
  world.namesVer = 1;
  world.failNext = false;
  world.joined = false;
  world.movedBeforePut = {};
  world.unreadable = new Set();
  realmSends.length = 0;
}
resetRealmsWorld();

const cidOf = (r: FixtureRequest): string => /\/computers\/([^/?]+)/.exec(r.path)?.[1] ?? '';
/** cedar's server, as the Computers page's joined world has it. */
const FALCON = { id: '5e0000000000000000000021', name: 'hel-21', display_name: 'Calm Falcon', city: 'Helsinki', country: 'FI', country_name: 'Finland' };
const row = (c: (typeof W.computers)[number]) => {
  const server = c.name === 'cedar' ? { ...c.server, ...FALCON } : c.server;
  return { id: c.id, name: c.name, status: c.status, project_id: c.project_id, project_alias: projectOf(c.project_id), server_name: c.name === 'cedar' ? FALCON.name : c.server_name, server_display_name: c.name === 'cedar' ? FALCON.display_name : c.server_display_name, server, realm_ids: world.realms[c.id] ?? [] };
};
const sent = (r: FixtureRequest) => realmSends.push({ method: r.method, path: r.path, body: r.body });
/** `applies`: the write lands even when its answer is lost or refused (a lost answer that did go through).
 *  `also`: realms someone else adds to the computer right after it lands (the read-back is not the exact set sent).
 *  `once`: only the first write gets `answer`; later ones land and answer ok (a hiccup, then a good try), or, with
 *  `then`, get that answer and do not land (a hiccup, then a refused try). */
const write = (o: Write | undefined, apply: (r: FixtureRequest) => void) => (r: FixtureRequest): FixtureAnswer => {
  sent(r);
  // The API's precondition: a realm-set write naming the set it was built on is refused, and nothing is saved, when
  // the stored set is not that one (order ignored). `movedBeforePut`: someone changes the set right before it is judged.
  const expected = (r.body as { expected_realm_ids?: unknown } | null)?.expected_realm_ids;
  if (apply === putRealms && world.unreadable.has(cidOf(r))) {
    if (Array.isArray(expected)) return answers.refused(409, 'REALM_IDS_UNREADABLE');
    world.unreadable.delete(cidOf(r));
  }
  if (apply === putRealms && Array.isArray(expected)) {
    const moved = world.movedBeforePut[cidOf(r)];
    if (moved) { world.realms[cidOf(r)] = moved; delete world.movedBeforePut[cidOf(r)]; }
    const stored = world.realms[cidOf(r)] ?? [];
    if (new Set(stored).size !== new Set(expected).size || stored.some((x) => !expected.includes(x))) return answers.refused(412, 'REALM_IDS_CHANGED');
  }
  const later = o?.once === true && r.n > 1;
  if (later && o.then) return o.then;
  const odd = o && !later;
  if (!odd || o.applies) apply(r);
  if (odd && o.applies && o.also) world.realms[cidOf(r)] = [...new Set([...(world.realms[cidOf(r)] ?? []), ...o.also])];
  return odd ? o.answer : answers.ok({});
};
const putName = (r: FixtureRequest) => {
  const v = (r.body as { value?: unknown } | null)?.value;
  if (typeof v === 'string') { world.names = JSON.parse(v) as Record<string, string>; world.namesVer++; }
};
const putRealms = (r: FixtureRequest) => {
  const v = (r.body as { realm_ids?: unknown } | null)?.realm_ids;
  if (Array.isArray(v)) world.realms[cidOf(r)] = v.filter((x): x is string => typeof x === 'string');
};

interface Write { answer: FixtureAnswer; applies: boolean; also?: string[]; once?: boolean; then?: FixtureAnswer }
interface Opts {
  /** many: the world's computers plus MANY_EXTRA more (node-01...), enough to expand the picked list. */
  computers?: 'all' | 'none' | 'error' | 'slow' | 'many';
  /** failAfterPut: only the names read right after each name write fails (the write itself landed). noEtag: the read
   *  answers without an ETag, so no name write is sent. */
  namesRead?: 'ok' | 'error' | 'failAfterPut' | 'noEtag';
  name?: Write;
  computer?: Write;
  /** A computer's own write outcome, by computer name, over `computer` (a run with mixed outcomes). */
  computerBy?: Readonly<Record<string, Write>>;
  /** Each computer with its colour as the API keeps it (core worldColours; cedar's is not a hex colour). */
  colours?: boolean;
  /** 'error': the keys and the realms' counts do not answer. */
  reach?: 'ok' | 'error';
  /** A second computer in the first realm with the name of the first one, on another server. */
  twins?: boolean;
}
/** The second "atlas" of `twins`. */
export const TWIN = 'c0a7160000000000000000a1';
const twinRow = () => ({ ...row(W.computer('atlas')), id: TWIN, project_alias: 'Second project', server_name: FALCON.name, server_display_name: FALCON.display_name, server: FALCON, realm_ids: (world.realms[TWIN] ??= [R_HOME]) });
export const MANY_EXTRA = 16;
// The extra computers take the world's valid colours in turn (core worldColours; cedar's is not a colour).
const MANY_COLOURS = ['atlas', 'borealis', 'ember', 'fjord'].map((n) => worldColours[n] ?? '');
/** The extra computers' names (node-01...), the last one long, and with colours their colour as the API keeps it. */
export const manyExtra: readonly { name: string; color: string }[] = Array.from({ length: MANY_EXTRA }, (_, i) => ({
  name: i === MANY_EXTRA - 1 ? 'node-16-build-and-release-runner-eu-west-long-name' : `node-${String(i + 1).padStart(2, '0')}`,
  color: MANY_COLOURS[i % MANY_COLOURS.length] ?? '',
}));
const manyRows = (colours: boolean) => {
  const [first] = W.computers;
  return first ? manyExtra.map((x, i) => ({ ...row(first), id: `c0a7159${String(i).padStart(17, '0')}`, name: x.name, realm_ids: [], ...(colours ? { color: x.color } : {}) })) : [];
};
// Only the realm-name key: other vault keys fall through to core's own rules.
const names = { when: (r: FixtureRequest) => r.path.endsWith('/hoody.realm-aliases') };
// The keys of the Keys page's sample, by the same names, realms and states (its expired one is left out, as the page does).
const [R_HOME = '', R_ACME = '', R_LAB = ''] = W.realms.map((r) => r.id);
const KEYS = [
  { id: 'a11000000000000000000001', alias: 'ci-deploy', realm_ids: [R_HOME], is_enabled: true, expires_at: null },
  { id: 'a11000000000000000000002', alias: 'hoody share defghijklmno Alex', realm_ids: [R_HOME], is_enabled: true, expires_at: null },
  { id: 'a11000000000000000000003', alias: 'laptop-cli', realm_ids: [R_HOME, R_ACME], is_enabled: false, expires_at: null },
  { id: 'a11000000000000000000004', alias: 'finance-export', realm_ids: [R_ACME], is_enabled: true, expires_at: null },
  { id: 'a11000000000000000000005', alias: 'hoody-agent auto 7f3a', realm_ids: [], is_enabled: true, expires_at: null },
  { id: 'a11000000000000000000006', alias: 'sdk-readonly', realm_ids: [], is_enabled: true, expires_at: null },
];
const VAULT: Readonly<Record<string, readonly string[]>> = { [R_HOME]: ['github-token', 'smtp-password', 'backup-key'], [R_ACME]: ['acme-database', 'stripe-test-key'], [R_LAB]: ['openrouter-key'] };
const inRealmN = (id: string) => ({
  computers: Object.values(world.realms).filter((r) => r.includes(id)).length,
  projects: W.projects.filter((p) => p.realm === id).length,
  servers: 0,
  auth_tokens: KEYS.filter((k) => k.realm_ids.includes(id)).length,
});
/** The realm list as the API answers it: only realms something carries, each with its counts. A realm that is only a name is in
 *  neither part. */
const realmList = (ids: readonly string[]) => {
  const carried = ids.map((id) => [id, inRealmN(id)] as const).filter(([, n]) => n.computers + n.projects + n.servers + n.auth_tokens > 0);
  return { data: { realm_ids: carried.map(([id]) => id), usage: Object.fromEntries(carried), total: carried.length } };
};
/** A realm nothing is left in but one computer: the one that can be deleted (state `removable`). */
export const OLD_REALM = 'f40000000000000000000004';
/** What is in each realm and what reaches it. `reach: 'error'`: neither answers. */
const holders = (reach: 'ok' | 'error' = 'ok'): FixtureRule[] => [
  reply(routes.usage, () => (reach === 'error' ? answers.refused(500, 'SERVER_ERROR')
    : answers.ok(realmList([...new Set([...W.realms.map((r) => r.id), ...Object.keys(world.names)])])))),
  reply(routes.keys, () => (reach === 'error' ? answers.refused(500, 'SERVER_ERROR') : answers.ok({ data: KEYS }))),
  reply(vaultNamesRoute, (r) => answers.ok({ data: (VAULT[String((r.query as { realm_id?: unknown } | undefined)?.realm_id ?? '')] ?? []).map((key) => ({ key })) })),
];
const rules = (o: Opts = {}): FixtureRule[] => [
  ...holders(o.reach),
  reply(vaultKeyRoute, () => {
    const fail = o.namesRead === 'error' || world.failNext;
    world.failNext = false;
    if (fail) return answers.refused(500, 'SERVER_ERROR');
    const ok = answers.ok({ data: { value: JSON.stringify(world.names) } });
    return o.namesRead === 'noEtag' ? ok : { ...ok, headers: { etag: `"names-${world.namesVer}"` } };
  }, names),
  reply(vaultKeyPutRoute, (r) => { if (o.namesRead === 'failAfterPut') world.failNext = true; return write(o.name, putName)(r); }, names),
  reply(routes.computers, () =>
    o.computers === 'error' ? answers.refused(500, 'SERVER_ERROR')
      : o.computers === 'slow' ? answers.slow({ data: { computers: W.computers.map(row) } }, 60000)
        : answers.ok({ data: { computers: o.computers === 'none' ? [] : [...W.computers.map((c) => (o.colours ? { ...row(c), color: worldColours[c.name] } : row(c))), ...(o.computers === 'many' ? manyRows(!!o.colours) : []), ...(o.twins ? [twinRow()] : [])] } })),
  reply(routes.computer, (r) => answers.ok({ data: { id: cidOf(r), realm_ids: world.realms[cidOf(r)] ?? [] } })),
  reply(routes.setRealms, (r) => write(o.computerBy?.[W.computers.find((c) => c.id === cidOf(r))?.name ?? ''] ?? o.computer, putRealms)(r)),
];

/** Once per load, before anything was moved: every computer of the world is in Personal as well. */
const joinPersonal = (): void => {
  if (world.joined) return;
  world.joined = true;
  for (const [id, has] of Object.entries(world.realms)) if (!has.includes(R_HOME)) world.realms[id] = [R_HOME, ...has];
};

/** The Hub's own realm list with the fourth realm in it, until its name is cleared and no computer is left in it: then it is
 *  gone from that list too, as the API has it. */
const oldRealm = (): FixtureRule[] => {
  const ids = W.realms.map((r) => r.id);
  return realmsFixture([...ids, OLD_REALM], { [OLD_REALM]: 'Old prototype' }).map((r, i) => (i !== 1 ? r : {
    ...r,
    answer: () => {
      const all = world.names[OLD_REALM] || Object.values(world.realms).some((x) => x.includes(OLD_REALM)) ? [...ids, OLD_REALM] : ids;
      return answers.ok(realmList(all));
    },
  }));
};

const lost = answers.pending5xx(502);

export default defineFixtures({
  default: 'default',
  states: {
    buyer: [...buyerFixtures('buyer'), ...rules({ computers: 'none' })],
    eligible: [...buyerFixtures('eligible'), ...rules({ computers: 'none' })],
    inLine: [...buyerFixtures('inLine'), ...rules({ computers: 'none' })],
    availabilityUnread: [...buyerFixtures('availabilityUnread'), ...rules({ computers: 'none' })],
    default: rules({ colours: true }),
    /** The one world of the joined Hub (Computers and Billing have one of the same name): all eight computers are in Personal
     *  too, so the menu, Home, the pickers and this page name the same ones. */
    world: [
      reply(routes.computers, () => { joinPersonal(); return answers.ok({ data: { computers: W.computers.map((c) => ({ ...row(c), color: worldColours[c.name] })) } }); }, { times: 1 }),
      reply(routes.usage, () => { joinPersonal(); return answers.ok(realmList(Object.keys(world.names))); }, { times: 1 }),
      ...rules({ colours: true }),
    ],
    /** A fourth realm with a name and nothing in it: it can be deleted. */
    removable: [
      reply(vaultKeyRoute, () => { world.names[OLD_REALM] ??= 'Old prototype'; return { ...answers.ok({ data: { value: JSON.stringify(world.names) } }), headers: { etag: `"names-${world.namesVer}"` } }; }, { ...names, times: 1 }),
      reply(routes.usage, () => { world.names[OLD_REALM] ??= 'Old prototype'; return answers.ok(realmList(Object.keys(world.names))); }, { times: 1 }),
      ...rules({ colours: true }),
      ...oldRealm(),
    ],
    /** The same realm with one computer that is only in it: Delete asks where the computer goes. */
    removableWith: [
      reply(vaultKeyRoute, () => { world.names[OLD_REALM] ??= 'Old prototype'; return { ...answers.ok({ data: { value: JSON.stringify(world.names) } }), headers: { etag: `"names-${world.namesVer}"` } }; }, { ...names, times: 1 }),
      reply(routes.computers, () => { world.realms[W.computer('harbor').id] = [OLD_REALM]; return answers.ok({ data: { computers: W.computers.map((c) => ({ ...row(c), color: worldColours[c.name] })) } }); }, { times: 1 }),
      reply(routes.usage, () => {
        world.names[OLD_REALM] ??= 'Old prototype';
        world.realms[W.computer('harbor').id] = [OLD_REALM];
        return answers.ok(realmList(Object.keys(world.names)));
      }, { times: 1 }),
      ...rules({ colours: true }),
      ...oldRealm(),
    ],
    /** The keys and counts do not answer: "not known", never "none". */
    reachFailed: rules({ colours: true, reach: 'error' }),
    /** No computer yet: the realm can only start empty. */
    empty: rules({ computers: 'none' }),
    /** The computers list does not answer. */
    error: rules({ computers: 'error' }),
    loading: rules({ computers: 'slow' }),
    /** The realm names cannot be read: the name cannot be checked, so Next waits. */
    namesFailed: rules({ namesRead: 'error' }),
    /** The name's first answer is lost and it did not land; a second send lands. */
    nameLost: rules({ name: { answer: lost, applies: false, once: true } }),
    /** The name's first answer is lost and it did not land; the second send is refused. */
    nameLostThenRefused: rules({ name: { answer: lost, applies: false, once: true, then: answers.refused(400, 'VALIDATION_ERROR') } }),
    /** The name's answer is lost but it did land. */
    nameLanded: rules({ name: { answer: lost, applies: true } }),
    /** The names read answers without an ETag: the name is refused before it is sent. */
    nameNoEtag: rules({ namesRead: 'noEtag' }),
    /** The name is refused. */
    nameRefused: rules({ name: { answer: answers.refused(400, 'VALIDATION_ERROR'), applies: false } }),
    /** The name write is answered, but the names read right after fails: not called made until Check again. */
    nameUnchecked: rules({ namesRead: 'failAfterPut' }),
    /** Each computer's answer is lost but the change landed. */
    computerLanded: rules({ computer: { answer: lost, applies: true } }),
    /** Each computer's answer is lost; it landed, but another realm was added right after, so the read-back is not
     *  the exact set sent: saved, with the lost send still held (HELD) until a check proves it or Dismiss frees it. */
    computerHeld: rules({ computer: { answer: lost, applies: true, also: [W.realms[W.realms.length - 1]?.id ?? ''] } }),
    /** Each computer's change is refused. */
    computerRefused: rules({ computer: { answer: answers.refused(403, 'FORBIDDEN'), applies: false } }),
    /** Each computer's answer is lost and the change did not land: whether it was added stays unknown. */
    computerUnknown: rules({ computer: { answer: lost, applies: false } }),
    /** The first computer change's answer is lost and it did not land; a later one lands. */
    computerLostOnce: rules({ computer: { answer: lost, applies: false, once: true } }),
    /** Two computers of one name in the first realm. */
    twins: rules({ colours: true, twins: true }),
    /** Mixed outcomes: the first computer is added, the second's answer is lost (it did not land), the third is
     *  refused. */
    computerMixed: rules({ computerBy: {
      [W.computers[1]?.name ?? '']: { answer: lost, applies: false },
      [W.computers[2]?.name ?? '']: { answer: answers.refused(403, 'FORBIDDEN'), applies: false },
    } }),
    /** More computers than the summary shows at first. */
    many: rules({ computers: 'many', colours: true }),
    /** Computer colours: the Computers step draws each computer's mark; cedar's value is not a hex colour (none). */
    colours: rules({ colours: true }),
    /** A shared-access (token) session: no realm can be made. */
    pinned: [fixtureSession({ kind: 'token', caps: ['computers.read'], realm: W.realms[0]?.id ?? '' }), ...rules()],
  },
});

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets the last one. Every fixture module with memory exports this name (pages/fixture-memory.term.test.ts). */
export function resetFixtureServer(): void {
  resetRealmsWorld();
}

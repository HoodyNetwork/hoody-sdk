// fixtures.ts: core's own fake answers, so the shell boots and its realm switcher works in fixture mode.
// A page's fixtures go first in the rule list; these fill in the account and realm reads.
//   default      fixtureWorld: Ada signed in, its realms named by their aliases, every switch succeeds
//   suspended    the account is suspended (bootLive answers 'banned')
//   switchFails  the target realm does not answer: the switch is refused and says so
//   slowSwitch   the probe takes 2.5 s (the switcher's busy state)
//   every state also answers GET /computers (containersRoute, realm-filtered world computers) and the bell (summary and list) from fixtureWorld's notifications
//   announcement bars ride the summary only when the address asks (`?announce=`, fixtureBars below), so no other page's
//                shots or specs change; closing one and its view answer 200
//   lifecycleFixtures (not a state: rules a page spreads into its own states, first) answer the shared computer
//                Start/Resume/Stop: ok, refused (409), or unknown (a 5xx: "may have gone through"; the world's
//                computers keep their status, so a read-back proves nothing and the change stays held)
//   setupInvite / setupInviteFailed / setupWaiting / setupCapacity / setupMailbox / setupExpired / setupEmpty
//                the account setup state (useSetupState) when the account has no computer; default is
//                the free server claimed (setupFixtures 'provisioning', read as 'empty'). Redeem answers 'refresh', retry answers 'queued'.
import { agentRoutes } from './agent/routes';
import { containersRoute } from './computer';
import { loginCheckRoutes } from './computer-login';
import { hostEnv } from './host-env';
import { PLAN_REALMS, REALM_CAP_FIELD, REALM_CAP_MAX, REALM_CAP_REACHED, REALM_CAP_USED } from './realmLimit';
import { realm as selectedRealm } from './ctx';
import { meRoute } from './lifecycle';
import { versionRoute } from './kit-io';
import { computerStatsRoute } from './sharedReads';
import { computerLifecycleRoute } from './power';
import { notificationListRoute, notificationSummaryRoute } from './notifications';
import { barDismissRoute, barSeenRoute } from './announcements';
import { probeRoute, realmsRoute, vaultKeyPutRoute, vaultKeyRemoveRoute, vaultKeyRoute, vaultNamesRoute } from './realm';
import { redeemRoute, retrySetupRoute, setupFixtures, type SetupKind } from './setup';
import { answers, defineFixtures, reply, transport, type FixtureRequest, type FixtureRule } from './transport';
import { fixtureWorld } from './world';

/** fixtureWorld's second realm (Acme client). */
export const FIXTURE_REALM_2 = fixtureWorld.realms[1]!.id;

const W = fixtureWorld;
// The address is read per request (fixtureReadyTheme), never at module load.
const me = (banned: boolean) =>
  reply(meRoute, () => answers.ok({ data: { id: W.account.id, username: W.account.username, email: W.account.email, is_banned: banned, ...fixtureReadyTheme() } }));
/** The account's ready-made theme (dev, shots and the shell matrix), by the page's `?ready-theme=` ("full" or
 *  "simple"), as the API answers: "full" is an account that never picked (rev 0), "simple" its first pick (rev 1).
 *  Without it /auth/me carries no theme field, as an API without the ready-made theme. */
export function fixtureReadyTheme(): Record<string, unknown> {
  const v = new URLSearchParams(hostEnv().pageAddress?.search ?? '').get('ready-theme');
  return v === 'full' || v === 'simple' ? { hub_ready_theme: v, hub_ready_theme_rev: v === 'full' ? 0 : 1 } : {};
}
/** Computers per realm in the world. */
export const worldUsage = (): Record<string, { computers: number }> =>
  Object.fromEntries(W.realms.map((r) => [r.id, { computers: W.computers.filter((c) => c.realm_ids.includes(r.id)).length }]));
/** Returns the aliases used by the fixture world. */
export const worldAliases = (): Record<string, string> => Object.fromEntries(W.realms.map((r) => [r.id, r.name]));
/** The Realm limit the sample world's realm list reports, by the page's `?realmcap=` (dev and shots): `under`, `at`,
 *  `over` (more realms than the limit, kept from before), `top` (the top plan at its limit), `limit` (an answer without
 *  the use). Without the parameter the answer carries no cap, as an API that reports none. */
export function fixtureRealmCap(): Record<string, unknown> | null {
  const which = new URLSearchParams(hostEnv().pageAddress?.search ?? '').get('realmcap') ?? '';
  const cap = (max: number, used: number | null): Record<string, unknown> => ({ [REALM_CAP_MAX]: max, ...(used === null ? {} : { [REALM_CAP_USED]: used }), [REALM_CAP_REACHED]: used !== null && used >= max });
  const n = W.realms.length;
  if (which === 'under') return cap(PLAN_REALMS.free, n);
  if (which === 'at') return cap(PLAN_REALMS.free, PLAN_REALMS.free);
  if (which === 'over') return cap(PLAN_REALMS.free, PLAN_REALMS.free + 3);
  if (which === 'top') return cap(PLAN_REALMS.bareMetal, PLAN_REALMS.bareMetal);
  if (which === 'limit') return cap(PLAN_REALMS.paid, null);
  return null;
}
const realms = reply(realmsRoute, () => {
  const cap = fixtureRealmCap();
  return answers.ok({ data: { realm_ids: W.realms.map((r) => r.id), usage: worldUsage(), ...(cap ? { [REALM_CAP_FIELD]: cap } : {}) } });
});
// The alias map's read carries an ETag, as the API's does, so a rename can send If-Match.
/** The fake answer of the alias map's read with these names. It lives here because this table is the one core file
 *  that may name a vault value route without sending it (realm.vault.guard.test.ts). */
export const aliasesReply = (aliases: Readonly<Record<string, string>>): FixtureRule =>
  reply(vaultKeyRoute, { ...answers.ok({ data: { value: JSON.stringify(aliases) } }), headers: { etag: '"aliases-1"' } });
/** The account's own themes in the sample vault (kit/theme/v3/kept.ts LIST_KEY and THEME_KEY), and the SSH servers it keeps
 *  (sshServers.ts). They are kept for the tab, so a theme that is kept here is still on after a load (app/e2e-themes.ts). A
 *  stored value counts up its version, and a write over another version is refused. */
const THEMES_AT = 'hub_fx_themes';
const themeKeyOf = (req: FixtureRequest): string => decodeURIComponent(req.path.split('/').pop() ?? '');
const ofThemes = { when: (req: FixtureRequest) => /^hoody\.(hub-theme(s$|\.)|ssh-servers$)/.test(themeKeyOf(req)) };
type StoredThemes = Record<string, { value: string; n: number }>;
const storedThemes = (): StoredThemes => JSON.parse((typeof sessionStorage === 'undefined' ? null : sessionStorage.getItem(THEMES_AT)) ?? '{}') as StoredThemes;
const storeThemes = (all: StoredThemes): void => { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(THEMES_AT, JSON.stringify(all)); };
const themesVault: FixtureRule[] = [
  reply(vaultKeyRoute, (req) => {
    const s = storedThemes()[themeKeyOf(req)];
    const at = s ? new Date(0).toISOString() : null;
    const headers: Record<string, string> = s ? { etag: `"theme-${s.n}"` } : {};
    return { ...answers.ok({ data: { value: s?.value ?? null, created_at: at, updated_at: at } }), headers };
  }, ofThemes),
  reply(vaultKeyPutRoute, (req) => {
    const all = storedThemes();
    const key = themeKeyOf(req);
    const had = all[key];
    if ((req.ifNoneMatch === '*' && had) || (req.ifMatch && req.ifMatch !== (had ? `"theme-${had.n}"` : ''))) return { status: 412, body: { error: 'Precondition Failed', code: 'PRECONDITION_FAILED' } };
    storeThemes({ ...all, [key]: { value: (req.body as { value: string }).value, n: (had?.n ?? 0) + 1 } });
    return answers.ok({});
  }, ofThemes),
  reply(vaultKeyRemoveRoute, (req) => {
    const { [themeKeyOf(req)]: _out, ...rest } = storedThemes();
    storeThemes(rest);
    return answers.ok({});
  }, ofThemes),
  reply(vaultNamesRoute, () => answers.ok({ data: Object.keys(storedThemes()).map((key) => ({ key })) })),
];
const vault = [...themesVault, aliasesReply(worldAliases()), reply(vaultKeyPutRoute, answers.ok({}))];

// Announcement bars (dev and shots), by the page's `?announce=`: a kind (`incident`, `maintenance`, `good_news`,
// `notice`), `stack` (an incident nobody may close, a maintenance and a good news: the "+2 more" stack), `all` (every
// kind, the incident twice: two that cannot be closed), `long` (a good news whose sentence wraps on a phone) or
// `seconds` (a good news that closes itself after 15 s). Without the parameter the summary carries none, as an API
// with no live bar.
const minutesAgo = (m: number): string => new Date(Date.now() - m * 60_000).toISOString();
const inHours = (h: number): string => new Date(Date.now() + h * 3_600_000).toISOString();
const bar = (id: string, kind: string, text: string, more: Record<string, unknown> = {}) => ({
  id, bar_kind: kind, display: 'bar', title: text, bar_text: text, dismissible: true, auto_close_after_seconds: null, auto_close_after_views: null,
  link_url: null, link_label: null, bar_rev: 1, bar_views: 0, starts_at: null, expires_at: null, created_at: minutesAgo(30), ...more,
});
const BAR = {
  incident: bar('ann_incident', 'incident', 'Some computers are slow to start. We are working on it and will post an update within the hour.', {
    dismissible: false, link_url: 'https://status.hoody.com/', link_label: 'Status page', expires_at: inHours(6), created_at: minutesAgo(12),
  }),
  incident2: bar('ann_incident_2', 'incident', 'Sign-in by email code is delayed. Signing in with a password works.', { dismissible: false, expires_at: inHours(2), created_at: minutesAgo(40) }),
  maintenance: bar('ann_maintenance', 'maintenance', 'Planned maintenance on Sunday from 02:00 to 02:30 UTC: changes may wait a few minutes.', {
    display: 'both', link_url: '/notifications', link_label: 'Details', expires_at: inHours(72),
  }),
  good_news: bar('ann_good_news', 'good_news', 'Computers now keep their files when you change plans.', {
    link_url: 'https://docs.hoody.com/', link_label: 'Read more', created_at: minutesAgo(90),
  }),
  notice: bar('ann_notice', 'notice', 'Your monthly AI credit renews on the 1st.', { created_at: minutesAgo(200) }),
  long: bar('ann_long', 'good_news', 'Computers now keep their files, their programs and their settings when you change plans, and moving one to a bigger plan takes under a minute.', {
    link_url: '/billing', link_label: 'See plans',
  }),
  seconds: bar('ann_seconds', 'good_news', 'Welcome back, Ada. Your computers are ready.', { auto_close_after_seconds: 15 }),
} as const;
/** The bars the summary carries for the page's `?announce=` (see above); none without it. */
export function fixtureBars(): readonly Record<string, unknown>[] {
  const which = new URLSearchParams(hostEnv().pageAddress?.search ?? '').get('announce') ?? '';
  if (which === 'stack') return [BAR.incident, BAR.maintenance, BAR.good_news];
  if (which === 'all') return [BAR.incident, BAR.incident2, BAR.maintenance, BAR.good_news, BAR.notice];
  if (which === 'incident' || which === 'maintenance' || which === 'good_news' || which === 'notice' || which === 'long' || which === 'seconds') return [BAR[which]];
  return [];
}

// The bell: fixtureWorld's notifications, newest first; the list answers either box, one page.
const unread = W.notifications.filter((n) => !n.read);
const wireNotice = (n: (typeof W.notifications)[number]) => ({ id: n.id, title: n.title, message: n.body, severity: n.kind.toUpperCase(), created_at: n.at, is_read: n.read });
const notices = [
  reply(notificationSummaryRoute, () => answers.ok({ data: { unread_count: unread.length, is_capped: false, latest_id: unread[0]?.id ?? null, latest_created_at: unread[0]?.at ?? null, poll_interval_seconds: 300, bars: fixtureBars() } })),
  reply(barDismissRoute, answers.ok({ data: {} })),
  reply(barSeenRoute, answers.ok({ data: {} })),
  reply(notificationListRoute, (req) => {
    const rows = W.notifications.filter((n) => (req.query.unread_only === 'true' ? !n.read : req.query.read_only === 'true' ? n.read : true));
    return { status: 200, body: { data: rows.map(wireNotice), pagination: { total: rows.length, totalPages: 1 } } };
  }),
];

// Each sample session has its own atlas. Two agent checks see it down before it comes back.
const starts = new WeakMap<ReturnType<typeof transport>, number>();
const restarting = (id: string) => id === W.current.id && Date.now() < (starts.get(transport()) ?? 0);
const atlasVersion = () => {
  const start = starts.get(transport());
  const ready = start === undefined || Date.now() < start;
  const newest = '20261228-124500';
  return {
    id: W.current.id,
    hoody_programs: { running_version: ready ? '20261224-101112' : newest, available_version: newest, update_ready: ready },
    started_at: new Date(ready ? W.now - 51 * 3_600_000 : start).toISOString(), started_at_exact: true,
    // Pages that only borrow this answer (Files names the disk of the computer it copies to) need it to be whole.
    // Its server is a whole machine of 1,000 GB (core/world.ts).
    disk: { root: { usage: 4_300_000_000, total: 1000 * 1024 ** 3 } },
  };
};
const atlasRestart = [
  reply(computerLifecycleRoute, () => {
    starts.set(transport(), Date.now() + 8_000);
    return answers.ok({ data: {} });
  }, { when: (r) => r.path.endsWith('/' + W.current.id + '/restart') }),
  reply(versionRoute, answers.pending5xx(), { when: (r) => restarting(r.target?.container.id ?? '') }),
];

// The computer list: fixtureWorld's computers in the selected realm ('all': every one).
const computers = reply(containersRoute, () => {
  const r = selectedRealm();
  return { status: 200, body: { data: { computers: W.computers.filter((c) => r === 'all' || c.realm_ids.includes(r)).map((c) => restarting(c.id) ? { ...c, status: 'restarting' } : c) } } };
});

const setupActs = [reply(redeemRoute, answers.ok({ data: {} })), reply(retrySetupRoute, answers.ok({ data: {} }))];
// Let pages with their own agent capabilities answer first once atlas is back.
const atlasBack = reply(versionRoute, answers.ok({ api_version: '1', supported: ['1'], available: ['1'], pinned_realm: null, capabilities: [] }),
  { when: (r) => r.target?.container.id === W.current.id && starts.has(transport()) });
// One session no page's sample data has: not there, as the agent says it. A page answers for its own sessions only.
const noSession = reply(agentRoutes.session, answers.refused(404, 'not_found'));
const base = [noSession, me(false), realms, reply(probeRoute, answers.ok({ data: [] })), ...vault, ...setupActs, ...notices, computers, atlasBack];
const setup = (k: SetupKind, signupCodeFailed?: boolean) => [...setupFixtures(k, { signupCodeFailed }), ...base];

/** The shared computer lifecycle change's answers, for a page's own fixture states (spread them first). */
export const lifecycleFixtures = Object.freeze({
  restarting, atlasVersion, atlasRestart,
  atlas: [...atlasRestart, reply(computerStatsRoute, () => answers.ok({ data: atlasVersion() }),
    { when: (r) => r.path.endsWith('/' + W.current.id + '/stats') })],
  ok: [reply(computerLifecycleRoute, answers.ok({ data: {} }))],
  refused: [reply(computerLifecycleRoute, answers.refused(409, 'INVALID_STATE'))],
  unknown: [reply(computerLifecycleRoute, answers.pending5xx())],
});

/** A computer that asks for a user name and password (core/computer-login.ts), for a page's own fixture states: the answer its
 *  address gives in place of a program's, and the Hub's check of a typed login (every login typed there is a wrong one). */
const asksForLogin = Object.freeze({ ...answers.refused(401, 'AUTH_REQUIRED'), headers: { 'x-hoody-error-code': 'AUTH_REQUIRED' } });
export const loginFixtures = Object.freeze({
  answer: asksForLogin,
  check: () => [reply(loginCheckRoutes().agent, asksForLogin), reply(loginCheckRoutes().kit, asksForLogin)],
});

export const coreFixtures = defineFixtures({
  default: 'default',
  states: {
    default: setup('provisioning'),
    setupInvite: setup('invite'),
    setupInviteFailed: setup('invite', true),
    setupWaiting: setup('waiting'),
    setupCapacity: setup('capacity'),
    setupMailbox: setup('mailbox'),
    setupReview: setup('review'),
    setupHeld: setup('held'),
    setupEmailChange: setup('emailChange'),
    setupExpired: setup('expired'),
    setupEmpty: setup('empty'),
    suspended: [me(true), realms, reply(probeRoute, answers.ok({ data: [] })), ...vault, ...setupActs, ...setupFixtures('provisioning'), ...notices],
    switchFails: [me(false), realms, reply(probeRoute, answers.pending5xx(503)), ...vault, ...notices],
    slowSwitch: [me(false), realms, reply(probeRoute, answers.slow({ data: [] })), ...vault, ...notices],
  },
});

/** The same empty account at each entry point. Only the availability read changes: `buyer` can have no free server, `eligible` needs a
 *  code, `inLine` is in line for a free server. */
export function buyerFixtures(state: 'buyer' | 'eligible' | 'inLine' | 'availabilityUnread'): FixtureRule[] {
  const none = reply(containersRoute, answers.ok({ data: { computers: [] } }));
  if (state === 'inLine') return [...setupFixtures('waiting', { full: true }), none];

  return [
    ...setupFixtures(state === 'buyer' ? 'unavailable' : 'invite', { full: true, partial: state === 'availabilityUnread', country: true }),
    reply(containersRoute, answers.ok({ data: { computers: [] } })),
  ];
}

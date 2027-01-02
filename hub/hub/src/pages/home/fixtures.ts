// Fake-API states of the home page for hub:dev, hub:shots, tests and specs, in core's format: the
// answers of the routes the page reads, built from the one fixture world (Ada, her realms, atlas).
import { aliasRoutes, answers, versionRoute, botsListRoute, chatListRoutes, claimCheckFixtures, defineFixtures, defineRoute, fixtureWorld, freeTierRoute, hostEnv, lifecycleFixtures, manyComputers, notificationSummaryRoute, programRoutes, projectStatsRoute, redeemRoute, reply, retrySetupRoute, serversRoute, setupFixtures, subsListRoute, type FixtureRule } from '@core';
import { awayRoutes } from './away/routes';
import { containersRoute } from './data';
import { socialStatsRoute } from './stars';
import { optionRules, plansRule } from '../onboarding/fixtures.links';

/** Redeem POSTs the fixture world received (tests assert a held change sends nothing again). */
export const sent = { redeem: 0, retry: 0 };
/** Tests flip it: the free-tier status answers a reason this Hub does not know from then on (state heldClaimThenUnknown). */
export const turns = { unknown: false };
const claimable = { claim_blocked_reason: 'none', hold: { kind: 'timed', release_at: '2026-01-01T00:00:00.000Z', next_action: 'claim', review_state: 'none', denied_reason: null } };
const checkWaitingRead = { gate_enabled: true, claim_blocked_reason: 'check_waiting', free_server_waiting: false, claim_check: { state: 'not_invited', invited_at: null, ahead: false, passed_at: null, review_reason: null, refused_reason: null, can_start: false } };
const checkAsked = { gate_enabled: true, claim_blocked_reason: 'check_required', free_server_waiting: false, claim_check: { state: 'invited', invited_at: '2026-11-10T09:00:00.000Z', ahead: false, passed_at: null, review_reason: null, refused_reason: null, can_start: true } };
const inReview = { claim_blocked_reason: 'hold_review', hold: { kind: 'review', release_at: null, next_action: 'review_pending', review_state: 'pending', denied_reason: null } };
const W = fixtureWorld;
const personal = W.realms[0]!.id;
const raw = (c: (typeof W.computers)[number], createdAt = c.created_at) => ({
  id: c.id,
  name: c.name,
  status: c.status,
  project_id: c.project_id,
  server_name: c.server_name,
  server_id: c.server_id, server_display_name: c.server_display_name,
  realm_ids: c.realm_ids,
  created_at: createdAt,
  server: { country: c.server.country, city: c.server.city },
  // No access rules, as the API says it: the whole Hub's sample run reads this list on every page.
  has_proxy_permissions: false,
  proxy_permissions_scope: 'none',
});
const here = W.computers.filter((c) => c.realm_ids.includes(personal));
const list = (rows: Array<Record<string, unknown>>) => reply(containersRoute, answers.ok({ data: { computers: rows } }));
// Key ids as the API writes them (24 lowercase hex): the shared key-list rule refuses any other id.
const keyId = (i: number): string => (i + 1).toString(16).padStart(24, 'a0');
// The account's key list, for the pages opened from these states (Home itself reads no keys).
const tokensRoute = defineRoute<{ data?: unknown[] }>({ method: 'GET', path: '/auth/tokens', scope: 'base', baseOnly: true });
const keys = (n: number) => reply(tokensRoute, answers.ok({ data: W.keys.slice(0, n).map((_k, i) => ({ id: keyId(i) })) }));
/** Every running computer answers with no Bots. */
const noBots = reply(botsListRoute, answers.ok({ items: [] }));
/** The first computer's Bots, `n` of them with a report nobody has looked at (the third one's run failed); the others have no Bots. */
const reportCap = reply(versionRoute, answers.ok({ capabilities: [{ name: 'bot_unseen_report', supported: true, available: true }] }));
const reportBots = (n: number) => reply(botsListRoute, (req) => answers.ok({
  items: req.target?.container.id !== here[0]?.id ? [] : [
    { name: 'Digest', title: 'Morning summary', first_line: 'Three deploys went out and one invoice is still open.', failed: false, h: 2 },
    { name: 'Notes', title: 'Notes of the week', first_line: 'Five meetings were filed.', failed: false, h: 9 },
    { name: 'Scout', title: 'Nightly deploy check', first_line: 'The app did not answer, so the check could not run.', failed: true, h: 5 },
  ].slice(0, n).map(({ name, title, first_line, failed, h }, i) => {
    const at = new Date(Date.now() - h * 3_600_000).toISOString();
    return { id: name.toLowerCase(), uid: `u-${i}`, realm: 'global', name, pending_gate: null, channels: [], last_activity: at, unseen_report: { seq: 8, at, title, first_line, failed } };
  }),
}));

/** The first computer's Bots, as its agent lists them: Chief waits with a question, the others did something not long ago. */
const yardBots = reply(botsListRoute, (req) => {
  const items = req.target?.container.id !== here[0]?.id ? [] : [
    { name: 'Chief', min: 2, asks: true },
    { name: 'Support', min: 4, asks: false },
    { name: 'Digest', min: 130, asks: false },
  ].map(({ name, min, asks }) => ({
    id: name.toLowerCase(), uid: `u-${name}`, realm: personal, name, channels: [], last_activity: new Date(Date.now() - min * 60_000).toISOString(),
    pending_gate: asks ? { session_id: 's-chief', gate_id: 'g-chief', generation: 1, type: 'confirm', summary: 'May I run the build of my-app?' } : null,
  }));
  return answers.ok({ items, suspended_count: 0, meta: { total: items.length } });
});

let firstReadAt = 0;
const firstReads = () => Date.now() - (firstReadAt ||= Date.now());

// The page's `?crowd=1` (page.spec.ts): twelve computers with names from four letters to forty, one website of each kind, and no
// computer that answers. By the address, not a state of its own: only a web page has this row, so the terminal draws no screen of it.
const crowded = { when: () => new URLSearchParams(hostEnv().pageAddress?.search ?? '').get('crowd') === '1' };
const CROWD = ['atlas', 'production-build-runner-singapore-01', 'cedar', 'preview-of-the-new-signup-form-for-the-team', 'fjord-staging', 'birch', 'nightly-reports-frankfurt', 'lark', 'media-encoder-canada-east-02', 'dune', 'my-app-preview-environment', 'maple'] as const;
const crowdSite = (n: number, name: string, computer: number, enabled = true) => ({ id: n.toString(16).padStart(24, 'e'), alias: name, url: `https://${name}.example.com`, port: 3000 + n, program: 'http', computer_id: computer.toString(16).padStart(24, 'd'), enabled, created_at: '2026-06-01T10:00:00.000Z' });
const crowdSites = [crowdSite(1, 'menus', 1), crowdSite(2, 'notes-of-the-team', 2), crowdSite(3, 'status', 3, false)];
const crowd: FixtureRule[] = [
  reply(containersRoute, answers.ok({ data: { computers: CROWD.map((name, i) => ({ ...raw(here[0]!), id: (i + 1).toString(16).padStart(24, 'd'), name, status: i % 4 === 1 ? 'stopped' : 'running' })) } }), crowded),
  reply(aliasRoutes.list, answers.ok({ data: { aliases: crowdSites, count: crowdSites.length } }), crowded),
  reply(botsListRoute, answers.refused(500, 'SERVER_ERROR'), crowded),
  reply(programRoutes.overview, answers.refused(500, 'SERVER_ERROR'), crowded),
];

// What the Bots said last, and what ran by itself on the first two computers.
const minutesAgo = (min: number): string => new Date(Date.now() - min * 60_000).toISOString();
const SAID: Readonly<Record<string, readonly [number, string]>> = {
  chief: [2, 'The build is ready to run. I need your yes for the install.'],
  support: [4, 'Two new questions about the API came in, both answered. One asks for a higher rate limit, I kept that one for you.'],
  digest: [130, 'Three deploys went out, all green. The relay CLI passed 400 stars.'],
  scout: [55, 'Found the slow query: the sessions table has no index on user_id. The fix is one migration.'],
};
/** The account's own events were read and hold nothing new: without an answer the page says that it could not check them. */
const noEvents = reply(awayRoutes.events, answers.ok({ data: { events: [] } }));
const happened: FixtureRule[] = [
  noEvents,
  reply(awayRoutes.log, (req) => {
    const said = SAID[/\/bots\/([^/]+)\/log/.exec(req.path)?.[1] ?? ''];
    return answers.ok({ items: said ? [{ seq: 1, at: minutesAgo(said[0]), role: 'bot', text: said[1] }] : [], has_more: false });
  }),
  reply(awayRoutes.entries, (req) => {
    const first = req.target?.container.id === here[0]?.id;
    const entries = first ? [
      { id: 'backup', name: 'Copy the database', last_run: { status: 'finished', finished_at: minutesAgo(190), exit_code: 0 } },
      { id: 'smoke', name: 'Nightly test run', last_run: { status: 'finished', finished_at: minutesAgo(75), exit_code: 1 } },
    ] : [];
    return answers.ok({ entries, total: entries.length });
  }),
];

// A setup state is an account with no paid plan, said outright: where another page's rules answer the subscriptions
// read with a live plan, that plan would win over every free-server state (core/setup.ts).
const noPlan = reply(subsListRoute, answers.ok({ data: [], total: 0, limit: 200, offset: 0 }));
const stars = (n: number | null) => reply(socialStatsRoute, answers.ok({ data: { github: n } }));
/** A new version waits for these computers: each one's own answer, in the list of its project. */
const newVersion = (names: readonly string[]): FixtureRule => reply(projectStatsRoute, (r) => answers.ok({ data: { stats: W.computers.filter((c) => names.includes(c.name) && r.path.includes(c.project_id)).map((c) => ({ ...lifecycleFixtures.atlasVersion(), id: c.id })) } }));
const many: FixtureRule[] = [...lifecycleFixtures.atlasRestart, newVersion(['atlas']), ...crowd, list(here.map((c) => raw(c))), yardBots, ...happened, keys(2), stars(1000)];
const freeSetup = (...a: Parameters<typeof setupFixtures>): FixtureRule[] => [noPlan, ...setupFixtures(...a), ...optionRules, stars(1000)];
// The setup read asks the same route with include_expired: core's setup rule answers that one, the empty list the rest.
const plainList = (rows: Array<Record<string, unknown>>) => reply(containersRoute, answers.ok({ data: { computers: rows } }), { when: (r) => !r.query.include_expired });
const setup = (kind: Parameters<typeof setupFixtures>[0], failed?: boolean): FixtureRule[] => [plainList([]), ...freeSetup(kind, { signupCodeFailed: failed }), keys(0)];
// The free-server check: a check state, with the answers its three sends get (core claimCheckFixtures).
type CheckOpts = Parameters<typeof setupFixtures>[1] & Parameters<typeof claimCheckFixtures>[0];
const check = (kind: Parameters<typeof setupFixtures>[0], o: CheckOpts = {}): FixtureRule[] => [...claimCheckFixtures(o), plainList([]), ...freeSetup(kind, o), keys(0), plansRule()];

export default defineFixtures({
  default: 'many',
  states: {
    buyer: check('unavailable'),
    eligible: check('invite', { full: true }),
    inLine: check('waiting', { full: true }),
    oldApi: check('empty', { old: true }),
    availabilityUnread: check('invite', { partial: true }),
    replacing: check('replacing'),
    paidReserved: check('paidReserved'),
    buyerWidgets: [plainList([raw(here[0]!)]), keys(0), ...freeSetup('unavailable')],
    eligibleWidgets: [plainList([raw(here[0]!)]), keys(0), ...freeSetup('invite', { full: true })],
    unreadWidgets: [plainList([raw(here[0]!)]), keys(0), ...freeSetup('invite', { partial: true })],
    many,
    // Every running computer can take a new version, and none of them can.
    newVersions: [newVersion(W.computers.map((c) => c.name)), list(W.computers.map((c) => ({ ...raw(c), realm_ids: [personal] }))), ...many],
    noVersion: [newVersion([]), ...many],
    // Two stopped computers in the realm and none chosen (the shell picks a running one by itself, so only a stopped
    // realm or the person's "All computers" choice leaves it unchosen): the dashboard asks which one to show.
    pickOne: [list([{ ...raw(here[0]!), status: 'stopped' }, { ...raw(here[0]!), id: 'b'.repeat(24), name: 'orion', status: 'stopped' }]), keys(2)],
    // Pick-one with a computer that needs a look (tests: the chooser stays above Needs you).
    pickOneAttention: [list([{ ...raw(here[0]!), status: 'stopped' }, { ...raw(here[0]!), id: 'b'.repeat(24), name: 'orion', status: 'failed' }]), keys(2)],
    provisioning: setup('provisioning'),
    // No computer and no server, and the free one can be claimed now.
    claimReady: setup('empty'),
    loading: [reply(containersRoute, answers.slow({ data: { computers: [] } }, 600000)), keys(0)],
    failed: [reply(containersRoute, answers.refused(500, 'SERVER_ERROR')), keys(0)],
    emptyRealm: [list([]), keys(0)],
    invite: setup('invite'),
    // Setup never finishes (the polls run out and it stalls) and a retry is answered "blocked".
    stalledBlocked: [reply(retrySetupRoute, () => { sent.retry += 1; return answers.ok({ data: { blocked_reason: 'support_required' } }); }), ...setup('provisioning')],
    // The redeem is answered 200 with a reason the setup state does not show.
    inviteBlocked200: [reply(redeemRoute, answers.ok({ data: { claim_blocked_reason: 'account_flagged' } })), ...setup('invite')],
    // The redeem is refused by a busy server (429), not as a wrong code.
    inviteTrouble: [reply(redeemRoute, answers.refused(429, 'RATE_LIMITED')), ...setup('invite')],
    inviteFailed: setup('invite', true),
    // The redeem answer is lost and the read-back fails: the action stays locked.
    inviteRedeemLost: [reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }), reply(containersRoute, answers.ok({ data: { computers: [] } }), { times: 1, when: (r) => !r.query.include_expired }), reply(containersRoute, answers.refused(500, 'SERVER_ERROR'), { when: (r) => !r.query.include_expired }), ...freeSetup('invite'), keys(0)],
    // The redeem answer is lost, the first read-back fails and the next one answers: Check again opens the hold.
    inviteRedeemRecover: [reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }), reply(containersRoute, answers.ok({ data: { computers: [] } }), { times: 1, when: (r) => !r.query.include_expired }), reply(containersRoute, answers.refused(500, 'SERVER_ERROR'), { times: 1, when: (r) => !r.query.include_expired }), reply(containersRoute, answers.ok({ data: { computers: [] } })), ...freeSetup('invite'), keys(0)],
    // The sign-up code was refused, and a redeem's answer is lost with the read-back failing.
    inviteFailedThenLost: [reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }), reply(containersRoute, answers.ok({ data: { computers: [] } }), { times: 1, when: (r) => !r.query.include_expired }), reply(containersRoute, answers.refused(500, 'SERVER_ERROR'), { when: (r) => !r.query.include_expired }), ...freeSetup('invite', { signupCodeFailed: true }), keys(0)],
    // On the list for a free server: one comes by itself, an email follows; nothing to press but the Guide and plans.
    waiting: [...setup('waiting'), plansRule()],
    // The star button's number: over a thousand, not shown by the API, not read, and still being read.
    starsMany: [stars(1024), ...setup('waiting'), plansRule()],
    starsNone: [stars(null), ...setup('waiting'), plansRule()],
    starsFailed: [reply(socialStatsRoute, answers.refused(500, 'SERVER_ERROR')), ...setup('waiting'), plansRule()],
    starsSlow: [reply(socialStatsRoute, answers.slow({ data: { github: 1000 } }, 3000)), ...setup('waiting'), plansRule()],
    capacity: setup('capacity'),
    mailbox: setup('mailbox'),
    // The free server is given only after a review by the Hoody team: pending, then declined with the team's reason.
    review: setup('review'),
    reviewDenied: [plainList([]), ...freeSetup('review', { denied: true, deniedReason: 'We could not confirm this account. An invite code still works.' }), keys(0)],
    // Declined, and a redeem's answer is lost with the read-back still showing the review: the hold stays.
    reviewDeniedRedeemLost: [reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }), plainList([]), ...freeSetup('review', { denied: true }), keys(0)],
    // The free server is on hold for a while after sign-up: until a time, with no time said, and ended (claim it).
    held: setup('held'),
    // No time said: on hold with no end shown. Its time passed and the answer still says wait: the hold has ended.
    heldNoTime: [plainList([]), ...freeSetup('held', { releaseAt: null }), keys(0)],
    heldEnded: [reply(retrySetupRoute, () => { sent.retry += 1; return answers.ok({ data: {} }); }), plainList([]), ...freeSetup('held', { releaseAt: '2020-01-01T00:00:00.000Z' }), keys(0)],
    heldClaim: [reply(retrySetupRoute, () => { sent.retry += 1; return answers.ok({ data: {} }); }), plainList([]), ...freeSetup('held', { claim: true }), keys(0)],
    // The claim is refused (the server holds it a while longer).
    heldClaimRefused: [reply(retrySetupRoute, () => { sent.retry += 1; return answers.refused(403, 'FREE_TIER_HOLD'); }), plainList([]), ...freeSetup('held', { claim: true }), keys(0)],
    // The claim's answer is lost: it stays held ("may have gone through"), never sent again.
    heldClaimLost: [reply(retrySetupRoute, () => { sent.retry += 1; return answers.pending5xx(502); }), plainList([]), ...freeSetup('held', { claim: true }), keys(0)],
    // The claim's answer is lost but the claim ran: once it is sent the list shows the new computer and Home leaves
    // setup; no read proves the send, so it stays held.
    heldClaimLostMade: [
      reply(retrySetupRoute, () => { sent.retry += 1; return answers.pending5xx(502); }),
      reply(containersRoute, () => answers.ok({ data: { computers: sent.retry > 0 ? [raw(here[0]!)] : [] } }), { when: (r) => !r.query.include_expired }),
      ...freeSetup('held', { claim: true }), keys(0),
    ],
    // The same for an invite code: the redeem's answer is lost, the code was spent and the computer is listed.
    inviteRedeemLostMade: [
      reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }),
      reply(containersRoute, () => answers.ok({ data: { computers: sent.redeem > 0 ? [raw(here[0]!)] : [] } }), { when: (r) => !r.query.include_expired }),
      ...freeSetup('invite'), keys(0),
    ],
    // The claim is refused because the server turned the hold into a review: the next read shows the review.
    heldClaimToReview: [
      reply(retrySetupRoute, () => { sent.retry += 1; return answers.refused(403, 'FREE_TIER_REVIEW'); }),
      reply(freeTierRoute, () => answers.ok({ data: sent.retry > 0 ? inReview : claimable })),
      plainList([]), ...freeSetup('held', { claim: true }), keys(0),
    ],
    // A good invite code with the free-server check on: the code is taken (200, no server, a check reason) and the
    // next read shows the check, never "that code cannot be used".
    inviteToCheck: [
      reply(redeemRoute, () => { sent.redeem += 1; return answers.ok({ data: { server: null, claim_blocked_reason: 'check_waiting' } }); }),
      reply(freeTierRoute, () => answers.ok({ data: sent.redeem > 0 ? checkWaitingRead : { gate_enabled: true, claim_blocked_reason: 'invite_required' } })),
      plainList([]), ...freeSetup('invite'), keys(0),
    ],
    // The claim is refused because the free server now needs the check first: the next read shows the check.
    heldClaimToCheck: [
      reply(retrySetupRoute, () => { sent.retry += 1; return answers.refused(403, 'FREE_TIER_CHECK_REQUIRED'); }),
      reply(freeTierRoute, () => answers.ok({ data: sent.retry > 0 ? checkAsked : claimable })),
      plainList([]), ...freeSetup('held', { claim: true }), keys(0),
    ],
    // A claimable state read once, then a reason this Hub does not know (turns.unknown): the panel turns read-only.
    heldClaimThenUnknown: [
      reply(retrySetupRoute, () => { sent.retry += 1; return answers.ok({ data: {} }); }),
      reply(freeTierRoute, () => answers.ok({ data: turns.unknown ? { claim_blocked_reason: 'later_reason', hold: claimable.hold } : claimable })),
      plainList([]), ...freeSetup('held', { claim: true }), keys(0),
    ],
    // A redeem's answer is lost and the next status read shows a recent email change (it can refuse the code unspent):
    // that read proves no redemption, the send stays held.
    inviteRedeemLostThenEmailChange: [
      reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }),
      reply(freeTierRoute, () => answers.ok({ data: sent.redeem > 0 ? { claim_blocked_reason: 'email_change_window' } : { gate_enabled: true, claim_blocked_reason: 'invite_required', signup_code_failed: false } })),
      plainList([]), ...freeSetup('invite'), keys(0),
    ],
    // The account email was changed recently: the free server waits until that change can no longer be undone.
    emailChange: setup('emailChange'),
    // The free-server check. Not invited yet: one comes by email when it is the account's turn.
    checkWaiting: check('checkWaiting'),
    // Invited: Start the check (with stock; ahead of stock its own line). The start opens the check and the poll says
    // it is still running (the code shows); the other states are the answers a start or a poll can get.
    checkRequired: check('checkRequired'),
    checkAhead: check('checkRequired', { ahead: true }),
    checkStartOff: check('checkRequired', { start: 'off' }),
    checkStartUnavailable: check('checkRequired', { start: 'unavailable' }),
    checkStartLimited: check('checkRequired', { start: 'limited' }),
    checkFailed: check('checkRequired', { poll: 'failed' }),
    checkExpired: check('checkRequired', { poll: 'expired' }),
    // The poll asks for the phone step while the check runs; and an account the phone step was asked of from the start.
    checkPhoneAsked: check('checkRequired', { poll: 'phone' }),
    checkPhone: check('checkPhone'),
    // A pass (hold and ready read the same), a review, a refusal with and without the message written for the person.
    checkPassed: check('checkPassed'),
    checkReady: check('checkPassed', { ready: true }),
    checkReview: check('checkReview'),
    checkRefused: check('checkRefused'),
    checkRefusedMessage: check('checkRefused', { refusedMessage: 'Only one free server per person. Your other account already has one.' }),
    expired: setup('expired'),
    // On the free-server check's list, with a plan just bought that is still being set up (core setupFixtures'
    // 'paidSetup' answers the plan itself, so no noPlan here): the plan's panel, never a free-server reason.
    paidSetup: [plainList([]), ...setupFixtures('paidSetup'), keys(0), ...optionRules],
    // As expired, with a live paid plan: its server takes a computer, so Home shows its empty view with Get a computer.
    expiredPaid: [reply(subsListRoute, answers.ok({ data: [{ id: 'sub_paid1', state: 'active', server_id: W.servers.find((x) => x.name === 'fra-7')!.id, server_name: 'fra-7', paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null }], total: 1, limit: 200, offset: 0 })), ...setup('expired')],
    // host_reinstalled: the server of the account's expired computers was reinstalled (delete them in Projects).
    // The account has no server left (its rental ended too): Rent a server beside Projects.
    reinstalled: setup('reinstalled'),
    // It still has a server or slice with room: Get a computer beside Projects.
    reinstalledServer: [plainList([]), ...freeSetup('reinstalled', { servers: true }), keys(0)],
    // Only a free slice whose room the answer does not say: Get a computer and Rent a server.
    reinstalledSlice: [plainList([]), ...freeSetup('reinstalled', { servers: 'slice' }), keys(0)],
    // The server list could not be read: room unknown, so Rent (never Get a computer on a guess).
    reinstalledServersDown: [reply(serversRoute, answers.refused(500, 'SERVER_ERROR')), ...setup('reinstalled')],
    // A brand-new account's first visit: the computer is being made (setup is read), then the next poll finds it, so
    // Home shows the first-run view (its title and Open) that only an observed setup earns.
    // The list is empty for the first 3 s of reads (the shell reads it too), so the first poll (5 s) finds the computer.
    firstVisit: [reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => !r.query.include_expired && firstReads() < 3000 }), ...freeSetup('provisioning'), list([raw(here[0]!, new Date().toISOString())]), keys(0)],
    // One computer made just now, and no Bot yet: the Start here card, on its second step.
    newAccount: [newVersion([]), list([raw(here[0]!, new Date().toISOString())]), noBots, noEvents, keys(0)],
    // A new account whose one computer is still being made: Home opens the tour once (pages/onboarding).
    firstMaking: [list([{ ...raw(here[0]!, new Date().toISOString()), status: 'claiming' }]), noBots, keys(0)],
    allKeys: [list(here.map((c) => raw(c))), keys(3)],
    // The realm holds a computer in a state that needs a look (ember failed) and a running computer's Bot waits at a
    // gate: Needs you names both.
    attention: [
      list([...here.map((c) => raw(c)), { ...raw(W.computers.find((c) => c.name === 'ember')!), realm_ids: [personal] }]),
      reply(botsListRoute, answers.ok({ items: [{ id: 'bot1', pending_gate: { gate_id: 'g1' } }, { id: 'bot2' }] })),
      keys(2),
    ],
    // Scheduled runs ended while the Hub was closed: three Bots of one computer have a report nobody has looked at, one of a failed run.
    reports: [list(here.map((c) => raw(c))), reportBots(3), reportCap, keys(2)],
    // One Bot's report, and nothing else: news alone, which needs nobody.
    reportOne: [list(here.map((c) => raw(c))), reportBots(1), reportCap, keys(2)],
    // Rows of another realm in the answer (realm host scoping off): Home shows only the realm's own.
    otherRealmRows: [list([...here.map((c) => raw(c)), { ...raw(W.computers.find((c) => c.name === 'ember')!), realm_ids: ['f'.repeat(24)] }]), keys(2)],
    // A 200 whose body holds no list (a read error, never "no computers").
    badBody: [reply(containersRoute, answers.ok({ data: {} })), keys(0)],
    // A full first page (100 rows, none in this realm) with no pagination: not known to be the whole list.
    fullPageNoPaging: [list(Array.from({ length: 100 }, (_, i) => ({ ...raw(here[0]!), id: i.toString(16).padStart(24, 'c'), name: `far-${i}`, realm_ids: ['f'.repeat(24)] }))), keys(0)],
    // An empty realm read once, then every list read fails (a refetch keeps the empty rows with the error). The setup read answers,
    // so only the list read can fail the page.
    emptyThenFail: [
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { times: 1, when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.refused(500, 'SERVER_ERROR'), { when: (r) => !r.query.include_expired }),
      ...freeSetup('provisioning'),
      keys(0),
    ],
    // The realm's computers read once, then every list read fails: the rows stay, with the stale band.
    manyThenFail: [
      reply(containersRoute, answers.ok({ data: { computers: here.map((c) => raw(c)) } }), { times: 1, when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.refused(500, 'SERVER_ERROR'), { when: (r) => !r.query.include_expired }),
      keys(2),
    ],
    // The realm's computers read once, then a 200 whose body holds no list: the rows stay, with the stale band.
    manyThenBad: [
      reply(containersRoute, answers.ok({ data: { computers: here.map((c) => raw(c)) } }), { times: 1, when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.ok({ data: {} }), { when: (r) => !r.query.include_expired }),
      keys(2),
    ],
    // A redeem answer is lost; the read-back lists only rows with no usable id. Those prove no computer: the hold stays.
    inviteRedeemJunk: [
      reply(redeemRoute, () => { sent.redeem += 1; return answers.pending5xx(502); }),
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { times: 1, when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.ok({ data: { computers: [{}, null, { id: '' }, { id: 123 }] } }), { when: (r) => !r.query.include_expired }),
      ...freeSetup('invite'),
      keys(0),
    ],
    // The account has no computer and its setup state is still being read: the skeleton, never "being prepared".
    setupUnread: [
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => r.query.include_expired === 'true' }),
      reply(freeTierRoute, answers.slow({ data: { gate_enabled: false } }, 600000)),
      keys(0),
    ],
    // The account has no computer and its setup state cannot be read: the read error with Try again, never "being prepared".
    // No paid fact either (no plan, rental, pool or reservation): a pending reservation in the world would be a real
    // answer that wins over the failed read (core/setup.ts), so the setup reads that follow the failed one answer empty.
    setupFailed: [
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => !r.query.include_expired }),
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => r.query.include_expired === 'true' }),
      reply(freeTierRoute, answers.refused(500, 'SERVER_ERROR')),
      ...setupFixtures('empty'),
      keys(0),
    ],
    // Sixty computers in the realm.
    sixty: [list([...here.map((c) => raw(c)), ...manyComputers(60 - here.length).map((c) => ({ ...raw(c), realm_ids: [personal] }))]), yardBots, keys(2)],
    // A calm day: two computers run, their Bots are done, nothing waits for the person (Billing and Feed have a `calm` of their own).
    calm: [
      noPlan, noEvents, newVersion([]),
      reply(awayRoutes.log, answers.ok({ items: [], has_more: false })),
      reply(awayRoutes.entries, answers.ok({ entries: [], total: 0 })),
      reply(chatListRoutes.sessions, answers.ok({ items: [], meta: { total: 0 } })),
      reply(chatListRoutes.gates, answers.ok({ items: [], meta: { total: 0 } })),
      reply(notificationSummaryRoute, answers.ok({ data: { unread_count: 0, is_capped: false, unread_cap: 99, latest_id: null, latest_created_at: null, poll_interval_seconds: 300 } })),
      list(here.filter((c) => c.status === 'running').slice(0, 2).map((c) => raw(c))),
      reply(botsListRoute, (req) => answers.ok({ items: req.target?.container.id !== here[0]?.id ? [] : ['Chief', 'Digest', 'Notes'].map((name, i) => ({
        id: name.toLowerCase(), uid: `u-${name}`, realm: personal, name, channels: [], pending_gate: null, last_activity: new Date(Date.now() - (i * 90 + 3) * 60_000).toISOString(),
      })) })),
      keys(2),
    ],
    // A computer whose name is long enough to wrap or cut anywhere it shows.
    longName: [list([{ ...raw(here[0]!, new Date().toISOString()), name: 'production-build-runner-singapore-01' }]), keys(0)],
  },
});

/** A new terminal session starts (term/app/boot.ts, through app/fixtures.ts resetFixtureServers): this fake server
 *  forgets the last one. Every fixture module with memory exports this name (pages/fixture-memory.term.test.ts). */
export function resetFixtureServer(): void {
  sent.redeem = 0;
  sent.retry = 0;
  turns.unknown = false;
  firstReadAt = 0;
}

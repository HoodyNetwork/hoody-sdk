// Fake-API states of the onboarding page for hub:dev, hub:shots, tests and specs, in core's format: the answers of
// the routes the page reads, built from the one fixture world (Ada and her computer atlas).
import { answers, commerce, containersRoute, defineFixtures, fixtureWorld, reply, setupFixtures, subsListRoute, type FixtureRule } from '@core';
import { WORDED } from './questions';
import { routes } from './routes';
import { PRE_ORDERS, STOCK, marketRules, optionRules, plansRule } from './fixtures.links';
export { PLANS, plansRule } from './fixtures.links';

const W = fixtureWorld;
const atlas = W.computers[0]!;
const raw = (status: string) => ({ id: atlas.id, name: atlas.name, status, project_id: atlas.project_id, server_name: atlas.server_name, server: atlas.server, realm_ids: atlas.realm_ids, created_at: atlas.created_at });
// The setup read asks the same route with include_expired: core's setup rule answers that one, this rule the rest.
const list = (rows: Array<Record<string, unknown>>): FixtureRule => reply(containersRoute, answers.ok({ data: { computers: rows } }), { when: (r) => !r.query.include_expired });
// A setup state is an account with no paid plan, said outright: where another page's rules answer the subscriptions
// read with a live plan, that plan would win over every free-server state (core/setup.ts).
const noPlan = reply(subsListRoute, answers.ok({ data: [], total: 0, limit: 200, offset: 0 }));
const none = (...args: Parameters<typeof setupFixtures>): FixtureRule[] => [list([]), noPlan, ...setupFixtures(...args), plansRule(), ...optionRules];

// The questions the API lists (its catalogue), the answers the account has stored, and a write that answers as the
// API does: the stored row back.
const MAX: Readonly<Record<string, number>> = { first_goal: 2, main_users: 1, found_via: 1, ai_access: 8 };
// The API lists question 1's options in its own order; the page shows them in the designer's.
const WIRE: Readonly<Record<string, readonly string[]>> = { first_goal: ['ai_agents', 'dev_env', 'host_app', 'browser', 'files', 'automation', 'learn', 'other'] };
const catalogue = WORDED.map((q) => ({ key: q.key, version: q.version, min_picks: 1, max_picks: MAX[q.key] ?? 1, options: [...(WIRE[q.key] ?? q.options)], exclusive: q.key === 'ai_access' ? ['none'] : [] }));
const stored = (key: string, options: string[] = []) => ({ question: key, version: 1, state: options.length ? 'answered' : 'skipped', options, answered_at: '2026-11-10T10:00:00.000Z' });
// What this session's writes stored, per question: a later read answers with it, as the API does.
const written = new Map<string, ReturnType<typeof stored>>();
const asked = (answered: Array<ReturnType<typeof stored>>): FixtureRule[] => [
  ...optionRules,
  reply(routes.answers, () => answers.ok({ data: { questions: catalogue, answers: [...answered.filter((a) => !written.has(a.question)), ...written.values()] } })),
  reply(routes.answer, (req) => {
    const body = (req.body ?? {}) as { version?: number; options?: string[] };
    const key = req.path.split('/').pop() ?? '';
    const row = { ...stored(key, body.options ?? []), version: body.version ?? 1 };
    written.set(key, row);
    return answers.ok({ data: { ...row, changed: true } });
  }),
];
/** Nothing left to ask: every question has a stored answer or skip. The page's states are about the computer. */
const quiet = asked([stored('first_goal', ['ai_agents']), stored('main_users', ['me']), stored('found_via'), stored('ai_access', ['none'])]);
/** Question 1 answered (two picks), the other three skipped: Ready folds them into "Your answers". */
const answeredTwo = asked([stored('first_goal', ['ai_agents', 'host_app']), stored('main_users'), stored('found_via'), stored('ai_access')]);
/** Every question skipped. */
const skippedAll = asked([stored('first_goal'), stored('main_users'), stored('found_via'), stored('ai_access')]);

let firstReadAt = 0;
const sinceFirstRead = () => Date.now() - (firstReadAt ||= Date.now());
/** A new session starts the first run over: without this, a second boot in one process begins with the row already running. */
export function resetFixtureServer(): void {
  firstReadAt = 0;
  written.clear();
}

export default defineFixtures({
  default: 'ready',
  states: {
    buyer: none('unavailable'),
    eligible: none('invite', { full: true }),
    inLine: none('waiting', { full: true }),
    availabilityUnread: none('invite', { partial: true }),
    replacing: none('replacing'),
    paidReserved: none('paidReserved'),
    // The computer runs: every step done, Open my computer, the answers folded (question 1 answered).
    ready: [list([raw('running')]), ...answeredTwo],
    // The computer runs under a 100-character name with no dash (the longest the name rule allows, no break in it).
    longName: [list([{ ...raw('running'), name: 'atlasworkstation'.repeat(7).slice(0, 100) }]), ...answeredTwo],
    // The computer runs and every question was skipped.
    readySkipped: [list([raw('running')]), ...skippedAll],
    // The computer runs and question 1 names another first step than the list's own first.
    readyDev: [list([raw('running')]), ...asked([stored('first_goal', ['dev_env']), stored('main_users'), stored('found_via'), stored('ai_access')])],
    // A row exists and is coming up (Start computer).
    making: [list([raw('claiming')]), ...quiet],
    // A row exists and is still being added (Add computer), the questions still to ask.
    adding: [list([raw('creating')]), ...asked([])],
    // No row yet; the free-tier status says the account's server is claimed.
    reserved: none('provisioning'),
    // No row yet; a live paid plan's server takes the computer (the account is on the free-server list too: the plan wins).
    paid: [reply(subsListRoute, answers.ok({ data: [{ id: 'sub_paid1', state: 'active', server_id: W.servers.find((x) => x.name === 'fra-7')!.id, server_name: 'fra-7', paid_through: '2099-01-01T00:00:00.000Z', active_operation_id: null }], total: 1, limit: 200, offset: 0 })), ...none('waiting')],
    // No row yet; a paid plan just bought is still being set up while the account is on the free-server check's list
    // (core setupFixtures 'paidSetup' answers the plan itself, so no noPlan here): the plan's words.
    planSetup: [list([]), ...setupFixtures('paidSetup'), plansRule(), ...optionRules],
    // No row yet and the setup state does not answer: nothing is claimed either way.
    looking: [list([]), reply(containersRoute, answers.slow({ data: { computers: [] } }, 600000), { when: (r) => r.query.include_expired === 'true' }), ...asked([])],
    // The whole first run: no row, then a row being made, then running (the page's own reads move it).
    firstRun: [
      reply(containersRoute, answers.ok({ data: { computers: [] } }), { when: (r) => !r.query.include_expired && sinceFirstRead() < 4000 }),
      reply(containersRoute, answers.ok({ data: { computers: [raw('creating')] } }), { when: (r) => !r.query.include_expired && sinceFirstRead() < 9000 }),
      reply(containersRoute, answers.ok({ data: { computers: [raw('claiming')] } }), { when: (r) => !r.query.include_expired && sinceFirstRead() < 14000 }),
      ...setupFixtures('provisioning'),
      list([raw('running')]),
      ...asked([]),
    ],
    stopped: [list([raw('stopped')]), ...quiet],
    failed: [list([raw('failed')]), ...asked([])],
    // A row whose status the page cannot read: its state is unknown, never "not running".
    unknown: [list([{ ...raw('running'), status: undefined }]), ...quiet],
    invite: none('invite'),
    inviteFailed: none('invite', { signupCodeFailed: true }),
    inviteTrouble: none('invite'),
    // The two paid offers (Offers.tsx): both reads refused; nothing on sale; the cheapest machine a pre-order with a
    // setup fee and two days to delivery; the cheapest machine on sale (its renewals cost the list price).
    offersUnread: [reply(commerce.commerceRoutes.plansRoute, answers.refused(500, 'SERVER_ERROR')), reply(commerce.commerceRoutes.stockRoute, answers.refused(500, 'SERVER_ERROR')), ...none('invite')],
    offersNone: [plansRule([]), ...marketRules([], []), ...none('invite')],
    offersFee: [...marketRules([], PRE_ORDERS.map((o) => ({ ...o, setup_fee_cents: 2500 }))), ...none('invite')],
    offersSale: [...marketRules(STOCK.map((m) => ({ ...m, pricing: { price_tiers: { 30: { ...m.pricing.price_tiers[30], list_price: '79.00' } } } })), []), ...none('invite')],
    held: none('held'),
    heldNoTime: none('held', { releaseAt: null }),
    heldEnded: none('held', { releaseAt: '2020-01-01T00:00:00.000Z' }),
    heldClaim: none('held', { claim: true }),
    emailChange: none('emailChange'),
    review: none('review'),
    reviewDenied: none('review', { denied: true, deniedReason: 'We could not confirm this account. An invite code still works.' }),
    mailbox: none('mailbox'),
    expired: none('expired'),
    reinstalled: none('reinstalled'),
    // The free-server check: invited (Home starts it), and a pass.
    checkRequired: none('checkRequired'),
    checkAhead: none('checkRequired', { ahead: true }),
    checkPhone: none('checkPhone'),
    checkReview: none('checkReview'),
    checkRefused: none('checkRefused'),
    checkRefusedMessage: none('checkRefused', { refusedMessage: 'Only one free server per person. Your other account already has one.' }),
    checkPassed: none('checkPassed'),
    waiting: none('waiting'),
    // Pair with Billing's matching fixture when following a yearly offer through checkout.
    // Billing's default fixture sells monthly only.
    'plans-terms-same': none('waiting'),
    // Waiting for a turn at the free-server check, no computer yet, every question answered (question 1 with two
    // picks): the answers fold, and each question shows its own row.
    checkWaiting: [...none('checkWaiting'), ...asked([stored('first_goal', ['ai_agents', 'files']), stored('main_users', ['team']), stored('found_via', ['github']), stored('ai_access', ['claude_sub', 'cursor'])])],
    // On the list for a free server: two questions answered, two skipped.
    waitingMixed: [...none('waiting'), ...asked([stored('first_goal', ['host_app']), stored('main_users'), stored('found_via', ['friend']), stored('ai_access')])],
    capacity: [...none('capacity'), ...asked([])],
    unclaimed: none('empty'),
    loading: [reply(containersRoute, answers.slow({ data: { computers: [] } }, 600000))],
    // The questions, while the computer is being made: all four still to ask; only the last one; a read that fails.
    asking: [list([raw('claiming')]), ...asked([])],
    askingLast: [list([raw('claiming')]), ...asked([stored('first_goal', ['ai_agents']), stored('main_users', ['me']), stored('found_via')])],
    // The computer runs and questions are left: Open my computer stays the one accent button.
    askingReady: [list([raw('running')]), ...asked([])],
    askingUnread: [list([raw('claiming')]), reply(routes.answers, answers.refused(500, 'SERVER_ERROR'))],
    error: [reply(containersRoute, answers.refused(500, 'SERVER_ERROR'))],
  },
});

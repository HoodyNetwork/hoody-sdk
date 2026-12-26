// setup-check.test.tsx: the free-server check states of the account setup read (claim reasons check_*), read field by
// field against the answer's claim object: a reason that contradicts its object, or a field read that is not of its
// type, is unknown (the read rejects), never a guess.
import { afterEach, describe, expect, it } from 'vitest';
import { readSetupState, resetSetup, setupFixtures, type SetupKind } from './setup';
import { fixtureTransport, installTransport } from './transport';
import { boot, onFetch, R1, type Call, type Reply } from './test/env';

afterEach(() => { resetSetup(); installTransport(null); });

const isList = (c: Call) => c.url.includes('/computers?');
const isGate = (c: Call) => c.url.endsWith('/users/me/free-tier-status?eligibility=full');
// No paid server: the subscriptions and the rentals answer empty lists (setup.paid.test.tsx covers the paid reads).
const noPaid = (c: Call): Reply => (c.url.includes('/subserver-subscriptions') ? { status: 200, body: { data: [], total: 0, limit: 200, offset: 0 } } : c.url.endsWith('/rentals') ? { status: 200, body: { data: [] } } : { status: 404, body: {} });
function answers(gate: Reply, list: Reply = { status: 200, body: { data: { computers: [] } } }) { onFetch((c) => (isList(c) ? list : isGate(c) ? gate : noPaid(c))); }
const gate = (d: unknown): Reply => ({ status: 200, body: { data: d } });
const claim = (state: string, extra: Record<string, unknown> = {}) => ({ state, invited_at: '2026-11-20T09:00:00.000Z', ahead: false, passed_at: null, review_reason: null, refused_reason: null, can_start: state === 'invited', ...extra });
const reason = (r: string, c: unknown, extra: Record<string, unknown> = {}) => gate({ gate_enabled: true, claim_blocked_reason: r, free_server_waiting: r === 'check_hold' || r === 'check_ready', claim_check: c, ...extra });

describe('readSetupState: the free-server check', () => {
  it.each([
    ['not invited yet', reason('check_waiting', null), { kind: 'checkWaiting' }],
    ['not invited, with its object', reason('check_waiting', claim('not_invited', { invited_at: null })), { kind: 'checkWaiting' }],
    ['invited with stock', reason('check_required', claim('invited')), { kind: 'checkRequired', ahead: false }],
    ['invited ahead of stock', reason('check_required', claim('invited', { ahead: true })), { kind: 'checkRequired', ahead: true }],
    ['invited, ahead not said: with stock', reason('check_required', claim('invited', { ahead: undefined })), { kind: 'checkRequired', ahead: false }],
    ['the phone step asked', reason('check_phone', claim('invited')), { kind: 'checkPhone' }],
    ['a pass in its hold', reason('check_hold', claim('hold', { passed_at: '2026-11-21T10:00:00.000Z' })), { kind: 'checkPassed' }],
    ['a pass released (reads as the hold: a release is never shown)', reason('check_ready', claim('ready')), { kind: 'checkPassed' }],
    ['a pass with no object', reason('check_hold', undefined), { kind: 'checkPassed' }],
    ['in review', reason('check_review', claim('review', { review_reason: 'alt' })), { kind: 'checkReview' }],
    ['refused, no message', reason('check_refused', claim('refused')), { kind: 'checkRefused' }],
    ['refused, with the message (trimmed)', reason('check_refused', claim('refused', { refused_reason: '  One server per person.  ' })), { kind: 'checkRefused', refusedMessage: 'One server per person.' }],
    ['refused, a blank message: none', reason('check_refused', claim('refused', { refused_reason: '   ' })), { kind: 'checkRefused' }],
  ] as const)('%s', async (_n, g, want) => {
    for (const realm of [R1, 'all'] as const) {
      boot({ realm });
      answers(g);
      expect(await readSetupState()).toEqual(want);
    }
  });

  it.each([
    ['invited with no object (no line can be chosen)', reason('check_required', null)],
    ['the phone step with no object', reason('check_phone', undefined)],
    ['a reason whose object says another state', reason('check_required', claim('hold'))],
    ['a pass whose object says invited', reason('check_hold', claim('invited'))],
    ['refused whose object says review', reason('check_refused', claim('review'))],
    ['not invited whose object says invited', reason('check_waiting', claim('invited'))],
    ['an object that is not an object', reason('check_review', 'review')],
    ['a state that is not text', reason('check_review', claim('review', { state: 3 }))],
    ['ahead that is not a boolean', reason('check_required', claim('invited', { ahead: 'yes' }))],
    ['a message that is not text', reason('check_refused', claim('refused', { refused_reason: { html: '<b>x</b>' } }))],
    ['a check reason this Hub does not know', reason('check_later', claim('invited'))],
  ] as const)('unknown: %s', async (_n, g) => {
    boot({ realm: R1 });
    answers(g);
    await expect(readSetupState()).rejects.toMatchObject({ code: 'UNAVAILABLE' });
  });

  it('a refusal message is cut at 500 characters, never inside one', async () => {
    boot({ realm: R1 });
    answers(reason('check_refused', claim('refused', { refused_reason: 'a'.repeat(499) + '\u{1F600}' + 'tail' })));
    const s = await readSetupState();
    expect(Array.from(s.refusedMessage ?? '')).toHaveLength(500);
    expect(s.refusedMessage?.endsWith('\u{1F600}')).toBe(true);
  });

  it('an expired server and a mailbox refusal still win; an invite wall is decided by the server first', async () => {
    boot({ realm: R1 });
    answers(reason('check_required', claim('invited')), { status: 200, body: { data: { computers: [{ server_expired: true }] } } });
    expect(await readSetupState()).toEqual({ kind: 'expired' });
    boot({ realm: R1 });
    answers(gate({ claim_blocked_reason: 'mailbox_already_used', claim_check: claim('invited') }));
    expect(await readSetupState()).toEqual({ kind: 'mailbox' });
    boot({ realm: R1 });
    answers(gate({ gate_enabled: true, claim_blocked_reason: 'invite_required', claim_check: null }));
    expect(await readSetupState()).toEqual({ kind: 'invite', signupCodeFailed: false });
  });

  it('setupFixtures answers each check kind as the read gives it back', async () => {
    const want: Array<[SetupKind, Parameters<typeof setupFixtures>[1], object]> = [
      ['checkWaiting', {}, { kind: 'checkWaiting' }],
      ['checkRequired', {}, { kind: 'checkRequired', ahead: false }],
      ['checkRequired', { ahead: true }, { kind: 'checkRequired', ahead: true }],
      ['checkPhone', {}, { kind: 'checkPhone' }],
      ['checkPassed', {}, { kind: 'checkPassed' }],
      ['checkPassed', { ready: true }, { kind: 'checkPassed' }],
      ['checkReview', {}, { kind: 'checkReview' }],
      ['checkRefused', {}, { kind: 'checkRefused' }],
      ['checkRefused', { refusedMessage: 'Words.' }, { kind: 'checkRefused', refusedMessage: 'Words.' }],
    ];
    for (const [kind, o, w] of want) {
      boot({ realm: 'all' });
      installTransport(fixtureTransport(setupFixtures(kind, o)));
      expect(await readSetupState()).toEqual({ ...w, nothingPaid: true });
    }
  });
});

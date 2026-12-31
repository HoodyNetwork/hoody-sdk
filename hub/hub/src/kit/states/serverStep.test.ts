// What an account with no server can do next (serverStep.pure.ts): every setup state has its step, or none where a
// computer can be made or the page has its own words; the owner's own read says the same.
import { describe, expect, it } from 'vitest';
import type { FreePlanStatus, SetupKind, SetupState } from '@core';
import { noServerYet, ownerStep, serverStep, type ServerStep } from './serverStep.pure';

const state = (kind: SetupKind, over: Partial<SetupState> = {}): SetupState => ({ kind, ...over });

// Every kind is listed: a new one fails the type check here until it has its step.
const STEPS: Record<SetupKind, ServerStep | null> = {
  unavailable: 'unavailable', invite: 'invite', mailbox: 'choices',
  waiting: 'queue', checkPassed: 'queue',
  capacity: 'status', review: 'status', held: 'status', emailChange: 'status', checkWaiting: 'status', checkReview: 'status', checkRefused: 'status',
  checkRequired: 'home', checkPhone: 'home',
  replacing: 'replacing', paidReserved: 'paidReserved', paidSetup: 'paidSetup', owned: 'owned',
  empty: null, provisioning: null, expired: null, reinstalled: null,
};

describe('the step of a setup state', () => {
  it.each(Object.entries(STEPS) as [SetupKind, ServerStep | null][])('%s: %s', (kind, step) => {
    expect(serverStep(state(kind))).toBe(step);
  });

  it('a free server that nobody has claimed yet: the claim, in both answers of the API; one that is claimed is a server', () => {
    expect(serverStep(state('held', { claim: true }))).toBe('claim');
    expect(serverStep(state('empty', { freeSetup: true }))).toBe('claim');
    expect(serverStep(state('empty', { freeSetup: false, accountComputers: false, noServer: true }))).toBe('claim');
    expect(serverStep(state('empty', { freeSetup: false, claimed: true }))).toBeNull();
  });

  it('a code helps a declined review, and a hold that takes one; a claim comes before a code', () => {
    expect(serverStep(state('review', { denied: true }))).toBe('invite');
    expect(serverStep(state('review', { inviteAllowed: true }))).toBe('invite');
    expect(serverStep(state('held', { inviteAllowed: true }))).toBe('invite');
    expect(serverStep(state('held', { claim: true, inviteAllowed: true }))).toBe('claim');
  });

  it('a server that is there: full with no room left, being prepared while it is set up', () => {
    expect(serverStep(state('owned', { room: 'none' }))).toBe('full');
    for (const kind of ['owned', 'unavailable', 'replacing', 'paidReserved'] as const) expect(serverStep(state(kind, { preparing: true }))).toBe('preparing');
  });

  it('a server that ended or was reinstalled, with a new one reserved: the reservation, unless a computer can be made', () => {
    expect(serverStep(state('expired', { reserved: true }))).toBe('paidReserved');
    for (const room of ['none', null] as const) expect(serverStep(state('reinstalled', { room, reserved: true }))).toBe('paidReserved');
    for (const room of ['room', 'maybe'] as const) expect(serverStep(state('reinstalled', { room, reserved: true }))).toBeNull();
  });

  it('a server that ended or was reinstalled, with reservations that could not be read: that is said, unless a computer can be made', () => {
    expect(serverStep(state('expired', { reservedUnread: true }))).toBe('reservedUnread');
    for (const room of ['none', null] as const) expect(serverStep(state('reinstalled', { room, reservedUnread: true }))).toBe('reservedUnread');
    for (const room of ['room', 'maybe'] as const) expect(serverStep(state('reinstalled', { room, reservedUnread: true }))).toBeNull();
  });

  it('no server yet: never for one that is there, full or on its way, nor for a read that failed', () => {
    for (const step of ['choices', 'invite', 'unavailable', 'queue', 'status', 'claim', 'home'] as const) expect(noServerYet(step), step).toBe(true);
    for (const step of ['owned', 'full', 'preparing', 'paidSetup', 'paidReserved', 'reservedMore', 'reservedUnread', 'replacing', 'unknown', 'checking'] as const) expect(noServerYet(step), step).toBe(false);
    expect(noServerYet(undefined)).toBe(false);
  });

  it('no answer is no step', () => {
    expect(serverStep(undefined)).toBeNull();
    expect(serverStep(null)).toBeNull();
  });
});

describe('the step of the owner read', () => {
  const read = (over: Partial<FreePlanStatus>): FreePlanStatus => ({ policy: 'eligible', holding: false, next: null, offer: false, ...over });

  it('no answer says so; a server that is there comes before any offer', () => {
    expect(ownerStep(undefined)).toBe('unknown');
    expect(ownerStep(read({ next: state('replacing'), holding: true }))).toBe('replacing');
    expect(ownerStep(read({ holding: true }))).toBe('owned');
  });

  it('no server: the next step of the read, else what the policy says; the older API keeps the page\'s own words', () => {
    expect(ownerStep(read({ next: state('invite') }))).toBe('invite');
    expect(ownerStep(read({ policy: 'unavailable' }))).toBe('unavailable');
    expect(ownerStep(read({ policy: 'legacy' }))).toBeNull();
    expect(ownerStep(read({ policy: 'legacy', holding: true }))).toBeNull();
    for (const kind of ['invite', 'waiting', 'capacity', 'review', 'replacing'] as const) expect(ownerStep(read({ policy: 'legacy', next: state(kind) }))).toBeNull();
  });
});

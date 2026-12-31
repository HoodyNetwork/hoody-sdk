// What a server's card says comes from rows the Hub has read: a computer's row and the paid plans. Unknown stays absent.
import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { capture } from './ctx';
import { computerServerFacts, keepServerSizes, planOf, resetServerFacts, serverPlan, serverSize, useServerFacts, type ServerFacts } from './serverFacts';
import { boot } from './test/env';

const NOW = Date.parse('2026-12-29T12:00:00Z');
const SERVER = 'aaaaaaaaaaaaaaaaaaaaaaa1';
const row = (server: object, more: object = {}) => ({ id: 'c', server_id: SERVER, server: { id: SERVER, ...server }, ...more });
const sub = (more: object = {}) => ({
  id: 's1', state: 'active', server_id: SERVER, auto_renew: true, paid_through: '2027-01-20T00:00:00Z', billing_term_months: 1, next_billing_term_months: null,
  renewal: { term_months: 1, billed_months: 1, free_months: 0, discount_percent: 0, list_cents: 1200, charge_cents: 1200, savings_cents: 0, effective_cents_per_month: 1200, falls_back_to_monthly: false },
  plan: { title: 'Plus', resources: { cpu_cores: 4, ram_gb: 8, disk_limit_gb: 100 } }, ...more,
});

describe('computerServerFacts', () => {
  it('reads kind, size, disk and the end of what is paid', () => {
    expect(computerServerFacts(row({ paid_subserver: true, is_free: false, specs: { cpu_cores: 4, ram_gb: 8, disk_gb: 100 }, expires_at: '2027-01-20T00:00:00Z' })))
      .toEqual({ id: SERVER, kind: 'paid', cpu: 4, ram: 8, disk: 100, until: '2027-01-20T00:00:00Z' });
  });
  it('a free server has no date, whatever the row says', () => {
    expect(computerServerFacts(row({ is_free: true, expires_at: '2027-01-20T00:00:00Z' }))).toEqual({ id: SERVER, kind: 'free' });
  });
  it('leaves out what is missing, zero or no date', () => {
    expect(computerServerFacts(row({ is_free: false, paid_subserver: false, specs: { cpu_cores: 0, ram_gb: null, disk_gb: -1 }, expires_at: 'soon' }, { server_expired: true })))
      .toEqual({ id: SERVER, kind: 'dedicated', ended: true });
    expect(computerServerFacts({ id: 'c' })).toBeUndefined();
  });
});

describe('planOf: one state and one date', () => {
  const of = (more: object) => { const { trouble, date } = planOf(sub(more), NOW); return [trouble, date?.what, date?.at.slice(0, 10), date?.price]; };
  it.each([
    ['renews', {}, [undefined, 'renews', '2027-01-20', '$12.00']],
    ['renewal unknown', { renewal: null }, [undefined, 'renews', '2027-01-20', undefined]],
    ['auto-renew off', { auto_renew: false }, [undefined, 'until', '2027-01-20', undefined]],
    ['active, its day over', { paid_through: '2026-12-28T00:00:00Z' }, [undefined, 'was', '2026-12-28', undefined]],
    ['not renewed, computers still run', { paid_through: '2026-12-28T00:00:00Z', hold_stop_at: '2026-12-30T00:00:00Z', delete_at: '2027-01-28T00:00:00Z' }, ['stops', 'stops', '2026-12-30', undefined]],
    ['not renewed and deleted then', { paid_through: '2026-12-28T00:00:00Z', hold_stop_at: '2026-12-30T00:00:00Z', delete_at: '2026-12-30T00:00:00Z' }, ['stops', 'deleted', '2026-12-30', undefined]],
    ['past due', { state: 'past_due', paid_through: '2026-12-28T00:00:00Z' }, ['unpaid', 'was', '2026-12-28', undefined]],
    ['past due, being stopped', { state: 'past_due', active_operation_id: 'x', paid_through: '2026-12-28T00:00:00Z' }, ['stopping', 'was', '2026-12-28', undefined]],
    ['held, unpaid', { state: 'held', delete_at: '2027-01-28T00:00:00Z' }, ['held', 'deleted', '2027-01-28', undefined]],
    ['held, unpaid, no day named', { state: 'held' }, ['held', undefined, undefined, undefined]],
    ['held, paid', { state: 'held', delete_at: null }, ['start', 'until', '2027-01-20', undefined]],
    ['held, paid, starting', { state: 'held', delete_at: null, active_operation_id: 'x' }, ['resuming', 'until', '2027-01-20', undefined]],
    ['a change stuck', { state: 'change_stuck' }, ['stuck', undefined, undefined, undefined]],
    ['a state it does not know', { state: 'something' }, [undefined, undefined, undefined, undefined]],
    ['being set up', { state: 'provisioning' }, ['setup', undefined, undefined, undefined]],
  ])('%s', (_, more, want) => { expect(of(more)).toEqual(want); });
});

describe('serverPlan', () => {
  const from = new Map([['s1', { at: NOW, row: sub({ state: 'past_due' }) }], ['s2', { at: NOW, row: sub({ id: 's2', server_id: null }) }]]);
  it('finds it by the server\'s id alone', () => {
    expect(serverPlan(SERVER, from, {})?.trouble).toBe('unpaid');
    expect(serverPlan('aaaaaaaaaaaaaaaaaaaaaaa2', from, {})).toBeUndefined();
    expect(serverPlan(undefined, from, {})).toBeUndefined();
  });
  it('passes over a closed plan of the same server', () => {
    const two = new Map([['s0', { at: NOW, row: sub({ id: 's0', state: 'host_wiped' }) }], ...from]);
    expect(serverPlan(SERVER, two, {})?.trouble).toBe('unpaid');
  });
  it('one upgraded after the read does not say its old size', () => {
    const plan = serverPlan(SERVER, from, { s1: { kind: 'upgrade', at: NOW + 1 } });
    expect(serverSize({ kind: 'paid', cpu: 2, ram: 4, disk: 40 }, plan)).toEqual({ cores: '', ram: undefined, disk: undefined });
  });
  it('one paid after the read starts again, without its old date', () => {
    const paid = serverPlan(SERVER, from, { s1: { kind: 'pay', at: NOW + 1 } });
    expect([paid?.title, paid?.trouble, paid?.date]).toEqual(['Plus', 'resuming', undefined]);
    expect(serverPlan(SERVER, from, { s1: { kind: 'pay', at: NOW - 1 } })?.trouble).toBe('unpaid');
  });
});

describe('a server\'s size by its own row in the list of servers', () => {
  const full = (f: ServerFacts) => renderHook(() => useServerFacts()).result.current(f);
  const machine = (more: object = {}) => ({ id: 'r1', server_id: SERVER, status: 'active', server: { id: SERVER, is_vm: false, specs: { cpu: { cores: 16 }, ram: { capacity_gb: 64 }, disks: { total_gb: 1000 } } }, ...more });
  beforeEach(() => { boot(); });
  afterEach(resetServerFacts);
  it('counts before the computer\'s row, which says no disk of a whole machine', () => {
    keepServerSizes({ data: [machine()] }, capture().account, NOW);
    expect(full({ id: SERVER, kind: 'dedicated', cpu: 4, ram: 8 })).toEqual({ id: SERVER, kind: 'dedicated', cpu: 16, ram: 64, disk: 1000 });
  });
  it('says the speed of a whole machine\'s network, never one for a shared server', () => {
    const specs = { cpu: { cores: 16 }, network: { bandwidth_mbps: 1000 } };
    keepServerSizes({ data: [machine({ server: { id: SERVER, is_vm: false, specs } })] }, capture().account, NOW);
    expect(full({ id: SERVER, kind: 'dedicated' }).mbps).toBe(1000);
    keepServerSizes({ data: [machine({ server: { id: SERVER, is_vm: true, specs } })] }, capture().account, NOW + 1);
    expect(full({ id: SERVER, kind: 'paid' }).mbps).toBeUndefined();
  });
  it('an older question that is answered late changes nothing', () => {
    const smaller = machine({ server: { id: SERVER, specs: { cpu: { cores: 8 }, ram: { capacity_gb: 32 }, disks: { total_gb: 500 } } } });
    keepServerSizes({ data: [machine()] }, capture().account, NOW);
    keepServerSizes({ data: [smaller] }, capture().account, NOW - 1);
    expect(full({ id: SERVER, kind: 'dedicated' })).toMatchObject({ cpu: 16, ram: 64, disk: 1000 });
    keepServerSizes({ data: [smaller] }, capture().account, NOW + 1);
    expect(full({ id: SERVER, kind: 'dedicated' })).toMatchObject({ cpu: 8, ram: 32, disk: 500 });
  });
  it('what that row does not say stays as the computer\'s row says it', () => {
    keepServerSizes({ data: [machine({ server: { id: SERVER, specs: { shared_compute: true, disk_gb: 20 } } })] }, capture().account, NOW);
    expect(full({ id: SERVER, kind: 'free', cpu: 1, disk: 10 })).toEqual({ id: SERVER, kind: 'free', cpu: 1, disk: 20 });
  });
  it('an ended rental, another account and an answer that is no list change nothing', () => {
    const row: ServerFacts = { id: SERVER, kind: 'dedicated', cpu: 4 };
    keepServerSizes({ data: [machine({ status: 'expired' })] }, capture().account, NOW);
    keepServerSizes({ error: 'x' }, capture().account, NOW);
    expect(full(row)).toEqual(row);
    keepServerSizes({ data: [machine()] }, 'somebody-else', NOW);
    expect(full(row)).toEqual(row);
  });
});

it('the plan counts for the size of a shared server, never for a whole machine', () => {
  const plan = planOf(sub(), NOW);
  expect(serverSize({ kind: 'paid', cpu: 2, ram: 4, disk: 40 }, plan)).toMatchObject({ cores: expect.stringMatching(/^4\svCPU$/), ram: 8, disk: 100 });
  expect(serverSize({ kind: 'dedicated', cpu: 6, ram: 128 }, plan)).toMatchObject({ cores: expect.stringMatching(/^6\sdedicated\scores$/), ram: 128, disk: undefined });
});

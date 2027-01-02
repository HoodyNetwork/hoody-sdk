// A failed or expired computer and the notice about it are one row under "Needs you": the notice's. Billing's rows stay their own.
import { expect, it } from 'vitest';
import type { Notice } from './data';
import { shareRequests } from './parts/useNeedsBeside';

const notice = (id: string, title: string, message: string): Notice => ({
  id, title, message, severity: 'ERROR', type: 'STATUS_UPDATE', at: '2027-01-01T12:00:00Z', read: false,
});
const computer = (name: string, state: 'failed' | 'expired', server: string) => ({
  key: name, name, computer: { id: name, name, state, server: { name: server } },
  sign: 'computer' as const, line: state, href: '/computers', go: 'Open Computers',
});
const ember = computer('ember', 'failed', 'fra-7');
const failure = notice('new', 'Computer failed', 'ember on fra-7 entered FAILED state (host reported error).');

it('the newest notice stands for the failed computer, read or not; an older one stands for nothing', () => {
  const old = { ...failure, id: 'old', at: '2026-12-01T12:00:00Z', read: true };
  for (const read of [false, true]) {
    const { rows, shared, covered } = shareRequests([{ ...failure, read }, old], [ember]);
    expect([...shared]).toEqual([['new', [ember]]]);
    expect(rows).toEqual([]);
    expect(covered).toEqual(new Set(['old', 'new']));
  }
  // The computer runs again: the notice is a notice like any other. No notice: the computer has its own row.
  expect(shareRequests([failure], []).shared.size).toBe(0);
  expect(shareRequests([], [ember]).rows).toEqual([ember]);
});

it('another computer with a longer name, a program and news never stand for a failed computer', () => {
  const longer = { ...failure, message: 'ember-2 on fra-7 entered FAILED state.' };
  const from = { id: 'c1', name: 'atlas', app: 'build', display: ':1', number: 1, urgent: false };
  for (const n of [longer, { ...failure, from }, { ...failure, global: true as const }]) {
    const { rows, covered } = shareRequests([n], [ember]);
    expect(rows).toEqual([ember]);
    expect(covered.size).toBe(0);
  }
});

it('a server that ended: its one notice stands for every computer on it', () => {
  const expired = notice('expired', 'Computers Expired', 'Server Bright Lynx terminated. 2 computers are now expired and inaccessible.');
  const first = computer('atlas', 'expired', 'Bright Lynx');
  const second = computer('borealis', 'expired', 'Bright Lynx');
  const other = computer('ember', 'expired', 'fra-7');
  const { rows, shared } = shareRequests([expired], [first, other, second]);
  expect(shared.get(expired.id)).toEqual([first, second]);
  expect(rows).toEqual([other]);
});

it('what Billing says is always a row of its own: no notice about money takes its place, and those on its matter stand at their day', () => {
  const pay = { key: 'due', billing: 'payment', name: 'Payment due', sign: 'wallet', href: '/billing', go: 'Open Billing', line: 'Renewal: $12.00 on January 9' } as const;
  const renew = { ...pay, key: 'renew', billing: 'renew' as const };
  const low = notice('low', 'Paid subserver "Plus": renewal needs attention', 'Your wallet cannot cover the $12.00 renewal.');
  const old = { ...notice('old', 'Standard stopped: renewal not paid', 'Your paid subserver "Standard" (Bright Lynx) stopped.'), at: '2026-11-01T12:00:00Z', read: true };
  const off = notice('off', 'Bright Lynx ended: auto-renew was off', 'The paid time ended.');
  const receipt = notice('paid', 'Payment received', 'Your payment of $50.00 was added to your wallet.');
  const { rows, shared, covered } = shareRequests([low, old, off, receipt], [renew, pay]);
  expect(rows).toEqual([renew, pay]);
  expect(shared.size).toBe(0);
  expect(covered).toEqual(new Set(['low', 'old', 'off']));
  // Nothing due: a notice about money is one like any other.
  expect(shareRequests([low], [ember]).covered.size).toBe(0);
});

it('a failure notice never stands for a computer that expired, nor for one of the same name on another server', () => {
  const expired = computer('ember', 'expired', 'fra-7');
  const elsewhere = computer('ember', 'failed', 'lon-2');
  for (const other of [expired, elsewhere]) {
    expect(shareRequests([failure], [other])).toEqual({ rows: [other], shared: new Map(), covered: new Set() });
  }
});

it('a name with a whole id in it still finds its own notice', () => {
  const long = computer('run-9021744b6802b99fa8fd3e7b', 'failed', 'fra-7');
  const told = notice('id', 'Computer failed', 'run-9021744b6802b99fa8fd3e7b on fra-7 entered FAILED state.');
  expect(shareRequests([told], [long]).shared.get('id')).toEqual([long]);
});

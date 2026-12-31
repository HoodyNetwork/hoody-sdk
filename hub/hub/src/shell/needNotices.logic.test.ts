// Each matter once under "Needs you", and the bell's number is what stands in its window.
import { describe, expect, it } from 'vitest';
import { bellCount, type ShellData } from './context';
import { besideUnread, dueRows, isTold, type Due, type Told } from './needNotices.logic';

const failed: Told = { id: '1', title: 'Computer failed', line: 'ember on node-1 entered FAILED state.', about: 'failed' };
const money: Told = { id: '2', title: 'bruno-1: renewal needs attention', line: 'Your wallet does not cover it.', about: 'payment' };
const rental: Told = { id: '3', title: 'Server rental expiring soon', line: 'Your rental of bruno-2 ends in 3 days.' };
const ended: Told = { id: '4', title: 'bruno-3 ended: auto-renew was off', line: 'It stops tomorrow.', about: 'renew' };

const pay: Due = { text: 'Low', href: '/billing' };
const stops: Due = { text: 'A server stops', href: '/billing', about: 'renew' };
const both: Due = { ...stops, also: { text: 'Low', href: '/billing', about: 'payment' } };

describe('a notice that needs the person', () => {
  it('has no row beside the failed computer it tells of, by its whole name', () => {
    expect(isTold(failed, ['ember'], undefined)).toBe(true);
    expect(isTold(failed, ['emb'], undefined)).toBe(false);
    expect(isTold(failed, ['atlas', ''], undefined)).toBe(false);
    expect(isTold(failed, [], pay)).toBe(false);
  });
  it('has none beside a payment that is due, and stands by itself without one', () => {
    expect(isTold(money, [], pay)).toBe(true);
    expect(isTold(money, ['ember'], undefined)).toBe(false);
    expect(isTold(rental, ['ember'], both)).toBe(false);
  });
  it('a server that stops with its auto-renew off is another matter than money that is missing', () => {
    expect([isTold(ended, [], stops), isTold(ended, [], pay)]).toEqual([true, false]);
    expect([isTold(money, [], stops), isTold(money, [], both)]).toEqual([false, true]);
    expect(dueRows(both).map((d) => d.about)).toEqual(['renew', 'payment']);
  });
});

it('the bell counts what its window shows: rows that need the person, then the other unread notices', () => {
  const notices = [failed, money, rental, ended];
  const others = 9;
  const bell = (names: readonly string[], due: Due | undefined) => bellCount({
    realms: [], realmId: 'all', computers: [], unread: notices.length + others, botsWaiting: 2,
    waitingChats: [{ id: 'c', computer: 'c', realm: 'r', sid: 's', title: 'A chat' }], needsBeside: besideUnread(notices, names, due),
  } satisfies ShellData);
  // Written out: 2 Bots, 1 chat, the failed computers, Billing's rows and the notices no row tells, then the 9 others.
  expect(bell([], undefined)).toBe(3 + 0 + 0 + 4 + others);
  expect(bell(['ember'], undefined)).toBe(3 + 1 + 0 + 3 + others);
  expect(bell(['ember', 'atlas'], pay)).toBe(3 + 2 + 1 + 2 + others);
  expect(bell(['ember'], stops)).toBe(3 + 1 + 1 + 2 + others);
  expect(bell(['ember'], both)).toBe(3 + 1 + 2 + 1 + others);
});

it('the bell has no number while the notices or the chats are still being read', () => {
  const d: ShellData = { realms: [], realmId: 'all', computers: [], unread: 3 };
  expect(bellCount({ ...d, bellCounting: true })).toBeUndefined();
  expect(bellCount({ ...d, counting: true })).toBeUndefined();
  expect(bellCount(d)).toBe(3);
});

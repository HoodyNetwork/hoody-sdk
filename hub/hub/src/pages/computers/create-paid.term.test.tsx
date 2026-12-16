// Computers in a terminal: Get a computer on an account whose only server is a paid plan's.
// - A live plan and no computer yet: the zero state offers Get a computer, and the drawer opens on the paid
//   server (it never crashes, never says there is no server).
// - A live plan beside an expired computer from an ended rental: the same, never "Your access has ended".
// - A plan still being set up: the zero state says the server is being set up (never a free-server reason), and Get a
//   computer (?get=1) says the paid server can't take a computer yet, never "no server".
import { afterEach, expect, test } from 'bun:test';
import { queryClient } from '@core';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { planBought } from './fixtures';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; planBought.on = false; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
async function press(p: PageSession, role: Role, name: string): Promise<void> {
  const found = queryAllByRole(tree(p), role, { name });
  expect(found.length).toBeGreaterThan(0);
  act(found[0]!, 'press');
  await p.settle();
}
function clean(p: PageSession): void {
  expect(p.trapsAt).toEqual([]);
  expect(p.failures).toEqual([]);
  expect(p.frame).not.toContain('could not be drawn');
}

test('120x40: a live paid plan and no computer: Get a computer opens the drawer on the paid server', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx: 'paidOnlyWaiting' });
  await s.settle();
  await press(s, 'button', strings['zero.empty.create']);
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain('fra-7');
  expect(s.frame).not.toContain(strings['create.noServers']);
  clean(s);
}, 240_000);

test('120x40: an expired old server and a live paid plan: Get a computer, never Renew alone', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx: 'paidOnlyExpired' });
  await s.settle();
  expect(s.frame).not.toContain(strings['zero.expired.title']);
  await press(s, 'button', strings['zero.empty.create']);
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain('fra-7');
  expect(s.frame).not.toContain(strings['create.noServers']);
  clean(s);
}, 240_000);

test('120x40: a paid plan still being set up: the zero state says so, never a free-server reason', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx: 'paidOnlyCheckSettingUp' });
  await s.settle();
  expect(s.frame).toContain(strings['zero.paidSetup.title']);
  expect(s.frame).not.toContain(strings['zero.checkWaiting.title']);
  expect(s.frame).not.toContain(strings['zero.waiting.title']);
  expect(queryAllByRole(tree(s), 'button', { name: strings['zero.empty.create'] })).toHaveLength(0);
  clean(s);
}, 240_000);

test('120x40: a paid plan still being set up: Get a computer opens and says why, never "no server"', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlySettingUp' });
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain(strings['create.sum.paidSettingUp']);
  expect(s.frame).not.toContain(strings['create.sum.noneServer']);
  clean(s);
}, 240_000);

test('120x40: a plan just bought that names no server yet: the drawer says it is being set up, never "no server"', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyUnplaced' });
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain(strings['create.sum.paidSettingUp']);
  expect(s.frame).not.toContain(strings['create.sum.noneServer']);
  expect(s.frame).not.toContain(strings['create.noServers']);
  clean(s);
}, 240_000);

// A paid server becomes ready while Get a computer is open (bought in another tab): the default follows it until the
// person opens the Server list; one they opened and kept is never swapped.
const plateLine = (p: PageSession): string => p.frame.split('\n').find((l) => l.includes(strings['create.sum.new'].split('{{')[0]!)) ?? '';
async function openWithFree(fx: string): Promise<PageSession> {
  planBought.on = false;
  const p = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx });
  await p.settle();
  await press(p, 'button', strings['action.get']);
  await p.settle();
  expect(queryAllByRole(tree(p), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(plateLine(p)).not.toContain('fra-7');
  return p;
}
async function planReady(p: PageSession): Promise<void> {
  planBought.on = true;
  await queryClient.invalidateQueries();
  await p.settle();
  await p.releaseHeld();
}

test('120x40: untouched, a paid server becoming ready becomes the server Get a computer sends to', async () => {
  s = await openWithFree('paidLaterOverFree');
  await planReady(s);
  expect(plateLine(s)).toContain('fra-7');
  clean(s);
}, 240_000);

test('120x40: the free server pressed in Where it runs: a paid server becoming ready never replaces it', async () => {
  s = await openWithFree('paidLaterOverFree');
  const before = plateLine(s);
  const picked = queryAllByRole(tree(s), 'radio', { name: /ash-3|free/i });
  expect(picked.length).toBeGreaterThan(0);
  act(picked[0]!, 'press');
  await s.settle();
  await planReady(s);
  expect(plateLine(s)).toBe(before);
  expect(plateLine(s)).not.toContain('fra-7');
  clean(s);
}, 240_000);

// A payment due is paid in Billing: the plate says so, and never borrows the hold's "Start it again".
test('120x40: a paid plan with a payment due: the drawer says to pay it in Billing', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyPastDue' });
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain(strings['create.sum.paidPastDue']);
  expect(s.frame).toContain(strings['create.sum.fixPaidPay']);
  expect(s.frame).not.toContain(strings['create.sum.fixPaidBilling']);
  expect(queryAllByRole(tree(s), 'link', { name: strings['create.sum.fixPaidPay'] }).length).toBeGreaterThan(0);
  clean(s);
}, 240_000);

// A copy of a computer on a paid server that owes a payment: the Server field gives that reason, never "no room".
test('120x40: Copy on a paid server with a payment due says why, never "No room"', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=borealis.00b2', cols: 120, rows: 40, fx: 'paidSlice' });
  await s.settle();
  // The detail's own menu (the kit names it "More actions").
  await press(s, 'button', 'More actions');
  await press(s, 'menuitem', strings['menu.copy']);
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['copyd.title'].replace('{{name}}', 'borealis') }).length).toBeGreaterThan(0);
  const flat = s.frame.replace(/\s+/g, ' ');
  expect(flat).toContain(`${strings['create.sum.notReady']} ${strings['create.sum.paidPastDue']}`);
  expect(flat).not.toContain(strings['copyd.noServer'].replace('{{name}}', 'borealis'));
  clean(s);
}, 240_000);

// The footer sits right under the plate at every size here: the plate gives the reason, the footer what to do about
// it, and neither sentence is on screen twice.
test('120x40: a paid server on hold: the reason is said once (the plate), then where it is fixed, once (the footer)', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyHeld' });
  await s.settle();
  const why = `${strings['create.sum.notReady']} ${strings['create.sum.paidHeld']}`;
  expect(s.frame.split(why).length - 1).toBe(1);
  const fix = strings['create.sum.fixPaidBilling'];
  expect(s.frame.split(fix).length - 1).toBe(1);
  expect(s.frame.indexOf(why)).toBeLessThan(s.frame.indexOf(fix));
  clean(s);
}, 240_000);

// A short screen scrolls the plate out of view: the footer then carries the reason in short and the next step on one
// line, and the long sentence is nowhere a second time.
test.each([['paidOnlyHeld', 'create.sum.shortHeld', 'create.sum.fixPaidBilling', 'create.sum.paidHeld'], ['paidOnlyPastDue', 'create.sum.shortPastDue', 'create.sum.fixPaidPay', 'create.sum.paidPastDue']] as const)('80x24: %s: the footer says the reason in short and what to do, on one line, once', async (fx, short, fix, long) => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 80, rows: 24, fx });
  await s.settle();
  const line = s.frame.split('\n').find((l) => l.includes(strings[short]));
  expect(line).toBeDefined();
  expect(line).toContain(strings[fix]);
  expect(line!.indexOf(strings[short])).toBeLessThan(line!.indexOf(strings[fix]));
  expect(s.frame.split(strings[fix]).length - 1).toBe(1);
  expect(s.frame).not.toContain(strings[long]);
  clean(s);
}, 240_000);

test('120x40: a picked server whose size could not be read says so, never "once a server is picked"', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyOneDown' });
  await s.settle();
  expect(s.frame).toContain('fra-7');
  expect(s.frame).toContain(strings['create.sum.sizeUnread']);
  expect(s.frame).not.toContain(strings['create.sum.sizeUnknown']);
  clean(s);
}, 240_000);

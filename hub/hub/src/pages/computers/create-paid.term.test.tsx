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

test('server choices never expose a slice hostname in the frame or radio names', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'names' });
  await s.settle();
  const names = queryAllByRole(tree(s), 'radio', {}).map((r) => r.name).join(' ');
  expect(names).toContain('Bright Lynx');
  expect(names + s.frame).not.toMatch(/paid-[a-f0-9]{24}|free-amber-hawk|node-den-1/i);
  clean(s);
}, 240_000);

test('120x40: a live paid plan and no computer: Get a computer opens the drawer on the paid server', async () => {
  s = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx: 'paidOnlyWaiting' });
  await s.settle();
  await press(s, 'button', strings['zero.empty.create']);
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain('Bright Lynx');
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
  expect(s.frame).toContain('Bright Lynx');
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
  expect(s.frame).toContain(strings['create.paidSettingUp']);
  expect(s.frame).not.toContain(strings['create.noServers']);
  clean(s);
}, 240_000);

test('120x40: a plan just bought that names no server yet: the drawer says it is being set up, never "no server"', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyUnplaced' });
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain(strings['create.paidSettingUp']);
  expect(s.frame).not.toContain(strings['create.noServers']);
  clean(s);
}, 240_000);

// A paid server becomes ready while Get a computer is open (bought in another tab): the default follows it until the
// person opens the Server list; one they opened and kept is never swapped.
const pickedServer = (p: PageSession) => queryAllByRole(tree(p), 'radio', { name: /Vivid Hawk|free|Bright Lynx/i, checked: true })[0]?.name;
async function openWithFree(fx: string): Promise<PageSession> {
  planBought.on = false;
  const p = await renderPage({ page: 'computers', path: '/computers', cols: 120, rows: 40, fx });
  await p.settle();
  await press(p, 'button', strings['action.get']);
  await p.settle();
  expect(queryAllByRole(tree(p), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(pickedServer(p)).toMatch(/Vivid Hawk|free/i);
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
  expect(pickedServer(s)).toContain('Bright Lynx');
  clean(s);
}, 240_000);

test('120x40: the free server pressed in Where it runs: a paid server becoming ready never replaces it', async () => {
  s = await openWithFree('paidLaterOverFree');
  const before = pickedServer(s);
  const picked = queryAllByRole(tree(s), 'radio', { name: /Vivid Hawk|free/i });
  expect(picked.length).toBeGreaterThan(0);
  act(picked[0]!, 'press');
  await s.settle();
  await planReady(s);
  expect(pickedServer(s)).toBe(before);
  expect(pickedServer(s)).not.toContain('Bright Lynx');
  clean(s);
}, 240_000);

// A payment due is paid in Billing: the server row says so, and never borrows the hold's "Start it again".
test('120x40: a paid plan with a payment due: the drawer says to pay it in Billing', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyPastDue' });
  await s.settle();
  expect(queryAllByRole(tree(s), 'dialog', { name: strings['create.title'] }).length).toBeGreaterThan(0);
  expect(s.frame).toContain(strings['create.paidPastDue']);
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
  expect(flat).toContain(`${strings['create.paidPastDue']}`);
  expect(flat).not.toContain(strings['copyd.noServer'].replace('{{name}}', 'borealis'));
  clean(s);
}, 240_000);

test('120x40: the Server row gives the hold and its recovery once', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyHeld' });
  await s.settle();
  const why = `${strings['create.paidHeld']}`;
  expect(s.frame.split(why).length - 1).toBe(1);
  const fix = strings['create.sum.fixPaidBilling'];
  expect(s.frame.split(fix).length - 1).toBe(1);
  expect(s.frame.indexOf(why)).toBeLessThan(s.frame.indexOf(fix));
  clean(s);
}, 240_000);

test.each([['paidOnlyHeld', 'create.sum.shortHeld', 'create.sum.fixPaidBilling'], ['paidOnlyPastDue', 'create.sum.shortPastDue', 'create.sum.fixPaidPay']] as const)('80x24: %s keeps a short reason visible and its recovery in the form', async (fx, short, fix) => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 80, rows: 24, fx });
  await s.settle();
  const line = s.frame.split('\n').find((l) => l.includes(strings[short]));
  expect(line).toBeDefined();
  expect(s.frame.split(strings[short])).toHaveLength(2);
  expect(queryAllByRole(tree(s), 'link', { name: strings[fix] })).toHaveLength(1);
  clean(s);
}, 240_000);

test('120x40: a failed live capacity read keeps the plan limits on the selected server', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 40, fx: 'paidOnlyOneDown' });
  await s.settle();
  expect(s.frame).toContain('Bright Lynx');
  expect(s.frame).toContain('4 vCPU · 8 GB RAM');
  expect(s.frame).not.toContain(strings['create.sizeUnavailable']);
  clean(s);
}, 240_000);

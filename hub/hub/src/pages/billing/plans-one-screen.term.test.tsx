// Plans in a terminal: two plans are there to be compared, so both, with both prices and both buttons, stand on the first
// 80x24 screen. As one framed card each, one plan filled the screen and its own button was below the edge.
// What a plan holds beyond that opens under "Everything in …"; what a person must know before paying is never folded.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf } from '../../term/prim/semantics';
import words from './parts/PlanOffer.term.strings.en.json';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const T = strings as Record<string, string>;
const choose = (plan: string) => T['getNamed']!.replace('{{plan}}', plan);
const everything = (plan: string) => words['offer.everything'].replace('{{plan}}', plan);
const SUB = 'a1b2c3d4e5f60718293a4b01';

/** Rows enough for both plans opened or warned, and too few for Compare plans, whose table says some of the same words. */
const TALL = 40;

/** The page drawn, once its plans are read. */
async function open(o: { fx?: string; path?: string; cols?: number; rows?: number }): Promise<string> {
  s = await renderPage({ page: 'plans', fx: o.fx ?? null, path: o.path ?? '/plans', cols: o.cols ?? 80, rows: o.rows ?? 24 });
  for (let i = 0; i < 10 && !s.frame.includes(everything('Plus')) && !s.frame.includes(everything('Pro')); i++) await s.settle();
  expect(s.failures).toEqual([]);
  return s.frame;
}
/** The line a plan opens with: its name, then `price` and its button, whole, at the end. */
const planLine = (frame: string, name: string, price: string): string | undefined =>
  frame.split('\n').find((l) => new RegExp(`\\b${name} .*${price.replace(/[$.]/g, '\\$&')} / month .*${choose(name)} →`).test(l));
const count = (frame: string, text: string): number => frame.split(text).length - 1;
const tree = () => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const focused = (): string => focusedNode(tree())?.name ?? '';
async function tabTo(name: string): Promise<void> {
  for (let i = 0; i < 60 && focused() !== name; i++) await s!.keys.press('tab');
  expect(focused()).toBe(name);
}

// The first screen, nothing scrolled. The states are the tallest true ones: a free server's row above the plans, a server
// on hold with one plan owned, no room anywhere (a warning on each plan), and yearly prices (an offer on each plan).
for (const [what, fx, path, plus, pro, charged] of [
  ['a new customer', 'empty', undefined, '$10', '$25', []],
  ['a customer with the free server', 'plans-free-only', undefined, '$10.00', '$25.00', []],
  ['yearly prices above the free server', 'plans-free-only', '/plans?term=12', '$8.33', '$20.83', ['$100.00', '$250.00']],
  ['one plan owned', 'plans-one-server', undefined, '$10.00', '$25.00', []],
  ['one plan owned, yearly', 'plans-one-server', '/plans?term=12', '$8.33', '$20.83', ['$100.00', '$250.00']],
  ['yearly prices', 'plans-terms', '/plans?term=12', '$8.33', '$20.83', ['$100.00', '$250.00']],
  ['no location has room', 'regions-all-full', undefined, '$10', '$25', []],
] as const) {
  test(`80x24, ${what}: both plans, both prices${charged.length ? ', what each is charged' : ''} and both buttons on the first screen`, async () => {
    const frame = await open({ fx, path });
    expect(planLine(frame, 'Plus', plus), frame).toBeDefined();
    expect(planLine(frame, 'Pro', pro), frame).toBeDefined();
    // A price per month that is paid by the year never stands without the year's amount.
    for (const total of charged) expect(count(frame, T['term.billedYearly']!.replace('{{total}}', total)), frame).toBe(1);
  }, 120_000);
}

test('80x24, a new customer: how plans are paid is said once on the first screen, a free line under the last plan', async () => {
  const frame = await open({ fx: 'empty' });
  expect(count(frame, T['term.billed_one']!), frame).toBe(1);
  const lines = frame.split('\n').map((l) => l.replace(/[█▀▄]/g, ' ').trim());
  const paid = lines.indexOf(T['term.billed_one']!);
  expect(lines.slice(paid - 2, paid), frame).toEqual([`▸ ${everything('Pro')}`, '']);
  // Why this plan is the pick stays in view beside it.
  expect(frame).toContain(T['fit.start']!);
}, 120_000);

// An amount is about its own plan: it never moves to the shared line under both.
test('yearly: each plan says its own yearly amount and its own saving', async () => {
  const frame = await open({ fx: 'plans-terms', path: '/plans?term=12', rows: TALL });
  for (const total of ['$100.00', '$250.00']) expect(count(frame, T['term.billedYearly']!.replace('{{total}}', total)), frame).toBe(1);
  expect(frame).toContain('Save $20.00');
  expect(frame).toContain('Save $50.00');
  expect(frame).not.toContain(T['term.billed_one']!);
}, 120_000);

test('quarterly: a plan sold by the quarter says its amount and saving, one that is not says it is paid monthly', async () => {
  const frame = await open({ fx: 'plans-terms', path: '/plans?term=3', rows: TALL });
  expect(planLine(frame, 'Pro', '$23.75'), frame).toBeDefined();
  expect(count(frame, T['term.billedQuarterly']!.replace('{{total}}', '$71.25')), frame).toBe(1);
  expect(frame).toContain('Save $3.75');
  expect(planLine(frame, 'Plus', '$10.00'), frame).toBeDefined();
  expect(count(frame, T['term.noTermQuarterly']!), frame).toBe(1);
}, 120_000);

for (const rows of [24, TALL]) test(`80x${rows}, a billing term picked with the keys: its prices, and its name said once as a status`, async () => {
  await open({ fx: 'plans-terms', rows });
  const said = (): string[] => queryAllByRole(tree(), 'status').map((n) => n.name);
  expect(said()).not.toContain(T['term.announcedYearly']);
  await tabTo(T['term.monthly']!);
  // Monthly, quarterly, yearly: the arrows move, Enter picks.
  await s!.keys.press('right');
  await s!.keys.press('right');
  await s!.keys.press('return');
  const frame = await s!.settle();
  expect(planLine(frame, 'Plus', '$8.33'), frame).toBeDefined();
  expect(said().filter((x) => x === T['term.announcedYearly'])).toHaveLength(1);
  // It takes no row: nobody sees it.
  expect(frame).not.toContain(T['term.announcedYearly']!);
  // The places stand under the terms, never on their line; between them only the way to the renewals.
  const lines = frame.split('\n');
  const terms = lines.findIndex((l) => l.includes(`(•) ${T['term.yearly']}`));
  const places = lines.findIndex((l) => l.includes(T['fit.atCheckout']!));
  expect(terms, frame).toBeGreaterThan(-1);
  expect(places, frame).toBeGreaterThan(terms);
  expect(lines.slice(terms + 1, places).map((l) => l.replace(/[█▀▄]/g, ' ').trim()).filter(Boolean), frame).toEqual([T['overview.manage']!]);
}, 120_000);

test('the fold holds the rest: nothing of it shows closed, all of it after Enter', async () => {
  // Ten rows more: this account's free server card stands over the plans.
  const frame = await open({ fx: 'empty', rows: TALL + 10 });
  const rest = [
    T['plans.emailOwnDomain']!,
    T['ai.included']!,
    T['story.bots_other']!.replace('{{count}}', '25'),
    T['story.urls_other']!.replace('{{count}}', '50'),
    T['story.snaps_other']!.replace('{{count}}', '25'),
    T['plans.emailUsage']!,
  ];
  for (const line of rest) expect(frame, line).not.toContain(line);
  await tabTo(everything('Plus'));
  await s!.keys.press('return');
  const opened = await s!.settle();
  expect(opened).toContain(`▾ ${everything('Plus')}`);
  for (const line of rest) expect(opened, line).toContain(line);
  // Only the one asked for: the other plan stays folded.
  expect(opened).toContain(`▸ ${everything('Pro')}`);
}, 120_000);

// Where a server can stand matters before the purchase, so it is never folded: once, in the row above the first plan.
const PLACES = `${T['story.placesIn']!.replace('{{list}}', 'Germany, Finland, Singapore')} · ${T['fit.atCheckout']}`;
for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the countries both plans run in are said once, right above the first plan`, async () => {
    const frame = await open({ fx: 'empty', cols, rows });
    expect(count(frame, PLACES), frame).toBe(1);
    const lines = frame.split('\n');
    const at = lines.findIndex((l) => l.includes(PLACES));
    expect(lines[at + 1], frame).toContain(choose('Plus'));
    // Not said again with a plan.
    expect(frame).not.toMatch(/\d+ locations?\b/);
  }, 120_000);
}

for (const fx of ['regions-loading', 'regions-error']) {
  test(`${fx}: no place is named and nothing is said about room, and both plans are offered`, async () => {
    const frame = await open({ fx });
    expect(frame).not.toContain(T['story.placesIn']!.split('{{')[0]!);
    expect(frame).not.toMatch(/\d+ locations?\b/);
    expect(frame).not.toContain(T['plans.regionsFull']!);
    for (const plan of ['Plus', 'Pro']) expect(frame).toContain(choose(plan));
  }, 120_000);
}

// What a person can do comes before what they can read: a plan's button, then its fold, then the next plan.
test('Tab goes button, fold, next plan, then Bare metal', async () => {
  await open({ fx: 'empty' });
  await tabTo(choose('Plus'));
  const order: string[] = [];
  for (let i = 0; i < 12; i++) { await s!.keys.press('tab'); order.push(focused()); }
  expect(order.slice(0, 3)).toEqual([everything('Plus'), choose('Pro'), everything('Pro')]);
  // The Free plan's own links stand between the last plan and Bare metal.
  expect(order.indexOf(T['plans.browseMachines']!), order.join(' | ')).toBeGreaterThan(2);
}, 120_000);

test('a warning is never folded: with no room anywhere each plan says so while closed', async () => {
  const frame = await open({ fx: 'regions-all-full', rows: TALL });
  expect(count(frame, '▸ ' + everything('Plus'))).toBe(1);
  expect(count(frame, T['plans.regionsFull']!), frame).toBe(2);
}, 120_000);

test('a missing action is never folded: the plan a server is on says "Current plan" where its button would be', async () => {
  const frame = await open({ fx: 'plans-one-server', path: `/plans?sub=${SUB}`, rows: TALL });
  expect(frame.split('\n').some((l) => /\bPlus .*\$10\.00 \/ month/.test(l) && l.includes(T['plans.currentPlan']!)), frame).toBe(true);
  // The other plan's own line holds its price and the upgrade.
  const upgrade = T['up.toPlanShort']!.replace('{{plan}}', 'Pro');
  expect(frame.split('\n').some((l) => /\bPro .*\$25\.00 \/ month /.test(l) && l.includes(`${upgrade} ↑`)), frame).toBe(true);
}, 120_000);

test('80x24, a suspended account: the page says so, both plans keep their prices, and no button buys', async () => {
  const frame = await open({ fx: 'banned' });
  expect(frame).toContain(T['band.suspendedTitle']!);
  expect(frame).toContain(T['band.suspendedBody']!);
  for (const [plan, price] of [['Plus', '$10'], ['Pro', '$25']] as const) {
    expect(planLine(frame, plan, price), frame).toBeDefined();
    expect(queryAllByRole(tree(), 'button', { name: choose(plan) }).map((n) => n.states.disabled)).toEqual([true]);
  }
}, 120_000);

test('a button that is off says the way on without the focus: the server cannot be upgraded', async () => {
  const frame = await open({ fx: 'plans-sub-held', path: `/plans?sub=${SUB}`, rows: TALL });
  expect(count(frame, T['plans.pickAbove']!), frame).toBe(2);
}, 120_000);

for (const [what, path] of [['monthly', undefined], ['quarterly', '/plans?term=3'], ['yearly', '/plans?term=12']] as const) {
  test(`120x40, ${what}: a thin line under the last plan parts it from Bare metal`, async () => {
    const frame = await open({ fx: 'plans-terms', path, cols: 120, rows: 40 });
    const lines = frame.split('\n').map((l) => l.replace(/[█▀▄]/g, ' ').split('│').pop()!.trim());
    // The recommended plan stands first, and that is not the same one in every period.
    const fold = Math.max(...['Plus', 'Pro'].map((plan) => lines.indexOf(`▸ ${everything(plan)}`)));
    const bare = lines.findIndex((l) => l.startsWith(T['plans.bareMetal']!) && l.includes(T['plans.browseMachines']!));
    expect(bare, frame).toBeGreaterThan(fold);
    // How the plans are paid stands on their side of the line: under it, it would read as how Bare metal is paid.
    const between = lines.slice(fold + 1, bare).filter(Boolean).map((l) => (/^─+$/.test(l) ? 'line' : l));
    // Free stands under the line too, with its email and its details.
    const line = between.indexOf('line');
    expect(between.slice(0, line + 1), frame).toEqual(what === 'monthly' ? [T['term.billed_one']!, 'line'] : ['line']);
    expect(between[line + 1], frame).toContain(T['free.name']!.replace('{{price}}', '$0'));
    expect(between.slice(line + 1), frame).not.toContain('line');
  }, 120_000);
}

test('from 30 rows a thin line parts two plans; at 24 only a blank row does', async () => {
  const between = (frame: string): string[] => {
    const lines = frame.split('\n').map((l) => l.replace(/[█▀▄]/g, ' ').split('│').pop()!.trim());
    return lines.slice(lines.findIndex((l) => l.startsWith(`▸ ${everything('Plus')}`)) + 1, lines.findIndex((l) => /^Pro /.test(l)));
  };
  expect(between(await open({ fx: 'empty' }))).toEqual(['']);
  s!.close();
  const tall = between(await open({ fx: 'empty', cols: 120, rows: 40 }));
  expect(tall).toHaveLength(2);
  expect(tall[0]).toBe('');
  expect(tall[1]).toMatch(/^─+$/);
}, 180_000);

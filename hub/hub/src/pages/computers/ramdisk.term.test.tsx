// The RAM disk switch in a terminal. A rented server has no RAM disk: on a computer there, and in Get a computer with such
// a server picked, the switch is off, takes no press and says why, even while the computer's row says on. On a slice the
// same switch works.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const switchOf = (p: PageSession, name: string) => queryAllByRole(tree(p), 'switch', { name })[0];
/** The reason, also where it wraps: up to one row of the screen may stand between two of its words. */
const RENTED = new RegExp(strings['ramdisk.rented'].replace('.', '\\.').split(' ').join('[\\s\\S]{1,130}?'));
function clean(p: PageSession): void {
  expect(p.trapsAt).toEqual([]);
  expect(p.failures).toEqual([]);
  expect(p.frame).not.toContain('could not be drawn');
}

test('120x200: a computer on a rented server: off, no press, and the reason', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=atlas.00a1', cols: 120, rows: 200 });
  await s.settle();
  const ram = switchOf(s, strings['feat.ramdisk']);
  expect(ram?.states.disabled).toBe(true);
  expect(ram?.states.checked ?? false).toBe(false);
  // What it is, then why it is off here.
  expect(s.frame).toContain(strings['feat.ramdisk.help'].slice(0, 30));
  expect(s.frame).toMatch(RENTED);
  clean(s);
}, 240_000);

test('120x200: a computer on a slice: the switch shows its row and works', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?sel=borealis.00b2', cols: 120, rows: 200 });
  await s.settle();
  const ram = switchOf(s, strings['feat.ramdisk']);
  expect(ram?.states.disabled).toBeUndefined();
  expect(ram?.states.checked).toBe(true);
  expect(s.frame).not.toMatch(RENTED);
  clean(s);
}, 240_000);

test('120x200: Get a computer: off with a rented server picked, on again with a slice', async () => {
  s = await renderPage({ page: 'computers', path: '/computers?get=1', cols: 120, rows: 200 });
  await s.settle();
  act(queryAllByRole(tree(s), 'radio', { name: /Swift Otter/ })[0]!, 'press');
  await s.settle();
  act(queryAllByRole(tree(s), 'button', { name: new RegExp(`^${strings['create.more']}`) })[0]!, 'press');
  await s.settle();
  // The menu stands open, each entry with what is set there now.
  const place = queryAllByRole(tree(s), 'button', { name: strings['create.two.start'] })[0]!;
  expect(s.frame).toContain(strings['create.autostart']);
  act(place, 'press');
  await s.settle();
  const rented = switchOf(s, strings['create.ramdisk']);
  expect(rented?.states.disabled).toBe(true);
  expect(rented?.states.checked ?? false).toBe(false);
  expect(s.frame).toMatch(RENTED);
  // A slice counts vCPUs, a rented machine cores. A full slice is off, so the first one with room.
  const roomy = queryAllByRole(tree(s), 'radio', { name: /\bvCPU\b/ }).find((r) => !r.states.disabled);
  expect(roomy, s.frame).toBeDefined();
  act(roomy!, 'press');
  await s.settle();
  const slice = switchOf(s, strings['create.ramdisk']);
  expect(slice?.states.disabled).toBeUndefined();
  expect(slice?.states.checked).toBe(true);
  expect(s.frame).not.toMatch(RENTED);
  clean(s);
}, 240_000);

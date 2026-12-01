// "New VM" in a terminal, after a send (fixtures only).
//  1. A create that may have gone through: the footer is Close only (no Unsaved changes, no Create VM), and Close
//     closes without asking to discard anything.
//  2. A refusal about the name marks the Name field and moves the focus there, until the name changes.
//  3. The summary of what you get is one run of words, so the form starts on the first screen at 80x24.
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
// fixtures first: fixtures.create reads it while it loads (a cycle that only resolves in this order).
import './fixtures';
import { createLog, resetCreateFixtures } from './fixtures.create';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { resetCreateFixtures(); });
afterEach(() => { s?.close(); s = null; });

const say = (key: keyof typeof strings, vars: Record<string, string> = {}): string =>
  strings[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
async function open(fx: string, cols = 120, rows = 40): Promise<string> {
  s = await renderPage({ page: 'vms', fx, path: '/vms?new=1', cols, rows });
  return s.settle();
}
async function find(role: Role, name: string | RegExp): Promise<SemNode> {
  let n = all(role, name)[0];
  for (let i = 0; i < 5 && !n; i++) { await s!.settle(); n = all(role, name)[0]; }
  expect(n).toBeDefined();
  return n!;
}
async function press(role: Role, name: string | RegExp): Promise<string> {
  act(await find(role, name), 'click');
  return s!.settle();
}
async function fillAndSend(name: string): Promise<string> {
  act(await find('radio', strings['create.source.blank']), 'press');
  await s!.settle();
  act(await find('textbox', strings['create.name']), 'setValue', name);
  await s!.settle();
  return press('button', strings['create.go']);
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.placeholders.rendered).toEqual([]);
}
const dialogOpen = (): boolean => all('dialog', /./).length > 0;

// ── 1. Held ──────────────────────────────────────────────────────────────────────────
for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: a held create's footer is Close only, and Close closes without a question`, async () => {
    await open('create-lost-nothing', cols, rows);
    await fillAndSend('new-1');
    const held = say('create.held', { vm: 'new-1', name: 'atlas' });
    for (let i = 0; i < 5 && !says(held); i++) await s!.settle();
    clean();
    expect(says(held)).toBe(true);
    expect(s!.frame).not.toContain('Unsaved changes');
    expect(all('button', strings['create.go']).length).toBe(0);
    expect(all('button', 'Cancel').length).toBe(0);
    // The drawer's own × is named Close too; the footer's is the one lowest on the screen.
    const close = flat(tree()).filter((n) => n.role === 'button' && n.name === strings['power.close']).sort((x, y) => x.box[1] - y.box[1]);
    expect(close.length).toBe(2);
    expect(s!.frame.split('\n')[close[1]!.box[1]]!).toContain(`[${strings['power.close']}]`);
    act(close[1]!, 'press');
    for (let i = 0; i < 5 && dialogOpen(); i++) await s!.settle();
    expect(says('Discard')).toBe(false);
    expect(dialogOpen()).toBe(false);
    expect(createLog.length).toBe(1);
  }, 120_000);
}

// ── 2. A refusal about the name ──────────────────────────────────────────────────────────
for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows}: a taken name marks the Name field and takes the focus there; a new name clears it`, async () => {
    await open('create-refused', cols, rows);
    await fillAndSend('new-1');
    for (let i = 0; i < 5 && !says(strings['create.error.nameTaken']); i++) await s!.settle();
    clean();
    const name = await find('textbox', strings['create.name']);
    expect(name.states.invalid).toBe(true);
    expect(name.description ?? '').toContain(strings['create.error.nameTaken']);
    expect(focusedNode(tree())?.name).toBe(strings['create.name']);
    // On screen: the field and its error are in the frame the person sees.
    expect(s!.frame).toContain(strings['create.error.nameTaken']);
    act(name, 'setValue', 'new-2');
    await s!.settle();
    expect((await find('textbox', strings['create.name'])).description ?? '').not.toContain(strings['create.error.nameTaken']);
  }, 120_000);
}

// ── 3. The summary ─────────────────────────────────────────────────────────────────────
test('80x24: the summary is one run of words and the Name field is on the first screen with its example', async () => {
  const frame = await open('create-ok', 80, 24);
  clean();
  expect(frame).toMatch(new RegExp(`${strings['create.f.memory']} \\S+ GB · ${strings['create.f.cpus']} \\d+ · `));
  const name = await find('textbox', strings['create.name']);
  expect(name.box[1]).toBeLessThan(22);
  expect(frame).toContain(strings['create.name.placeholder']);
}, 120_000);

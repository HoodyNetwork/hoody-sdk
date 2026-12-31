// An opened computer in a terminal starts with what the person came for: what opens on it, then its facts in one column.
//
// | # | Case | Why |
// |---|---|---|
// | 1 | 80x24: everything that opens is on the first screen, above Status and usage | it began 20 rows down: the first screen was the size of the computer |
// | 2 | 80x24: the list tabs give their two rows to the computer, and Esc brings them back | a tab strip that never came back would leave no way to Servers |
// | 3 | the plate's facts: labels in one column, values in one column, no frame, no rule between them | unaligned readings had to be read one by one |
// | 4 | an expired computer says so once, with its date, above what would open; the other states are overview-states.term.test.tsx | "Expired" stood on six entries |
// | 5 | every action, link and fact of the Overview is still in the tree | moved things are the easy ones to lose |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
async function open(path: string, cols: number, rows: number, fx: string | null = null): Promise<PageSession> {
  const p = await renderPage({ page: 'computers', path, fx, cols, rows });
  await p.settle();
  return p;
}
const at = (lines: string[], what: string): number => lines.findIndex((l) => l.includes(what));

test('80x24: everything that opens on atlas is on the first screen, above its facts', async () => {
  s = await open('/computers?sel=atlas.00a1', 80, 24);
  const lines = s.frame.split('\n');
  for (const what of ['Terminal ⇗', 'Desktop ⇗', 'Files ⇗', 'Browser ⇗', 'Agent: New chat ›', 'Website: Set up ›', 'SSH: Connect ›']) expect(at(lines, what), what).toBeGreaterThan(at(lines, 'Open on atlas'));
  expect(at(lines, 'SSH: Connect ›')).toBeLessThan(at(lines, 'Status and usage'));
  // And its size is on the same screen (the head names the disk too: "12 GB of 200 GB").
  const facts = lines.slice(at(lines, 'Status and usage') + 1);
  for (const what of ['4 dedicated cores', '8 GB', '200 GB', 'atlas.ssh.cloud.example']) expect(at(facts, what), what).toBeGreaterThanOrEqual(0);
}, 180_000);

test('80x24: the list tabs are not drawn over an opened computer; Esc goes back to the list and to them', async () => {
  s = await open('/computers?sel=atlas.00a1', 80, 24);
  const listTabs = (): number => queryAllByRole(tree(s!), 'tab', { name: 'Servers' }).length;
  expect(listTabs()).toBe(0);
  await s.keys.press('escape');
  await new Promise((r) => setTimeout(r, 120)); // a lone Esc is told from the start of a key sequence by waiting
  await s.settle();
  expect(listTabs()).toBe(1);
  expect(s.frame).not.toContain('Open on atlas');
}, 180_000);

test('120x40: the opened computer has the whole page here too, without the list tabs', async () => {
  s = await open('/computers?sel=atlas.00a1', 120, 40);
  expect(s.frame).toContain('Open on atlas');
  expect(queryAllByRole(tree(s), 'tab', { name: 'Servers' })).toHaveLength(0);
}, 180_000);

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: the plate's facts line up: one label column, one value column, no frame and no rule`, async () => {
    s = await open('/computers?sel=atlas.00a1', cols, rows);
    const lines = s.frame.split('\n');
    const from = at(lines, 'Status and usage');
    const facts = [['CPU', '4 dedicated cores'], ['Memory', '8 GB'], ['Disk', '200 GB'], ['SSH command', 'ssh atlas.ssh.cloud.example']] as const;
    // One row each, right under the title.
    const drawn = facts.map(([, value], i) => { expect(lines[from + 1 + i], value).toContain(value); return lines[from + 1 + i]!; });
    const labelAt = drawn.map((l, i) => l.indexOf(facts[i]![0]));
    const valueAt = drawn.map((l, i) => l.indexOf(facts[i]![1]));
    expect(new Set(labelAt).size, `labels at ${labelAt.join(' ')}`).toBe(1);
    expect(new Set(valueAt).size, `values at ${valueAt.join(' ')}`).toBe(1);
    // The widest label ("SSH command", 11 cells) and two cells.
    expect(valueAt[0]! - labelAt[0]!).toBe(13);
    // The state is said once, in the header.
    expect(lines.filter((l) => /\bRunning\b(?! since)/.test(l))).toHaveLength(1);
  }, 180_000);
}

test('an expired computer says so once, with its date, above what would open', async () => {
  s = await open('/computers?sel=atlas.00a1', 80, 48, 'detailExpired');
  const lines = s.frame.split('\n');
  expect(at(lines, 'atlas expired on'), s.frame).toBeGreaterThan(0);
  expect(at(lines, 'atlas expired on')).toBeLessThan(at(lines, 'Open on atlas'));
  expect(s.frame).not.toContain(': Expired');
}, 180_000);

test('the size and the link to a bigger one read as two things', async () => {
  // In the state `many` the free server has room left, so the link is the quiet one. On a full server (the shared
  // world) it is the kit's worded button, whose brackets already part it from the size.
  s = await open('/computers?sel=harbor.0118', 80, 48, 'many');
  expect(s.frame).toMatch(/CPU +1 vCPU · Get more power ›/);
  s.close();
  s = await open('/computers?sel=harbor.0118', 80, 48, 'world');
  expect(s.frame, s.frame).toMatch(/CPU +1 vCPU · \[ ?Full: Get more power\]/);
}, 180_000);

test('nothing of the Overview is gone: its sections, its actions and its facts', async () => {
  s = await open('/computers?sel=atlas.00a1', 120, 200);
  const t = tree(s);
  const has = (role: Role, name: string | RegExp) => expect(queryAllByRole(t, role, { name }).length, `${role} ${name}`).toBeGreaterThan(0);
  for (const h of ['Open on atlas', 'Status and usage', 'On atlas', 'Features', 'Access', 'Where it runs', 'Details']) has('heading', h);
  for (const b of ['Terminal', 'Desktop', 'Files', 'Browser', 'Agent: New chat', 'Website: Set up', 'SSH: Connect', 'Copy SSH command', 'Manage key']) has('button', b);
  for (const m of ['Terminal address', 'Desktop address', 'Files address', 'Browser address']) has('button', m);
  has('switch', 'Show usage');
  for (const words of ['Turn on Show usage to read CPU, memory and disk.', 'Your computers on this server share its cores, memory and disk.', 'Programs', 'Addresses']) expect(s.frame.replace(/\s+/g, ' ')).toContain(words);
}, 240_000);

test('the terminal Overview shows the exact start and the update with usage off', async () => {
  s = await open('/computers?sel=atlas.00a1', 160, 80);
  expect(s.frame).toContain('Running since');
  expect(s.frame).toContain('Restart atlas to update it');
  // The second sentence can wrap beside the buttons.
  expect(s.frame).toContain('We highly recommend it.');
  expect(s.frame).toContain('Later');
}, 180_000);

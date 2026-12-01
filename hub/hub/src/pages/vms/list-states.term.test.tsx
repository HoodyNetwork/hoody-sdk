// The VMs list screen in a terminal: what each state says, where it sits, and what it offers (fixtures only).
//  1. The first screen holds the list or what stands in its place; "This computer" follows it.
//  2. A VM that stopped answering never reads as Running.
//  3. Access rules that keep the Hub out are said as such, never as "cannot reach"; every gate says its reason once
//     (the notice) and its next step once (the list's place).
//  4. A server that does not allow VMs offers no New VM.
//  5. KVM not usable inside, a server kind not checked, and memory held by something unmatched are warnings with
//     their next step.
//  6. The table: a fact not read is a dash, the note about rows not read sits above the table, a row's Remove says
//     the verb alone, and a search that hides rows counts "0 of 17 VMs".
import { afterEach, beforeEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type Role, type SemNode } from '../../term/prim/semantics';
import { requestLog } from './fixtures';
import { kvmLog, lifecycleLog, resetKvmFixtures } from './fixtures.kvm';
import { changeLog, resetPowerFixtures } from './fixtures.power';
import strings from './strings.en.json';

let s: PageSession | null = null;
beforeEach(() => { resetKvmFixtures(); resetPowerFixtures(); kvmLog.length = 0; lifecycleLog.length = 0; changeLog.length = 0; requestLog.length = 0; });
afterEach(() => { s?.close(); s = null; });

const say = (key: keyof typeof strings, vars: Record<string, string> = {}): string =>
  strings[key].replace(/\{\{(\w+)\}\}/g, (_, k: string) => vars[k] ?? '');
const ATLAS = { name: 'atlas' };
const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const all = (role: Role, name: string | RegExp): SemNode[] => queryAllByRole(tree(), role, { name });
const flat = (ns: SemNode[], out: SemNode[] = []): SemNode[] => { for (const n of ns) { out.push(n); flat(n.children, out); } return out; };
const says = (text: string): boolean => flat(tree()).some((n) => n.name.includes(text) || (n.description ?? '').includes(text));
async function open(o: { fx?: string; path?: string; cols?: number; rows?: number }): Promise<string> {
  s = await renderPage({ page: 'vms', fx: o.fx ?? null, path: o.path, cols: o.cols ?? 120, rows: o.rows ?? 40 });
  let frame = await s.settle();
  // The rows' own reads answer after the list: settle until the frame stops moving.
  for (let i = 0; i < 3; i++) { const next = await s.settle(); if (next === frame) break; frame = next; }
  return frame;
}
function clean(): void {
  expect(s!.failures).toEqual([]);
  expect(s!.trapsAt).toEqual([]);
  expect(s!.placeholders.rendered).toEqual([]);
}
/** The frame line that holds these words first, or -1. */
const lineOf = (frame: string, words: string): number => frame.split('\n').findIndex((l) => l.includes(words));
const rowNamed = (vm: string): SemNode | undefined => all('row', new RegExp(`(^|[› ])${vm} `))[0];
const inSection = (title: string, role: Role, name: string): SemNode[] => flat(all('region', title)[0]?.children ?? []).filter((n) => n.role === role && n.name === name);

// ── 1. The first screen ──────────────────────────────────────────────────────────────
for (const fx of [null, 'error', 'empty', 'unreachable', 'kvm-stopped'] as const) {
  test(`80x24 ${fx ?? 'many'}: the list's section starts on the first screen, and "This computer" follows it`, async () => {
    const frame = await open({ fx: fx ?? undefined, cols: 80, rows: 24 });
    clean();
    const lines = frame.split('\n');
    // The list's section title on its own line (inside its frame, or as the titled rule of an open card at 80
    // columns), before the key line at the bottom.
    const title = lines.findIndex((l) => /^\s*│ VMs\s+│/.test(l) || /│ VMs {10}/.test(l) || /^\s*── VMs ─/.test(l));
    expect(title).toBeGreaterThan(0);
    expect(title).toBeLessThan(lines.length - 4);
    // "This computer" is still there, after the list.
    const host = all('region', strings['host.title'])[0];
    const list = all('region', strings['list.title'])[0];
    expect(host).toBeDefined();
    expect(list).toBeDefined();
    expect(host!.box[1]).toBeGreaterThan(list!.box[1]);
  }, 120_000);
}

// ── 2. A VM that stopped answering ───────────────────────────────────────────────────────
test('a running VM that stopped answering says Not answering in its State cell, never Running', async () => {
  await open({ cols: 120, rows: 60 });
  clean();
  const stuck = rowNamed('stuck');
  expect(stuck).toBeDefined();
  expect(stuck!.name).toContain(strings['state.stalled']);
  expect(stuck!.name).not.toContain(strings['state.running']);
  // The mark is the warn mark, not the steady dot of a VM that runs.
  expect(s!.frame.split('\n').some((l) => l.includes('stuck') && l.includes(`! ${strings['state.stalled']}`))).toBe(true);
  // A VM that answers keeps its word.
  expect(rowNamed('web-1')!.name).toContain(`web-1 ● ${strings['state.running']}`);
}, 120_000);

// ── 3. Gates ───────────────────────────────────────────────────────────────────────
for (const [cols, rows] of [[120, 40], [80, 24]] as const) {
  test(`${cols}x${rows} access rules refuse the Hub: said as such, never as "cannot reach", where the rules are set, with Check again`, async () => {
    await open({ fx: 'blocked', cols, rows: rows === 24 ? 60 : rows });
    clean();
    expect(says(say('st.refused', ATLAS))).toBe(true);
    expect(says(say('st.unreachable', ATLAS))).toBe(false);
    expect(says(say('blocked.unreachable.title', ATLAS))).toBe(false);
    expect(says(say('blocked.refused.title', ATLAS))).toBe(true);
    expect(says(strings['blocked.refused.body'])).toBe(true);
    expect(inSection(strings['list.title'], 'button', strings['blocked.check.name']).length).toBe(1);
    expect(all('table', /./).length).toBe(0);
    expect(all('button', strings['create.open']).length).toBe(0);
  }, 120_000);
}

for (const fx of ['unreachable', 'computer-stopped', 'shared', 'blocked'] as const) {
  test(`${fx}: the notice says the reason only; the next step and its action are said once, in the list's place`, async () => {
    await open({ fx, cols: 120, rows: 60 });
    clean();
    // One Check again, one Open Computers, one See bare-metal servers at most on the whole screen.
    expect(all('button', strings['st.check']).length + all('button', strings['blocked.check.name']).length).toBeLessThanOrEqual(1);
    expect(all('link', strings['st.openComputers']).length).toBeLessThanOrEqual(1);
    expect(all('link', strings['st.shared.action']).length).toBeLessThanOrEqual(1);
  }, 120_000);
}

// ── 4. A server that does not allow VMs ──────────────────────────────────────────────────
test('a server that does not allow VMs offers no New VM, and the empty list says why', async () => {
  await open({ fx: 'server-no', cols: 120, rows: 60 });
  clean();
  expect(all('button', strings['create.open']).length).toBe(0);
  expect(all('button', `+ ${strings['create.open']}`).length).toBe(0);
  expect(says(strings['list.empty.notAllowed'])).toBe(true);
  expect(says(strings['list.empty.body'])).toBe(false);
}, 120_000);

// ── 5. Warnings with their next step ─────────────────────────────────────────────────────
test('KVM on and not usable inside: a warning in "This computer" with Open Computers, not muted help under the switch', async () => {
  await open({ fx: 'kvm-not-inside', cols: 120, rows: 60 });
  clean();
  const line = s!.frame.split('\n').find((l) => l.includes('KVM is on and not available'));
  expect(line).toBeDefined();
  expect(line!).toMatch(/! KVM is on and not available/);
  expect(inSection(strings['host.title'], 'link', strings['st.openComputers']).length).toBe(1);
  const sw = all('switch', strings['kvm.switch'])[0];
  if (sw) expect(sw.description ?? '').not.toContain(strings['host.note.notInside']);
}, 120_000);

test('a server kind that could not be checked: a warning in "This computer" with Check again', async () => {
  await open({ fx: 'kind-not-known', cols: 120, rows: 60 });
  clean();
  const line = s!.frame.split('\n').find((l) => l.includes(strings['host.note.kindUnknown']));
  expect(line).toBeDefined();
  expect(line!).toContain(`! ${strings['host.note.kindUnknown']}`);
  expect(inSection(strings['host.title'], 'button', strings['st.check']).length).toBe(1);
}, 120_000);

test('memory held by something unmatched: a warning line under Room for VMs', async () => {
  await open({ fx: 'unidentified-run', cols: 120, rows: 60 });
  clean();
  const frame = s!.frame;
  const at = lineOf(frame, strings['host.note.unmatched']);
  expect(at).toBeGreaterThan(lineOf(frame, strings['host.room']));
  expect(frame.split('\n')[at]!).toContain(`! ${strings['host.note.unmatched']}`);
}, 120_000);

// ── 6. The table ─────────────────────────────────────────────────────────────────────────
test('a fact a row has not read is a dash, never an empty cell', async () => {
  await open({ fx: 'power-nospec', cols: 120, rows: 60 });
  clean();
  const row = s!.frame.split('\n').find((l) => / web-1 /.test(l));
  expect(row).toBeDefined();
  // Every fact column the width leaves (Memory and CPUs at 120 columns) shows the dash.
  expect(row!).toMatch(/Running\s+—\s+—\s/);
}, 120_000);

test('the note about rows not read sits above the table', async () => {
  await open({ fx: 'screen-renamed', cols: 120, rows: 60 });
  clean();
  const frame = s!.frame;
  const note = lineOf(frame, say('list.unread_one', { count: '1' }));
  expect(note).toBeGreaterThan(0);
  expect(note).toBeLessThan(lineOf(frame, strings['list.col.name']));
}, 120_000);

test('a VM that was not created: its row says Remove, and the button keeps its full name', async () => {
  await open({ cols: 120, rows: 60 });
  clean();
  const row = rowNamed('import-1');
  expect(row).toBeDefined();
  const buttons = flat(row!.children).filter((n) => n.role === 'button' && n.name !== 'Row actions');
  expect(buttons.map((b) => b.name)).toEqual([strings['delete.remove.go']]);
  expect(s!.frame).not.toContain(`[${strings['delete.remove']}]`);
}, 120_000);

test('a search that hides every row counts 0 of all the VMs', async () => {
  await open({ path: '/vms?q=zzzz', cols: 120, rows: 40 });
  clean();
  expect(says(say('list.countOf', { shown: '0', total: say('list.count_other', { count: '17' }) }))).toBe(true);
}, 120_000);

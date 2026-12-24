// An opened server and an opened project in a terminal start with what the person came for (idea 1; the computer itself is
// overview-first.term.test.tsx).
//
// | # | Case | Why |
// |---|---|---|
// | 1 | a server: its computers first, then its facts, then its commands | its computers were under twelve ruled facts, two screens down |
// | 2 | a server: no frame around its sentence; a payment overdue is not said in a box over the header that says it | the box took six rows of 24 to repeat the header |
// | 3 | a server: every section, fact and action of before is still there | moved things are the easy ones to lose |
// | 4 | a project at 80x24: its facts first, in one column, the sentence about projects after them | the sentence pushed the facts down |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import strings from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (p: PageSession): SemNode[] => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const at = (lines: string[], what: string): number => lines.findIndex((l) => l.includes(what));
async function server(which: string, cols: number, rows: number, fx: string | null = null): Promise<string[]> {
  s = await renderPage({ page: 'computers', path: `/computers/servers?server=${which}`, fx, cols, rows });
  let frame = await s.settle();
  for (let i = 0; i < 40 && !frame.includes('About this server'); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await s.settle(); }
  return frame.split('\n');
}

test('80x24: a server shows its computers first, then its facts, then its commands', async () => {
  const first = await server('n12', 80, 24);
  expect(at(first, 'Computers on this server'), first.join('\n')).toBeGreaterThan(0);
  expect(at(first, 'About this server'), first.join('\n')).toBeGreaterThan(at(first, 'Computers on this server'));
  s!.close();
  const lines = await server('n12', 80, 80);
  const computers = at(lines, 'Computers on this server');
  expect(computers, lines.join('\n')).toBeGreaterThan(0);
  // Side by side on one line: the computers it holds, each a link and its state in words.
  expect(lines.slice(computers).find((l) => l.includes('atlas ›')), lines.join('\n')).toMatch(/atlas › ● Running {3}\S.* › \S/);
  expect(at(lines, 'About this server')).toBeGreaterThan(computers);
  expect(at(lines, 'Server control'), lines.join('\n')).toBeGreaterThan(at(lines, 'About this server'));
}, 180_000);

test('80x24: a server\'s facts line up in one column, with no frame and no rule between them', async () => {
  const lines = await server('fra-7', 80, 60, 'paidSlice');
  const from = at(lines, 'About this server');
  const place = lines.findIndex((l, i) => i > from && /\bPlace\b/.test(l));
  const plan = lines.findIndex((l, i) => i > from && /\bPlan\b/.test(l));
  expect(place, lines.join('\n')).toBe(plan + 1);
  expect(lines[place]!.indexOf('DE Frankfurt'), lines.join('\n')).toBe(lines[plan]!.indexOf('Paid'));
  expect(lines.join('\n')).not.toMatch(/[┌┐└┘]/);
}, 180_000);

test('a payment overdue is said by the header and the Status fact, with Pay now at the end, and in no box of its own', async () => {
  const lines = await server('fra-7', 80, 24, 'paidSlice');
  const all = lines.join('\n');
  expect(lines[1], all).toMatch(/\S · Payment overdue/);
  expect(all).toMatch(/Status +✗ Payment overdue/);
  // In the header it has the Status fact's colour, and the words before it do not: seen before any scrolling.
  const spans = (s!.renderer as unknown as { currentRenderBuffer: { getSpanLines(): { spans: { text: string; fg: { toInts(): number[] } }[] }[] } }).currentRenderBuffer.getSpanLines();
  const ink = (row: number, words: string): string => spans[row]!.spans.find((x) => x.text.includes(words))!.fg.toInts().join(',');
  const danger = ink(lines.findIndex((l) => /Status +✗ Payment overdue/.test(l)), 'Payment overdue');
  expect(ink(1, 'Payment overdue')).toBe(danger);
  expect(ink(1, 'Frankfurt')).not.toBe(danger);
  // The box's own title: drawn in capitals, so any case.
  expect(all).not.toMatch(/^\W*this server/im);
  expect(all).toContain('Pay now');
  expect(at(lines, 'Computers on this server'), all).toBeLessThan(6);
}, 180_000);

test('a server says what room it has, in a line with no frame; one with only its plan to say has no such line', async () => {
  let lines = await server('fra-7', 80, 60, 'paidHeld');
  const room = lines.findIndex((l) => /Room for \d more computers\./.test(l));
  expect(room, lines.join('\n')).toBeGreaterThan(0);
  expect(room).toBeLessThan(at(lines, 'Computers on this server'));
  expect(lines[room - 1]).toMatch(/^\W*This server\W*$/);
  expect(queryAllByRole(tree(s!), 'group', { name: 'This server' })).toHaveLength(1);
  s!.close();
  lines = await server('n12', 80, 60);
  expect(queryAllByRole(tree(s!), 'group', { name: 'This server' }), lines.join('\n')).toHaveLength(0);
}, 180_000);

test('nothing of the server panel is gone: its sections, its facts and its actions', async () => {
  const all = (await server('n12', 120, 160)).join('\n').replace(/\s+/g, ' ');
  const t = tree(s!);
  for (const name of ['Computers on this server', 'Server control', 'About this server', 'Usage', 'Renewal and billing']) expect(queryAllByRole(t, 'heading', { name }).length, `${name}\n${s!.frame}`).toBeGreaterThan(0);
  for (const what of ['Technical name', 'Server ID', 'Plan', 'Place', 'Hardware']) expect(all).toContain(what);
  for (const name of ['Reboot…', 'Force reboot…']) expect(queryAllByRole(t, 'button', { name }).length, `${name}\n${s!.frame}`).toBeGreaterThan(0);
}, 180_000);

for (const height of [24, 48]) test(`80x${height}: a project shows its facts first, their values in one column, then what a project does`, async () => {
  s = await renderPage({ page: 'computers', path: '/computers/projects', fx: 'projectPeople', cols: 80, rows: height });
  await s.settle();
  // The first project row's own actions, by its key.
  const focusedIsRow = (): boolean => s!.frame.includes('▌');
  for (let i = 0; i < 40 && !focusedIsRow(); i++) await s.keys.press('tab');
  await s.keys.press('.');
  await s.settle();
  const item = queryAllByRole(tree(s), 'menuitem').map((n) => n.name);
  expect(item.some((n) => n?.startsWith(strings['pp.open'])), s.frame).toBe(true);
  for (let i = 0; i < item.findIndex((n) => n?.startsWith(strings['pp.open'])); i++) await s.keys.press('down');
  await s.keys.press('enter');
  let frame = await s.settle();
  for (let i = 0; i < 40 && !frame.includes(strings['pp.ov.fact.realms']); i++) { await new Promise((r) => setTimeout(r, 100)); frame = await s.settle(); }
  const lines = frame.split('\n');
  const heading = at(lines, strings['pp.ov.glance']);
  const facts = [strings['pp.ov.fact.rules'], strings['pp.ov.fact.people'], strings['pp.ov.fact.computers'], strings['pp.ov.fact.realms']];
  const rows = facts.map((f) => lines.findIndex((l, i) => i > heading && l.trimStart().startsWith(f)));
  expect(rows.every((r) => r > heading), frame).toBe(true);
  // Every value starts in the same cell: two after the widest label.
  const start = (r: number, label: string): number => { const l = lines[r]!; const from = l.indexOf(label) + label.length; return from + l.slice(from).search(/\S/); };
  expect(new Set(rows.map((r, i) => start(r, facts[i]!))).size, frame).toBe(1);
  // The sentence wraps: read as one text, it stands after the last fact and nowhere before. The tall window shows all of it.
  const text = (from: number, to?: number): string => lines.slice(from, to).join(' ').replace(/\s+/g, ' ');
  expect(text(0, rows[3]! + 1), frame).not.toContain(strings['pp.ov.lede'].slice(0, 20));
  if (height === 48) expect(text(rows[3]! + 1), frame).toContain(strings['pp.ov.lede']);
}, 180_000);

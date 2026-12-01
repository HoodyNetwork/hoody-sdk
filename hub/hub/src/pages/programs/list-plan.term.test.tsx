// The Running list in the terminal (parts/listPlan.term.ts): what a row keeps when the pane is narrow.
// A list row has one meta line of three fields. With the kind, Up, the port and the Sandbox field, Sandbox was the one
// dropped: a sandbox problem or warning showed on no row at 80x24. At 120x40 the table dropped Up, and with it the
// time a temporary program ends. A stopped program's port stayed a link to an address nothing answers, and a list
// row's bare "3000" did not say what it was.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | 80x24: a sandbox problem and a sandbox warning show under their rows; "No policy" is not repeated per row | 'sandbox on line 2' |
// | 2 | 80x24: no row repeats its group as a "Temporary" tag | 'no kind tag' |
// | 3 | 80x24 and 120x40: the temporary program's end shows in its State cell | 'end stays' |
// | 4 | 80x24: a stopped program's port reads "Port 3000" and is not a link; a running one's is a link | 'port' |
// | 5 | 120x40 is still a table, with its Ports column | 'end stays' |
// | 7 | An end time after today says its day (the weekday, then the date), in the reader's language | 'end day' |
// | 6 | 86 columns: still list rows, so the Sandbox field is not lost to a three-column table | 'a little wider is still a list' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { endsShort } from './parts/words';
import strings from './strings.en.json';
import sb from './sandbox/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
async function draw(fx: string | null, cols: number, rows: number): Promise<string[]> {
  s = await renderPage({ page: 'programs', fx, cols, rows });
  return (await s.settle()).split('\n');
}
const lineOf = (lines: string[], re: RegExp): number => lines.findIndex((l) => re.test(l));
// The whole clock, uncut: "Running · Ends 09:40 AM".
const ENDS = new RegExp(`${strings['state.running']} · ${strings['ends.short'].replace('{{time}}', '\\d{2}:\\d{2} [AP]M')}(\\s|$)`);

test('sandbox on line 2', async () => {
  const f = await draw('web-stopped', 80, 24);
  const worker = lineOf(f, /! worker\b/);
  expect(worker, f.join('\n')).toBeGreaterThan(-1);
  expect(f[worker + 1]).toContain(sb['sb.chip.problem']);
  const docs = lineOf(f, /docs-preview/);
  expect(f[docs + 1]).toContain(sb['sb.chip.draining']);
  // What needs no look is not said under every row.
  expect(f.join('\n')).not.toContain(sb['sb.chip.none']);
}, 240_000);

test('a little wider is still a list', async () => {
  // 86 columns have room for a table of Name, State and Ports at the kit's least name width, which has no Sandbox
  // column: the name's own least width keeps the list rows, and with them the Sandbox field.
  const f = await draw('web-stopped', 86, 24);
  const worker = lineOf(f, /! worker\b/);
  expect(worker, f.join('\n')).toBeGreaterThan(-1);
  expect(f[worker + 1]).toContain(sb['sb.chip.problem']);
}, 240_000);

test('no kind tag', async () => {
  const f = await draw('web-stopped', 80, 24);
  expect(lineOf(f, /http-server/)).toBeGreaterThan(-1);
  // "Temporary" is said by the group row only, never again under the program.
  expect(f.some((l) => l.includes(strings['group.temporary']))).toBe(true);
  expect(f.filter((l) => l.includes(strings.tempTag) && !l.includes(strings['group.temporary']))).toEqual([]);
}, 240_000);

test('end stays', async () => {
  const narrow = await draw(null, 80, 24);
  expect(narrow[lineOf(narrow, /http-server/)]).toMatch(ENDS);
  s!.close(); s = null;
  const wide = await draw(null, 120, 40);
  // A table: its header row names the Ports column.
  expect(lineOf(wide, new RegExp(`${strings['col.name']}\\s+${strings['col.state']}\\s+${strings['col.ports']}`)), wide.join('\n')).toBeGreaterThan(-1);
  expect(wide[lineOf(wide, /http-server/)]).toMatch(ENDS);
  expect(wide[lineOf(wide, /\bweb\b.*●/)]).toMatch(new RegExp(`${strings['state.running']} · 3`));
  s!.close(); s = null;
  const widest = await draw(null, 200, 50);
  expect(widest[lineOf(widest, /http-server/)]).toMatch(ENDS);
}, 240_000);

test('end day', () => {
  const t = ((k: 'ends.short', v: { time: string }) => strings[k].replace('{{time}}', v.time)) as never;
  const now = new Date(2026, 10, 2, 9, 0).getTime(); // a Monday morning, local time
  const at = (days: number) => new Date(2026, 10, 2 + days, 9, 40).getTime();
  const day = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', o).format(new Date(ms));
  // Today: the clock alone.
  expect(endsShort(t, at(0), now)).toMatch(/^Ends \d{2}:\d{2} [AP]M$/);
  // In two days: the weekday with the clock, so it does not read as today's 09:40.
  expect(endsShort(t, at(2), now)).toContain(day(at(2), { weekday: 'short' }));
  expect(endsShort(t, at(2), now)).toMatch(/\d{2}:\d{2} [AP]M$/);
  expect(endsShort(t, at(2), now)).not.toBe(endsShort(t, at(0), now));
  // Tomorrow before this hour is another day too, though less than 24 hours away.
  expect(endsShort(t, new Date(2026, 10, 3, 8, 0).getTime(), now)).toContain(day(at(1), { weekday: 'short' }));
  // In ten days: the date, since a weekday would name two days.
  expect(endsShort(t, at(10), now)).toContain(day(at(10), { month: 'short' }));
  expect(endsShort(t, at(10), now)).toContain('12');
}, 10_000);

test('port', async () => {
  const stopped = await draw('web-stopped', 80, 24);
  const web = lineOf(stopped, /^\s+web\s/);
  const label = strings['pa.aliases.port'].replace('{{port}}', '3000');
  expect(stopped[web + 1], stopped.join('\n')).toContain(label);
  expect(queryAllByRole(tree(), 'link', { name: label }).length).toBe(0);
  s!.close(); s = null;
  const running = await draw(null, 80, 24);
  expect(running[lineOf(running, /^\s+web\s/) + 1]).toContain(label);
  expect(queryAllByRole(tree(), 'link', { name: label }).length).toBe(1);
}, 240_000);

// The program list in the terminal (parts/listPlan.term.ts). It draws no cards, so a row's own line says what a card says
// on the web: its state, its address, or why it needs a look.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Why a program needs a look, and a sandbox that needs one, stand under its name; a quiet sandbox says nothing. A web program's reason stands before its address | 'note', 'note with address' |
// | 2 | A web program's address stands under its name: it opens while the program runs, and is plain text while it is stopped | 'address' |
// | 3 | No row repeats its group as a "Temporary" tag | 'no kind tag' |
// | 4 | How long a program has been up, and when a temporary one ends, stand beside its state, narrow and wide | 'end stays' |
// | 5 | An end time after today says its day (the weekday, then the date), in the reader's language | 'end day' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { endsShort } from './parts/words';
import strings from './strings.en.json';
import run from './run/strings.en.json';
import sb from './sandbox/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
async function draw(fx: string | null, cols: number, rows = 90): Promise<string[]> {
  s?.close();
  s = await renderPage({ page: 'programs', fx, cols, rows });
  // Each program's sandbox is read on its own, after the list.
  for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 60)); await s.settle(); }
  return s.frame.split('\n');
}
/** The list's last rows: the list scrolls inside the page. */
async function toEnd(): Promise<string[]> {
  for (let i = 0; i < 60 && focusedNode(tree())?.role !== 'row'; i++) await s!.keys.press('tab');
  expect(focusedNode(tree())?.role).toBe('row');
  await s!.keys.press('end');
  return (await s!.settle()).split('\n');
}
/** The line under a program's name. */
function under(lines: string[], name: string): string {
  const at = lines.findIndex((l) => new RegExp(`(^|[\\s▌│])${name}\\s.*⋯`).test(l));
  expect(at, lines.join('\n')).toBeGreaterThan(-1);
  return lines[at + 1]!;
}
// The whole clock, uncut: "Running · Ends 9:40 AM".
const ENDS = new RegExp(`${strings['state.running']} · ${strings['ends.short'].replace('{{time}}', '\\d{1,2}:\\d{2} [AP]M')}(\\s|$)`);
const HOST = 'my-app-web.custom-domain.example.test';
const OPEN_WEB = run['addr.open'].replace('{{name}}', 'web');

for (const cols of [80, 120]) {
  test(`note ${cols}`, async () => {
    const f = await draw('web-stopped', cols);
    expect(under(f, 'worker')).toContain(strings['why.start']);
    expect(under(f, 'nightly-sync')).toContain(strings['why.ended'].replace('{{n}}', '2'));
    expect(under(f, 'docs-preview')).toContain(sb['sb.chip.draining']);
    expect(f.join('\n')).not.toContain(sb['sb.chip.none']);
  }, 240_000);

  test(`address ${cols}`, async () => {
    const running = await draw(null, cols);
    expect(under(running, 'web')).toContain(HOST);
    expect(under(running, 'web')).toContain(`${strings['state.running']} · 3`);
    expect(queryAllByRole(tree(), 'button', { name: OPEN_WEB })).toHaveLength(1);
    const stopped = await draw('web-stopped', cols);
    expect(under(stopped, 'web')).toContain(HOST);
    expect(queryAllByRole(tree(), 'button', { name: OPEN_WEB })).toHaveLength(0);
  }, 240_000);

  test(`note with address ${cols}`, async () => {
    const f = await draw('web-failed', cols);
    // The reason and the address share the lines under the name.
    const at = f.indexOf(under(f, 'web'));
    expect(f[at]).toContain(strings['why.start']);
    expect(f.slice(at, at + 2).join('\n')).toContain(HOST);
  }, 240_000);

  test(`end stays, no kind tag ${cols}`, async () => {
    await draw(null, cols);
    const f = await toEnd();
    expect(under(f, 'http-server')).toMatch(ENDS);
    // "Temporary" is said by the group row only, never again under the program.
    expect(f.some((l) => l.includes(strings['group.temporary']))).toBe(true);
    expect(f.filter((l) => l.includes(strings.tempTag) && !l.includes(strings['group.temporary']))).toEqual([]);
  }, 240_000);
}

test('end day', () => {
  const t = ((k: 'ends.short', v: { time: string }) => strings[k].replace('{{time}}', v.time)) as never;
  const now = new Date(2026, 10, 2, 9, 0).getTime(); // a Monday morning, local time
  const at = (days: number) => new Date(2026, 10, 2 + days, 9, 40).getTime();
  const day = (ms: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', o).format(new Date(ms));
  // Today: the clock alone.
  expect(endsShort(t, at(0), now)).toMatch(/^Ends 9:40 AM$/);
  // In two days: the weekday with the clock, so it does not read as today's 9:40.
  expect(endsShort(t, at(2), now)).toContain(day(at(2), { weekday: 'short' }));
  expect(endsShort(t, at(2), now)).toMatch(/ 9:40 AM$/);
  expect(endsShort(t, at(2), now)).not.toBe(endsShort(t, at(0), now));
  // Tomorrow before this hour is another day too, though less than 24 hours away.
  expect(endsShort(t, new Date(2026, 10, 3, 8, 0).getTime(), now)).toContain(day(at(1), { weekday: 'short' }));
  // In ten days: the date, since a weekday would name two days.
  expect(endsShort(t, at(10), now)).toContain(day(at(10), { month: 'short' }));
  expect(endsShort(t, at(10), now)).toContain('12');
}, 10_000);

// Schedules in the terminal: the list, the detail and the New schedule window.
// - Last result leads with the result's own mark (worked, failed, skipped, not run), not one dot for all.
// - A hand-written line's On cell is a mark, never blank; a line that can never run is marked and says "Invalid schedule".
// - A script's History is on the clock its Next run is on (UTC), and says so.
// - The New schedule window shows its box, its three answers and what will happen.
// - The summary keeps its two links together, and the failed count is in the danger tone; the row's attention mark too.
// - Agent timers count under Agent; a schedule that runs at start says "At start" in its Next run cell.
// - The detail's switch says its state once; an empty History is a note; a script and a hand-written line say where
//   they are changed. The editor names its Days and puts two cells between them, and a saved line that can never run
//   opens on its expression.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { Box, Text } from '../../term/prim';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { termNameCell } from './parts/NameCell';
import { SummaryLine } from './parts/SummaryLine';
import strings from './strings.en.json';

let s: PageSession | null = null;
let t: TestTerm | null = null;
afterEach(() => { s?.close(); s = null; t?.renderer.destroy(); t = null; });

async function frameOf(fx: string, path: string, cols = 120, rows = 40): Promise<string> {
  s = await renderPage({ page: 'schedules', fx, path, cols, rows, settleMs: 2000 });
  await s.settle();
  expect(s.failures).toEqual([]);
  return s.frame;
}
// The last line with the word: a list row comes after the summary line, which may name the same schedule.
const lineWith = (f: string, word: string): string => f.split('\n').filter((l) => l.includes(word)).pop() ?? '';

type Span = { text: string; fg: { r: number; g: number; b: number } | number[] };
const spansOf = (x: TestTerm): Span[] => (x as unknown as { captureSpans(): { lines: { spans: Span[] }[] } }).captureSpans().lines.flatMap((l) => l.spans);
const ink = (x: TestTerm, word: string): string => JSON.stringify(spansOf(x).find((sp) => sp.text.includes(word))?.fg ?? null);

/** A moment as the page writes a past run ("Today 08:54"), on the clock `east` seconds east of UTC. */
const whenOn = (at: number, now: number, east: number): string => {
  const [ran, today] = [at + east * 1000, now + east * 1000];
  const days = Math.floor(today / 86_400_000) - Math.floor(ran / 86_400_000);
  // Only for a run less than a day old.
  expect([0, 1]).toContain(days);
  return `${days === 0 ? 'Today' : 'Yesterday'} ${new Date(ran).toISOString().slice(11, 16)}`;
};
/** The times of one script in the sample, which follow the real day. Loaded only once the page is drawn: the page's own copy of it. */
async function scriptTimes(fx: string, script: string): Promise<{ now: number; computer: number; next: number; newest: number }> {
  const { default: fixtures } = await import('./fixtures');
  const state = (fixtures.states as unknown as Record<string, Record<string, { data: unknown }>>)[fx]!;
  const list = state.schedules!.data as { now: number; utcOffset: number; exec: { items: { scriptRel: string; nextFire: string }[] } };
  const { runs } = state[`history:exec:${script}`]!.data as { runs: { at: number }[] };
  return { now: list.now, computer: list.utcOffset, next: Date.parse(list.exec.items.find((e) => e.scriptRel === script)!.nextFire), newest: runs[0]!.at };
}

test('Last result leads with the result’s own mark', async () => {
  await frameOf('many', '/schedules');
  // The first page of a process also loads its modules: the list may come after frameOf's own wait.
  const end = performance.now() + 20_000;
  while (!lineWith(s!.frame, 'archive') && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s!.settle(); }
  const f = s!.frame;
  expect(lineWith(f, 'ping-api')).toContain('✓ Worked');
  expect(lineWith(f, 'queue-drain')).toContain('✗ Failed');
  expect(lineWith(f, 'archive')).toContain('! Skipped');
  expect(f).not.toContain('● Worked');
  expect(f).not.toContain('● Failed');
  expect(f).not.toContain('● Not run yet');
}, 120_000);

test('a hand-written line’s On cell is a mark, never blank', async () => {
  const f = await frameOf('many', '/schedules');
  const row = lineWith(f, 'poll.sh');
  expect(row.slice(row.indexOf('No results'))).toContain('−');
}, 120_000);

test('a line that can never run is marked and says so', async () => {
  const f = await frameOf('preview-error', '/schedules');
  const row = lineWith(f, 'night-sweep');
  expect(row).toContain('Invalid schedule');
  expect(row.slice(0, row.indexOf('night-sweep'))).toContain('!');
  expect(row).not.toContain('Not scheduled');
}, 120_000);

test('a script’s History is on the clock its Next run is on, and says so', async () => {
  const f = await frameOf('many', '/schedules?sel=exec%3Adefault%2F1%2Fqueue-drain.ts');
  const at = await scriptTimes('many', 'default/1/queue-drain.ts');
  const newest = whenOn(at.newest, at.now, 0);
  expect(at.computer).not.toBe(0);
  expect(f).toContain('in 10 minutes');
  expect(f).toContain(`in 10 minutes · ${new Date(at.next).toISOString().slice(11, 16)}`);
  expect(f).toContain(newest);
  expect(f).not.toContain(whenOn(at.newest, at.now, at.computer));
  // One known run is one line, with no clock beside it: History says the clock for both, once, under its title and over its runs.
  expect(f.split('Times are in UTC.').length - 1).toBe(1);
  const history = f.slice(f.lastIndexOf('History'));
  expect(history.indexOf('Times are in UTC.')).toBeGreaterThan(0);
  expect(history.indexOf('Times are in UTC.')).toBeLessThan(history.indexOf(newest));
}, 120_000);

test('a loop’s Last result is its last run, not its state twice', async () => {
  const f = await frameOf('many', '/schedules?sel=loop%3Asess_02%2Floop_5e6f7a8b');
  expect(f.split('Paused after failed runs').length - 1).toBe(1);
  expect(f).toContain('Failed');
}, 120_000);

// The hint is longer than one line of the window: its first sentence stands for it.
const hintStart = `${strings['nw.hint.ai'].split('. ')[0]}.`;

test('the New schedule window says its three answers and what will happen', async () => {
  const f = await frameOf('many', '/schedules?edit=new');
  // Nothing typed yet: the first run's place says how to begin.
  for (const words of [strings['nw.ai.what'], strings['nw.kind.ai'], strings['nw.when.none'], strings['nw.say'], hintStart]) expect(f).toContain(words);
}, 120_000);

test('a task typed without a time: the first run says it has no time yet', async () => {
  await frameOf('time-none', '/schedules?edit=new');
  await s!.keys.type('Check my backups');
  // The time is read a moment after the last key.
  const end = performance.now() + 20_000;
  while (!s!.frame.includes(strings['nw.first.none']) && performance.now() < end) { await new Promise((r) => setTimeout(r, 40)); await s!.settle(); }
  expect(s!.frame).toContain('Check my backups');
  expect(s!.frame).toContain(strings['nw.first.none']);
  expect(s!.frame).not.toContain(hintStart);
}, 120_000);

test('the toolbar count says "At least" while a source is unread', async () => {
  const f = await frameOf('partial', '/schedules');
  expect(f).toContain('At least 8 schedules  ');
  expect(f).not.toMatch(/^.*│\s+8 schedules\s/m);
}, 120_000);

// The terminal lists the selected computer alone: what another one left out takes nothing from its count.
test('the toolbar count stays exact while another computer answered only in part', async () => {
  const f = await frameOf('elsewhere-partial', '/schedules');
  expect(f).toMatch(/\d+ schedules?\b/);
  expect(f).not.toContain('At least');
}, 120_000);

const lead = '15 schedules on atlas · next: ping-api in 3 minutes · 4 failed today';
const after = [
  { key: 'c', text: 'Computers ›', node: <Text>Computers ›</Text> },
  { key: 'p', text: '9 programs running ›', node: '9 programs running ›' },
];

test('the summary keeps its links together when they do not both fit after the counts', async () => {
  // 96 cells: the counts and Computers fit, 9 programs running does not. Both links move down.
  t = await drawTest(<SummaryLine lead={lead} after={after} danger="4 failed today" />, { width: 96, height: 4 });
  const lines = (await t.settle()).split('\n').map((l) => l.trimEnd()).filter(Boolean);
  expect(lines).toEqual([lead, 'Computers › · 9 programs running ›']);
});

test('links that fit stay on the counts’ line', async () => {
  t = await drawTest(<SummaryLine lead={lead} after={after} danger="4 failed today" />, { width: 110, height: 4 });
  const lines = (await t.settle()).split('\n').map((l) => l.trimEnd()).filter(Boolean);
  expect(lines).toEqual([`${lead} · Computers › · 9 programs running ›`]);
});

test('the failed count is in the danger tone', async () => {
  t = await drawTest(<SummaryLine lead={lead} after={after} danger="4 failed today" />, { width: 110, height: 4 });
  await t.settle();
  const failed = ink(t, '4 failed today');
  expect(failed).not.toBe('null');
  expect(failed).not.toBe(ink(t, '15 schedules on atlas'));
  t.renderer.destroy();
  t = await drawTest(<Box dir="row"><Text colour="danger">danger</Text><Text> plain</Text></Box>, { width: 30, height: 1 });
  await t.settle();
  expect(failed).toBe(ink(t, 'danger'));
});

test('the row’s attention mark is in the danger tone', async () => {
  t = await drawTest(<Box dir="column">{termNameCell!({ attention: true, attentionLabel: 'Needs attention', name: 'worker' })}<Text colour="danger">danger</Text></Box>, { width: 30, height: 2 });
  await t.settle();
  expect(ink(t, '!')).toBe(ink(t, 'danger'));
  expect(ink(t, '!')).not.toBe(ink(t, 'worker'));
});

test('an empty list opens with its New schedule focused, and Enter opens its window', async () => {
  s = await renderPage({ page: 'schedules', fx: 'empty', path: '/schedules', cols: 120, rows: 40, settleMs: 2000 });
  await s.settle();
  expect(s.failures).toEqual([]);
  await s.keys.press('enter');
  await s.settle();
  expect(s.frame).toContain(strings['nw.ai.what']);
}, 120_000);

test('agent timers are counted under Agent, and a schedule that runs at start says At start', async () => {
  const f = await frameOf('many', '/schedules');
  expect(f).toContain('Commands 7');
  expect(f).toContain('Agent 3');
  expect(lineWith(f, 'warm-cache')).toContain('At start');
}, 120_000);

test('the detail’s switch says its state once', async () => {
  const f = await frameOf('many', '/schedules?sel=cron%3Auser%2Fa3', 80, 24);
  const row = lineWith(f, `${strings['fact.enabled']} `);
  expect(row).toContain('[■ on ]');
  expect(row.slice(row.indexOf('[■ on ]') + 7).trim().replace(/[█▀▄ ]+$/, '')).toBe('');
}, 120_000);

test('an empty History is a quiet note, with no picture', async () => {
  const f = await frameOf('history-empty', '/schedules?sel=cron%3Auser%2Fa1');
  expect(f).toContain('No runs yet.');
  expect(f).not.toContain('✦');
}, 120_000);

test('a hand-written line and a script say where they are changed', async () => {
  // 80 columns: no sidebar beside the words, so a wrapped sentence reads back whole.
  const raw = await frameOf('many', '/schedules?sel=raw%3Auser%2Fraw12', 80, 24);
  expect(raw.replace(/\s+/g, ' ')).toContain('To change it, edit the crontab on the computer.');
  s?.close(); s = null;
  const script = await frameOf('many', '/schedules?sel=exec%3Adefault%2F1%2Fqueue-drain.ts', 80, 24);
  expect(script.replace(/\s+/g, ' ')).toContain('Change in Scripts');
}, 120_000);

test('the editor names its Days and puts two cells between them', async () => {
  const f = await frameOf('many', '/schedules?edit=cron%3Auser%2Fa2');
  // The label starts its row: after the sheet's edge, or the sidebar's rule, or at the line's start.
  expect(f.split('\n').some((l) => /(?:^|[┃│])\s*Days\s/.test(l))).toBe(true);
  expect(f).toContain('[ ] Sun  [x] Mon  [ ] Tue');
}, 120_000);

test('a saved line that can never run opens on its expression', async () => {
  await frameOf('preview-error', '/schedules?edit=cron%3Auser%2Fa8');
  const r = s!.renderer as unknown as { root: never; stdin: never };
  expect(focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name).toBe('Cron expression');
}, 120_000);

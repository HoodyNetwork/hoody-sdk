// A Bot's page in the terminal, driven from fixtures: what it shows on open and where the keyboard lands.
//   - On the Activity tab the pane's notices (paused at its limit, an agent too old) sit in the tab's dock with the chat
//     box: the thread opens at its end, and above the tabs they were off the first screen at every size.
//   - The header: a Fix reason carries the warn mark, a paused Bot's state a quiet dot; Where this Bot lives is one sentence.
//   - The confirms name the Bot; turned-off menu items say why.
//   - Work: a state is never cut, and what a task waits on follows its title (no "Waiting" tag beside the State column).
//   - Work at 80 columns keeps its State column; what a task waits on can be read whole from its focused clock.
//   - Chat apps: State stays at 80 columns (the Kind gives way first); the Kind starts under its header.
//   - No answer of a waiting card ever has the keyboard by itself: not when the Bot is opened on it (the card itself has it then,
//     and Enter does nothing there), not when a read fails and recovers (the pane and its card stay; the activity line says so), not
//     when an overlay the Bot was opened into closes, and a held Enter from the list never answers it. Only a person who
//     moves to Deny and presses it denies.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../../term/prim/semantics';
import { queryClient } from '@core';
import { withGateArm } from '@kit/agent/gateArm';
import S from './strings.en.json';

let s: PageSession | null = null;
let unArm: (() => void) | null = null;
afterEach(() => { s?.close(); s = null; unArm?.(); unArm = null; });

const SEL = '?sel=c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
const focused = (): string => { const r = s!.renderer as unknown as { root: never; stdin: never }; return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? ''; };
async function open(fx: string, extra = '', cols = 120, rows = 40, ready = 'Message the Bot'): Promise<string> {
  s = await renderPage({ page: 'bots', fx, path: `/bots${SEL}${extra}`, cols, rows, settleMs: 3000 });
  const end = performance.now() + 30_000;
  // At rest too: a slow host's frame at the deadline can be one before the Bot's header is pinned over its thread.
  while (!(s.settled && s.frame.includes(ready)) && performance.now() < end) { await new Promise((r) => setTimeout(r, 250)); await s.settle(); }
  return s.frame;
}
async function press(text: string): Promise<string> {
  const rows = s!.frame.split('\n');
  const y = rows.findIndex((r) => r.includes(text));
  expect(y, `"${text}" not on screen:\n${s!.frame}`).toBeGreaterThanOrEqual(0);
  await s!.click(rows[y]!.indexOf(text) + 1, y);
  return s!.settle();
}
const line = (f: string, re: RegExp): string => f.split('\n').find((l) => re.test(l)) ?? '';

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`paused at its limit: the notice is in view on open, with the chat box (${cols}x${rows})`, async () => {
    const f = await open('paused', '', cols, rows);
    expect(f, f).toContain('The Bot waits for you');
    const lines = f.split('\n');
    expect(lines.findIndex((l) => l.includes('The Bot waits for you')), f).toBeLessThan(lines.findIndex((l) => l.includes('Message the Bot')));
    expect(s!.failures).toEqual([]);
  }, 180_000);
}

test('an agent too old: the notice is in view on open; the turned-off menu items say why (80x24)', async () => {
  const f = await open('noExpect', '', 80, 24);
  expect(f, f).toContain('too old');
  expect(s!.errors.filter((e) => e.includes('without a reason'))).toEqual([]);
}, 180_000);

test('the header: a paused state is a quiet one, with a dot, and names its reason; the notice at the chat box says the rest', async () => {
  const f = await open('paused');
  expect(f, f).toMatch(new RegExp(`Chief\\s+● ${S['status.paused']}`));
  expect(f).toContain('The Bot waits for you');
}, 180_000);

test('the header: the Fix reason carries the warn mark', async () => {
  const f = await open('chatAppAttention');
  expect(line(f, /A chat app has no owner yet/), f).toMatch(/! +A chat app has no owner yet/);
}, 180_000);

test('Where this Bot lives: one sentence with the computer named in it', async () => {
  await open('idle');
  const f = await press('Where this Bot lives');
  expect(f, f).toMatch(/This Bot runs on atlas\. It/);
  expect(f, f).not.toMatch(/This Bot {2,}atl/);
}, 180_000);

test('the Stop confirm names the Bot and the Work tab by its name', async () => {
  const f = await open('working', '&do=stop', 120, 40, 'Stop now');
  expect(f, f).toContain('Stop what Chief is doing?');
  expect(f, f).not.toContain('Work in progress');
}, 180_000);

test('the Restart confirm names the Bot', async () => {
  const f = await open('idle', '&do=reset', 120, 40, 'Restart the conversation');
  expect(f, f).toContain('Restart the conversation with Chief?');
}, 180_000);

test('Work: a waiting state is never cut, carries the mark of what waits for the person, and what it waits on follows the title', async () => {
  const f = await open('working', '&tab=work', 120, 40, 'Draft reply to a reader');
  const row = line(f, /Draft reply to a reader/);
  expect(row, f).toContain('◆ Needs approval');
  // At this width the title keeps its room and what it waits on is cut (the clock's name says it whole).
  expect(row, f).toMatch(/◷ Draft reply to a reader ·/);
  expect(row, f).not.toMatch(/Needs…/);
}, 180_000);

test('Work at 80 columns: the State column stays, each state whole (the Computer gives way first)', async () => {
  const f = await open('working', '&tab=work', 80, 24, 'Draft reply');
  expect(f, f).toContain('● Working');
  expect(f, f).toContain('◆ Needs approval');
}, 180_000);

test('Work: a kept search hiding the task that needs approval says so, and Show all tasks shows it (the terminal keeps running)', async () => {
  const f = await open('working', '&tab=work&wq=deploy%20log', 120, 40, 'Read deploy log');
  // (The note wraps in the narrow column; its title is cut to the column once both tasks share the list.)
  expect(f).toContain('waiting for you is hidden by');
  expect(f).not.toContain('Draft reply to a rea');
  const after = await press('Show all tasks');
  expect(after).toContain('Draft reply to a rea');
  expect(after).not.toContain('waiting for you is hidden by');
  expect(after).toContain('Read deploy log');
}, 180_000);

test('Work: what a task waits on can be read whole, from its focused clock', async () => {
  const before = await open('working', '&tab=work', 120, 40, 'Draft reply to a reader');
  // The cut line hides the end of the sentence.
  expect(before, before).not.toContain('repository');
  for (let i = 0; i < 60 && !focused().startsWith('Waiting to:'); i++) await s!.keys.press('tab');
  expect(focused()).toBe('Waiting to: Run a command that changes files in the my-app repository');
  // The tip wraps inside its frame, beside the sidebar: its first line and its last word are on screen.
  const f = await s!.settle();
  expect(f, f).toContain('Waiting to: Run a command that');
  expect(f, f).toContain('repository');
}, 180_000);

test('Chat apps at 80 columns: State stays (the Kind gives way first)', async () => {
  const narrow = await open('idle', '&tab=apps', 80, 24, 'Support chat');
  expect(line(narrow, /App\s+.*Needs you/), narrow).toContain('State');
}, 180_000);

test('Chat apps: the Kind starts under its header (no blank where the terminal draws no logo)', async () => {
  const wide = await open('idle', '&tab=apps', 120, 40, 'Support chat');
  const head = line(wide, /App\s+Kind/);
  const row = line(wide, /Support chat/);
  expect(row.indexOf('Telegram'), wide).toBe(head.indexOf('Kind'));
}, 180_000);

// An answered card: the decided line, or the may-have-gone-through state; an open card still offers Allow once.
const answered = (): boolean => /✗ Denied|✓ Allowed|didn.t hear|may have gone through/.test(s!.frame);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
// The fixture clock stands still, so the card's arming window would never end: the card gets a clock (a real one, or
// one the test moves).
let manual: number | null = null;
async function openGate(path: string, cols: number, rows: number, ready: string): Promise<void> {
  manual = null;
  unArm = withGateArm(600, () => manual ?? performance.now());
  s = await renderPage({ page: 'bots', fx: 'waitingApprove', path, cols, rows, settleMs: 3000 });
  const end = performance.now() + 30_000;
  while (!(s.settled && s.frame.includes(ready)) && performance.now() < end) { await sleep(250); await s.settle(); }
}
const viewQuery = () => queryClient.getQueryCache().getAll().find((q) => JSON.stringify(q.queryKey).startsWith('["fx","bots","view"'));
function failViewRead(): void {
  const q = viewQuery();
  if (!q) throw new Error('no view query');
  q.setState({ ...q.state, status: 'error', error: new Error('view read failed'), errorUpdateCount: q.state.errorUpdateCount + 1, errorUpdatedAt: Date.now(), fetchStatus: 'idle' });
}
async function until(ok: () => boolean): Promise<void> {
  for (let i = 0; i < 40 && !ok(); i++) { await sleep(250); await s!.settle(); }
}
/** Past the card's arming window, then one Enter where the keyboard is: it must not answer the card. */
async function enterAnswersNothing(): Promise<void> {
  await sleep(800); await s!.settle();
  expect(focused()).not.toMatch(/^Deny|^Allow/);
  await s!.keys.press('return'); await sleep(400); await s!.settle();
  expect(answered(), s!.frame).toBe(false);
  expect(s!.frame).toContain('Allow once');
}

test('a person who moves to Deny and presses it denies (what the tests below look for)', async () => {
  await openGate(`/bots${SEL}`, 120, 40, 'Allow once');
  for (let i = 0; i < 90 && !/^Deny/.test(focused()); i++) await s!.keys.press('tab');
  expect(focused()).toMatch(/^Deny/);
  await sleep(800); await s!.settle();
  await s!.keys.press('return'); await sleep(400); await s!.settle();
  expect(answered(), s!.frame).toBe(true);
}, 180_000);

test('opened on a waiting card, the keyboard is on no answer of it', async () => {
  await openGate(`/bots${SEL}`, 120, 40, 'Allow once');
  await enterAnswersNothing();
}, 180_000);

// A read that fails after the Bot was read keeps the pane and its card where they are (measured live: a refresh's 503 blanked
// the whole pane for a "Couldn't read this Bot" page); a notice says the refresh failed, the activity line that the computer is
// not answering, and the card is not drawn again, so it never takes the keyboard.
// The line's own words: the computer not answering, with or without work that may go on there.
const unreachable = new RegExp([S['line.unreachable'], S['line.unreachableWork']].map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'));
for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`a failed refresh keeps the card, says so, and its Try again does not give the card the keyboard (${cols}x${rows})`, async () => {
    await openGate(`/bots${SEL}`, cols, rows, 'Allow once');
    failViewRead();
    await until(() => s!.frame.includes('refresh this Bot') && unreachable.test(s!.frame));
    expect(s!.frame).toContain('refresh this Bot');
    expect(s!.frame).toMatch(unreachable);
    expect(s!.frame).not.toContain("Couldn't read this Bot");
    // From the card the first Tab goes to the message box, so this is nearly once round the whole page: over 80 steps at 120x40.
    for (let i = 0; i < 90 && !/^Try again/.test(focused()); i++) await s!.keys.press('tab');
    expect(focused()).toMatch(/^Try again/);
    await s!.keys.press('return');
    await until(() => !s!.frame.includes('refresh this Bot'));
    expect(s!.frame).not.toContain('refresh this Bot');
    expect(s!.frame).toContain('Allow once');
    await enterAnswersNothing();
  }, 180_000);
}

test('a failed refresh that recovers by itself does not give the card the keyboard', async () => {
  await openGate(`/bots${SEL}`, 120, 40, 'Allow once');
  failViewRead();
  await until(() => s!.frame.includes('refresh this Bot') && unreachable.test(s!.frame));
  expect(s!.frame).toContain('refresh this Bot');
  expect(s!.frame).toMatch(unreachable);
  void viewQuery()?.fetch();
  await until(() => !s!.frame.includes('refresh this Bot') && !unreachable.test(s!.frame));
  expect(s!.frame).not.toContain('refresh this Bot');
  expect(s!.frame).not.toMatch(unreachable);
  expect(s!.frame).toContain('Allow once');
  await enterAnswersNothing();
}, 180_000);

for (const extra of ['&do=stop', '&settings=model', '&do=delete']) {
  test(`opened into an overlay (${extra}): once it closes, the keyboard is not on the card`, async () => {
    await openGate(`/bots${SEL}${extra}`, 120, 40, 'Chief');
    await sleep(1500); await s!.settle();
    await s!.keys.press('escape'); await sleep(300); await s!.settle();
    await enterAnswersNothing();
  }, 180_000);
}

// The page's guard of a changed approval (kit useGateArm) counts drawn frames in a browser. A terminal has none: its clean-up
// must not even name them, or the whole Hub ends when the Bot is left.
test('a Bot that waits for an approval can be left again: the list comes back and no browser global was touched (80x24)', async () => {
  await openGate(`/bots${SEL}`, 80, 24, 'Allow once');
  for (let i = 0; i < 5 && s!.frame.includes('Allow once'); i++) { await s!.keys.press('escape'); await sleep(300); await s!.settle(); }
  expect(s!.frame).not.toContain('Allow once');
  // The list's own count and its second Bot: the third one lies below the edge at 24 rows.
  expect(s!.frame).toContain('23 Bots');
  expect(s!.frame).toContain('Ledger');
  expect(s!.traps, s!.trapsAt.join('\n')).toEqual([]);
  expect(s!.failures).toEqual([]);
}, 180_000);

test('Enter held on the list row opens the Bot and never answers its card (80x24)', async () => {
  await openGate('/bots', 80, 24, 'Chief');
  for (let i = 0; i < 40 && !/Chief.*Needs you/.test(focused()); i++) await s!.keys.press('tab');
  expect(focused()).toMatch(/Chief.*Needs you/);
  // A held Enter over 1.7 s of the card's clock, nearly three times its arming window: first a terminal's own repeat, then slower
  // (each press is drawn, and opening the Bot takes seconds), but well inside the window. Looked at after every press: a card that
  // was answered on the way may be gone at the end.
  manual = performance.now();
  let hit = false;
  for (const step of [33, 33, 33, ...Array<number>(8).fill(200)]) { await s!.keys.press('return'); manual += step; hit ||= answered(); }
  // The Bot's first control is its way back, so a repeat can close it again: then one more Enter opens it.
  if (!s!.frame.includes('Allow once')) { await s!.keys.press('return'); hit ||= answered(); }
  expect(hit, s!.frame).toBe(false);
  manual = null;
  await sleep(400); await s!.settle();
  expect(s!.frame).toContain('Allow once');
  expect(focused()).not.toMatch(/^Deny|^Allow/);
  expect(answered(), s!.frame).toBe(false);
}, 180_000);

// Focus conformance: after every key a person presses, the focus is somewhere they can see.
// Two rules, checked after each step of a walk (prim/focus.ts focusScopes + Overlay topKeySource):
//   KEPT     the scope that gets the keys has something focused once a person has moved the focus (a control that went
//            away, turned off or was swapped for another hands the focus on: it is never dropped to nothing);
//   SHOWN    the focused thing has at least one cell on screen, inside every scroll that holds it.
// Each case replays a walk a person made by keys on the fixture pages and names the step that broke.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { focusedNode, semanticsOf } from '../prim/semantics';
import { focusScopes } from '../prim/focus';
import { topKeySource } from '../prim/Overlay';
import { ScrollBoxClass } from '../prim/otui';

setDefaultTimeout(240_000);

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

type N = { x: number; y: number; width: number; height: number; parent?: N | null; visible?: boolean };

/** The scope that gets the next key: the top trapping layer's, else the app's own. */
function keyed(p: PageSession) {
  const r = p.renderer as unknown as { keyInput: unknown };
  const top = topKeySource(p.renderer as never) ?? r.keyInput;
  // The app's outer root and its page root read the same keys: the one holding the focus, else the innermost.
  const live = focusScopes().filter((x) => x.source === top && x.active);
  return live.find((x) => x.focused !== null) ?? live[live.length - 1] ?? null;
}
/** Cells of `n` drawn on screen: inside the screen and inside every scroll box around it. */
function shownCells(n: N | null, cols: number, rows: number): number {
  if (!n) return 0;
  let x0 = Math.max(0, n.x), y0 = Math.max(0, n.y), x1 = Math.min(cols, n.x + n.width), y1 = Math.min(rows, n.y + n.height);
  for (let a = n.parent ?? null; a; a = a.parent ?? null) {
    if (a.visible === false) return 0;
    if (!((a as unknown) instanceof ScrollBoxClass)) continue;
    x0 = Math.max(x0, a.x); y0 = Math.max(y0, a.y); x1 = Math.min(x1, a.x + a.width); y1 = Math.min(y1, a.y + a.height);
  }
  return x1 > x0 && y1 > y0 ? (x1 - x0) * (y1 - y0) : 0;
}
const named = (p: PageSession): string => {
  const r = p.renderer as unknown as { root: never; stdin: never };
  return focusedNode(semanticsOf({ root: r.root, stdin: r.stdin }))?.name ?? '';
};
interface Seen { step: string; focused: boolean; shown: boolean; editor: boolean; name: string; layer: boolean; disabled: boolean }
function look(p: PageSession, step: string, cols: number, rows: number): Seen {
  const k = keyed(p);
  const node = (k?.node ?? null) as unknown as N | null;
  return { step, focused: k?.focused != null, shown: shownCells(node, cols, rows) > 0, editor: k?.editor === true, name: named(p), layer: topKeySource(p.renderer as never) !== null, disabled: k?.disabled === true };
}
const report = (id: string, rows: Seen[], verdict: string): void => {
  const line = rows.map((r) => `${r.step}=${r.focused ? (r.shown ? 'ok' : 'OFFSCREEN') : 'LOST'}${r.editor ? '(field)' : ''}${r.disabled ? '(off)' : ''}${r.layer ? '[L]' : ''}:${r.name.slice(0, 24)}`).join(' | ');
  process.stdout.write(`FOCUS|${id}|${verdict}|${line}\n`);
};

async function open(page: string, cols: number, rows: number, onQuit?: () => void, path?: string): Promise<PageSession> {
  s = await renderPage({ page, cols, rows, ...(path ? { path } : {}), ...(onQuit ? { onQuit } : {}) });
  await s.settle();
  return s;
}
async function tabTo(p: PageSession, name: RegExp, max = 120, back = false): Promise<boolean> {
  for (let i = 0; i < max; i++) {
    if (name.test(named(p))) return true;
    await p.keys.press('tab', back ? { shift: true } : undefined);
  }
  return name.test(named(p));
}
async function step(p: PageSession, key: string, mods?: Record<string, boolean>): Promise<void> { await p.keys.press(key, mods as never); await p.settle(); }

test('schedules: Show the command (here an agent loop\'s prompt) hands the focus to Hide and shows it', async () => {
  const p = await open('schedules', 80, 24);
  const seen: Seen[] = [];
  await step(p, 'enter');
  seen.push(look(p, 'open', 80, 24));
  const at = await tabTo(p, /^Show the (command|request|prompt)$/);
  seen.push(look(p, `tab-to-show(${at})`, 80, 24));
  await step(p, 'enter');
  seen.push(look(p, 'enter', 80, 24));
  const last = seen[seen.length - 1]!;
  const ok = at && last.focused && last.shown && /^Hide/.test(last.name);
  report('schedules-show-hide', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('schedules: Tab reaches a row switch, and Space leaves the focus on that switch', async () => {
  // 120x40: at 80 columns the table drops the switch's column (the row's ⋯ turns a schedule off there).
  const p = await open('schedules', 120, 40);
  const seen: Seen[] = [];
  // The row's own switch (an on schedule's is named "Pause <name>"), not the row.
  const at = await tabTo(p, /^Pause ping-api$/, 12);
  seen.push(look(p, `tab-to-switch(${at})`, 120, 40));
  await step(p, 'space');
  seen.push(look(p, 'space', 120, 40));
  await p.releaseHeld();
  seen.push(look(p, 'settled', 120, 40));
  // The same switch has the focus at each step (its name may turn with its state). The held state itself (off and
  // still focused) is held by 'a switch whose change is held keeps the focus' in test/focus-recheck.
  const ok = at && seen.every((r) => r.focused && r.shown && /^(Pause|Turn on) ping-api$/.test(r.name));
  report('schedules-row-switch', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('schedules: the folded Filters popover opens with the focus on its first filter', async () => {
  const p = await open('schedules', 80, 24);
  const seen: Seen[] = [];
  await step(p, '/');
  seen.push(look(p, 'slash', 80, 24));
  const at = await tabTo(p, /^Filters/, 6);
  seen.push(look(p, `tab-to-filters(${at})`, 80, 24));
  await step(p, 'enter');
  seen.push(look(p, 'enter', 80, 24));
  const last = seen[seen.length - 1]!;
  // The popover's first filter (Kind), not any control in it.
  const ok = at && last.layer && last.focused && last.shown && /^Kind/.test(last.name);
  report('schedules-filters-popover', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('schedules: / from a top-bar button goes to the table search', async () => {
  const p = await open('schedules', 80, 24);
  const seen: Seen[] = [];
  await step(p, 'f6', { shift: true });
  seen.push(look(p, 'S-F6', 80, 24));
  await step(p, '/');
  seen.push(look(p, 'slash', 80, 24));
  const last = seen[seen.length - 1]!;
  // Shift-F6 put the focus on a top-bar control (not a field), and / from there reached the table search.
  const ok = seen[0]!.focused && !seen[0]!.editor && /^(Pages|◆|●|Account menu)/.test(seen[0]!.name) && last.editor && /Search/.test(last.name);
  report('schedules-slash-from-topbar', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('schedules: Esc in the table search with no rows left clears it first, and the focus stays', async () => {
  const p = await open('schedules', 80, 24);
  const seen: Seen[] = [];
  await step(p, '/');
  await p.keys.type('zzqq');
  await p.settle();
  seen.push(look(p, 'typed', 80, 24));
  await step(p, 'escape');
  seen.push(look(p, 'esc1', 80, 24));
  const frame = p.frame;
  const cleared = !frame.includes('zzqq');
  report('schedules-search-esc', seen, cleared && seen[1]!.focused ? 'PASS' : `FAIL(cleared=${cleared})`);
  expect(cleared && seen[1]!.focused).toBe(true);
});

test('api: / on a group header goes to the endpoint search, and the typed q does not quit', async () => {
  let quits = 0;
  const p = await open('api', 80, 24, () => { quits++; }, '/api?view=endpoints');
  const seen: Seen[] = [];
  const at = await tabTo(p, /^Agent \d/, 8);
  seen.push(look(p, `tab-to-group(${at})`, 80, 24));
  await step(p, '/');
  seen.push(look(p, 'slash', 80, 24));
  await p.keys.type('q');
  await p.settle();
  // Past the moment a q waits before it quits.
  await new Promise((r) => setTimeout(r, 450));
  await p.settle();
  seen.push(look(p, 'q', 80, 24));
  const last = seen[seen.length - 1]!;
  // Still in the field, the q is text in it, and the Hub never quit.
  // The search field reads "/ q": the q is its text (the placeholder is gone).
  const searchLine = p.frame.split('\n').find((l) => /^\s*\/ /.test(l)) ?? '';
  const ok = at && seen[1]!.editor && last.editor && last.focused && /Search/.test(last.name) && quits === 0 && /^\s*\/ q\s/.test(searchLine);
  report('api-slash-on-group', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('vault: s on an encrypted value puts the focus in the Password field', async () => {
  const p = await open('vault', 80, 24);
  const seen: Seen[] = [];
  await step(p, 'enter');
  seen.push(look(p, 'open', 80, 24));
  // What is opened has the focus on its way back, and the value is a few stops from there.
  const at = await tabTo(p, /^Value$/, 5);
  seen.push(look(p, `tab-to-value(${at})`, 80, 24));
  await step(p, 's');
  seen.push(look(p, 's', 80, 24));
  const last = seen[seen.length - 1]!;
  const ok = seen[0]!.focused && seen[0]!.shown && at && last.editor && last.shown && /Password/i.test(last.name);
  report('vault-password-row', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('billing: after the Buy button the focus is on the first action of the finished step', async () => {
  const p = await open('billing', 80, 24, undefined, '/billing?view=plans');
  const seen: Seen[] = [];
  const at = await tabTo(p, /^Choose Plus$/, 30);
  seen.push(look(p, `tab-to-choose(${at})`, 80, 24));
  await step(p, 'enter');
  seen.push(look(p, 'enter', 80, 24));
  const terms = await tabTo(p, /terms|agree/i, 12);
  seen.push(look(p, `tab-to-terms(${terms})`, 80, 24));
  // The agreement of a purchase opens ticked: Space would take the tick away.
  const confirm = await tabTo(p, /^Buy Plus for /, 12);
  seen.push(look(p, `tab-to-confirm(${confirm})`, 80, 24));
  await step(p, 'enter');
  await p.releaseHeld();
  seen.push(look(p, 'confirmed', 80, 24));
  const last = seen[seen.length - 1]!;
  const ok = at && terms && confirm && last.layer && last.focused && last.shown && /^(View servers|Done)$/.test(last.name);
  report('billing-purchase-done', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

// New realm is one window (pages/realms/parts/NewRealm.tsx): no second step any more, so the walk goes on into its list of computers.
test('realms: Enter on a refused name stays in the Name field, and the list of computers opens with the focus in it', async () => {
  const p = await open('realms', 80, 24);
  const seen: Seen[] = [];
  const at = await tabTo(p, /^New realm$/, 14);
  await step(p, 'enter');
  seen.push(look(p, `new-realm(${at})`, 80, 24));
  // A word the Hub keeps for itself: nothing is made, and the person goes on typing.
  await p.keys.type('all');
  await step(p, 'enter');
  seen.push(look(p, 'refused', 80, 24));
  const named1 = at && seen.every((x) => x.layer && x.focused && x.shown && x.editor && /^Name/.test(x.name));
  const from = await tabTo(p, /^Empty for now/, 14);
  await step(p, 'down');
  seen.push(look(p, `with-computers(${from})`, 80, 24));
  const field = await tabTo(p, /Computers$/, 6);
  seen.push(look(p, `tab-to-list(${field})`, 80, 24));
  await step(p, 'enter');
  seen.push(look(p, 'list', 80, 24));
  // The list's search field, named by what it searches in.
  const search = seen[seen.length - 1]!;
  // On to a computer: Space picks it, and the focus stays on it.
  const row = await tabTo(p, /^atlas/, 8);
  seen.push(look(p, `tab-to-atlas(${row})`, 80, 24));
  await step(p, 'space');
  seen.push(look(p, 'space', 80, 24));
  const picked = seen[seen.length - 1]!;
  const ok = named1 && from && field && row && seen.every((x) => x.focused && x.shown) && search.layer && search.editor && /^Name, place, server/.test(search.name)
    && picked.layer && /^atlas/.test(picked.name) && /\[x\] +(\S+ +)?atlas/.test(p.frame);
  report('realms-new-realm', seen, ok ? 'PASS' : `FAIL\n${p.frame}`);
  expect(ok).toBe(true);
});

test('ai: a chat waiting for an approval opens with the focus on the card itself, on neither of its answers', async () => {
  const p = await open('ai', 80, 24);
  const seen: Seen[] = [];
  const fr = p.frame.split('\n');
  // The sample chat that waits for an answer; the others in the list have no card.
  const row = fr.findIndex((l) => l.includes('Deploy the staging site'));
  seen.push(look(p, `row@${row}`, 80, 24));
  if (row >= 0) await p.click(fr[row]!.indexOf('Deploy') + 1, row);
  await p.settle();
  seen.push(look(p, 'click', 80, 24));
  await step(p, 'enter');
  await p.releaseHeld();
  seen.push(look(p, 'opened', 80, 24));
  const last = seen[seen.length - 1]!;
  report('ai-approval-card', seen, last.focused && /^Your agent needs your approval$/.test(last.name) ? 'PASS' : 'FAIL');
  expect(last.focused && /^Your agent needs your approval$/.test(last.name)).toBe(true);
});

test('computers: the server detail drawer opens with the focus on screen', async () => {
  const p = await open('computers', 80, 24);
  const seen: Seen[] = [];
  const tabAt = await tabTo(p, /^Computers$/, 30);
  seen.push(look(p, `tab-to-tabs(${tabAt})`, 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right', 80, 24));
  let inTable = false;
  for (let i = 0; i < 10 && !inTable; i++) { await step(p, 'tab'); inTable = /^▌.*Bright Lynx/.test(named(p)); }
  seen.push(look(p, `tab-to-servers(${inTable})`, 80, 24));
  await step(p, 'j');
  await step(p, 'enter');
  seen.push(look(p, 'opened', 80, 24));
  const last = seen[seen.length - 1]!;
  report('computers-server-drawer', seen, last.layer && last.focused && last.shown ? 'PASS' : 'FAIL');
  expect(last.layer && last.focused && last.shown).toBe(true);
});

test('notifications: the Notices cursor stays on screen as j walks the rows', async () => {
  const p = await open('notifications', 80, 24);
  const seen: Seen[] = [];
  const at = await tabTo(p, /Inbox/, 12, true);
  seen.push(look(p, `btab-to-inbox(${at})`, 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right', 80, 24));
  // The strip keeps the focus across the view change; Tab goes on to the Notices rows.
  const rows = await tabTo(p, /^▌/, 12);
  seen.push(look(p, `tab-to-rows(${rows})`, 80, 24));
  const start = named(p);
  for (let i = 0; i < 18; i++) await p.keys.press('j');
  await p.settle();
  const last = look(p, 'j18', 80, 24);
  seen.push(last);
  // In the Notices rows, the cursor moved on from its first row, and the row it is on now is drawn on screen.
  const ok = at && rows && /^▌/.test(start) && /^▌/.test(last.name) && last.name !== start && last.focused && last.shown && p.frame.includes(last.name.replace(/^▌\s*/, '').slice(0, 20));
  report('notifications-cursor-follow', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('shell: F6 reaches the open Ask pane after Esc left it', async () => {
  const p = await open('schedules', 120, 40);
  const seen: Seen[] = [];
  await step(p, 'j', { meta: true });
  seen.push(look(p, 'M-j', 120, 40));
  await step(p, 'escape');
  seen.push(look(p, 'esc', 120, 40));
  let reached = false;
  for (let i = 0; i < 5 && !reached; i++) { await step(p, 'f6'); const l = look(p, `f6#${i + 1}`, 120, 40); seen.push(l); reached = l.layer; }
  report('shell-ask-pane-f6', seen, reached ? 'PASS' : 'FAIL');
  expect(reached).toBe(true);
});

test('billing: Left and Right go on along the view strip when the next view is drawn by another layout', async () => {
  const p = await open('billing', 80, 24);
  const seen: Seen[] = [];
  // The strip is one stop of Tab, on the open view: Wallet & usage, then Plans, Bare metal and Documents.
  const at = await tabTo(p, /^Wallet & usage/);
  seen.push(look(p, `tab-to-wallet(${at})`, 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right1', 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right2', 80, 24));
  await step(p, 'left');
  seen.push(look(p, 'left', 80, 24));
  const ok = seen.every((x) => x.focused && x.shown) && /^Plans/.test(seen[1]!.name) && /^Bare metal/.test(seen[2]!.name) && /^Plans/.test(seen[3]!.name);
  report('billing-view-strip', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('notifications: Right keeps the focus on the view strip from Inbox to Server notices and on', async () => {
  const p = await open('notifications', 80, 24);
  const seen: Seen[] = [];
  const at = await tabTo(p, /^Inbox/, 40, true);
  seen.push(look(p, `btab-to-inbox(${at})`, 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right1', 80, 24));
  await step(p, 'right');
  seen.push(look(p, 'right2', 80, 24));
  const ok = seen.every((x) => x.focused && x.shown) && /^Server notices/.test(seen[1]!.name) && /^Get notified/.test(seen[2]!.name);
  report('notifications-view-strip', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('home: the control that replaces a pressed one takes the focus (What is Hoody?)', async () => {
  const p = await open('home', 80, 24);
  const seen: Seen[] = [];
  const at = await tabTo(p, /What is Hoody/);
  seen.push(look(p, `tab-to-what(${at})`, 80, 24));
  await step(p, 'enter');
  seen.push(look(p, 'enter', 80, 24));
  const last = seen[seen.length - 1]!;
  // The pressed control is gone from the page's head; the head's first one, the New menu, has the focus, by name.
  const ok = at && last.focused && last.shown && /^New$/.test(last.name);
  report('home-what-is', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

test('scripts: the new-script wizard opens with its focused field on screen', async () => {
  const p = await open('scripts', 80, 24);
  const seen: Seen[] = [];
  await step(p, 'n');
  await p.settle();
  seen.push(look(p, 'n', 80, 24));
  await p.keys.type('hello');
  await p.settle();
  seen.push(look(p, 'typed', 80, 24));
  // It opens at its top with the field focused (no scroll on arrival, as on the web); typing brings the field into view.
  const ok = seen.every((x) => x.focused && x.editor) && seen[1]!.shown && p.frame.includes('hello') && p.frame.includes('New script');
  report('scripts-wizard-field', seen, ok ? 'PASS' : 'FAIL');
  expect(ok).toBe(true);
});

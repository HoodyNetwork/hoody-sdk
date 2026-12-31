// Notification Inbox mark-reads in the terminal (parts/Inbox.tsx, ForgetReadAll.tsx), counted on the fake server's
// own records (fixtures.ts doneAckSends / lostAckSends): what was SENT, not only what was drawn.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Opening an unread notice sends one mark-read; opening another sends one for it; opening the first again sends none | 'open marks once' |
// | 2 | A mark-read that may have gone through (ack-lost): Check again only reads; Stop tracking asks first (Cancel keeps it), confirming frees it unsent | 'held row' |
// | 3 | Mark all read that may have gone through: its pending line and Stop tracking, which asks first and frees it unsent | 'held mark all' |
// | 4 | Bulk Mark read skips a row whose mark-read is held and sends the others | 'bulk skips held' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { frameShows } from '../../../scripts/term/wait-text';
import { act, queryAllByRole, semanticsOf, type SemNode } from '../../term/prim/semantics';
import { doneAckSends, lostAckSends } from './fixtures';
import ns from './strings.en.json';
import ks from '../../kit/strings.en.json';
import ms from '../../kit/data/MessageRows.strings.en.json';
import fo from '../../kit/forms/forms.strings.en.json';
import os from '../../kit/overlays/strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => { const r = s!.renderer as unknown as { root: never; stdin: never }; return semanticsOf({ root: r.root, stdin: r.stdin }); };
const below = (n: SemNode): SemNode[] => n.children.flatMap((c) => [c, ...below(c)]);
const fold = (x: string) => x.replace(/\s+/g, ' ').trim().toLowerCase();
const fill = (x: string, v: Record<string, string | number>) => x.replace(/\{\{(\w+)\}\}/g, (_, k: string) => String(v[k]));
function shows(text: string): boolean {
  if (frameShows(s!.frame, text)) return true;
  const want = fold(text);
  return tree().flatMap((n) => [n, ...below(n)]).some((n) => fold(n.name).includes(want) || fold(n.description ?? '').includes(want));
}
async function until(ok: () => boolean, tries = 50): Promise<boolean> {
  for (let i = 0; i < tries; i++) {
    await s!.settle();
    if (ok()) return true;
    await new Promise((r) => setTimeout(r, 100));
  }
  await s!.settle();
  return ok();
}
const buttons = (name: string, scope: SemNode[] = tree()) => queryAllByRole(scope, 'button', { name });
const enabled = (xs: SemNode[]) => xs.filter((n) => !n.states.disabled);
async function press(name: string, scope?: SemNode[]) {
  const b = enabled(buttons(name, scope))[0];
  if (!b) throw new Error(`no enabled button "${name}"`);
  act(b, 'press');
  await s!.settle();
}
const dialog = (title: string): SemNode | null => [...queryAllByRole(tree(), 'alertdialog', { name: title }), ...queryAllByRole(tree(), 'dialog', { name: title })][0] ?? null;
const rowWith = (text: string): SemNode | undefined => queryAllByRole(tree(), 'row').find((r) => below(r).some((c) => c.name.includes(text)));
/** Enabled buttons of this name outside every table row (a row's own inline action has the same name). */
function outsideRows(name: string): SemNode[] {
  const t = tree();
  const inRow = new Set(queryAllByRole(t, 'row').flatMap(below));
  return enabled(queryAllByRole(t, 'button', { name })).filter((b) => !inRow.has(b));
}

// Two unread notices of the fixture (fixtures.ts make(): template k over the world's computers).
const ATLAS = '4e0000000000000000000000';
const ATLAS_TITLE = 'Computer atlas stopped';
// The row under atlas in the feed: the next notice that waits for the person. It leads to Billing.
const NEXT = '4e0002000000000000000000';
const NEXT_TITLE = 'Server cedar rental ends in 3 days';
// The list's "Mark all read" with its number (the fixture has 26 unread).
const MARK_ALL = ms['messages.markAll'].replace('{{n}}', '26');
// The first sentence of the held line, enough to tell one notice's from another's.
const heldLine = (title: string) => fill(ns.pendingNamed, { title }).split('. ')[0]!;
const allHeldLine = ns['ack.allPendingDetail'].split('. ')[0]!;

/** The open notice leads to Computers: said beside the list, outside every row (rows have a same-named action of their own). */
function leadsToComputers(): boolean {
  const t = tree();
  const inRow = new Set(queryAllByRole(t, 'row').flatMap(below));
  return t.flatMap((n) => [n, ...below(n)]).some((n) => !inRow.has(n) && (n.role === 'link' || n.role === 'button') && fold(n.name) === fold(ns['action.computers']));
}

async function openRow(title: string) {
  expect(await until(() => !!rowWith(title))).toBe(true);
  act(rowWith(title)!, 'focus');
  await s!.settle();
  await s!.keys.press('enter');
}

test('open marks once', async () => {
  // The state `many` has these two notices (the page's default state is the short feed).
  s = await renderPage({ page: 'notifications', fx: 'many', path: `/notifications?sel=${ATLAS}`, cols: 200, rows: 50 });
  // The atlas notice's detail leads to Computers; the rental's does not: that tells which is open.
  expect(await until(() => doneAckSends().length > 0 && leadsToComputers())).toBe(true);
  expect(doneAckSends()).toEqual([ATLAS]);
  await openRow(NEXT_TITLE);
  expect(await until(() => doneAckSends().length === 2 && !leadsToComputers())).toBe(true);
  expect(doneAckSends()).toEqual([ATLAS, NEXT]);
  // Read now (kept in the list as read): opening it again sends nothing.
  await openRow(ATLAS_TITLE);
  expect(await until(() => leadsToComputers())).toBe(true);
  await until(() => false, 5);
  expect(doneAckSends()).toEqual([ATLAS, NEXT]);
}, 240_000);

test('held row', async () => {
  s = await renderPage({ page: 'notifications', fx: 'ack-lost', path: `/notifications?sel=${ATLAS}`, cols: 200, rows: 50 });
  expect(await until(() => shows(ns['ack.pendingMeta']))).toBe(true);
  expect(lostAckSends()).toBe(1);
  // The mark was lost (never applied), so no read can prove it: Check again reads and it stays held, unsent.
  await press(fo['outcome.check']);
  await until(() => enabled(buttons(fo['outcome.check'])).length > 0, 20);
  expect(shows(ns['ack.pendingMeta'])).toBe(true);
  expect(lostAckSends()).toBe(1);
  await press(ns['forgetOne.button']);
  expect(await until(() => !!dialog(ns['forgetOne.title']))).toBe(true);
  await press(os.cancel, [dialog(ns['forgetOne.title'])!]);
  expect(await until(() => !dialog(ns['forgetOne.title']))).toBe(true);
  expect(shows(ns['ack.pendingMeta'])).toBe(true);
  await press(ns['forgetOne.button']);
  expect(await until(() => !!dialog(ns['forgetOne.title']))).toBe(true);
  await press(ns['forgetOne.confirm'], [dialog(ns['forgetOne.title'])!]);
  expect(await until(() => !dialog(ns['forgetOne.title']) && !shows(ns['ack.pendingMeta']))).toBe(true);
  // Freed: the inspector's own Mark read is back, and nothing was sent by the release.
  expect(outsideRows(ns.read).length).toBeGreaterThan(0);
  expect(lostAckSends()).toBe(1);
}, 240_000);

test('held mark all', async () => {
  s = await renderPage({ page: 'notifications', fx: 'ack-lost', path: '/notifications', cols: 200, rows: 50 });
  expect(await until(() => enabled(buttons(MARK_ALL)).length > 0)).toBe(true);
  await press(MARK_ALL);
  expect(await until(() => !!dialog(ns['readAllAsk.title']))).toBe(true);
  await press(ns.readAll, [dialog(ns['readAllAsk.title'])!]);
  expect(await until(() => shows(allHeldLine))).toBe(true);
  expect(lostAckSends()).toBe(1);
  expect(buttons(MARK_ALL)).toEqual([]);
  await press(ns['forgetAll.button']);
  expect(await until(() => !!dialog(ns['forgetAll.title']))).toBe(true);
  await press(os.cancel, [dialog(ns['forgetAll.title'])!]);
  expect(await until(() => !dialog(ns['forgetAll.title']))).toBe(true);
  expect(shows(allHeldLine)).toBe(true);
  await press(ns['forgetAll.button']);
  expect(await until(() => !!dialog(ns['forgetAll.title']))).toBe(true);
  await press(ns['forgetAll.confirm'], [dialog(ns['forgetAll.title'])!]);
  expect(await until(() => !dialog(ns['forgetAll.title']) && !shows(allHeldLine) && enabled(buttons(MARK_ALL)).length > 0)).toBe(true);
  expect(lostAckSends()).toBe(1);
}, 240_000);

test('bulk skips held', async () => {
  s = await renderPage({ page: 'notifications', fx: 'ack-lost', path: '/notifications', cols: 200, rows: 50 });
  // atlas's mark-read first, from its row (the row action's key), so it is held before the bulk press.
  expect(await until(() => !!rowWith(ATLAS_TITLE))).toBe(true);
  act(rowWith(ATLAS_TITLE)!, 'focus');
  await s.settle();
  await s.keys.press('m');
  expect(await until(() => lostAckSends() === 1 && shows(heldLine(ATLAS_TITLE)))).toBe(true);
  // Pick atlas and the next row, then the bulk bar's Mark read.
  await s.keys.press('space');
  await s.keys.press('down');
  await s.keys.press('space');
  expect(await until(() => shows(fill(ks['table.selected_other'], { count: 2 })))).toBe(true);
  expect(outsideRows(ns.read)).toHaveLength(1);
  act(outsideRows(ns.read)[0]!, 'press');
  await s.settle();
  // One more send, the next row's: had the loop tried atlas again it would have stopped there (held) and never reached
  // it, so that row's own held line is the proof atlas was skipped.
  expect(await until(() => lostAckSends() === 2)).toBe(true);
  expect(await until(() => shows(heldLine(ATLAS_TITLE)) && shows(ns['ack.pendingMeta']))).toBe(true);
  await until(() => false, 5);
  expect(lostAckSends()).toBe(2);
}, 240_000);

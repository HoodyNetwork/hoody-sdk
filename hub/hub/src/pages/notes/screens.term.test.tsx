// What the Notes page's screens say and offer in the terminal, state by state.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | A New note whose answer is unknown says to keep the Hub open (the terminal forgets it at close); Stop tracking comes after the warning, and the way out is Close | 'unknown answer' |
// | 2 | Create with an empty title puts the focus on Title, so the next keys fix it | 'empty title' |
// | 3 | A search lists only the computers it matched on | 'search' |
// | 4 | The row menu's first item says what it shows (Show details); it is off with no Notes address; a created note is said by name | 'row menu', 'no address', 'created' |
// | 5 | An open note's line names its section; its hand-off names the Notes list it links to | 'open note' |
// | 6 | A protected computer's refusal offers Open Notes; a refusal Create would only meet again turns Create off | 'refusals' |
// | 7 | The empty and refusal states put the focus on their first way, show one New note, and Open Notes names its computer | 'empty' |
// | 8 | Past the first computers the notice says how many of how many, with Open Computers | 'nine' |
// | 9 | An open note's error cards offer Refresh and Open Computers | 'missing', 'no address' |
// | 10 | Group rows: actions apart with the new-tab mark, no repeated Computers, warnings marked, a note with no time a dash | 'group rows' |
// | 11 | The clock button is a short Now with its meaning as the field help | 'empty title' |
// | 12 | Download Markdown is in the menu, off, saying where to download | 'row menu' |
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { act, focusedNode, queryAllByRole, queryAllByText, semanticsOf, semText, type Role, type RoleQuery, type SemNode } from '../../term/prim/semantics';
import kit from '@kit/strings.en.json';
import forms from '@kit/forms/forms.strings.en.json';
import notesTerm from './parts/notesTerm.strings.en.json';
import strings from './strings.en.json';

const TITLE = 'Q4 plan';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

const tree = (): SemNode[] => {
  const r = s!.renderer as unknown as { root: never; stdin: never };
  return semanticsOf({ root: r.root, stdin: r.stdin });
};
const all = (role: Role, name: string | RegExp, o: Omit<RoleQuery, 'name'> = {}): SemNode[] => queryAllByRole(tree(), role, { name, ...o });
/** How many text runs say `text` (whole, however the frame wraps it). */
const said = (text: string | RegExp): number => queryAllByText(tree(), text).length;
/** Everything the screen says, one node a line, each text whole however the frame wraps it (in tree order). */
const words = (): string => semText(tree());
function clean(p: PageSession): void {
  expect(p.failures).toEqual([]);
  expect(p.trapsAt).toEqual([]);
}
async function rowMenu(): Promise<void> {
  act(all('button', kit['table.rowActions'])[0]!, 'press');
  await s!.settle();
}
/** New note, `title` typed (none: left empty), Create pressed. */
async function create(title: string): Promise<string> {
  act(all('button', strings['action.new'])[0]!, 'press');
  await s!.settle();
  if (title) {
    act(all('textbox', strings['new.field'])[0]!, 'type', title);
    await s!.settle();
  }
  act(all('button', strings['new.create'])[0]!, 'press');
  return s!.settle();
}

test('unknown answer: the warning says to keep the Hub open, Stop tracking comes after it, and the way out is Close', async () => {
  s = await renderPage({ page: 'notes', fx: 'createPending', cols: 120, rows: 40 });
  await s.settle();
  await create(TITLE);
  const text = words();
  expect(said(forms['outcome.pending'])).toBeGreaterThan(0);
  expect(text).toContain(strings['new.keepOpen']);
  const warning = text.indexOf(strings['new.pending']);
  const stop = text.indexOf(strings['new.allowAgainShort']);
  expect(warning).toBeGreaterThan(-1);
  expect(stop).toBeGreaterThan(warning);
  expect(all('button', strings['new.close'])).toHaveLength(1);
  expect(all('button', kit['action.cancel'])).toHaveLength(0);
  clean(s);
}, 180_000);

test('empty title: Create puts the focus on Title, and the clock button is a short Now with its meaning as help', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  act(all('button', strings['action.new'])[0]!, 'press');
  const open = await s.settle();
  // Before Create: the clock button is a short [Now], and the field's help says what it does.
  expect(all('button', strings['new.quickTitleShort'])).toHaveLength(1);
  expect(open).not.toContain(`[${strings['new.quickTitleName']}]`);
  expect(words()).toContain(strings['new.quickTitleName']);
  act(all('button', strings['new.create'])[0]!, 'press');
  await s.settle();
  expect(said(strings['err.empty'])).toBeGreaterThan(0);
  const f = focusedNode(tree());
  expect(f?.role).toBe('textbox');
  expect(f?.name).toBe(strings['new.field']);
  clean(s);
}, 180_000);

test('search: a running computer searched with no match stands back; one whose notes are unknown stays', async () => {
  s = await renderPage({ page: 'notes', path: '/notes?q=deploy', cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).toContain('Deploy checklist');
  // borealis and harbor were searched (their notes were read): no match, so they stand back.
  for (const other of ['borealis', 'harbor']) expect(frame).not.toContain(other);
  // cedar is stopped: its notes were not searched, so it stays with its reason.
  expect(said(strings['state.stoppedHere'])).toBeGreaterThan(0);
  s.close();
  // harbor's Notes is busy: it was not searched, so its warning stays.
  s = await renderPage({ page: 'notes', fx: 'mixed', path: '/notes?q=deploy', cols: 120, rows: 40 });
  await s.settle();
  expect(words()).toContain('harbor');
  expect(said(strings['state.busy'])).toBeGreaterThan(0);
  s.close();
  // A search of only spaces is no search (as the table reads it): every group stays.
  s = await renderPage({ page: 'notes', path: '/notes?q=%20', cols: 120, rows: 40 });
  await s.settle();
  for (const name of ['cedar', 'dune', 'ember', 'fjord', 'harbor']) expect(words()).toContain(name);
  clean(s);
}, 180_000);

test('row menu: Show details first, Download Markdown off with where to download', async () => {
  s = await renderPage({ page: 'notes', cols: 140, rows: 60 });
  await s.settle();
  await rowMenu();
  const items = all('menuitem', /./);
  expect(items[0]!.name).toBe(strings['action.showDetails']);
  expect(all('menuitem', strings['action.openHere'])).toHaveLength(0);
  const download = all('menuitem', strings['action.download']);
  expect(download).toHaveLength(1);
  expect(download[0]!.states.disabled).toBe(true);
  expect(words()).toContain(strings['action.downloadElsewhere']);
  clean(s);
}, 180_000);

test('no address: menu shows the single reason line, and the open note offers Refresh and Open Computers', async () => {
  s = await renderPage({ page: 'notes', fx: 'noAddress', cols: 140, rows: 60 });
  await s.settle();
  await rowMenu();
  expect(all('menuitem', strings['action.openNote'])[0]!.states.disabled).toBe(true);
  expect(said(strings['action.noAddress'])).toBe(1);
  await s.keys.press('escape');
  await s.settle();
  // Enter on the row still opens it beside the list.
  act(all('row', /Weekly plan/)[0]!, 'press');
  await s.settle();
  expect(said(strings['note.noAddressBody'])).toBeGreaterThan(0);
  expect(all('button', strings['action.refresh'])).toHaveLength(1);
  expect(all('button', strings['action.openComputers'])).toHaveLength(1);
  clean(s);
}, 180_000);

test('created: the note that opens is said by name and computer', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  await create(TITLE);
  expect(words()).toContain(strings['toast.created'].replace('{{title}}', TITLE).replace('{{computer}}', 'atlas'));
  clean(s);
}, 180_000);

test('open note: its line names the section, and the hand-off names the Notes list it links to', async () => {
  s = await renderPage({ page: 'notes', path: '/notes?sel=c0a7150000000000000000a1~a1b2c3d4e5f6a7b8c9d0e1f1', cols: 120, rows: 40 });
  const frame = await s.settle();
  expect(frame).toContain('atlas · Work · ');
  expect(words()).toContain(notesTerm['term.note.reason']);
  expect(words().toLowerCase()).toContain(notesTerm['term.note.what'].toLowerCase());
  clean(s);
}, 180_000);

test('refusals: a protected computer offers Open Notes; a refusal that would repeat turns Create off', async () => {
  s = await renderPage({ page: 'notes', fx: 'createProtected', cols: 120, rows: 40 });
  await s.settle();
  await create(TITLE);
  expect(all('link', strings['action.openNotesOn'].replace('{{computer}}', 'atlas'))).toHaveLength(1);
  expect(all('button', strings['new.create'], { disabled: false })).toHaveLength(1);
  s.close();
  s = await renderPage({ page: 'notes', fx: 'createFailed', cols: 120, rows: 40 });
  await s.settle();
  await create(TITLE);
  expect(said(strings['new.cantAdd'])).toBeGreaterThan(0);
  expect(all('button', strings['new.create'], { disabled: false })).toHaveLength(0);
  clean(s);
}, 180_000);

test('empty: one New note on screen, and Open Notes names its computer', async () => {
  s = await renderPage({ page: 'notes', fx: 'emptyRunning', cols: 120, rows: 40 });
  await s.settle();
  expect(all('button', strings['action.new'])).toHaveLength(1);
  expect(all('link', /^Open Notes on atlas$/)).toHaveLength(1);
  // Filtered or searched, the table draws no empty card (it offers Clear filters): the header's New note stays.
  for (const path of ['/notes?computer=c0a7150000000000000000a1', '/notes?q=deploy']) {
    s.close();
    s = await renderPage({ page: 'notes', fx: 'emptyRunning', path, cols: 120, rows: 40 });
    await s.settle();
    expect(all('button', strings['action.new']).length).toBeGreaterThan(0);
  }
  clean(s);
}, 180_000);

test('nine: the notice says how many of how many, with Open Computers', async () => {
  s = await renderPage({ page: 'notes', fx: 'nine', cols: 120, rows: 40 });
  // Read off the frame: beside its link the sentence is drawn word by word (kit/layouts/termParts.tsx Inline), so no node holds it whole.
  let frame = await s.settle();
  expect(frame).toContain(strings['moreComputersOf'].replace('{{shown}}', '8').replace('{{total}}', '9'));
  expect(all('button', strings['action.openComputers'])).toHaveLength(1);
  s.close();
  // The same nine as the first page of a longer list: how many there are is not known, so no total is said.
  s = await renderPage({ page: 'notes', fx: 'nineOfMore', cols: 120, rows: 40 });
  frame = await s.settle();
  expect(frame).not.toContain(strings['moreComputersOf'].replace('{{shown}}', '8').replace('{{total}}', '9'));
  expect(frame).toContain(strings['moreComputers'].replace('{{shown}}', '8'));
  clean(s);
}, 180_000);

test('missing: a note whose computer is not in the list offers Refresh and Open Computers', async () => {
  s = await renderPage({ page: 'notes', path: '/notes?sel=nocomputer~0a1b2c3d4e5f6a7b8c9d0e1fff', cols: 120, rows: 40 });
  await s.settle();
  expect(said(strings['note.noComputerTitle'])).toBeGreaterThan(0);
  expect(all('button', strings['action.refresh'])).toHaveLength(1);
  expect(all('button', strings['action.openComputers'])).toHaveLength(1);
  clean(s);
}, 180_000);

test('group rows: Open Notes with the new-tab mark, no repeated Computers, warnings marked, no time is a dash', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  let frame = await s.settle();
  expect(frame).toContain(`${strings['action.openNotes']} ⇗`);
  // New note lives once in the header, not repeated on every computer group row.
  expect(all('button', strings['action.new'])).toHaveLength(1);
  // The mark is drawn after the link, not named with it.
  const opens = all('link', /Open Notes/);
  expect(opens.length).toBeGreaterThan(0);
  for (const l of opens) expect(l.name).toBe(strings['action.openNotes']);
  expect(frame).toContain(`cedar ${strings['state.stoppedHere']} ${strings['action.computers']}`);
  expect(frame).not.toContain(strings['state.stopped']);
  // borealis's Open questions has no time: omit the dash rather than showing an orphan em-dash.
  expect(frame).toMatch(/Open questions\s+Work/);
  s.close();
  s = await renderPage({ page: 'notes', fx: 'long', cols: 120, rows: 40 });
  frame = await s.settle();
  expect(frame).toMatch(/atlas · 10 +! Some recent notes may be missing\./);
  clean(s);
}, 180_000);

// PickerPanel.term: the cursor and mark beside a long label, and a capped list with figures lines (still to do; those
// cases are kept here as it.todo).
//
// Beside a long label "(•" and ")" broke over two lines (the create drawer's region list at 80x24): the mark is the
// only sign of the choice in plain text. A cursor and mark that never shrink leave the label the part that gives way,
// which alone would erase a computer's name at 80 columns; so the label keeps its first cells and what stands at the
// row's end gives way next: the place, then the realm, which still tells two computers of one name apart. A computer's
// state in words stays whole. A capped list counts a row as one line while its figures take a second, and counting the
// figures line has to keep the cursor's row in view.
import { afterEach, expect, it, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { ComputerStatePill } from '../data/ComputerRow';
import { OverlayHost } from '../../term/prim/Overlay';
import { ShellDataProvider } from '../../shell/context';
import { ComputerPicker, type ComputerChoice } from './ComputerPicker';
import { PickerPanel, type PickerItem } from './PickerPanel';

const CAP = 'not built yet (picker cap with figures lines)';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });
const rowsWith = (f: string, s: string): string[] => f.split('\n').filter((l) => l.includes(s)).map((l) => l.trimEnd());

const SERVERS: PickerItem[] = [
  { id: 'sg', flag: 'SG', label: 'Singapore · 16 dedicated cores · 64 GB RAM · 960 GB disk', description: 'Swift Otter' },
  { id: 'de', flag: 'DE', label: 'Frankfurt · 4 vCPU · 8 GB RAM · 80 GB disk', description: 'Calm Heron' },
];
for (const mode of ['single', 'multi'] as const) {
  test(`${mode}: beside a long label the mark stays whole on the row's line, picked, not picked and focused; the label is cut with "…"`, async () => {
    t = await drawTest(<FocusRoot><Box width={38}><PickerPanel label="Server" mode={mode} items={SERVERS} value={['sg']} onChange={() => {}} /></Box></FocusRoot>, { width: 60, height: 12 });
    let f = await t.settle();
    const on = mode === 'multi' ? '[x]' : '(•)', off = mode === 'multi' ? '[ ]' : '( )';
    expect(rowsWith(f, 'Singapore')).toEqual([expect.stringMatching(/^ .{3} SG Singapore · 16 dedicated .*…$/)]);
    expect(rowsWith(f, 'Singapore')[0]).toContain(on);
    expect(rowsWith(f, 'Frankfurt')[0]).toContain(`${off} DE Frankfurt`);
    t.mockInput.pressTab();
    f = await t.settle();
    expect(rowsWith(f, 'Singapore')[0]).toContain(`▌${on} SG Singapore`);
  });
}

const pc = (id: string, name: string, realm: string, place = 'Singapore · Swift Otter'): ComputerChoice => (
  { id, name, running: true, shown: 'running', color: '#3092ff', flag: 'SG', place, realm: { name: realm, color: 'blue' } }
);
/** The picker's open list at 80 columns (or `width`). */
async function openAt80(computers: ComputerChoice[], width = 80): Promise<string> {
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <ShellDataProvider value={{ realms: [], realmId: undefined, computers: [] } as never}>
        <ComputerPicker label="Computer" computers={computers} value={undefined} onChange={() => {}} />
      </ShellDataProvider>
    </OverlayHost></FocusRoot>, { width, height: 24 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  return t.settle();
}

test('at 80 columns a computer row keeps cells of its name and its whole state beside a long realm and place', async () => {
  // One realm: no realm heading, so each row says it.
  const realm = 'The very long realm name of a customer project';
  const f = await openAt80([pc('a', 'atlas-build-machine', realm, 'Frankfurt am Main · A long server name of its own'), pc('b', 'bee', realm)]);
  const row = rowsWith(f, 'atlas-build')[0]!;
  expect(row).toMatch(/\( \) \S atlas-build/);
  expect(row).toContain('The very long realm');
  expect(row).toContain('● Running');
  // The place is cut, never squeezed to no cells: the terminal then drew it whole over the realm and the state.
  expect(row).toMatch(/ SG[A-Za-z ]*…/);
  expect(row).not.toContain('long server name');
  expect(rowsWith(f, 'bee')[0]).toMatch(/\( \) \S bee .*The very long realm.*● Running/);
});

test('whatever the lengths and the width: the state stays whole at the line’s end, and no text is drawn over another', async () => {
  const long = 'The very long realm name of a customer project';
  for (const width of [50, 64, 80, 100]) for (const place of ['Oslo', 'Frankfurt am Main', 'Frankfurt am Main · A long server name of its own']) for (const realm of ['Lab', long]) {
    const f = await openAt80([pc('a', 'atlas', realm, place), pc('b', 'bee', realm, place)], width);
    const row = rowsWith(f, 'atlas').find((r) => r.includes('( )'))!;
    // The place (whole or cut, at the least its letters, "SG…"), the realm (whole or cut), the state, each two cells
    // apart (three after a realm whose cut fell on a space); what has no room is not drawn.
    expect(row).toMatch(/\( \) \S atlas +(SG(…| [^█●]*?(\S|…)) {2})?(█ \S[^█●]*?(\S|… ?) {2})?● Running\b/);
    expect(rowsWith(f, 'bee')[0]).toContain('● Running');
    t!.renderer.destroy();
  }
}, 60_000);

test('with room the row shows its place whole, the country as letters', async () => {
  const f = await openAt80([pc('a', 'atlas', 'Personal'), pc('b', 'birch', 'Personal')]);
  expect(rowsWith(f, 'atlas')[0]).toMatch(/atlas .*SG Singapore · Swift Otter .*Personal .*● Running/);
});

test('two computers of one name in two realms still read apart when the row is short', async () => {
  const long = 'A long place name that takes most of the row · Swift Otter';
  // Failed computers share one group, "Not running", so each row says its realm (a search opens the folded group).
  const failed = { running: false, shown: 'failed', stateKind: 'attention' } as const;
  await openAt80([{ ...pc('a', 'atlas', 'Personal', long), ...failed }, { ...pc('b', 'atlas', 'Acme client', long), ...failed }]);
  await t!.mockInput.typeText('atlas');
  const rows = rowsWith(await t!.settle(), 'atlas').filter((r) => r.includes('Failed'));
  expect(rows).toHaveLength(2);
  expect(rows.filter((r) => r.includes('Personal'))).toHaveLength(1);
  expect(rows.filter((r) => r.includes('Acme client'))).toHaveLength(1);
});

test('a row with a note and a state (the copy source, a Bot’s computers): the note is cut to what the name leaves, the state stays whole', async () => {
  const notes = ['Oslo', 'Frankfurt am Main · A long server name of its own'];
  for (const width of [36, 48, 64, 100]) for (const note of notes) for (const label of ['atlas', 'a-long-build-machine-name-for-customers']) {
    const items: PickerItem[] = [{ id: 'a', label, lead: <Text>A</Text>, note, aside: <ComputerStatePill state="unknown" /> }];
    t = await drawTest(<FocusRoot><Box width={width}><PickerPanel label="Computer" mode="single" items={items} value={[]} onChange={() => {}} /></Box></FocusRoot>, { width, height: 8 });
    const row = rowsWith(await t.settle(), '( )')[0]!;
    // The name (cut only when it is the long one), then the note whole, cut or left out, then the state at the end.
    expect(row).toMatch(/\( \) A (atlas|a-lon\S*) +((Oslo|Fr\S*|Frankfurt [^●]*(\S|…)) +)?● State not known$/);
    if (label === 'atlas' && width >= 48) expect(row).toContain(note === 'Oslo' ? 'atlas Oslo' : 'atlas Fr');
    t.renderer.destroy();
  }
}, 60_000);

test('a short name beside a longer one: the blanks after it go before its place does', async () => {
  const items: PickerItem[] = ['atlas', 'warehouse-reports-eu'].map((label) => ({ id: label, label, lead: <Text>A</Text>, note: 'Singapore · Swift Otter', aside: <ComputerStatePill state="reinstalled" /> }));
  t = await drawTest(<FocusRoot><Box width={48}><PickerPanel label="Computer" mode="single" items={items} value={[]} onChange={() => {}} /></Box></FocusRoot>, { width: 48, height: 8 });
  const f = await t.settle();
  expect(rowsWith(f, 'atlas')[0], f).toMatch(/atlas +Singapore.*● Server reinstalled$/);
  expect(rowsWith(f, 'warehouse')[0], f).toMatch(/● Server reinstalled$/);
});

test('a row too short for the list’s columns: a short realm leaves its cells to the place', async () => {
  // Failed computers share one group, so each row says its realm (a search opens the folded group).
  const failed = { running: false, shown: 'failed', stateKind: 'attention' } as const;
  await openAt80([{ ...pc('a', 'atlas', 'Lab', 'Singapore · Swift Otter'), ...failed }, { ...pc('b', 'atlas-two', 'A long realm name', 'Oslo'), ...failed }], 64);
  await t!.mockInput.typeText('atlas');
  const f = await t!.settle();
  expect(rowsWith(f, 'Lab').find((r) => r.includes('( )')), f).toMatch(/SG Singapore · Swift Otter .*Lab .*✗ Failed/);
});

test('a narrow list: whatever the names, the state stays whole; the place gives way first, then the name', async () => {
  // 31 cells is the least: the cursor and mark 4, the letter 1, six cells of a name, these words 17, three gaps.
  for (const width of [31, 32, 34, 40, 44, 47, 48, 49, 52]) for (const pair of [['atlas', 'warehouse-reports-eu'], ['a', 'warehouse-reports-eu-west'], ['atlas', 'bee']]) {
    const items: PickerItem[] = pair.map((label) => ({ id: label, label, lead: <Text>A</Text>, note: 'Singapore · Swift Otter', aside: <ComputerStatePill state="unknown" /> }));
    t = await drawTest(<FocusRoot><Box width={width}><PickerPanel label="Computer" mode="single" items={items} value={[]} onChange={() => {}} /></Box></FocusRoot>, { width, height: 8 });
    const f = await t.settle();
    const rows = rowsWith(f, '( )');
    expect(rows, `${width}\n${f}`).toHaveLength(2);
    for (const row of rows) expect(row, `${width}\n${f}`).toMatch(/ ● State not known$/);
    // A name of six cells or fewer is never cut; a longer one is whole as long as a place stands beside it.
    for (const [i, row] of rows.entries()) if (pair[i]!.length <= 6 || row.includes('Sin')) expect(row, `${width}\n${f}`).toContain(`A ${pair[i]!} `);
    t.renderer.destroy();
  }
}, 60_000);

test('the field’s dot follows the state’s word: an expired server’s computer is not shown as running', async () => {
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <ShellDataProvider value={{ realms: [], realmId: undefined, computers: [] } as never}>
        <ComputerPicker label="Computer" computers={[{ ...pc('a', 'atlas', 'Lab'), shown: 'expired', stateKind: 'attention' }]} value="a" onChange={() => {}} />
      </ShellDataProvider>
    </OverlayHost></FocusRoot>, { width: 80, height: 8 });
  const f = await t.settle();
  expect(rowsWith(f, 'atlas')[0], f).toMatch(/○.*atlas/);
});

it.todo(`${CAP}: maxRows counts the figures line, so the first maxRows rows show whole and the next one does not`);
it.todo(`${CAP}: maxRows={1}, three rows with figures 1 GB to 3 GB, Tab, End, Space: row 3 is selected and shown, at 80x24 and 120x40`);

// The picker trigger in a row too short for it: nothing of it is cut mid-word. Seen in the terminal (the
// Files bar at 80x24): the trigger got 14 cells and drew "│ ● SG  · █ Per", the name gone, the realm cut without "…"
// and no ▾. The web's order (ComputerPicker.module.css): the name gives way first, down to 4ch, then the realm. Here the
// tail (the realm chip) then goes whole and the name takes the room back; lead and ▾ always stay.
import { useState } from 'react';
import { afterEach, expect, test } from 'bun:test';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, PaneSize, Text } from '../../term/prim';
import { OverlayHost } from '../../term/prim/Overlay';
import { ShellDataProvider } from '../../shell/context';
import { ComputerPicker, type ComputerChoice } from './ComputerPicker';

let t: TestTerm | null = null;
afterEach(() => { t?.renderer.destroy(); t = null; });

const pc = (name: string): ComputerChoice[] => [{ id: 'a', name, running: true, state: 'Running', stateKind: 'running', flag: 'SG', realm: { name: 'Personal', color: 'blue' } }];

let setWidth: (w: number) => void = () => {};
function Bar({ name, width }: { name: string; width: number }) {
  const [w, set] = useState(width);
  setWidth = set;
  return (
    <Box dir="row" gap={1} width={w}>
      <Box shrink={0}><Text>[Up]</Text></Box>
      <ComputerPicker label="Computer" computers={pc(name)} value="a" onChange={() => {}} />
      <Box shrink={0}><Text>/ › srv › app</Text></Box>
      <Box shrink={0}><Text>[⋯]</Text></Box>
    </Box>
  );
}

const draw = async (name: string, width: number) => {
  t = await drawTest(
    <FocusRoot><OverlayHost><PaneSize>
      <ShellDataProvider value={{ realms: [], realmId: undefined, computers: [] } as never}><Bar name={name} width={width} /></ShellDataProvider>
    </PaneSize></OverlayHost></FocusRoot>,
    { width: 100, height: 3 },
  );
  await t.settle();
  return (await t.settle()).split('\n')[0]!.trimEnd();
};

// [Up] + gap + picker + gap + crumbs (13) + gap + [⋯] : the picker's room is the width less 23.
test('with room: name, · realm and ▾', async () => {
  const line = await draw('atlas', 80);
  expect(line).toMatch(/^\[Up\] │ ● .*atlas · .*Personal ▾ \/ › srv › app \[⋯\]$/);
});

test('14 cells (the Files bar at 80 columns): the whole name and ▾, no half realm', async () => {
  const line = await draw('atlas', 37);
  expect(line).toMatch(/^\[Up\] │ ● .*atlas ▾ \/ › srv › app \[⋯\]$/);
  expect(line).not.toContain('·');
  expect(line).not.toContain('Per');
});

test('a long name gives way first: it cuts with "…" while the realm stays', async () => {
  const line = await draw('atlas-long-computer-name', 37 + 14);
  expect(line).toMatch(/atlas.*… · .*Personal ▾ \/ › srv › app \[⋯\]$/);
});

test('a long name with no room for the realm: the name takes the room, cut with "…"', async () => {
  const line = await draw('atlas-long-computer-name', 37);
  expect(line).toMatch(/^\[Up\] │ ● .*atla… ▾ \/ › srv › app \[⋯\]$/);
  expect(line).not.toContain('·');
});

test('the realm comes back when the row has room again', async () => {
  await draw('atlas', 37);
  setWidth(80);
  await t!.settle();
  const line = (await t!.settle()).split('\n')[0]!.trimEnd();
  expect(line).toMatch(/atlas · .*Personal ▾ \/ › srv › app \[⋯\]$/);
});

// Still to do: in the Files bar at 80 columns a short name is cut ("● SG atl… · █ Personal ▾") while the realm stays.
// Keeping more of the name must not hide the realm cue that tells two computers of one name apart: Personal's and
// Development's "atlas" at bar width 49 (48 under All realms), still to do; long names under "Not running" at 80 columns.
test.todo('a short name stays whole in the Files bar, while two computers of one name in two realms still differ');
test('two computers of one long name under "Not running" at 80 columns keep their realm cues', async () => {
  const name = 'customer-portal-production-europe-1';
  const failed = (id: string, realm: string): ComputerChoice => ({ id, name, running: false, shown: 'failed', stateKind: 'attention', color: '#3092ff', flag: 'SG', place: 'Singapore · Swift Otter', realm: { name: realm, color: 'blue' } });
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <ShellDataProvider value={{ realms: [], realmId: undefined, computers: [] } as never}>
        <ComputerPicker label="Computer" computers={[failed('a', 'Personal'), failed('b', 'Development')]} value={undefined} onChange={() => {}} />
      </ShellDataProvider>
    </OverlayHost></FocusRoot>, { width: 80, height: 24 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  t.mockInput.pressEnter();
  await t.settle();
  await t.mockInput.typeText('customer'); // a search opens the folded group
  const f = await t.settle();
  const rows = f.split('\n').filter((l) => l.includes('( )'));
  expect(rows, f).toHaveLength(2);
  for (const row of rows) expect(row, f).toMatch(/customer-por.*✗ Failed/);
  expect(rows.filter((r) => r.includes('Per')), f).toHaveLength(1);
  expect(rows.filter((r) => r.includes('Dev')), f).toHaveLength(1);
});

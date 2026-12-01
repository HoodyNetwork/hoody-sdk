// The current row where the Hub paints no ground (16 colours, mono) reads as a band: reverse video over the whole row,
// its gaps included, so it is seen at a glance on any palette (prim/ReverseRow.ts).
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Every cell of a row on `selected` is reversed, words and gaps, with the terminal's own colours; nested words and spans too | '<tier> <theme>: the current row is one reversed band' |
// | 2 | A swatch (full blocks) keeps its own colour on the band; words on a plate of their own keep their plate | 'a swatch and a plate keep their colours' |
// | 6 | Reversed words are the text colour whatever they name, so the band is one tone and no tinted block stands in it | 'the band is one tone' |
// | 5 | A mark on the row (a lead spacer, a row menu's ⋯) is reversed too; a bar or swatch in a mark keeps its colour and is not reversed, so the focused row's bar tells it from another picked row | 'marks on the band', 'the focused row's bar ...' |
// | 7 | A mark on `selected` itself (a focused clear mark) is reversed | 'a mark on `selected` itself ...' |
// | 8 | A layer opened from the current row (a row menu) is its own opaque surface, not part of the band; a filled box in the band keeps its words | 'a layer opened from the current row ...', 'a filled box in the band ...' |
// | 9 | The band moving on and off a row remounts nothing in it | 'the band moving on and off a row ...' |
// | 3 | Truecolor and 256 paint the `selected` ground and reverse nothing; a bordered box on `selected` is not reversed | 'grounds painted: no reverse', 'a bordered box keeps its border' |
// | 4 | Words on `selected` themselves (an active segment) are reversed where no ground is painted | 'words on selected' |
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState } from 'react';
import { drawTest } from './testing';
import { Box, FocusRoot, Text } from './index';
import { TableMark } from './TableMark';
import { Layer, OverlayHost } from './Overlay';
import { TextAttributes } from './otui';
import { setColourTier, setThemeMode, type ColourTier, type ThemeMode } from './tokens';

afterEach(() => { setColourTier('truecolor'); setThemeMode('dark'); });

type Span = { text: string; attributes: number; fg: { intent: string; toInts(): number[] }; bg: { intent: string; toInts(): number[] } };
async function row(node: Parameters<typeof drawTest>[0], width = 32): Promise<Span[][]> {
  const t = await drawTest(node, { width, height: 3 });
  await t.settle();
  const lines = (t.captureSpans().lines as unknown as { spans: Span[] }[]).map((l) => l.spans);
  t.renderer.destroy();
  return lines;
}
const INV = TextAttributes.INVERSE;
/** One entry per cell: [char, reversed]. */
const cells = (spans: Span[]): Array<[string, boolean]> => spans.flatMap((s) => [...s.text].map((ch) => [ch, (s.attributes & INV) !== 0] as [string, boolean]));

const NO_GROUND: ReadonlyArray<readonly [ColourTier, ThemeMode]> = [['ansi16', 'light'], ['ansi16', 'dark'], ['mono', 'light'], ['mono', 'dark']];
for (const [tier, theme] of NO_GROUND) {
  test(`${tier} ${theme}: the current row is one reversed band`, async () => {
    setColourTier(tier);
    setThemeMode(theme);
    const lines = await row(
      <Box dir="column">
        <Box dir="row" width={30} gap={2} bg="selected">
          <Text>atlas</Text>
          <Box dir="row"><Text colour="muted">Home <Text bold>base</Text></Text></Box>
          <Text colour="danger">Failed</Text>
        </Box>
        <Box dir="row" width={30}><Text>borealis</Text></Box>
      </Box>,
    );
    const band = cells(lines[0]!).slice(0, 30);
    expect(band.map(([ch]) => ch).join('')).toBe('atlas  Home base  Failed      ');
    expect(band.filter(([, inv]) => !inv)).toEqual([]);
    // The next row is not reversed.
    expect(cells(lines[1]!).slice(0, 30).filter(([, inv]) => inv)).toEqual([]);
  });
}

test('a swatch and a plate keep their colours', async () => {
  setColourTier('ansi16');
  setThemeMode('light');
  const lines = await row(
    <Box dir="row" width={20} gap={1} bg="selected">
      <Text colour="blueText">{'█'}</Text>
      <Text>name</Text>
      <Text colour="bg" bg="focus">chip</Text>
    </Box>,
  );
  const c = cells(lines[0]!);
  expect(c[0]).toEqual(['█', false]);
  expect(c.slice(2, 6)).toEqual([['n', true], ['a', true], ['m', true], ['e', true]]);
  expect(c.slice(7, 11).map(([, inv]) => inv)).toEqual([false, false, false, false]);
});

test('grounds painted: no reverse', async () => {
  for (const tier of ['truecolor', 'ansi256'] as const) {
    setColourTier(tier);
    const lines = await row(<Box dir="row" width={10} bg="selected"><Text>atlas</Text></Box>);
    expect(cells(lines[0]!).slice(0, 10).filter(([, inv]) => inv)).toEqual([]);
  }
});

test('a bordered box keeps its border', async () => {
  setColourTier('ansi16');
  setThemeMode('light');
  const lines = await row(<Box width={12} height={3} border bg="selected"><Text>Small</Text></Box>, 14);
  expect(lines.flatMap((l) => cells(l)).filter(([, inv]) => inv)).toEqual([]);
});

test('words on selected', async () => {
  setColourTier('ansi16');
  setThemeMode('light');
  const lines = await row(<Box dir="row"><Text bg="selected" bold>Plans</Text><Text> Bare metal</Text></Box>);
  const c = cells(lines[0]!);
  expect(c.slice(0, 5).every(([, inv]) => inv)).toBe(true);
  expect(c.slice(6, 10).some(([, inv]) => inv)).toBe(false);
});

test('marks on the band', async () => {
  setColourTier('ansi16');
  setThemeMode('light');
  const lines = await row(
    <Box dir="row" width={12} bg="selected">
      <TableMark width={2}>{' '}</TableMark>
      <Text>atlas</Text>
      <TableMark colour="muted">{' ⋯'}</TableMark>
      <TableMark colour="blueText">{'▌█'}</TableMark>
    </Box>,
  );
  const c = cells(lines[0]!).slice(0, 12);
  expect(c.map(([ch]) => ch).join('')).toBe('  atlas ⋯▌█ ');
  // A bar or a swatch in a mark is never reversed; every other cell is.
  expect(c.filter(([ch, inv]) => (ch === '█' || ch === '▌' ? inv : !inv))).toEqual([]);
});

for (const [tier, theme] of NO_GROUND) {
  test(`${tier} ${theme}: the focused row's bar tells it from another picked row`, async () => {
    setColourTier(tier);
    setThemeMode(theme);
    // Two rows on the band (both picked); the first has the focus: its lead mark is the bar.
    const lines = await row(
      <Box dir="column">
        <Box dir="row" width={10} bg="selected"><TableMark colour="focus" width={1}>{'▌'}</TableMark><Text>one</Text></Box>
        <Box dir="row" width={10} bg="selected"><TableMark colour="focus" width={1}>{' '}</TableMark><Text>two</Text></Box>
      </Box>,
    );
    const [bar, blank] = [lines[0]![0]!, lines[1]![0]!];
    expect(bar.text.startsWith('▌')).toBe(true);
    // The bar is drawn as a bar (not reversed: reversed, its drawn half is the band's colour and it is gone), in its
    // own colour where there is colour; the other row's lead cell is plain band.
    expect(bar.attributes & INV).toBe(0);
    expect(blank.attributes & INV).toBe(INV);
    if (tier === 'ansi16') expect(bar.fg.intent).toBe('indexed');
  });
}

test('a mark on `selected` itself (a focused clear mark) is reversed where no ground is painted', async () => {
  for (const theme of ['dark', 'light'] as const) {
    setColourTier('ansi16');
    setThemeMode(theme);
    const lines = await row(
      <Box dir="row" width={12}>
        <TableMark colour="faint">{' ×'}</TableMark>
        <TableMark colour="ink" bg="selected">{' ×'}</TableMark>
      </Box>,
    );
    const c = cells(lines[0]!).slice(0, 4);
    expect(c).toEqual([[' ', false], ['×', false], [' ', true], ['×', true]]);
  }
  // Where the ground is painted the mark stands on it and nothing is reversed.
  setColourTier('truecolor');
  const lines = await row(<Box dir="row" width={12}><TableMark colour="ink" bg="selected">{' ×'}</TableMark></Box>);
  expect(cells(lines[0]!).slice(0, 2).filter(([, inv]) => inv)).toEqual([]);
});

for (const [tier, theme] of NO_GROUND) {
  test(`${tier} ${theme}: a layer opened from the current row is its own opaque surface`, async () => {
    setColourTier(tier);
    setThemeMode(theme);
    const t = await drawTest(
      <FocusRoot>
        <OverlayHost>
          <Box dir="column">
            {Array.from({ length: 3 }, (_, i) => <Text key={`a${i}`}>{'X'.repeat(40)}</Text>)}
            <Box dir="row" width={40} bg="selected">
              <Text>{'X'.repeat(30)}</Text>
              <Layer open kind="popover" place={{ at: 'anchor', anchor: { x: 4, y: 3, width: 2, height: 1 }, width: 20 }} onEscape={() => {}}>
                <Text>Copy name</Text>
                <Text>Delete</Text>
              </Layer>
            </Box>
            {Array.from({ length: 6 }, (_, i) => <Text key={`b${i}`}>{'X'.repeat(40)}</Text>)}
          </Box>
        </OverlayHost>
      </FocusRoot>, { width: 40, height: 10 });
    const f = await t.settle();
    const rows = (t.captureSpans().lines as unknown as { spans: Span[] }[]).map((l) => cells(l.spans));
    t.renderer.destroy();
    const lines = f.split('\n');
    const top = lines.findIndex((l) => l.includes('┌'));
    expect(top).toBeGreaterThanOrEqual(0);
    const left = [...lines[top]!].indexOf('┌');
    const right = [...lines[top]!].indexOf('┐');
    const body = [1, 2].map((d) => [...lines[top + d]!].slice(left + 1, right).join(''));
    // No page text shows through the panel, and its words are not part of the row's band.
    expect(body.map((l) => l.trimEnd())).toEqual(['Copy name', 'Delete']);
    for (const d of [1, 2]) expect(rows[top + d]!.slice(left + 1, right).filter(([, inv]) => inv)).toEqual([]);
  });
}

test('a filled box in the band keeps its words as its fill pairs them', async () => {
  setColourTier('ansi16');
  setThemeMode('dark');
  const lines = await row(
    <Box dir="row" width={20} gap={1} bg="selected">
      <Text>name</Text>
      <Box dir="row" bg="acc"><Text colour="accInk">Go</Text></Box>
    </Box>,
  );
  const go = lines[0]!.find((sp) => sp.text.includes('Go'))!;
  expect(go.attributes & INV).toBe(0);
});

test('the band moving on and off a row does not remount what is in the row', async () => {
  setColourTier('ansi16');
  let mounts = 0;
  let flip: () => void = () => {};
  function Cell() { useEffect(() => { mounts++; }, []); return <Text>cell</Text>; }
  function Row() { const [on, set] = useState(false); flip = () => { set((v) => !v); }; return <Box dir="row" width={10} bg={on ? 'selected' : undefined}><Cell /></Box>; }
  const t = await drawTest(<FocusRoot><Row /></FocusRoot>, { width: 12, height: 2 });
  await t.settle();
  flip(); await t.settle();
  flip(); await t.settle();
  t.renderer.destroy();
  expect(mounts).toBe(1);
});

test('the band is one tone', async () => {
  for (const theme of ['dark', 'light'] as const) {
    setColourTier('ansi16');
    setThemeMode(theme);
    const t = await drawTest(
      <FocusRoot>
        <Box dir="row" width={30} gap={1} bg="selected">
          <Text bold>atlas</Text>
          <Text colour="muted">Home <Text colour="faint">base</Text></Text>
          <Text colour="ok">Running</Text>
          <TableMark colour="muted">{' ⋯'}</TableMark>
          <Text colour="danger">{'█'}</Text>
        </Box>
      </FocusRoot>, { width: 30, height: 2 });
    await t.settle();
    const spans = (t.captureSpans().lines[0] as unknown as { spans: { text: string; fg: { intent?: string } }[] }).spans;
    t.renderer.destroy();
    // Every reversed span is drawn with the terminal's own text colour; only the swatch names a slot.
    for (const sp of spans) if (sp.text.trim() !== '') expect([theme, sp.text, sp.fg.intent]).toEqual([theme, sp.text, sp.text.includes('█') ? 'indexed' : 'default']);
  }
});

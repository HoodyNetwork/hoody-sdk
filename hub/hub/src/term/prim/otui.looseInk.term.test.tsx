// A string a component returns straight into a box (no Text around it, and not a direct child of the Box, so the
// Box's own bare-string rule never sees it) is an engine text of its own. Its colour was the engine's fixed white:
// white on the light page, bright white on a light 16-colour terminal. It is drawn as words that name no colour.
import { afterEach, expect, test } from 'bun:test';
import { useEffect, useState, type ReactNode } from 'react';
import { drawTest, type TestTerm } from './testing';
import { Box, FocusRoot, Text } from './index';
import { colour, setColourTier, setThemeMode, type ColourTier, type ThemeMode } from './tokens';

let term: TestTerm | null = null;
afterEach(() => { term?.renderer.destroy(); term = null; setColourTier('truecolor'); setThemeMode('dark'); });

type Ink = { toInts(): number[]; intent?: string };
type Span = { text: string; fg: Ink };
const hexOf = (c: Ink): string => '#' + c.toInts().slice(0, 3).map((n) => n.toString(16).padStart(2, '0')).join('');
const Loose = ({ words }: { words: string }): ReactNode => words;

async function spansOf(node: ReactNode): Promise<Span[]> {
  term = await drawTest(<FocusRoot>{node}</FocusRoot>, { width: 40, height: 3 });
  await term.settle();
  return (term.captureSpans().lines as unknown as { spans: Span[] }[]).flatMap((l) => l.spans);
}
function fgOf(spans: Span[], words: string): Ink {
  const s = spans.find((x) => x.text.includes(words));
  expect(s).toBeDefined();
  return s!.fg;
}

for (const theme of ['light', 'dark'] as ThemeMode[]) for (const tier of ['truecolor', 'ansi256'] as ColourTier[]) {
  test(`${tier} ${theme}: a string a component returns into a box is ink`, async () => {
    setThemeMode(theme); setColourTier(tier);
    const spans = await spansOf(<Box dir="row" width={30}><Loose words="Sync unknown" /></Box>);
    const want = colour('ink') as string | Ink;
    expect(hexOf(fgOf(spans, 'Sync unknown'))).toBe(typeof want === 'string' ? want : hexOf(want));
  }, 60_000);
}

for (const theme of ['light', 'dark'] as ThemeMode[]) {
  test(`16 colours ${theme}: it is the terminal's own text colour, never a palette white`, async () => {
    setThemeMode(theme); setColourTier('ansi16');
    const spans = await spansOf(<Box dir="row" width={30}><Loose words="Sync unknown" /></Box>);
    expect(fgOf(spans, 'Sync unknown').intent).toBe('default');
  }, 60_000);
}

test('white words that name their colour stay white (the words on a blue fill)', async () => {
  setThemeMode('light');
  const spans = await spansOf(<Box dir="row" width={30}><Text colour="blueInk" bg="blue">Save</Text><Loose words="after" /></Box>);
  expect(hexOf(fgOf(spans, 'Save'))).toBe('#ffffff');
  expect(hexOf(fgOf(spans, 'after'))).toBe(colour('ink') as string);
}, 60_000);

test('the words keep their ink when they change', async () => {
  setThemeMode('light');
  const Changing = (): ReactNode => {
    const [words, set] = useState('one');
    useEffect(() => { set('two'); }, []);
    return words;
  };
  const spans = await spansOf(<Box dir="row" width={30}><Changing /></Box>);
  expect(hexOf(fgOf(spans, 'two'))).toBe(colour('ink') as string);
}, 60_000);

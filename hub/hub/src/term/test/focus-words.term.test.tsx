// A focused control's words are drawn in the focus pair, whatever colour a part of them names (prim/Text.ts). The focus
// plate is a mid blue made for one ink: a muted count, a green "Connected" or a red "Not marked read" kept its own
// colour on it (1.0 to 1.3:1), so the words were gone exactly while the person stood on them; a tag kept its ground too
// and did not look focused at all.
//
// | # | Behaviour | Test |
// |---|---|---|
// | 1 | Every colour a text can have, nested in a focused control's words, with or without a ground of its own: the focus pair | '<tier> <theme>: every colour ...' |
// | 2 | The same words unfocused keep their own colours | same |
// | 3 | A sample of a colour keeps it on the plate (a FieldSwatch, full blocks) | 'a colour sample ...' |
// | 4 | Mono names no colour: bold and underlined, as before | 'mono ...' |
// | 5 | The kit's own: a status and a tag that open a note, a tab's count, the way back to a realm and a computer | 'kit: ...' |
import { afterEach, expect, test } from 'bun:test';
import type { ReactElement } from 'react';
import { ContextLine, StatusPill, Tag } from '../../kit/data/Display';
import { InfoTip } from '../../kit/overlays/InfoTip';
import { Tabs } from '../../kit/controls/Tabs';
import { focusInk } from '../prim/FocusInk';
import { FieldSwatch } from '../prim/FieldSwatch';
import { Box, FocusRoot, Pressable, Text } from '../prim';
import { TextAttributes } from '../prim/otui';
import { OverlayHost } from '../prim/Overlay';
import { focusedNode, semanticsOf } from '../prim/semantics';
import { drawTest, type TestTerm } from '../prim/testing';
import { TRUECOLOR, contrast, setColourTier, setThemeMode, type Colour, type ColourTier, type ThemeMode } from '../prim/tokens';

let t: TestTerm | null = null;
afterEach(async () => { await t?.dispose(); t = null; setColourTier('truecolor'); setThemeMode('dark'); });

type Ink = { intent: string; slot: number; toInts(): number[] };
type Span = { text: string; attributes: number; fg: Ink; bg: Ink };
const key = (c: Ink): string => `${c.intent}:${c.slot}:${c.toInts().join(',')}`;
const pairOf = (s: Span): string => `${key(s.fg)} on ${key(s.bg)}`;
/** The drawn pair of each word that has letters or marks in it, by row. */
function pairs(y: number, from = 0, to = 999): { text: string; pair: string; attributes: number }[] {
  const out: { text: string; pair: string; attributes: number }[] = [];
  let x = 0;
  for (const s of (t!.captureSpans().lines[y]!.spans as unknown as Span[])) {
    if (s.text.trim() !== '' && x >= from && x < to) out.push({ text: s.text.trim(), pair: pairOf(s), attributes: s.attributes });
    x += [...s.text].length;
  }
  return out;
}

/** Every role a text can name (tokens.ts "Text", and what is written on a fill). */
const ROLES: readonly Colour[] = ['ink', 'muted', 'faint', 'blueText', 'accText', 'acc', 'ok', 'warn', 'danger', 'accInk', 'blueInk', 'dangerInk'];
const words = (r: Colour): ReactElement => <>plain <Text colour={r}>own</Text> <Text colour={r} bg="raised" dim>tag</Text></>;
/** Row 0: the focus pair itself. Then one control a role, painted by the Pressable and by a render function. */
function Controls(): ReactElement {
  return (
    <Box dir="column">
      <Text colour="bg" bg="focus">pair</Text>
      {ROLES.map((r) => (
        <Box key={r} dir="row" gap={2}>
          <Pressable sem={{ name: `${r} plain` }}><Text>{words(r)}</Text></Pressable>
          <Pressable sem={{ name: `${r} drawn` }}>{({ focused }) => <Text underline {...focusInk(focused)}>{words(r)}</Text>}</Pressable>
        </Box>
      ))}
    </Box>
  );
}

for (const [tier, theme] of [['truecolor', 'dark'], ['truecolor', 'light'], ['ansi256', 'dark'], ['ansi256', 'light'], ['ansi16', 'dark'], ['ansi16', 'light']] as ReadonlyArray<readonly [ColourTier, ThemeMode]>) {
  test(`${tier} ${theme}: every colour a text can have is the focus pair inside a focused control, and its own outside it`, async () => {
    setColourTier(tier);
    setThemeMode(theme);
    t = await drawTest(<FocusRoot><Controls /></FocusRoot>, { width: 60, height: ROLES.length + 2 });
    await t.settle();
    const pair = pairs(0)[0]!.pair;
    const before = ROLES.map((_, i) => pairs(i + 1));
    const wrong: string[] = [];
    for (const [i, r] of ROLES.entries()) {
      for (const [from, to] of [[0, 15], [15, 60]] as const) {
        t.mockInput.pressTab();
        await t.settle();
        const now = pairs(i + 1, from, to);
        expect(now.map((s) => s.text).join(' ')).toBe('plain own tag');
        for (const s of now) if (s.pair !== pair) wrong.push(`${r} "${s.text}" ${s.pair}`);
        for (const s of now) expect(s.attributes & TextAttributes.DIM, `${r} ${s.text}`).toBe(0);
      }
      // Left: its own colours are back.
      if (i > 0) expect(pairs(i)).toEqual(before[i - 1]!);
    }
    expect(wrong).toEqual([]);
  });
}

test('the focus pair itself reads: 4.5:1 or more in both themes', () => {
  for (const theme of ['dark', 'light'] as const) expect(contrast(TRUECOLOR[theme].bg, TRUECOLOR[theme].focus)).toBeGreaterThanOrEqual(4.5);
});

test('a colour sample keeps its colour on the focus plate', async () => {
  t = await drawTest(
    <FocusRoot>
      <Pressable sem={{ name: 'samples' }}>{({ focused }) => <Text {...focusInk(focused)}><FieldSwatch value="#aa3355" cells={1} shape="square" /> <Text colour="ok">██</Text> name</Text>}</Pressable>
    </FocusRoot>, { width: 30, height: 3 });
  await t.settle();
  const before = pairs(0);
  t.mockInput.pressTab();
  await t.settle();
  const now = pairs(0);
  const fg = (s: { pair: string }): string => s.pair.split(' on ')[0]!;
  expect(now.map((s) => s.text)).toEqual(['■', '██', 'name']);
  expect(fg(now[0]!)).toBe(fg(before[0]!));
  expect(fg(now[1]!)).toBe(fg(before[1]!));
  expect(fg(now[2]!)).not.toBe(fg(before[2]!));
});

test('mono: the focused words are bold and underlined, the nested ones too', async () => {
  setColourTier('mono');
  t = await drawTest(<FocusRoot><Pressable sem={{ name: 'one' }}><Text>plain <Text colour="ok">own</Text></Text></Pressable></FocusRoot>, { width: 30, height: 3 });
  await t.settle();
  t.mockInput.pressTab();
  await t.settle();
  const now = pairs(0);
  expect(now.map((s) => s.text).join(' ')).toBe('plain own');
  for (const s of now) expect(s.attributes & (TextAttributes.BOLD | TextAttributes.UNDERLINE)).toBe(TextAttributes.BOLD | TextAttributes.UNDERLINE);
});

test('kit: a status and a tag that open a note, a tab\'s count and a page\'s way back take the focus pair', async () => {
  t = await drawTest(
    <FocusRoot><OverlayHost>
      <Box dir="column">
        <Text colour="bg" bg="focus">pair</Text>
        <Box dir="row"><StatusPill tone="ok" dot tip="The tunnel is open.">Connected</StatusPill></Box>
        <Box dir="row"><Tag tip="You are here.">Current</Tag></Box>
        <Box dir="row"><InfoTip subject="Not marked read" text="Why."><Text colour="danger">Not marked read</Text></InfoTip></Box>
        <ContextLine realm={{ name: 'Personal', href: '/realms/1' }} computer={{ name: 'atlas', state: 'Running', tone: 'ok', href: '/computers/1' }} />
        <Tabs label="Views" items={[{ id: 'a', label: 'Inbox', badge: 26 }, { id: 'b', label: 'Sent' }]} value="a" onChange={() => {}} />
      </Box>
    </OverlayHost></FocusRoot>, { width: 60, height: 14 });
  await t.settle();
  const pair = pairs(0)[0]!.pair;
  const seen: string[] = [];
  for (let i = 0; i < 6; i++) {
    t.mockInput.pressTab();
    await t.settle();
    const f = focusedNode(semanticsOf(t.renderer as never))!;
    const [x, y, w] = f.box;
    const drawn = pairs(y, x, x + w);
    seen.push(`${f.role} ${drawn.map((s) => s.text).join(' ')}`);
    expect(drawn.filter((s) => s.pair !== pair).map((s) => s.text), seen.at(-1)).toEqual([]);
  }
  expect(seen).toEqual(['button ● Connected', 'button Current', 'button Not marked read', 'link ■ Personal', 'link ✓ atlas (Running)', 'tab Inbox 26']);
});

// Button.term: the web component's observable behaviours, each held here.
// - a button is [Label]; a solid one (primary, filled danger) is ' Label ' on its fill at every size, bold (in mono,
//   where no fill is drawn, '[Label]' bold); an icon is its glyph
// - Enter and Space press: onPress(event) with a press-shaped event (type 'press')
// - isDisabled (no reason): skipped by Tab, no press
// - busy: "…" before the label, no press; it stays a Tab stop (React Aria isPending keeps the focus)
// - disabledReason with isDisabled (soft-disabled): stays a Tab stop, Enter does nothing, the reason shows while it has
//   the focus (words, readable in mono) and goes when the focus leaves; Esc hides it
// - shortcut shown after the label as Ctrl+J
// - IconButton: its label in brackets; pressed marks ✓; description/disabledReason as the soft reason
// - pure (Button.pure.ts): chipFor, buttonLook, anchorProps, softDisabled, softDisabledProps, isChipVariant
import { expect, test } from 'bun:test';
import type { ReactNode } from 'react';
import { drawTest, type TestTerm } from '../../term/prim/testing';
import { Box, FocusRoot, Text } from '../../term/prim';
import { setColourTier, setThemeMode } from '../../term/prim/tokens';
import { Button, IconButton, LinkButton } from './Button';
import { getByRole, semanticsOf } from '../../term/prim/semantics';
import { InlineActions, SuggestionActions } from '../layouts/anatomy/ActionBar';
import { anchorProps, buttonLook, chipFor, isChipVariant, softDisabled, softDisabledProps } from './Button.pure';

const esc = async (t: TestTerm) => { t.mockInput.pressEscape(); await new Promise((r) => setTimeout(r, 120)); return t.settle(); };

test('a word icon is not drawn beside the label (it would read as part of it); a glyph icon is', async () => {
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column">
        <Button variant="ghost" size="sm" icon="lock">Ask when needed</Button>
        <Button variant="ghost" size="sm" icon="warn">Allow everything</Button>
      </Box>
    </FocusRoot>,
    { width: 40, height: 3 },
  );
  const f = t.captureCharFrame();
  expect(f).toContain('[Ask when needed]');
  expect(f).not.toContain('lock');
  expect(f).toContain('[! Allow everything]');
  t.renderer.destroy();
});

test('looks and sizes', async () => {
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column">
        <Button>Cancel</Button>
        <Button variant="primary">Save</Button>
        <Button variant="primary" size="sm">Small</Button>
        <Button icon="plus" shortcut="Mod+J">Ask</Button>
      </Box>
    </FocusRoot>,
    { width: 40, height: 5 },
  );
  const f = t.captureCharFrame();
  expect(f).toContain('[Cancel]');
  expect(f).toMatch(/^ Save /m);
  expect(f).toMatch(/^ Small /m);
  expect(f).toContain('[+ Ask Ctrl+J]');
  t.renderer.destroy();
});

test('long words are cut with "…", or run over several lines, whole, where the caller asks for it (wrap); a link button too', async () => {
  const words = 'Make a Bot that watches my website and tells me when it is down';
  const drawn = async (button: ReactNode): Promise<string> => {
    const t = await drawTest(<FocusRoot><Box dir="column" width={30}>{button}</Box></FocusRoot>, { width: 32, height: 6 });
    const f = t.captureCharFrame();
    t.renderer.destroy();
    return f;
  };
  for (const one of [(wrap: boolean) => <Button wrap={wrap}>{words}</Button>, (wrap: boolean) => <LinkButton href="/bots" wrap={wrap}>{words}</LinkButton>]) {
    expect(await drawn(one(false))).toContain('…');
    const whole = await drawn(one(true));
    expect(whole).not.toContain('…');
    expect(whole.replace(/\s+/g, ' ')).toContain(words);
  }
});

test('mono: the primary is reverse video and bold, a pad cell each side; a plain button keeps its brackets', async () => {
  setColourTier('mono');
  try {
    const t = await drawTest(<FocusRoot><Box dir="column"><Button variant="primary">Save</Button><Button>Cancel</Button></Box></FocusRoot>, { width: 40, height: 3 });
    const f = t.captureCharFrame();
    expect(f.split('\n')[0]!.trimEnd()).toBe(' Save');
    expect(f).toContain('[Cancel]');
    const spans = (t.captureSpans().lines as unknown as { spans: { text: string; attributes?: number }[] }[]).flatMap((l) => l.spans);
    // OpenTUI's attribute bits: 1 bold, 32 inverse.
    expect((spans.find((x) => x.text.includes('Save'))!.attributes ?? 0) & 33).toBe(33);
    expect((spans.find((x) => x.text.includes('Cancel'))!.attributes ?? 0) & 1).toBe(0);
    t.renderer.destroy();
  } finally {
    setColourTier('truecolor');
  }
});

test('press, disabled, busy', async () => {
  const got: Array<string | undefined> = [];
  const t = await drawTest(
    <FocusRoot>
      <Button isDisabled onPress={() => got.push('off')}>Off</Button>
      <Button onPress={(e) => got.push(`go:${e.type}`)}>Go</Button>
      <Button busy onPress={() => got.push('busy')}>Saving</Button>
    </FocusRoot>,
    { width: 50, height: 3 },
  );
  expect(t.captureCharFrame()).toContain('[… Saving]');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  t.mockInput.pressKey(' ');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  await t.settle();
  // The disabled button is not a Tab stop; the busy one is (pending keeps the focus) and refuses the press.
  expect(got).toEqual(['go:press', 'go:press']);
  expect(await t.settle()).toMatch(/\[… Saving\]/);
  t.renderer.destroy();
});

test('soft-disabled: focusable, does nothing, the reason shows while focused; Esc hides it', async () => {
  const got: string[] = [];
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column" gap={1}>
        <Button autoFocus onPress={() => got.push('first')}>First</Button>
        <Button isDisabled disabledReason="Stop the computer first." onPress={() => got.push('soft')}>Resize</Button>
      </Box>
    </FocusRoot>,
    { width: 50, height: 8 },
  );
  let f = await t.settle();
  expect(f).toContain('[Resize]');
  expect(f).not.toContain('Stop the computer first.');
  t.mockInput.pressTab();
  f = await t.settle();
  expect(f).toContain('Stop the computer first.');
  t.mockInput.pressEnter();
  t.mockInput.pressKey(' ');
  await t.settle();
  expect(got).toEqual([]);
  f = await esc(t);
  expect(f).not.toContain('Stop the computer first.');
  t.mockInput.pressTab();
  f = await t.settle();
  expect(f).not.toContain('Stop the computer first.');
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['first']);
  t.renderer.destroy();
});

test('IconButton: label, pressed mark, soft reason', async () => {
  const got: string[] = [];
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column" gap={1}>
        <IconButton icon="bell" label="Pin" pressed onPress={() => got.push('pin')} />
        <IconButton icon="trash" label="Delete" isDisabled description="Owners only." onPress={() => got.push('del')} />
      </Box>
    </FocusRoot>,
    { width: 40, height: 8 },
  );
  let f = t.captureCharFrame();
  expect(f).toContain('[✓ Pin]');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  f = await t.settle();
  expect(got).toEqual(['pin']);
  expect(f).toContain('Owners only.');
  t.renderer.destroy();
});

test('pure rules', () => {
  expect(chipFor({ variant: 'primary', size: 'md', hasEnd: false })).toBe(true);
  expect(chipFor({ variant: 'primary', size: 'xs', hasEnd: false })).toBe(false);
  expect(chipFor({ variant: 'secondary', size: 'sm' })).toBe(true);
  expect(chipFor({ variant: 'secondary', size: 'sm', chip: false })).toBe(false);
  expect(chipFor({ variant: 'ghost', size: 'md', hasEnd: false, chip: true })).toBe(false);
  expect(buttonLook('primary', 'danger')).toBe('dangerSolid');
  expect(buttonLook('secondary', 'danger')).toBe('danger');
  expect(isChipVariant('secondary')).toBe(true);
  expect(isChipVariant('ghost')).toBe(false);
  expect(anchorProps('HTTPS://x.org', { target: '_self' })).toEqual({ href: 'HTTPS://x.org', target: '_blank', rel: 'noopener noreferrer' });
  expect(anchorProps('/logs', { target: '_self', rel: 'x' })).toEqual({ href: '/logs', target: '_self', rel: 'x' });
  expect(softDisabled('why', true)).toBe(true);
  expect(softDisabled('why', true, true)).toBe(false);
  expect(softDisabled(undefined, true)).toBe(false);
  const p = softDisabledProps({ onFocus: () => {}, title: 't' });
  expect('onFocus' in p && p.onFocus === undefined).toBe(true);
  expect(p.isDisabled).toBe(false);
  expect('title' in p).toBe(false);
});

// A button whose label is data wraps where the web wraps it: the web's inline action row and
// suggestion row let a long label (a computer name) wrap inside the button, never "…" (ActionBar.module.css `.inline >
// *`, `max-inline-size: 100%`). The terminal Button cut every label to one line; inside InlineActions and
// SuggestionActions it now wraps, words whole and the closing bracket kept. A Button anywhere else still cuts.

const LONG = 'Open sunny-red-production-eu';
// The words read in order with the line breaks taken out (a wrap may fall after a hyphen, as a browser's).
const flat = (f: string): string => f.replace(/\s+/g, '');
const WHOLE = `[${LONG.replace(/\s+/g, '')}]`;

test('InlineActions: a long label wraps inside its button, whole, with its closing bracket', async () => {
  const t = await drawTest(
    <FocusRoot><Box dir="column" width={20}><InlineActions actions={[{ id: 'o', label: LONG, literal: true, onPress: () => {} }]} /></Box></FocusRoot>,
    { width: 30, height: 6 },
  );
  const f = await t.settle();
  expect(f, f).not.toContain('…');
  expect(flat(f), f).toContain(WHOLE);
  // Inside the 20-cell column: no line reaches past it.
  for (const l of f.split('\n')) expect(l.trimEnd().length, f).toBeLessThanOrEqual(20);
  t.renderer.destroy();
});

test('InlineActions: a menu alone takes the label as its name; beside an action it is More actions', async () => {
  const more = [{ id: 'discard', label: 'Discard', onAction: () => {} }];
  const t = await drawTest(
    <FocusRoot>
      <Box dir="column">
        <InlineActions label="Actions for build one" actions={[]} more={more} />
        <InlineActions label="Actions for build two" actions={[{ id: 'o', label: 'Open', onPress: () => {} }]} more={more} />
      </Box>
    </FocusRoot>,
    { width: 40, height: 4 },
  );
  await t.settle();
  const tree = semanticsOf({ root: t.renderer.root, stdin: t.renderer.stdin });
  expect(getByRole(tree, 'button', { name: 'Actions for build one' })).toBeDefined();
  expect(getByRole(tree, 'button', { name: 'More actions' })).toBeDefined();
  t.renderer.destroy();
});

test('SuggestionActions: a long suggestion wraps, whole, with its closing bracket', async () => {
  const t = await drawTest(
    <FocusRoot><Box dir="column" width={20}><SuggestionActions label="Try" actions={[{ id: 'o', label: LONG, literal: true, onPress: () => {} }]} /></Box></FocusRoot>,
    { width: 30, height: 6 },
  );
  const f = await t.settle();
  expect(f, f).not.toContain('…');
  expect(flat(f), f).toContain(WHOLE);
  for (const l of f.split('\n')) expect(l.trimEnd().length, f).toBeLessThanOrEqual(20);
  t.renderer.destroy();
});

test('a Button outside those rows still cuts to one line with "…"', async () => {
  const t = await drawTest(
    <FocusRoot><Box dir="row" width={14}><Button>{LONG}</Button></Box></FocusRoot>,
    { width: 30, height: 3 },
  );
  const f = await t.settle();
  expect(f.split('\n')[0], f).toContain('…');
  expect(f.split('\n')[1]!.trim(), f).toBe('');
  t.renderer.destroy();
});

// An info IconButton with no action (Get a computer's feature tips) is the web's ⓘ whose label is its
// tooltip. It drew its whole label as the button ("[Terminal, files, desktop, browser, code edi…", past its row).
test('IconButton icon="info" with no action: "ⓘ" named by its label; the label shows as a tip on focus; a pressable one keeps its face', async () => {
  const { OverlayHost } = await import('../../term/prim/Overlay');
  const { semanticsOf, focusedNode } = await import('../../term/prim/semantics');
  const TIP = 'Terminal, files, desktop, browser, code editor and the rest of the Hoody programs.';
  const got: string[] = [];
  const t = await drawTest(
    <FocusRoot><OverlayHost>
      <Box dir="column" gap={1} pad={{ top: 6 }}>
        <Box dir="row" width={40} gap={1}><Box grow={1} shrink={1}><Text>Hoody kit</Text></Box><IconButton icon="info" size="sm" variant="ghost" label={TIP} /></Box>
        <IconButton icon="info" size="sm" label="Hosting" onPress={() => got.push('open')} />
      </Box>
    </OverlayHost></FocusRoot>,
    { width: 60, height: 16 },
  );
  let f = await t.settle();
  const row = f.split('\n').find((l) => l.includes('Hoody kit')) ?? '';
  expect(row.trimEnd().endsWith('ⓘ'), f).toBe(true);
  expect(f).not.toContain('Terminal, files');
  expect(f).toContain('[Hosting]');
  t.mockInput.pressTab();
  f = await t.settle();
  const node = focusedNode(semanticsOf(t.renderer as never));
  expect(node?.name).toBe(TIP);
  expect(f.replace(/[\s│]+/g, ' ')).toContain('Terminal, files, desktop');
  t.mockInput.pressTab();
  t.mockInput.pressEnter();
  await t.settle();
  expect(got).toEqual(['open']);
  t.renderer.destroy();
});

test('a link button and an info mark keep the caller\'s aria-describedby', async () => {
  const t = await drawTest(
    <FocusRoot>
      <Text sem={{ id: 'lb-help' }}>Opens the billing page.</Text>
      <Text sem={{ id: 'im-help' }}>Counts every computer.</Text>
      <LinkButton href="/billing" aria-describedby="lb-help">Billing</LinkButton>
      <IconButton icon="info" label="About the total" description="Updated hourly." aria-describedby="im-help" />
    </FocusRoot>, { width: 60, height: 6 });
  const tree = semanticsOf(t.renderer);
  expect(getByRole(tree, 'link', { name: 'Billing' }).description).toBe('Opens the billing page.');
  const info = getByRole(tree, 'button', { name: 'About the total' }).description ?? '';
  expect(info).toContain('Updated hourly.');
  expect(info).toContain('Counts every computer.');
  t.renderer.destroy();
});

test('a solid button\'s shortcut reads on its fill in every colour tier (3:1 or more)', async () => {
  type Ink = { toInts(): number[] };
  const lum = (c: Ink): number => { const [r, g, b] = c.toInts().slice(0, 3).map((v) => { const x = v! / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const ratio = (a: Ink, b: Ink): number => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  try {
    for (const tier of ['truecolor', 'ansi256', 'ansi16'] as const) for (const theme of ['dark', 'light'] as const) for (const variant of ['primary', 'dangerSolid'] as const) {
      setColourTier(tier); setThemeMode(theme);
      // Not focused: a second button holds the focus, so the first shows its own fill.
      const t = await drawTest(<FocusRoot><Box dir="row" gap={2}><Button variant="ghost">x</Button><Button variant={variant} shortcut="Mod+S">Save</Button></Box></FocusRoot>, { width: 40, height: 2 });
      await t.settle();
      const spans = (t.captureSpans().lines[0] as unknown as { spans: { text: string; fg: Ink; bg: Ink }[] }).spans;
      t.renderer.destroy();
      const hint = spans.find((sp) => sp.text.includes('Ctrl+S'));
      expect(hint).toBeDefined();
      expect([tier, theme, variant, ratio(hint!.fg, hint!.bg) >= 3]).toEqual([tier, theme, variant, true]);
    }
  } finally { setColourTier('truecolor'); setThemeMode('dark'); }
});


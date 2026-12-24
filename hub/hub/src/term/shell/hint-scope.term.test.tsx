// The status line names the keys of what gets them (hintScope.ts). It said "Tab move · Enter open · Ctrl+K commands ·
// ? keys · q quit" (or "Typing · Esc leaves the field · Ctrl+K commands") under every dialog, drawer, menu and the
// palette, though the open layer takes every key: Ctrl+K, `?` and `q` did nothing there, and Esc closed the dialog
// rather than leaving the field. Now a layer's own registration is the line; a layer with none gets the neutral modal
// line, which names none of the page's keys. With no layer the line is as before.
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { useState } from 'react';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { OtpField } from '../../kit/forms/OtpField';
import { SecretInput } from '../../kit/forms/Secret';
import { drawTest, type TestTerm } from '../prim/testing';
import { useRenderer } from '../prim/engine';
import { Box, FocusRoot, Pressable, Text } from '../prim';
import { Layer, OverlayHost, topKeySource, useLayerCount } from '../prim/Overlay';
import { hintFor, hintWords, joinHint, useHintVersion, useKeyHint, useKeySource, type KeyHint } from '../prim/hintScope';
import { act, getByRole, semanticsOf } from '../prim/semantics';
import { useTypingNow } from './TermShell';

setDefaultTimeout(120_000);

let s: PageSession | null = null;
let t: TestTerm | null = null;
afterEach(async () => { s?.close(); s = null; await t?.dispose(); t = null; });

/** The screen's last row (the frame may end with a line break). */
const lastRow = (f: string): string => f.split('\n').filter((l, i, a) => i < a.length - 1 || l !== '').at(-1) ?? '';
const PAGE_KEYS = 'Tab move · Enter open · Ctrl+K commands · ? keys · q quit';

test('no layer: the page line, unchanged', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  expect(lastRow(await s.settle())).toContain(PAGE_KEYS);
});

// The top bar went on offering "Ctrl+K commands · ? keys" over an open layer, and in a text field, where `?` types a
// question mark: one screen said two opposite things. Its cells stay empty then, so nothing beside them moves.
const TOP_HINT = 'Ctrl+K commands · ? keys';
const topRow = (f: string): string => f.split('\n')[0] ?? '';
for (const [cols, rows, hint] of [[120, 40, TOP_HINT], [80, 24, '^K · ?']] as const) {
  test(`the top bar's hint at ${cols}x${rows}: gone while a layer takes the keys, back when it closes, and nothing beside it moves`, async () => {
    s = await renderPage({ page: 'keys', cols, rows });
    const before = topRow(await s.settle());
    expect(before).toContain(hint);
    for (const open of [() => s!.keys.press('k', { ctrl: true }), () => s!.keys.type('?')]) {
      await open();
      const f = await s.settle();
      expect(topRow(f), f).not.toContain(hint);
      expect(topRow(f).trimEnd()).toBe(before.slice(0, before.indexOf(hint)).trimEnd());
      await s.keys.press('escape');
      expect(topRow(await s.settle())).toBe(before);
    }
  });
}

test('the top bar\'s hint: gone while a text field has the focus', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  expect(topRow(await s.settle())).toContain(TOP_HINT);
  await s.keys.type('/');
  const f = await s.settle();
  expect(lastRow(f), f).toContain('Typing');
  expect(topRow(f), f).not.toContain('Ctrl+K');
  expect(topRow(f)).not.toContain('? keys');
});

// A masked field is drawn here, with no engine editor: the engine's focus says nothing about it, and the bar offered `?`
// while `?` was typed into a key. The top bar and the status line both ask useTypingNow.
function TypingProbe(): React.ReactElement {
  return <Text>{useTypingNow() ? '[typing]' : '[keys]'}</Text>;
}
test('a field with no engine editor is typing too: a masked key, one of several rows, a one-time code; not the button after them', async () => {
  const none = (): void => {};
  t = await drawTest(
    <FocusRoot>
      <OverlayHost>
        <Box dir="column">
          <TypingProbe />
          <SecretInput label="Key" value="" onChange={none} />
          <SecretInput label="Long key" multiline value="" onChange={none} />
          <OtpField label="Code" value="" onChange={none} />
          <Pressable onPress={none} sem={{ name: 'Done' }}><Text>Done</Text></Pressable>
        </Box>
      </OverlayHost>
    </FocusRoot>,
    { width: 60, height: 30 },
  );
  expect(await t.settle()).toContain('[keys]');
  const focus = async (role: 'textbox' | 'button', name: string): Promise<string> => {
    act(getByRole(semanticsOf(t!.renderer as never), role, { name }), 'focus');
    return t!.settle();
  };
  for (const name of ['Key', 'Long key', 'Code']) {
    expect([name, (await focus('textbox', name)).includes('[typing]')]).toEqual([name, true]);
    expect([name, (await focus('button', 'Done')).includes('[keys]')]).toEqual([name, true]);
  }
});

test('the palette promises Ctrl+K nowhere: there it closes the palette, and under another layer it does nothing', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  const f = await s.settle();
  expect(f).toContain('Command palette');
  expect(f, f).toContain('↑↓ choose · Enter run · Esc close');
  expect(f).not.toContain('Ctrl+K');
});

test('the palette: its own keys on the status line, none of the page\'s', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  const f = await s.settle();
  expect(f).toContain('Command palette');
  const row = lastRow(f);
  expect(row, f).toContain('↑↓ choose · Enter run · Esc close');
  expect(row).not.toContain('q quit');
  expect(row).not.toContain('? keys');
  await s.keys.press('escape');
  expect(lastRow(await s.settle())).toContain(PAGE_KEYS);
});

test('the palette with no rows: no "choose" or "Enter run" on the status line (both would do nothing)', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.press('k', { ctrl: true });
  await s.settle();
  await s.keys.type('zqxjzqxj');
  const f = await s.settle();
  expect(f).toContain('No matching commands');
  const row = lastRow(f);
  expect(row, f).not.toContain('choose');
  expect(row, f).not.toContain('Enter run');
  expect(row, f).not.toContain('q quit');
});

test('the ? sheet: "Esc or ? closes" on the status line', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.type('?');
  const f = await s.settle();
  expect(f).toContain('Keyboard shortcuts');
  expect(lastRow(f), f).toContain('Esc or ? closes');
  expect(lastRow(f)).not.toContain('Ctrl+K');
});

test('a kit menu that registers nothing: the neutral modal line, never Ctrl+K, ? or q', async () => {
  s = await renderPage({ page: 'keys', cols: 120, rows: 40 });
  const before = await s.settle();
  // A row's actions trigger (⋯), clicked: the kit Menu opens on its popover layer.
  const lines = before.split('\n');
  const y = lines.findIndex((l) => l.includes('⋯'));
  expect(y, before).toBeGreaterThan(0);
  await s.click(lines[y]!.indexOf('⋯'), y);
  const f = await s.settle();
  expect(f, f).not.toEqual(before);
  const row = lastRow(f);
  // It promises no key: a kit menu closes on Tab, and some dialogs (Password changed) take no Esc.
  expect(row, f).toBe(' Page shortcuts paused'.padEnd(row.length));
});

// The store itself: the newest active registration of a key source wins; a re-render keeps its place; an inactive
// one drops out; on the page the shell keeps its own keys after the words (TermShell StatusLine).
function Probe(): React.ReactElement {
  useHintVersion();
  const h = hintFor(useKeySource());
  return <Text>{h ? `[${joinHint(hintWords(h, false))}]` : '[none]'}</Text>;
}
function Reg({ hint, active }: { hint: KeyHint | null; active?: boolean }): null {
  useKeyHint(hint, active);
  return null;
}
let setA: (v: { words: string; active: boolean }) => void = () => {};
function A(): React.ReactElement | null {
  const [v, set] = useState({ words: 'A move', active: true });
  setA = set;
  return <Reg hint={{ keys: [v.words] }} active={v.active} />;
}
let setB: (v: boolean) => void = () => {};
function B(): React.ReactElement | null {
  const [on, set] = useState(true);
  setB = set;
  return on ? <Reg hint={{ keys: ['B one', 'B two'] }} /> : null;
}

// The status line's own reading (TermShell StatusLine): while a trapping layer is open, the top layer's hint; else the
// page's. A layer under a newer one, and a layer that just closed, must never be what it says.
function LineProbe(): React.ReactElement {
  useHintVersion();
  const renderer = useRenderer();
  const page = useKeySource();
  const covered = useLayerCount({ trapping: true }) > 0;
  const h = covered ? hintFor(topKeySource(renderer)) : hintFor(page);
  return <Text>{h ? `[${joinHint(hintWords(h, false))}]` : covered ? '[neutral]' : '[page]'}</Text>;
}
let setOpen: (v: { lower: boolean; upper: boolean }) => void = () => {};
function TwoLayers(): React.ReactElement {
  const [v, set] = useState({ lower: false, upper: false });
  setOpen = set;
  return (
    <Box dir="column">
      <LineProbe />
      <Layer open={v.lower} kind="modal" place={{ at: 'center', width: 30 }}><Reg hint={{ keys: ['Lower close'] }} /><Text>lower</Text></Layer>
      <Layer open={v.upper} kind="modal" place={{ at: 'center', width: 20 }}><Text>upper</Text></Layer>
    </Box>
  );
}

test('a layer that is not on top never shows its hint: under a newer layer, and once it closed', async () => {
  t = await drawTest(<FocusRoot><OverlayHost><TwoLayers /></OverlayHost></FocusRoot>, { width: 60, height: 12 });
  expect(await t.settle()).toContain('[page]');
  setOpen({ lower: true, upper: false });
  expect(await t.settle()).toContain('[Lower close]');
  // A newer layer that registers nothing opens over it: the neutral line, not the lower layer's words.
  setOpen({ lower: true, upper: true });
  let f = await t.settle();
  expect(f, f).toContain('[neutral]');
  expect(f).not.toContain('Lower close]');
  // The newer one closes: the lower layer is on top again and its words are back.
  setOpen({ lower: true, upper: false });
  expect(await t.settle()).toContain('[Lower close]');
  // The lower one closes too: the page's line, its words gone with it.
  setOpen({ lower: false, upper: false });
  f = await t.settle();
  expect(f, f).toContain('[page]');
  expect(f).not.toContain('Lower close]');
});

test('hintScope: newest active wins, words change in place, inactive and unmounted drop out', async () => {
  t = await drawTest(<Box dir="column"><A /><B /><Probe /></Box>, { width: 40, height: 3 });
  expect(await t.settle()).toContain('[B one · B two]');
  // A's words change: B, registered after A, stays on top.
  setA({ words: 'A moved', active: true });
  expect(await t.settle()).toContain('[B one · B two]');
  setB(false);
  expect(await t.settle()).toContain('[A moved]');
  setA({ words: 'A moved', active: false });
  expect(await t.settle()).toContain('[none]');
  // B mounts again (the newest), then A turns active again: now A is the newest.
  setB(true);
  expect(await t.settle()).toContain('[B one · B two]');
  setA({ words: 'A back', active: true });
  expect(await t.settle()).toContain('[A back]');
});

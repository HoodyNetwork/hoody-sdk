// The entered Ask pane's keys on the status line (S1, AskDock.tsx DockHint). Entered, the pane takes the keys as a
// layer does, so the line had the neutral "Esc close", but Esc there goes back to the page and only Alt+J closes.
// Now the pane names its own keys; once left (Esc), the page's line is back.
import { afterAll, beforeAll, expect, setDefaultTimeout, test } from 'bun:test';
import { useState } from 'react';
import type { PageManifest } from '@kit/page';
import { useAskDock } from '@kit/ask';
import { queryClient } from '@core';
import { discoverPages, visiblePages } from '../../app/pages';
import { fixtureBoot } from '../app/boot';
import { beginTermSession, type TermSession } from '../env/session';
import type { TermBoot } from '../app/lifecycle';
import { createTermApp } from '../app/App';
import { provideAskDock } from './AskDock';
import { drawTest, type TestTerm } from '../prim/testing';
import { Box, Text, TextInput, setColourTier } from '../prim';
import { Pressable } from '../prim/kit';
import tsh from './strings.en.json';

setDefaultTimeout(60_000);

let pages: readonly PageManifest[] = [];
let session: TermSession | null = null;
let boot: TermBoot | null = null;
let t: TestTerm | null = null;
let unprovide: (() => void) | null = null;

function StandIn() {
  const [v, setV] = useState('');
  return (
    <Box dir="column">
      <Text>DOCK-STAND-IN</Text>
      <TextInput value={v} onChange={setV} sem={{ role: 'textbox', name: 'Ask field' }} />
      <Pressable onPress={() => {}}><Text>Send</Text></Pressable>
    </Box>
  );
}
let closeDock: (() => void) | null = null;
function DockCloser() { const d = useAskDock(); closeDock = d.close; return null; }

beforeAll(async () => {
  setColourTier('truecolor');
  pages = visiblePages(discoverPages().pages, { preview: true, only: '*', fixtures: false });
  session = beginTermSession();
  boot = fixtureBoot({ pageIds: pages.map((p) => p.id), page: 'schedules', fx: null });
  await boot.start(session, () => {});
  unprovide = provideAskDock(() => <StandIn />);
});
afterAll(async () => {
  closeDock?.();
  await t?.dispose();
  unprovide?.();
  await boot?.dispose('term-quit');
  session?.end();
});

async function until(ok: (f: string) => boolean, ms = 4000): Promise<string> {
  const end = performance.now() + ms;
  let f = await t!.settle();
  while (!ok(f) && performance.now() < end) { await new Promise((r) => setTimeout(r, 30)); f = await t!.settle(); }
  return f;
}
const lastRow = (f: string): string => f.split('\n').filter((l, i, a) => i < a.length - 1 || l !== '').at(-1) ?? '';

test('the entered pane names its own keys; Esc gives the page its line back', async () => {
  const app = createTermApp({ pages, queryClient, path: '/schedules', onQuit: () => {} });
  t = await drawTest(<>{app.element}<DockCloser /></>, { width: 140, height: 40 });
  closeDock?.();
  await until((f) => f.includes('HOODY') && !f.includes('Loading…'));
  t.mockInput.pressKey('j', { meta: true });
  let f = await until((x) => x.includes('DOCK-STAND-IN') && lastRow(x).includes(tsh['dock.hintTyping']));
  // The focus is in the stand-in's field: the typing words, never the neutral "Esc close" or the page's keys.
  expect(lastRow(f), f).toContain(tsh['dock.hintTyping']);
  // The composer takes Ctrl+K itself while typing: the line never offers it there.
  expect(lastRow(f)).not.toContain('Ctrl+K');
  expect(lastRow(f)).not.toContain('Esc close');
  expect(lastRow(f)).not.toContain('? keys');
  // Tab to the pane's button (no field): the pane's own keys, Esc named as going back to the page.
  t.mockInput.pressTab();
  f = await until((x) => lastRow(x).includes(tsh['dock.hint']));
  expect(lastRow(f), f).toContain(tsh['dock.hint']);
  // Shift+Tab back into the field, then Esc out of the pane.
  t.mockInput.pressTab({ shift: true });
  await until((x) => lastRow(x).includes(tsh['dock.hintTyping']));
  t.mockInput.pressEscape();
  f = await until((x) => lastRow(x).includes('Ctrl+K commands'));
  expect(lastRow(f), f).toContain('Ctrl+K commands');
  expect(lastRow(f)).not.toContain('Alt+J close');
  expect(f).toContain('DOCK-STAND-IN');
});

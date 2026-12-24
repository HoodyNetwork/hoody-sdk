// Shortcut lists in the terminal name each key plainly (HA extra, Guide's key table). The kit ShortcutTable put every
// key in brackets, so the sidebar's `[` read as a broken box ("[[]") and Ctrl+[ as "[Ctrl+[]". A key is now bold with
// no brackets, as the `?` sheet and Home's Shortcuts card draw it. And below the sidebar's width `[` opens the list of
// pages as a menu, so the lists say that there, not "Expand or collapse the sidebar".
import { afterEach, expect, setDefaultTimeout, test } from 'bun:test';
import { drawTest, type TestTerm } from '../term/prim/testing';
import { renderPage, type PageSession } from '../../scripts/term/render';
import { ShortcutTable } from '../kit/data/Ledger.term';
import sh from './strings.en.json';
import tsh from '../term/shell/strings.en.json';

setDefaultTimeout(120_000);

let t: TestTerm | null = null;
let s: PageSession | null = null;
afterEach(async () => { await t?.dispose(); t = null; s?.close(); s = null; });

test('ShortcutTable: keys without brackets, `[` and Ctrl+[ read as themselves', async () => {
  t = await drawTest(<ShortcutTable label="Shortcuts" groups={[{ id: 'g', rows: [{ keys: ['['], label: 'Sidebar' }, { keys: ['Ctrl+['], label: 'Esc' }, { keys: ['g h'], label: 'Home' }] }]} />, { width: 60, height: 6 });
  const f = await t.settle();
  expect(f).not.toContain('[[]');
  expect(f).not.toContain('[Ctrl+[]');
  const row = (label: string) => f.split('\n').find((l) => l.includes(label)) ?? '';
  expect(row('Sidebar').trimStart().startsWith('[ ')).toBe(true);
  expect(row('Esc').trimStart().startsWith('Ctrl+[ ')).toBe(true);
  expect(row('Home').trimStart().startsWith('g h ')).toBe(true);
});

for (const [cols, rows, want] of [[80, 24, tsh['keys.sidebarCompact']], [120, 40, sh['keys.sidebar']]] as const) {
  test(`the ? sheet at ${cols}x${rows} names what [ does there`, async () => {
    s = await renderPage({ page: 'notes', cols, rows });
    await s.settle();
    await s.keys.type('?');
    let f = await s.settle();
    // The row may be below the sheet's first screen: scroll until it shows.
    for (let i = 0; i < 12 && !f.includes(want.slice(0, 20)); i++) { await s.keys.press('pagedown'); f = await s.settle(); }
    expect(f, f).toContain(want.slice(0, 20));
  });
}

test('the ? sheet says what the sign after a link means', async () => {
  s = await renderPage({ page: 'notes', cols: 120, rows: 40 });
  await s.settle();
  await s.keys.type('?');
  let f = await s.settle();
  for (let i = 0; i < 12 && !f.includes(tsh['keys.outside']); i++) { await s.keys.press('pagedown'); f = await s.settle(); }
  expect(f.split('\n').find((l) => l.includes(tsh['keys.outside'])) ?? '', f).toMatch(/⇗ +Marks a link/);
});

// Account > Remove all local data, in the terminal, while changes and a question still wait: the confirm names each of them in
// whole words. Their list stands beside an icon; a stack in a row keeps its words' own width there, and the longest line was
// cut at the dialog's edge ("1 question to the assistant still waiting for an").
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';
import { makeT } from '@kit/strings';
import web from './strings.en.json';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });
const t = makeT(web);
/** The dialog's own words as one line: the columns between its two borders, without the page behind it. */
function words(): string {
  const rows = s!.frame.split('\n');
  const head = rows.find((l) => l.includes('Esc ×')) ?? '';
  const from = head.lastIndexOf('│', head.indexOf('!')) + 1;
  const to = head.indexOf('│', head.indexOf('Esc ×'));
  return rows.map((l) => l.slice(from, to).replace(/[█▀▄]/g, ' ')).join(' ').replace(/\s+/g, ' ');
}

for (const [cols, rows] of [[80, 24], [120, 40]] as const) {
  test(`${cols}x${rows}: every waiting item is said to its end`, async () => {
    s = await renderPage({ page: 'account', fx: 'wipe-items', cols, rows, path: '/account?sheet=wipe' });
    await s.settle();
    // A terminal has no browser: the kit says "device" there.
    const lines = [t('w.itemsTitle').replace('browser', 'device'), t('w.held', { count: 2, page: t('w.page.computers') }), t('w.held', { count: 1, page: t('w.page.other') }), t('w.asks', { count: 1 })];
    const seen = new Set<string>();
    // At 80x24 the body scrolls: the keyboard goes through the dialog, and what each stop shows is read.
    for (let i = 0; i < 24 && seen.size < lines.length; i++) {
      const f = words();
      for (const l of lines) if (f.includes(l)) seen.add(l);
      if (seen.size < lines.length) { await s.keys.press('tab'); await s.settle(); }
    }
    expect([...seen].sort(), s.frame).toEqual([...lines].sort());
    expect(s.failures).toEqual([]);
  }, 240_000);
}

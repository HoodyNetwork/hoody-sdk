// The chat list in a terminal: every title starts in the same column, a chat that needs the person carries "!", and the
// way to a new chat is one line with its arrow.
import { afterEach, expect, test } from 'bun:test';
import { renderPage, type PageSession } from '../../../scripts/term/render';

let s: PageSession | null = null;
afterEach(() => { s?.close(); s = null; });

for (const cols of [80, 120]) {
  test(`${cols} columns: titles in one column, a sign for the state, the arrow on the ask's line`, async () => {
    s = await renderPage({ page: 'ai', path: '/ai', cols, rows: 40 });
    await s.settle();
    const rows = s.frame.split('\n');
    const row = (title: string) => rows.find((l) => l.includes(title)) ?? '';
    const waits = row('Deploy the staging site');
    const done = row('Review the release notes');
    expect(waits).not.toBe('');
    expect(done).not.toBe('');
    expect(waits.indexOf('Deploy the staging site')).toBe(done.indexOf('Review the release notes'));
    expect(waits.slice(0, waits.indexOf('Deploy the staging site')).trimEnd().endsWith('!')).toBe(true);
    expect(rows.some((l) => /describe a task….*→/.test(l))).toBe(true);
    expect(rows.some((l) => /^[\s│]*→\s*$/.test(l))).toBe(false);
  }, 240_000);
}

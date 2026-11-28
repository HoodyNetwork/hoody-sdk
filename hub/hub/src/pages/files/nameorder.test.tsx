// Vitest: the Files folder lists names in the kit's one natural order (compareNatural, the order the file chooser and the
// tables use): numbered names go by value, so file-2 comes before file-10, folders still first.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { addFile, resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const FIRST = { timeout: 30_000 } as const;
const ADA = `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}`;

beforeAll(async () => {
  await import('./view');
}, 120_000);
beforeEach(() => resetFiles());

describe('Files name order', () => {
  it('orders numbered names by their value, as the file chooser does', async () => {
    for (const n of ['file-10.txt', 'file-2.txt', 'file-1.txt']) addFile(`/home/ada/${n}`);
    await renderPage(page, { path: ADA });
    const pane = await screen.findByRole('region', { name: strings['pane.a'] }, FIRST);
    const table = await within(pane).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) }, FIRST);
    await within(table).findByRole('row', { name: /file-10\.txt/ }, FIRST);
    const rows = within(table).getAllByRole('row').map((r) => r.textContent ?? '');
    const names = rows.map((s) => /file-\d+\.txt/.exec(s)?.[0]).filter(Boolean);
    expect(names).toEqual(['file-1.txt', 'file-2.txt', 'file-10.txt']);
    // Folders still come first (the default kind sort over the named order).
    const firstFile = rows.findIndex((s) => /file-1\.txt/.test(s));
    expect(rows.findIndex((s) => /\bprojects\b/.test(s))).toBeLessThan(firstFile);
  }, 60_000);
});

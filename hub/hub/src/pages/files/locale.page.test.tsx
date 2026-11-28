// Vitest: Files shows numbers and orders names in the Hub's language, not the browser's. Under Turkish, where "ç" is a
// letter of its own after "c" and thousands group with ".", the folder lists cb.txt before ça.txt (English puts ça.txt
// first) and the copy walk's limit reads 2.000 (AGENTS.md "Never ask the browser for the locale").
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import { installLanguage } from '@kit/lang';
import { addFile, resetFiles } from './fixtures';
import page from './page';
import strings from './strings.en.json';
import { WALK_MAX_ENTRIES } from './tree';
import { walkRefusal } from './Transfer.pure';

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');
const FIRST = { timeout: 30_000 } as const;
const ADA = `/files?a=atlas.00a1&ap=${encodeURIComponent('/home/ada')}`;

beforeAll(async () => {
  await import('./view');
}, 120_000);
beforeEach(() => { resetFiles(); installLanguage('tr', {}, ['tr']); });
afterEach(() => installLanguage('en', null, []));

describe('Files in the Hub language', () => {
  it('orders the folder by the Hub language', async () => {
    addFile('/home/ada/cb.txt');
    addFile('/home/ada/ça.txt');
    await renderPage(page, { path: ADA });
    const pane = await screen.findByRole('region', { name: strings['pane.a'] }, FIRST);
    const table = await within(pane).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) }, FIRST);
    await within(table).findByRole('row', { name: /cb\.txt/ }, FIRST);
    const names = within(table).getAllByRole('row').map((r) => r.textContent ?? '').filter((s) => /cb\.txt|ça\.txt/.test(s));
    expect(names.map((s) => (s.includes('cb.txt') ? 'cb' : 'ça'))).toEqual(['cb', 'ça']);
  }, 60_000);

  it('writes the copy walk limit with the Hub language grouping', () => {
    let entries = '';
    walkRefusal((_k, v) => { entries = v.entries ?? ''; return ''; }, { state: 'refused', why: 'big' } as Parameters<typeof walkRefusal>[1], 'x');
    expect(entries).toBe(WALK_MAX_ENTRIES.toLocaleString('tr'));
    expect(entries).not.toBe(WALK_MAX_ENTRIES.toLocaleString('en'));
  });
});

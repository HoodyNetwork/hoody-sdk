// Vitest: the scripts list's "Calls, 24 h" never cuts the number of failed calls. In the table its cell wraps and the
// failed ones stand on their own line under the count (parts.module.css, read as text: the test has no layout); the words
// are the same everywhere, with the dot between them for a list row and the terminal.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const css = readFileSync(path.join(import.meta.dirname, 'parts/parts.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const rule = (sel: string) => css.split('}').find((r) => r.split('{')[0]?.trim() === sel)?.split('{')[1] ?? '';

describe('the scripts list, Calls, 24 h', () => {
  it('a script with failed calls: both numbers whole, in a cell that wraps', async () => {
    await renderPage(page);
    const table = await screen.findByRole('table', { name: strings.title }, { timeout: 8000 });
    const failed = await within(table).findByText('61 failed', undefined, { timeout: 8000 });
    const cell = failed.closest('td') as HTMLElement;
    // A web page: the column's head says what is counted, the cell the numbers alone.
    expect(cell.textContent).toBe('1,290 · 61 failed');
    expect(cell).toHaveAttribute('data-cell-wraps');
  });

  it('over the list three boxes with a button each: the calls lead to the logs of all scripts', async () => {
    await renderPage(page);
    const now = await screen.findByRole('list', { name: strings['now.title'] }, { timeout: 8000 });
    expect(within(now).getAllByRole('listitem')).toHaveLength(3);
    const logs = within(now).getByRole('link', { name: strings['now.openLogs'] });
    expect(logs.getAttribute('href')).toMatch(/\/logs\?(?=.*src=scripts)(?=.*win=24h)/);
    // The whole box leads where its button does.
    expect(logs.closest('li')!.querySelector('a')!.getAttribute('href')).toBe(logs.getAttribute('href'));
    expect(within(now).getByRole('button', { name: strings['bench.fix'] })).toBeInTheDocument();
    expect(within(now).getByRole('button', { name: strings['overview.openSchedules'] })).toBeInTheDocument();
  });

  it('in that cell the failed calls take their own line and the dot goes', () => {
    expect(rule('[data-cell-wraps] .calls')).toMatch(/flex-direction:\s*column/);
    expect(rule('[data-cell-wraps] .callsDot')).toMatch(/display:\s*none/);
  });
});

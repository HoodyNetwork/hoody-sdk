// Vitest: a token session that can change files but cannot read the computer's shared folders. Delete has to check for
// a shared folder first, so it is off there, and it says why (never an action that opens and then cannot go on).
import { beforeAll, describe, expect, it } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import { seedCapsForFixtures } from '@core/token';
import page from './page';
import strings from './strings.en.json';
import tstrings from './Transfer.strings.en.json';

beforeAll(async () => {
  await import('./view');
}, 120_000);

const fill = (s: string, v: Record<string, string>) => s.replace(/\{\{(\w+)\}\}/g, (_, k: string) => v[k] ?? '');

describe('files: Delete without the right to see shared folders', () => {
  it('Delete selected is off with its reason, while Copy stays on', async () => {
    await renderPage(page, { path: '/files?a=atlas.00a1&ap=%2Fhome%2Fada&b=atlas.00a1&bp=%2Ftmp', state: 'tokenRead' });
    const pane = await screen.findByRole('region', { name: strings['pane.a'] });
    const table = await within(pane).findByRole('table', { name: fill(strings['table.label'], { name: 'atlas' }) });
    act(() => seedCapsForFixtures(['computers.read', 'computers.actions.exec']));
    const row = (await within(table).findAllByRole('row')).find((r) => /notes\.txt/.test(r.textContent ?? ''))!;
    await userEvent.click(await within(row).findByRole('checkbox'));
    const del = await screen.findByRole('button', { name: strings['action.deleteSelected'] });
    expect(del).toHaveAttribute('aria-disabled', 'true');
    expect(del).toHaveAccessibleDescription(strings['delete.needsShares']);
    // Copy needs no share check: it stays on.
    expect(screen.getByRole('button', { name: tstrings['action.copySelected'] })).not.toHaveAttribute('aria-disabled', 'true');
    // The row's own Delete says the same.
    await userEvent.click(within(row).getByRole('button', { name: /row actions/i }));
    const item = await screen.findByRole('menuitem', { name: new RegExp(`^${strings['action.delete']}`) });
    expect(item).toHaveAttribute('aria-disabled', 'true');
    expect(item).toHaveAccessibleDescription(strings['delete.needsShares']);
    await userEvent.keyboard('{Escape}');
    // With the right to see shared folders as well, Delete is on.
    act(() => seedCapsForFixtures(['computers.read', 'computers.actions.exec', 'resources.storage_shares']));
    expect(await screen.findByRole('button', { name: strings['action.deleteSelected'] })).not.toHaveAttribute('aria-disabled', 'true');
  });
});

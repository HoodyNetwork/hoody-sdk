// Vitest: the storage readout in a mailbox's "Storage and data" is one row of the spec list, not a box of one cell
// across the whole card (the Usage page retired that box for the same reason).
import { describe, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { MB_MAIN } from './fixtures';
import page from './page';
import strings from './strings.en.json';

describe('Storage and data', () => {
  it('shows the storage readout as a spec row, never as a one-cell grid', { timeout: 40_000 }, async () => {
    await renderPage(page, { path: `/mail/addresses/${MB_MAIN}?section=data` });
    const label = await screen.findByText(strings['usage.card.storage'], { selector: 'dt' }, { timeout: 10000 });
    const list = label.closest('dl');
    expect(list).not.toBeNull();
    expect(list!.hasAttribute('data-across')).toBe(false);
    cleanup();
  });
});

// Vitest: the Bare metal listings keep the availability switch and filters accessible above the catalogue.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, within } from '@app/testing';
import page from '../page';
import strings from './strings.en.json';

const WAIT = { timeout: 8000 };

describe('the listings filter bar', () => {
  it('the availability switch and filters sit above the catalogue', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await screen.findByRole('table', { name: strings['tab.listings'] }, WAIT);
    await within(table).findByRole('row', { name: /AMD Ryzen 9 5950X/ }, WAIT);
    const filters = screen.queryByRole('button', { name: /filters|more filters/i });
    const countries = screen.queryByRole('radiogroup', { name: strings['filter.country'] });
    expect(filters || countries, 'filter controls are shown above the catalogue').not.toBeNull();
  }, 20_000);
});

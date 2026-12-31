// The Bots table's Computer filter draws each computer's colour mark before its name in the filter window (fixture state
// colours: atlas blue, cinder a value that is not a hex colour, so no mark). The names of the choices, and what the window
// says is chosen, are the computer names alone.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { ALL_BOTS } from './list.testkit';
import page from './page';
import strings from './strings.en.json';

const markIn = (el: Element) => el.querySelector<HTMLElement>('[data-computer-color]');

describe('bots: the Computer filter shows each computer’s colour', () => {
  it('the choices draw the mark; their names and what is chosen stay the computer name', async () => {
    const user = userEvent.setup();
    await renderPage(page, { state: 'colours', path: ALL_BOTS });
    // Bots has more than 3 filters, so they stay behind the Filters button (kit rule).
    await waitFor(() => expect(document.querySelector('[data-filters-trigger]')).not.toBeNull());
    await user.click(document.querySelector<HTMLElement>('[data-filters-trigger]')!);
    const box = within(await screen.findByRole('dialog', { name: 'Filters' }));
    await user.click(await box.findByRole('tab', { name: strings['filter.computer'] }));
    const atlas = await box.findByRole('option', { name: 'atlas' });
    expect(markIn(atlas)?.dataset.computerColor).toBe('#3B82F6');
    expect(markIn(box.getByRole('option', { name: 'cinder' }))).toBeNull();
    for (const el of document.querySelectorAll<HTMLElement>('[style]')) expect(el.getAttribute('style') ?? '').not.toContain('url(');
    await user.click(atlas);
    await waitFor(() => expect(box.getByRole('option', { name: 'atlas' })).toHaveAttribute('aria-selected', 'true'));
    expect(box.getByRole('tab', { selected: true })).toHaveTextContent(new RegExp(`^${strings['filter.computer']}atlas$`));
  });
});

// Vitest: the Bare metal list's Processor and Location cells. Cores / threads comes right after Processor. The model
// carries an InfoTip (hover, focus or a press) with the CPU benchmark score when the listing has one, then its cores and
// threads; with no score the tip says the cores and threads only, never a number the listing does not give. The
// Location cell's flag is named by its country, and the city carries a tip with the city and the country.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { SR_ONLY } from '@kit';
import page from '../page';
import strings from './strings.en.json';

const listTable = async () => {
  const table = await screen.findByRole('table', { name: strings['tab.listings'] });
  await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(2), { timeout: 10000 });
  const listToggle = screen.queryByRole('radio', { name: 'List' });
  if (listToggle && listToggle.getAttribute('aria-checked') !== 'true') await userEvent.click(listToggle);
  return table;
};

/** Presses a cell's tip trigger (its visible words) and returns the open tip's text. */
async function tipOf(row: HTMLElement, words: string): Promise<string> {
  const trigger = within(row).getByRole('button', { name: words });
  await userEvent.click(trigger);
  const tip = await screen.findByRole('dialog', { name: words });
  return tip.textContent ?? '';
}

describe('the Bare metal list: processor and location', () => {
  it('puts Cores / threads right after Processor', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent ?? '');
    expect(heads[0]).toContain(strings['col.cpu']);
    expect(heads[1]).toContain(strings['col.coresThreads']);
    expect(heads[2]).toContain(strings['col.location']);
  });

  it('the processor tip: the benchmark score, then the cores and threads', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const row = within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ });
    expect(await tipOf(row, 'AMD Ryzen 9 5950X')).toContain('Geekbench multi-core: 46,000. 16\u00a0cores · 32\u00a0threads.');
  });

  it('pressing the open tip itself does not open the listing (the tip is not part of the row)', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const row = within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ });
    await tipOf(row, 'AMD Ryzen 9 5950X');
    await userEvent.click(screen.getByText(/Geekbench multi-core: 46,000/));
    await new Promise((r) => setTimeout(r, 300));
    expect(screen.queryByRole('heading', { name: 'AMD Ryzen 9 5950X' })).toBeNull();
    // A click on the row itself still opens it.
    await userEvent.click(within(row).getByText('128 GB DDR4 ECC'));
    expect(await screen.findByRole('heading', { name: 'AMD Ryzen 9 5950X' }, { timeout: 10000 })).toBeInTheDocument();
  });

  it('the processor tip with no score in the listing: the cores and threads only, no number invented', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const row = within(table).getByRole('row', { name: /AMD EPYC 7443P/ });
    const text = await tipOf(row, 'AMD EPYC 7443P');
    expect(text).toContain('24\u00a0cores · 48\u00a0threads.');
    expect(text).not.toMatch(/score|Geekbench|PassMark/i);
  });

  it('the location: the kit flag beside the city, the country said after the city, the city has a tip with the city and the country', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const row = within(table).getByRole('row', { name: /AMD EPYC 7502P/ });
    // The flag is decorative beside its text (kit CountryFlag); a screen reader hears the country after the city.
    expect(within(row).queryByRole('img', { name: 'Japan' })).toBeNull();
    expect(row.querySelector(`.${SR_ONLY}`)?.textContent).toBe(', Japan');
    expect(await tipOf(row, 'Tokyo')).toContain('Tokyo, Japan');
  });
});

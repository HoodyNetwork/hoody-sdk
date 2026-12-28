// Vitest: what the Bare metal list shows of each machine. The processor model names the row (the listing's server name
// says nothing about the machine and is left out of the list), the row's tags sit under the model, and the cores come
// with their threads. The port speed has its own column, an instant machine's delivery says "Instant", and a narrow
// table breaks the Cores / threads header onto two lines rather than drop it. The inspector is titled by the model too;
// the line under it says the place once and the delivery, never the server name.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../page';
import strings from './strings.en.json';

const listTable = async () => {
  const table = await screen.findByRole('table', { name: strings['tab.listings'] });
  await waitFor(() => expect(within(table).getAllByRole('row').length).toBeGreaterThan(2), { timeout: 10000 });
  const listToggle = screen.queryByRole('radio', { name: 'List' });
  if (listToggle && listToggle.getAttribute('aria-checked') !== 'true') await userEvent.click(listToggle);
  return table;
};

describe('the Bare metal list', () => {
  it('names each row by its processor, with no server name column', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const heads = within(table).getAllByRole('columnheader').map((h) => h.textContent ?? '');
    expect(heads[0]).toContain(strings['col.cpu']);
    expect(heads.filter((h) => h.includes(strings['col.cpu']))).toHaveLength(1);
    expect(heads.some((h) => /^Server\b/.test(h))).toBe(false);
    // The fixture names (Frankfurt L, Tokyo L) are the listings' server names: none is drawn in the list.
    expect(table.textContent).not.toMatch(/Frankfurt L|Tokyo L|Singapore M/);
    // The row's accessible name (built from its cells) starts with the model and carries the place and the price.
    const row = within(table).getByRole('row', { name: /^AMD Ryzen 9 5950X\b.*Falkenstein.*\$69 for 30 days/ });
    expect(row.textContent).toMatch(/^AMD Ryzen 9 5950X/);
  });

  it('keeps the tags (Featured, N left, Pre-order) in the processor cell', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const first = within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ });
    const cell = within(first).getByText('AMD Ryzen 9 5950X').closest('td, [role="cell"], [role="gridcell"]') as HTMLElement;
    expect(within(cell).getByText(strings['chip.featured'])).toBeInTheDocument();
    expect(within(cell).getByText(strings['chip.left'].replace('{{n}}', '2'))).toBeInTheDocument();
    const offer = within(table).getByRole('row', { name: /AMD EPYC 7443P/ });
    const offerCell = within(offer).getByText('AMD EPYC 7443P').closest('td, [role="cell"], [role="gridcell"]') as HTMLElement;
    expect(within(offerCell).getByText(strings['kind.offer'])).toBeInTheDocument();
  });

  it('shows cores and threads in one column', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    expect(within(table).getByRole('columnheader', { name: new RegExp(strings['col.coresThreads']) })).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ })).getByText('16 / 32')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Intel Core i5-13500/ })).getByText('4 / 8')).toBeInTheDocument();
  });

  it('lets the Cores / threads header break after "Cores /" and nowhere else', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const head = within(table).getByRole('columnheader', { name: strings['col.coresThreads'] });
    const kept = head.querySelector('[class*="thKeep"]');
    expect(kept?.textContent).toBe('Cores /');
    expect(head.className).toMatch(/thWraps/);
  });

  it('shows the port speed in its own column, in Mbit/s below 1 Gbit/s', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    expect(within(table).getByRole('columnheader', { name: strings['col.bandwidth'] })).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ })).getByText('1 Gbit/s')).toBeInTheDocument();
    expect(within(within(table).getByRole('row', { name: /Intel Xeon E-2288G/ })).getByText('500 Mbit/s')).toBeInTheDocument();
  });

  it('says Instant in the row for an instant machine, with no asterisk; the full words stay in the inspector', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const instant = within(table).getByRole('row', { name: /AMD Ryzen 9 5950X/ });
    expect(within(instant).getByText(strings['delivery.instant'])).toBeInTheDocument();
    expect(instant.textContent).not.toContain('*');
    expect(instant.textContent).not.toContain('Instant delivery');
    // A machine delivered later keeps its time.
    const later = within(table).getByRole('row', { name: /Intel Xeon E-2288G/ });
    expect(later.textContent).not.toContain('Instant');
    expect(within(later).getByText('2 h')).toBeInTheDocument();
  });
});

describe('the Bare metal inspector', () => {
  it('is titled by the processor; the line under it says the place once and the delivery, never the server name', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l01' });
    const heading = await screen.findByRole('heading', { name: 'AMD Ryzen 9 5950X' });
    const header = heading.closest('header') as HTMLElement;
    // The whole line: the place once, then the delivery.
    expect(within(header).getByText(/Falkenstein, Saxony, Germany · instant delivery\*$/)).toBeInTheDocument();
    expect(header.textContent?.match(/Germany/g)).toHaveLength(1);
    // The place is said once in the whole page: not again in the panel (the list says the city alone).
    expect(document.body.textContent?.split('Falkenstein, Saxony, Germany')).toHaveLength(2);
    expect(document.body.textContent?.split('Saxony')).toHaveLength(2);
    expect(header.textContent).not.toContain('Frankfurt L');
    expect(header.textContent).not.toContain('Example DC');
  });

  it('opens with the four-fact summary and says the cores once', async () => {
    await renderPage(page, { path: '/billing?view=servers&sel=l01' });
    const strip = await screen.findByLabelText(strings['detail.summary']);
    for (const label of [strings['stat.cpu'], strings['stat.memory'], strings['stat.storage'], strings['stat.bandwidth']]) expect(strip.textContent).toContain(label);
    expect(strip.textContent).toContain('16 / 32');
    // The place is the line under the title, not a box; the cores are not said again in the detail below.
    expect(strip.textContent).not.toContain('Falkenstein');
    const panel = strip.closest('[class*="detailBody"]') as HTMLElement;
    expect(panel.textContent).not.toMatch(/16\s+cores/);
    expect(panel.textContent?.split('16 / 32')).toHaveLength(2);
    // The total and the drives are each said once in the panel (the summary's Storage box).
    expect(panel.textContent?.split('1\u00a0TB')).toHaveLength(2);
    // The web's order: the summary, the order, then the detail's groups.
    const firstGroup = within(panel).getByText(strings['group.processor']);
    const order = within(panel).getByRole('heading', { name: strings['buy.title'] });
    expect(strip.compareDocumentPosition(order) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(order.compareDocumentPosition(firstGroup) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('finds a listing by its other model name, which is not shown', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    await userEvent.click(screen.getByRole('searchbox'));
    await userEvent.paste('Cascade Lake');
    await waitFor(() => expect(within(table).queryByRole('row', { name: /AMD Ryzen 9 5950X/ })).toBeNull());
    expect(within(table).getByRole('row', { name: /Intel Xeon Gold 6226R/ })).toBeInTheDocument();
    expect(table.textContent).not.toContain('Cascade Lake');
  });

  it('shows "N left" on a pre-order whose count is finite and small', async () => {
    await renderPage(page, { path: '/billing?view=servers' });
    const table = await listTable();
    const offer = within(table).getByRole('row', { name: /Intel Xeon E-2386G/ });
    expect(within(offer).getByText(strings['kind.offer'])).toBeInTheDocument();
    expect(within(offer).getByText(strings['chip.left'].replace('{{n}}', '2'))).toBeInTheDocument();
    // An unlimited pre-order (no count) has no chip.
    expect(within(within(table).getByRole('row', { name: /AMD EPYC 7443P/ })).queryByText(/left$/)).toBeNull();
  });
});

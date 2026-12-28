// Vitest: each web Server subscriptions row says what the server costs and when it renews: its plan, the renewal
// sentence ("Renews …", "Unpaid since …", "Paid until …, stops a day later"), the price and the auto-renew setting in words.
import { renderPage, screen, waitFor, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

/** A renewal sentence with its date ("Renews Dec 25, 2026"): the fixture dates move with the clock. */
const DATE = (lead: string) => new RegExp(`${lead}[A-Z][a-z]{2} \\d{1,2}, \\d{4}`);

/** The list row (a table row of the Server subscriptions list) whose text holds `name`. */
const rowOf = async (name: string) => {
  const list = await screen.findByRole('table', { name: strings['subs.heading'] }, { timeout: 10_000 });
  let row: HTMLElement | undefined;
  await waitFor(() => {
    row = within(list).getAllByRole('row').find((r) => r.textContent?.includes(name));
    expect(row).toBeDefined();
  }, { timeout: 10_000 });
  return row as HTMLElement;
};

describe('Server subscriptions rows on the web', () => {
  it('an active row shows its plan, "Renews …", its price and "Auto-renew on"', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    const row = await rowOf('Swift Otter');
    expect(row).toHaveTextContent('Plus');
    expect(row).toHaveTextContent(DATE('Renews '));
    expect(row).toHaveTextContent('$10.00/mo');
    // The column says what the switch is for; the switch says its state, and its name the server.
    expect(screen.getByRole('columnheader', { name: strings['col.renew'] })).toBeInTheDocument();
    const renew = within(row).getByRole('switch', { name: /Swift Otter/ });
    expect(renew).toBeChecked();
    expect(renew.closest('label')).toHaveTextContent(strings.on);
  });

  it('a row with auto-renew off says until when it is paid and that it stops a day later, with "Auto-renew off"', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    const row = await rowOf('Calm Falcon');
    expect(row).toHaveTextContent('Pro');
    expect(row).toHaveTextContent(new RegExp(`${DATE('Paid until ').source}, then stops a day later`));
    expect(row).toHaveTextContent('$25.00/mo');
    const renew = within(row).getByRole('switch', { name: /Calm Falcon/ });
    expect(renew).not.toBeChecked();
    expect(renew.closest('label')).toHaveTextContent(strings.off);
  });

  it('a held row says since when it is unpaid and its price, and no auto-renew setting it cannot use', async () => {
    await renderPage(page, { path: '/billing?view=wallet' });
    const row = await rowOf('Bright Lynx');
    expect(row).toHaveTextContent(DATE('Unpaid since '));
    expect(row).toHaveTextContent('$25.00/mo');
    expect(within(row).queryByRole('switch')).toBeNull();
  });
});

// Vitest: each server of Wallet & usage says what it costs and when it renews: its plan and price in the row, and once it is opened the renewal
// sentence ("Renews …", "Unpaid since …", "Paid until …, stops a day later"), the price and the auto-renew setting in words.
import { renderPage, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';
import { openedOf, renewOf, rowOf } from './yourServers.testing';

/** A renewal sentence with its date ("Renews Dec 25, 2026"): the fixture dates move with the clock. */
const DATE = (lead: string) => new RegExp(`${lead}[A-Z][a-z]{2} \\d{1,2}, \\d{4}`);

describe('Server subscriptions rows on the web', () => {
  it('an active row shows its plan, "Renews …", its price and "Auto-renew on"', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const row = await rowOf('Swift Otter');
    expect(row).toHaveTextContent('Plus');
    expect(row).toHaveTextContent('$10 a month');
    const part = await openedOf('Swift Otter');
    expect(part).toHaveTextContent(DATE('Renews '));
    // The label says what the switch is for, its name the server.
    expect((await renewOf('Swift Otter')).isOn).toBe(true);
    expect(within(part).getByRole('switch', { name: /Swift Otter/ }).closest('label')).toHaveTextContent(strings['col.renew']);
  });

  it('a row with auto-renew off says until when it is paid and that it stops a day later, with "Auto-renew off"', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const row = await rowOf('Calm Falcon');
    expect(row).toHaveTextContent('Pro');
    expect(row).toHaveTextContent('$25 a month');
    expect(await openedOf('Calm Falcon')).toHaveTextContent(new RegExp(`${DATE('Paid until ').source}, then stops a day later`));
    expect((await renewOf('Calm Falcon')).isOn).toBe(false);
  });

  it('a held row says since when it is unpaid and its price, and no auto-renew setting it cannot use', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const row = await rowOf('Bright Lynx');
    expect(row).toHaveTextContent('$25 a month');
    const part = await openedOf('Bright Lynx');
    expect(part).toHaveTextContent(DATE('Unpaid since '));
    expect(within(part).queryByRole('switch')).toBeNull();
  });
});

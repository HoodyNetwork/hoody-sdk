// "Your servers" on Wallet & usage: a machine that ends by itself says its end once, beside the button that extends it.
import { renderPage, screen, within } from '@app/testing';
import { describe, expect, it } from 'vitest';
import page from '../../page';
import strings from '../../strings.en.json';

describe('Your servers on Wallet & usage', () => {
  it('says the end of a rented machine once, that nothing is charged then, and what the next days cost', async () => {
    await renderPage(page, { state: 'many', path: '/billing?view=wallet' });
    const button = await screen.findByRole('button', { name: strings['servers.extendNamed'].replace('{{name}}', 'Tokyo Workshop') }, { timeout: 15_000 });
    const row = button.closest('li')!;
    expect(row.querySelectorAll('time')).toHaveLength(1);
    expect(within(row).getByText(strings['own.ends'])).toBeInTheDocument();
    expect(within(row).getByText(/^\$\d+(\.\d\d)? for 30 days$/)).toBeInTheDocument();
    expect(button).toHaveTextContent(strings['servers.extend']);
  });
});

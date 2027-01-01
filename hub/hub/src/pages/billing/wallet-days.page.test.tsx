// Vitest: several servers due on one day are one entry on the Wallet's line. Pressing it shows each with its price, pressing
// it again closes it, and the first the wallet cannot pay stands by itself.
import { renderPage, screen, userEvent, within } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';

/** The unpaid servers of the sample are deleted six days after the file was read, whatever today is; the page says that day in UTC. */
const day = new Date(Date.now() + 6 * 86_400_000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

it('one press shows the single servers of a day, another closes them', { timeout: 60000 }, async () => {
  await renderPage(page, { path: '/billing?view=wallet', state: 'many26' });
  const line = await screen.findByRole('list', { name: 'The next 60 days' }, { timeout: 20000 });
  // The date alone: the line's whole text runs on into "6 servers", and the date has its year only in another year than today's.
  const on = new RegExp(`^${day}(?!\\d)`);
  const jan4 = within(line).getAllByRole('listitem').filter((li) => on.test(li.querySelector('time')?.textContent ?? ''));
  expect(jan4.map((li) => within(li).queryByRole('button')?.textContent ?? 'alone')).toEqual(['alone', 'alone', '6 servers']);
  expect(jan4[1]).toHaveTextContent('Staging 5');
  expect(jan4[2]).toHaveTextContent('\u2212$150.00');

  const press = within(jan4[2]!).getByRole('button');
  expect(press).toHaveAttribute('aria-expanded', 'false');
  await userEvent.click(press);
  expect(press).toHaveAttribute('aria-expanded', 'true');
  const part = document.getElementById(press.getAttribute('aria-controls')!)!;
  expect(within(part).getAllByRole('listitem').map((li) => li.textContent)).toEqual(
    [8, 11, 14, 17, 20, 23].map((n) => `Staging ${n}\u2212$25.00`),
  );

  await userEvent.click(press);
  expect(press).toHaveAttribute('aria-expanded', 'false');
  expect(part.isConnected).toBe(false);
});

// Vitest: the rent checkout's What you get. The Machine row says "A whole machine with Hoody, only yours" (the
// listing inspector's Machine group says the same, from core's one string), and the "Storage in total" value carries
// an info tip: part of the total is set aside for swap and the system, and support changes the sizes on request.
import { describe, expect, it } from 'vitest';
import { renderPage, screen, userEvent, within } from '@app/testing';
import { ADD, MORE } from './order/order.testing';
import page from './page';
import serverStrings from './servers/strings.en.json';

const open = async (item: string) => {
  await renderPage(page, { path: `/billing?checkout=rent&item=${item}&days=30` });
  const dialog = await screen.findByRole('dialog', undefined, { timeout: 20000 });
  // The sample's wallet does not cover the machine: once the price is read, the main button adds what is missing.
  await within(dialog).findByRole('button', { name: ADD }, { timeout: 20000 });
  await userEvent.click(within(dialog).getByRole('button', { name: MORE }));
  return dialog.querySelector<HTMLElement>('[data-disclosure-panel]')!;
};

describe('What you get: the machine and the storage in total', { timeout: 60_000 }, () => {
  it('the Machine row names Hoody', async () => {
    const facts = await open('l01');
    expect(within(facts).getByText('A whole machine with Hoody, only yours')).toBeInTheDocument();
    expect(within(facts).queryByText('A whole machine, only yours')).toBeNull();
  });

  it('Storage in total has a tip: 10% for swap within its 8 GiB floor and 256 GiB cap, about 50 GB for the system, and support changes the sizes', async () => {
    const facts = await open('l03');
    const label = within(facts).getByText('Storage in total');
    const value = label.nextElementSibling as HTMLElement;
    const b = within(value).getByRole('button', { name: /About/ });
    await userEvent.click(b);
    const tip = await screen.findByRole('dialog', { name: /About/ });
    expect(tip.textContent).toContain(serverStrings['storage.tip']);
    // A small disk gets 8 GiB of swap and a big one never more than 256 GiB (the sizes are set in 1024s, so the cap is
    // about 275 GB): the tip says both ends in GiB, not a bare 10%.
    expect(tip.textContent).toContain('10% for swap (at least 8 GiB and at most 256 GiB) and about 50 GB for the system');
    expect(within(tip).getByRole('link', { name: serverStrings['storage.ask'] })).toBeInTheDocument();
  });
});

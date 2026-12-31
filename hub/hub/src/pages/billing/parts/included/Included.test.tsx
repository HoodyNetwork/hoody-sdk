// Vitest: the lower part of the Servers page: six things every server has, the comparison open to read, the VPS window.
import { expect, it } from 'vitest';
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import page from '../../page';
import words from './strings.en.json';

const PATH = '/billing?view=plans';
const table = () => screen.findByRole('table', { name: /^Compare / }, { timeout: 8000 });

it('names the six things and shows the comparison without a press', async () => {
  await renderPage(page, { path: PATH });
  const all = await table();
  // The six are the part's first list; the page puts its own part (the security signs) under it.
  const six = within(await screen.findByRole('region', { name: words.title })).getAllByRole('list')[0]!;
  expect(within(six).getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([words.kit, words.bots, words.ai, words.https, words.saves, words.access]);
  const vms = within(all).getByRole('row', { name: new RegExp(words.vms) });
  expect(within(vms).getAllByRole('cell')).toHaveLength(3);
  expect(within(vms).getAllByLabelText(words.no)).toHaveLength(2);
  expect(within(vms).getByText(words['vms.bare'])).toBeInTheDocument();
});

it('says in the cell where a new account starts below its daily emails', async () => {
  await renderPage(page, { path: PATH });
  const row = within(await table()).getByRole('row', { name: new RegExp(`^${words.sends}`) });
  await waitFor(() => expect(within(row).getAllByRole('cell').map((c) => c.textContent)).toEqual([
    expect.stringMatching(/^50$/),
    expect.stringMatching(/Up to 250.*New accounts start at 50$/),
    expect.stringMatching(/Up to 2,000.*New accounts start at 100$/),
  ]));
});

it('shows the cards\' own figures side by side with one press', async () => {
  await renderPage(page, { path: PATH });
  const all = await table();
  expect(within(all).queryByRole('row', { name: new RegExp(`^${words.mailboxes}`) })).toBeNull();
  await userEvent.click(within(all).getByRole('button', { name: words['cards.show'] }));
  expect(within(all).getByRole('row', { name: new RegExp(`^${words.mailboxes}`) })).toBeInTheDocument();
  expect(within(all).getByRole('button', { name: words['cards.hide'] })).toHaveAttribute('aria-expanded', 'true');
});

it('the policies stand under it, each on hoody.com over https and in a new tab', async () => {
  await renderPage(page, { path: PATH });
  await table();
  const links = within(screen.getByRole('navigation', { name: words.legal })).getAllByRole('link');
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['infrastructure', 'terms-of-service', 'privacy-policy', 'aup', 'subprocessors'].map((x) => `https://hoody.com/${x}/`));
  for (const a of links) expect(a).toHaveAttribute('target', '_blank');
});

it('opens Hoody vs VPS on the first plan', async () => {
  await renderPage(page, { path: PATH });
  await table();
  await userEvent.click(screen.getByRole('button', { name: words.vs }));
  const win = await screen.findByRole('dialog');
  expect(within(win).getByText(words['vs.server'].replace('{{name}}', 'Plus'))).toBeInTheDocument();
});

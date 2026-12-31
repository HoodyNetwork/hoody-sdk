// The search over the whole machines in "Get a server": every word anywhere (processor, city, country), and one press clears a search
// that finds none.
import { renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { expect, it } from 'vitest';
import page from '../page';
import { listings } from '../servers/fixtures';
import { machineName } from './Machines';
import strings from './strings.en.json';

const T = { timeout: 20_000 };

it('finds a machine by words of two fields, in any order, and Clear brings all back', async () => {
  await renderPage(page, { state: 'many', path: '/billing?view=plans&get=servers&gstep=machines' });
  const box = await screen.findByRole('searchbox', { name: strings.find }, T);
  const rows = () => within(screen.getByRole('list', { name: strings['machines.title'] })).getAllByRole('listitem');
  const all = rows().length;
  expect(all).toBeGreaterThan(1);
  await userEvent.type(box, 'tokyo ryzen');
  await waitFor(() => expect(rows()).toHaveLength(1), T);
  expect(rows()[0]).toHaveTextContent(machineName(listings.find((l) => l.id === 'l07')!));
  await userEvent.type(box, ' nowhere');
  await userEvent.click(await screen.findByRole('button', { name: strings['find.clear'] }, T));
  await waitFor(() => expect(rows()).toHaveLength(all), T);
  expect(box).toHaveValue('');
}, 60_000);

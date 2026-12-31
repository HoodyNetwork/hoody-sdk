// The billing term over the plans: choosing one changes the prices below, and a screen reader is told so.
import { renderPage, screen, userEvent, waitFor } from '@app/testing';
import { expect, it } from 'vitest';
import page from '../page';
import strings from '../strings.en.json';
import words from './strings.en.json';

it('says the prices it now shows, and says nothing before a choice', async () => {
  await renderPage(page, { path: '/billing?view=plans' });
  const year = await screen.findByRole('radio', { name: new RegExp(`^${words['term.year']}`) }, { timeout: 15_000 });
  expect(screen.queryByText(strings['term.announcedYearly'])).toBeNull();
  await userEvent.click(year);
  await waitFor(() => expect(screen.getByText(strings['term.announcedYearly'])).toBeInTheDocument());
  expect(screen.getByText(strings['term.announcedYearly']).closest('[role="status"]')).not.toBeNull();
  await userEvent.click(screen.getByRole('radio', { name: new RegExp(`^${words['term.month']}`) }));
  await waitFor(() => expect(screen.getByText(strings['term.announced_one'])).toBeInTheDocument());
}, 30_000);

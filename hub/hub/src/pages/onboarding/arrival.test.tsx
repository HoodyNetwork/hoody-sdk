import { expect, it } from 'vitest';
import { fireEvent, renderPage, screen, waitFor } from '@app/testing';
import { domainOption, mailAvailable } from './data';
import { plansRule, PLANS } from './fixtures.links';
import { links as ai } from '../ai/links';
import { links as guide } from '../guide/links';
import page from './page';
import strings from './strings.en.json';

it('only offers mailboxes when the allowance is clear and has space', () => {
  const available = { key: 'max_mailboxes', kind: 'count', used: 1, max: 2 };
  const read = (...items: unknown[]) => mailAvailable({ data: { items } });
  expect(read(available)).toBe(true);
  expect(read()).toBe(false);
  expect(read(available, available)).toBe(false);
  expect(read({ ...available, used: 2 })).toBe(false);
  expect(read({ ...available, max: null })).toBe(false);
});

it('distinguishes managing a domain from being allowed to buy another', () => {
  const limits = { domains_held: { used: 1, max: 2 }, registrations_day: { used: 0, max: 1 } };
  expect(domainOption({ data: limits })).toBeNull();
  expect(domainOption({ data: { ...limits, dns_writes_enabled: true } })).toBe('manage');
  expect(domainOption({ data: { ...limits, purchase_enabled: true } })).toBe('find');
  expect(domainOption({ data: { ...limits, purchase_enabled: true, registrations_day: { used: 1, max: 1 } } })).toBeNull();
  expect(domainOption({})).toBeNull();
});

it('reads the price, preserves the selected topics through plan comparison and returns focus', async () => {
  const alt = { ...PLANS[0], price_cents_per_month: 735, billing_terms: [] };
  await renderPage(page, { state: 'waiting', realm: 'all', rules: [plansRule([alt])] });
  await screen.findByText(strings['offer.from'].replace('{{price}}', '$7.35'), undefined, { timeout: 10000 });
  expect(screen.getByText(strings['wait.email'])).toBeTruthy();
  expect(screen.getByRole('link', { name: strings['do.aiGuide'] }).getAttribute('href')).toContain(guide.door('ai'));
  const skip = () => screen.getByRole('button', { name: strings['plans.hero'] });
  fireEvent.click(screen.getByRole('button', { name: strings['tour.more'] }));
  fireEvent.click(skip());
  const back = screen.getByRole('button', { name: strings['plans.back'] });
  await waitFor(() => expect(document.activeElement).toBe(back));
  fireEvent.click(back);
  await waitFor(() => expect(document.activeElement).toBe(skip()));
  expect(screen.getByRole('button', { name: strings['tour.previous'] })).toBeTruthy();
});

it('shows the connection drawer only once ready and gives the computer the one primary action', async () => {
  await renderPage(page, { state: 'ready', realm: 'all' });
  const open = await screen.findByRole('link', { name: strings['action.open'] });
  expect((await screen.findByRole('link', { name: strings['do.ai'] }, { timeout: 10000 })).getAttribute('href')).toContain(ai.connect());
  // Referrals says no to an account that has bought nothing yet, so the first steps never send anyone there.
  expect(document.querySelector('a[href*="/referrals"]')).toBeNull();
  expect(document.querySelectorAll('[data-step][data-state="done"]')).toHaveLength(4);
  expect([...document.querySelectorAll('a[data-variant="primary"],button[data-variant="primary"]')]).toEqual([open]);
  // Shows the city name only, keeping the raw node code behind the place info tip.
  const plate = document.querySelector('[data-tour-plate]') as HTMLElement;
  expect(plate.textContent).toContain('Singapore');
  expect(plate.textContent).not.toContain('n12');
});

it.each(['capacity', 'paidSetup', 'checkReview'] as const)('%s makes no queue email promise', async (key) => {
  const state = key === 'paidSetup' ? 'planSetup' : key;
  await renderPage(page, { state, realm: 'all' });
  await screen.findByText(strings[`hero.${state}`]);
  expect(screen.queryByText(strings['wait.email'])).toBeNull();
  expect(screen.queryByText(strings['skip.action'])).toBeNull();
});

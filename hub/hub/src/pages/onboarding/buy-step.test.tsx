// Vitest: the first step about domains says "Buy a domain" only where buying is switched on and this Hub may charge.
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import { answers, reply } from '@core';
import { links as domains } from '../domains/links';
import page from './page';
import { routes } from './routes';
import strings from './strings.en.json';

const fx = vi.hoisted(() => ({ standalone: false }));
vi.mock('@core', async (original) => ({ ...(await original<typeof import('@core')>()), isStandalone: () => fx.standalone }));
afterEach(() => { cleanup(); fx.standalone = false; });

// An account that holds a domain already is offered to manage it, whether buying is on or not: the first two hold none.
const open = (purchase_enabled: boolean, used = 0) => renderPage(page, {
  state: 'making',
  rules: [reply(routes.domains, answers.ok({ data: { domains_held: { used, max: 5 }, registrations_day: { used: 0, max: 3 }, dns_writes_enabled: true, purchase_enabled } }))],
});
const step = (name: string) => screen.findByRole('link', { name }, { timeout: 10000 });

it('buying on, in the web Hub: Buy a domain, to the search', async () => {
  await open(true);
  expect((await step(strings['do.buy'])).getAttribute('href')).toContain(domains.find);
  expect(screen.queryByText(strings['do.find'])).toBeNull();
});

it('buying on, in the one-file Hub, which takes no payment: Find a domain', async () => {
  fx.standalone = true;
  await open(true);
  expect((await step(strings['do.find'])).getAttribute('href')).toContain(domains.find);
  expect(screen.queryByText(strings['do.buy'])).toBeNull();
});

it('buying off: Manage domains, and no word of buying', async () => {
  await open(false, 1);
  await step(strings['do.domains']);
  expect(screen.queryByText(strings['do.buy'])).toBeNull();
});

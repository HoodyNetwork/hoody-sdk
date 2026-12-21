// An account the Free plan isn't available to, but that already pays for a server (here a bare-metal rental), never
// sees the "Free plan isn't available" banner on Plans or Bare metal; an account that pays for nothing does.
import { describe, expect, it } from 'vitest';
import { renderPage, screen } from '@app/testing';
import availability from '../../kit/states/strings.en.json';
import page from './page';
import strings from './strings.en.json';

const settle = () => screen.findAllByText(strings['plans'] ?? /Plans/, { exact: false }, { timeout: 20000 });
const banner = () => screen.queryAllByText(availability['availability.unavailable'], { exact: false });

describe('the Free plan banner and paying accounts', () => {
  it.each(['/billing?view=plans', '/billing?view=servers'])('a buyer who rents bare metal gets no banner at %s', async (path) => {
    await renderPage(page, { path, state: 'buyerRenting', realm: 'all', computer: false });
    await settle();
    await new Promise((r) => setTimeout(r, 1500));
    expect(banner()).toHaveLength(0);
  }, 60000);

  it.each(['/billing?view=plans', '/billing?view=servers'])('a buyer with nothing paid gets the banner at %s', async (path) => {
    await renderPage(page, { path, state: 'buyer', realm: 'all', computer: false });
    expect((await screen.findAllByText(availability['availability.unavailable'], { exact: false }, { timeout: 20000 })).length).toBeGreaterThan(0);
  }, 60000);
});

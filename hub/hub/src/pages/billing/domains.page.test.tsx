// The wallet's forecast with the account's domains: named with a way to their page, counted in the sentence, and said only
// when they could be read.
import { renderPage, screen, waitFor, within } from '@app/testing';
import { expect, it } from 'vitest';
import page from './page';
import strings from './strings.en.json';

const T = { timeout: 20_000 };
const open = async (state: string) => {
  await renderPage(page, { state, path: '/billing?view=wallet' });
  return screen.findByRole('region', { name: strings['st.title'] }, T);
};

it('one domain: the sentence, its day, its price and a link to it', async () => {
  const sheet = await open('wallet-domains-only');
  await waitFor(() => expect(sheet).toHaveTextContent(/Your \$42\.50 covers ada\.dev, \$16\.99 on /), T);
  expect(within(sheet).getByRole('link', { name: 'ada.dev' })).toHaveAttribute('href', expect.stringContaining('/domains/ada.dev'));
});
it('servers and domains: one that expires is shown and costs nothing', async () => {
  const sheet = await open('wallet-domains');
  const off = await within(sheet).findByRole('link', { name: 'borealis.dev' }, T);
  expect(off.closest('li')).toHaveTextContent(strings['st.expires']);
  expect(off.closest('li')).not.toHaveTextContent('$');
});
it('domains that cannot be read: nothing is promised about all of them', async () => {
  const sheet = await open('wallet-domains-unread');
  await waitFor(() => expect(sheet).toHaveTextContent('Bright Lynx'), T);
  expect(sheet).not.toHaveTextContent('The rest covers your servers until');
  expect(within(sheet).queryByRole('link', { name: 'ada.dev' })).toBeNull();
});

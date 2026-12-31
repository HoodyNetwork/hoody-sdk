// "Get more power" in the "..." of a computer: on a free server it stands there and opens the plans; on a paid one with room it does
// not. In the sample world fjord runs on the free Vivid Hawk and cedar on a paid server with room. Where it stands, "Get more room",
// which leads to the same page, does not.
import { describe, expect, it } from 'vitest';
import { renderPage, userEvent, waitFor, within } from '@app/testing';
import { links as billing } from '../../billing/links';
import { menuOf } from '../cards.testing';
import page from '../page';
import strings from '../strings.en.json';
import own from './strings.en.json';

const LONG = { timeout: 20_000 };
const has = (menu: HTMLElement, name: string) => within(menu).queryByRole('menuitem', { name }) !== null;

describe('Get more power in the menu of a computer', () => {
  it('on a free server it stands there once and opens the plans', async () => {
    const { router } = await renderPage(page, { path: '/computers' });
    const menu = await menuOf('fjord');
    await waitFor(() => expect(has(menu, strings['ov.upgrade'])).toBe(true), LONG);
    expect(has(menu, own['copy.room'])).toBe(false);
    await userEvent.click(within(menu).getByRole('menuitem', { name: strings['ov.upgrade'] }));
    await waitFor(() => expect(router.state.location.href).toContain(billing.plans), LONG);
  }, 60_000);

  it('on a paid server with room it is not there', async () => {
    await renderPage(page, { path: '/computers' });
    expect(has(await menuOf('cedar'), strings['ov.upgrade'])).toBe(false);
  }, 60_000);
});

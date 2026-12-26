// A page that is dropped while a ready-made Bot's form is open (a phone does that during a sign-in, a reload does it always): the
// form stands there again as it was left. Closed by the person, or sent, it leaves nothing.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
import { handoff } from '@core';
import page from '../page';
import { forgetLeft } from './left';

const KEY = handoff.HANDOFF_KEY;
beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
beforeEach(() => {
  forgetLeft();
  // eslint-disable-next-line no-restricted-globals -- each test starts with a tab that keeps nothing
  sessionStorage.clear();
  // The chooser draws only the rows its box has room for: give every box a size, as ../model.picker.test.tsx does.
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => { vi.restoreAllMocks(); });

const open = () => renderPage(page, { path: '/bots/ready/hoody/site-guard?drawer=add' });
const drawer = async () => within(await screen.findByRole('dialog'));
const website = async () => (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ });
const nameField = async () => (await drawer()).findByRole('textbox', { name: 'Name' });
// eslint-disable-next-line no-restricted-globals -- the test reads what the tab keeps over a reload
const kept = () => sessionStorage.getItem(KEY) ?? '';
const fill = async () => {
  await userEvent.type(await website(), 'shop.example');
  await userEvent.clear(await nameField());
  await userEvent.type(await nameField(), 'Shop Guard');
  await waitFor(() => expect(kept()).toContain('Shop Guard'));
};
/** The page goes without a word to React, as a reload does: what the tab held then is there for the next one. (The test world empties
 *  the tab when it starts, so it is put back before the drawer opens.) */
const reload = async (r: { unmount: () => void }, slug = 'site-guard') => {
  const held = kept();
  r.unmount();
  forgetLeft();
  const next = await renderPage(page, { path: `/bots/ready/hoody/${slug}` });
  // eslint-disable-next-line no-restricted-globals -- what a reload leaves in the tab
  if (held) sessionStorage.setItem(KEY, held);
  await act(() => next.router.navigate({ href: `/bots/ready/hoody/${slug}?drawer=add` }));
  return next;
};

it('a form nobody touched is as fresh after a reload', async () => {
  await reload(await open());
  expect(await website(), 'nothing typed: nothing kept').toHaveValue('');
});

it('what was typed comes back after a reload, also a second time', async () => {
  const first = await open();
  await fill();
  const second = await reload(first);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
  expect(await nameField()).toHaveValue('Shop Guard');
  await waitFor(() => expect(kept()).toContain('Shop Guard'));
  await reload(second);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
});

it('the model chooser open at that moment (the sign-in is there): the form comes back, and nothing else was chosen', async () => {
  const first = await open();
  await fill();
  const change = await (await drawer()).findByRole('button', { name: 'Change model' });
  await waitFor(() => expect(change).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(change);
  await waitFor(() => expect(kept()).toContain('Shop Guard'));
  await reload(first);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
  expect(screen.queryByText('The model you chose.')).toBeNull();
});

it('the model chosen before the reload is still the one', async () => {
  const first = await open();
  await fill();
  await userEvent.click(await (await drawer()).findByRole('button', { name: 'Change model' }));
  await userEvent.click((await (await drawer()).findAllByRole('option', { name: /^Claude/ }))[0]!);
  await screen.findByText('The model you chose.');
  await waitFor(() => expect(kept()).toContain('"model":"claude-code'));
  await reload(first);
  expect(await screen.findByText('The model you chose.')).toBeInTheDocument();
  expect(await website()).toHaveValue('shop.example');
});

it('closed or left by the person: nothing stays', async () => {
  const r = await open();
  await fill();
  r.unmount();
  expect(kept()).not.toContain('Shop Guard');
});

it('another ready-made Bot does not take it', async () => {
  const r = await open();
  await fill();
  await reload(r, 'server-caretaker');
  expect(await nameField()).not.toHaveValue('Shop Guard');
});

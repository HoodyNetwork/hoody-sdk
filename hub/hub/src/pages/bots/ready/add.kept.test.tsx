// A page that is dropped while a ready-made Bot's form is open (a phone does that during a sign-in, a reload does it always): the
// form stands there again as it was left. Closed by the person, or sent, it leaves nothing.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, waitFor } from '@app/testing';
import { handoff } from '@core';
import page from '../page';
import { formOf, loadWindow, nameField, openChooser, openForm, roomForRows, showsModel, website } from './add.testkit';
import { forgetLeft } from './left';

const KEY = handoff.HANDOFF_KEY;
beforeAll(async () => { await loadWindow(); }, 60_000);
afterEach(() => { vi.restoreAllMocks(); });
beforeEach(() => {
  forgetLeft();
  roomForRows();
  // eslint-disable-next-line no-restricted-globals -- each test starts with a tab that keeps nothing
  sessionStorage.clear();
});

// eslint-disable-next-line no-restricted-globals -- the test reads what the tab keeps over a reload
const kept = () => sessionStorage.getItem(KEY) ?? '';
const fill = async () => {
  await userEvent.type(await website(), 'shop.example');
  await userEvent.clear(await nameField());
  await userEvent.type(await nameField(), 'Shop Guard');
  await waitFor(() => expect(kept()).toContain('Shop Guard'));
};
/** The page goes without a word to React, as a reload does: what the tab held then is there for the next one. (The test world empties
 *  the tab when it starts, so it is put back before the window opens.) */
const reload = async (r: { unmount: () => void }, slug = 'site-guard') => {
  const held = kept();
  r.unmount();
  forgetLeft();
  const next = await renderPage(page, { path: '/bots' });
  // eslint-disable-next-line no-restricted-globals -- what a reload leaves in the tab
  if (held) sessionStorage.setItem(KEY, held);
  await act(() => next.router.navigate({ href: formOf(slug) }));
  return next;
};

it('a form nobody touched is as fresh after a reload', async () => {
  const r = await openForm();
  await website();
  await reload(r);
  expect(await website(), 'nothing typed: nothing kept').toHaveValue('');
}, 60_000);

it('what was typed comes back after a reload, also a second time', async () => {
  const first = await openForm();
  await fill();
  const second = await reload(first);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
  expect(await nameField()).toHaveValue('Shop Guard');
  await waitFor(() => expect(kept()).toContain('Shop Guard'));
  await reload(second);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
}, 60_000);

it('the list of every model open at that moment (the sign-in is there): the form comes back, and nothing else was chosen', async () => {
  const first = await openForm();
  await fill();
  const before = JSON.parse(kept()) as unknown;
  await openChooser();
  await reload(first);
  await waitFor(async () => expect(await website()).toHaveValue('shop.example'));
  expect(JSON.stringify(before)).not.toContain('"model":"');
  expect(kept()).not.toContain('"model":"');
}, 60_000);

it('the model chosen before the reload is still the one', async () => {
  const first = await openForm();
  await fill();
  await userEvent.click(await (await openChooser()).findByRole('option', { name: /Hoody Fast/ }));
  await waitFor(() => expect(kept()).toContain('"model":"hoody-ai/hoody-fast'));
  await reload(first);
  await showsModel(/Hoody Fast/);
  expect(await website()).toHaveValue('shop.example');
}, 60_000);

it('closed or left by the person: nothing stays', async () => {
  const r = await openForm();
  await fill();
  r.unmount();
  expect(kept()).not.toContain('Shop Guard');
}, 60_000);

it('another ready-made Bot does not take it', async () => {
  const r = await openForm();
  await fill();
  await reload(r, 'server-caretaker');
  await screen.findByText('It asks you first about');  // open from the start: this one has nothing to fill in
  expect(await nameField()).not.toHaveValue('Shop Guard');
}, 60_000);

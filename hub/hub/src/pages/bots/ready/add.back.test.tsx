// A ready-made Bot's form, the list of every model: browser or phone Back is its own Back, as Escape is. The form comes back with
// its answers, and the next Back asks "Discard changes?" as any typed form does. As in New Bot (../newbot.back.test.tsx).
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createBrowserHistory, RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, render, renderPage, screen, userEvent } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the page over the browser's own history, which renderPage does not offer
import { buildPageRouter } from '@app/pageRouter';
import { CoreQueryProvider } from '@core';
import kitStrings from '@kit/overlays/strings.en.json';
import page from '../page';
import { formOf, loadWindow, openChooser, website } from './add.testkit';
import { forgetLeft } from './left';

beforeAll(async () => { await loadWindow(); }, 60_000);
// The chooser draws only the rows its box has room for: give every box a size, as ../model.picker.test.tsx does.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => { vi.restoreAllMocks(); });

/** The page with the browser's own history: only there can a step back be held. The first render boots the test world. */
async function open() {
  forgetLeft();
  const first = await renderPage(page, { path: '/bots' });
  first.unmount();
  window.history.replaceState(null, '', '/bots');
  const router = buildPageRouter([page], { queryClient: first.queryClient, history: createBrowserHistory() });
  await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); await router.load(); });
  await act(async () => { await router.navigate({ href: formOf() }); });
}
const back = async () => {
  await act(async () => { window.history.back(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
};

it('Back in the list of models goes back to the form with its answers, and the next Back asks first', async () => {
  await open();
  await userEvent.type(await website(), 'shop.example');
  await openChooser();
  await back();
  expect(await website()).toHaveValue('shop.example');
  expect(screen.queryByText(kitStrings.discardAsk)).toBeNull();
  await back();
  expect(await screen.findByText(kitStrings.discardAsk)).toBeInTheDocument();
  expect(await website()).toHaveValue('shop.example');
}, 60_000);

it('with nothing typed, Back in the list goes back to the form too; a model chosen there is asked about like an answer', async () => {
  await open();
  await website();
  await openChooser();
  await back();
  expect(await website()).toHaveValue('');
  await userEvent.click(await (await openChooser()).findByRole('option', { name: /Hoody Fast/ }));
  expect(await website()).toHaveValue('');
  await back();
  expect(await screen.findByText(kitStrings.discardAsk)).toBeInTheDocument();
}, 60_000);

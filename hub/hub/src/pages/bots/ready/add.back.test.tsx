// Add a ready-made Bot, the model chooser: browser or phone Back is the chooser's own Back, as Escape is. The form comes back with
// its answers, and the next Back asks "Discard changes?" as any typed form does. As in New Bot (../newbot.back.test.tsx).
// eslint-disable-next-line no-restricted-imports -- a router harness for the drawer's URL state, not page code
import { createBrowserHistory, RouterProvider } from '@tanstack/react-router';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { act, render, renderPage, screen, userEvent, waitFor, within } from '@app/testing';
// eslint-disable-next-line no-restricted-imports -- the page over the browser's own history, which renderPage does not offer
import { buildPageRouter } from '@app/pageRouter';
import { CoreQueryProvider } from '@core';
import kitStrings from '@kit/overlays/strings.en.json';
import page from '../page';
import { forgetLeft } from './left';

beforeAll(async () => {
  await Promise.all([import('../view'), import('./Ready'), import('./AddDrawer')]);
}, 60_000);
// The chooser draws only the rows its box has room for: give every box a size, as ../model.picker.test.tsx does.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(800);
});
afterEach(() => { vi.restoreAllMocks(); });

const PATH = '/bots/ready/hoody/site-guard';
/** The page with the browser's own history: only there can a step back be held. The first render boots the test world. */
async function open() {
  forgetLeft();
  const first = await renderPage(page, { path: PATH });
  first.unmount();
  window.history.replaceState(null, '', PATH);
  const router = buildPageRouter([page], { queryClient: first.queryClient, history: createBrowserHistory() });
  await act(async () => { render(<CoreQueryProvider><RouterProvider router={router} /></CoreQueryProvider>); await router.load(); });
  await act(async () => { await router.navigate({ href: `${PATH}?drawer=add` }); });
}
const back = async () => {
  await act(async () => { window.history.back(); });
  await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
};
const drawer = async () => within(await screen.findByRole('dialog'));
const website = async () => (await drawer()).findByRole('textbox', { name: /^Which website should I watch\?/ });

it('Back in the model chooser goes back to the form with its answers, and the next Back asks first', async () => {
  await open();
  await userEvent.type(await website(), 'shop.example');
  const change = await (await drawer()).findByRole('button', { name: 'Change model' });
  await waitFor(() => expect(change).not.toHaveAttribute('aria-disabled', 'true'));
  await userEvent.click(change);
  await screen.findByRole('button', { name: 'Back to the form' });
  await back();
  expect(await website()).toHaveValue('shop.example');
  expect(screen.queryByText(kitStrings.discardAsk)).toBeNull();
  await back();
  expect(await screen.findByText(kitStrings.discardAsk)).toBeInTheDocument();
  expect(await website()).toHaveValue('shop.example');
});

it('with nothing typed, Back in the model chooser goes back to the form too; a model chosen there is asked about like an answer', async () => {
  await open();
  const chooser = async () => {
    const change = await (await drawer()).findByRole('button', { name: 'Change model' });
    await waitFor(() => expect(change).not.toHaveAttribute('aria-disabled', 'true'));
    await userEvent.click(change);
    await screen.findByRole('button', { name: 'Back to the form' });
  };
  await chooser();
  await back();
  expect(await website()).toHaveValue('');
  await chooser();
  await userEvent.click(await (await drawer()).findByRole('option', { name: /Hoody Fast/ }));
  expect(await website()).toHaveValue('');
  await back();
  expect(await screen.findByText(kitStrings.discardAsk)).toBeInTheDocument();
});

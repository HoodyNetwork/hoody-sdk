// A change the agent refuses after Settings was closed: nobody sees its row any more, so a message says it, with the way back.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import type * as ToastModule from '@kit/states/Toast';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';

type Shown = { title: string; action?: { label: string; onAction: () => unknown } };
const toasts = vi.hoisted(() => ({ shown: [] as Shown[] }));
vi.mock('@kit/states/Toast', async (orig) => ({
  ...(await orig<typeof ToastModule>()),
  showToast: (c: Shown) => {
    toasts.shown.push(c);
    return `t${toasts.shown.length}`;
  },
  closeToast: () => undefined,
}));

const start = () => {
  dropDecks();
  resetFixtureServer();
  toasts.shown.length = 0;
};
beforeEach(start);
afterEach(start);

it('says which one may not be saved, and its button opens Settings again', async () => {
  await renderPage(page, { state: 'running', path: '/feed?sheet=settings' });
  const field = within(await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 })).getByRole('combobox', { name: 'Folder' });
  await userEvent.clear(field);
  await userEvent.type(field, '/home/user');
  await userEvent.keyboard('{Escape}{Escape}'); // the list of folders, then Settings
  await expect.poll(() => screen.queryByRole('dialog', { name: 'Settings' }), { timeout: 5000 }).toBeNull();
  await expect.poll(() => toasts.shown.map((c) => [c.title, c.action?.label]), { timeout: 5000 }).toEqual([['Folder may not be saved. Look at Settings again.', 'Settings']]);
  act(() => { toasts.shown[0]!.action!.onAction(); });
  expect(await screen.findByRole('combobox', { name: 'Folder' }, { timeout: 5000 })).toHaveValue('/home/user/candle-shop');
});

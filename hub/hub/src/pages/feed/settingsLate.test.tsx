// A change the agent refuses after Settings was closed: nobody sees its row any more, so a message says it, with the way back.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, renderPage, screen, userEvent, within } from '@app/testing';
import type * as ToastModule from '@kit/states/Toast';
import { dropDecks } from './data';
import { resetFixtureServer } from './fixtures';
import page from './page';
import { answers, reply } from '@core';
import { routes } from './routes';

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
  // The answer comes only once Settings is closed.
  let release = (): void => undefined;
  const closed = new Promise<void>((r) => { release = r; });
  const late = reply(routes.update, async () => { await closed; return answers.refused(400, 'bad_request'); });
  await renderPage(page, { state: 'running', path: '/feed?sheet=settings', rules: [late] });
  await screen.findByRole('dialog', { name: 'Settings' }, { timeout: 5000 });
  await userEvent.click(screen.getByRole('button', { name: /Folder/ }));
  await userEvent.type(await screen.findByRole('combobox', { name: /^Folder/ }, { timeout: 5000 }), '/home/user');
  await userEvent.click(await screen.findByRole('button', { name: 'Choose /home/user' }, { timeout: 5000 }));
  await userEvent.click(await screen.findByRole('button', { name: 'Use it anyway' }, { timeout: 5000 }));
  await userEvent.keyboard('{Escape}');
  await expect.poll(() => screen.queryByRole('dialog', { name: 'Settings' }), { timeout: 5000 }).toBeNull();
  release();
  await expect.poll(() => toasts.shown.map((c) => [c.title, c.action?.label]), { timeout: 5000 }).toEqual([['Folder may not be saved. Look at Settings again.', 'Settings']]);
  act(() => { toasts.shown[0]!.action!.onAction(); });
  expect(await screen.findByRole('button', { name: /Folder/ }, { timeout: 5000 })).toHaveTextContent('/home/user/my-cli');
});

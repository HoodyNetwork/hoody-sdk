// A window in the address of bare /ai: one of New chat's own opens New chat, every other one opens over the page that is there.
import { afterEach, expect, it } from 'vitest';
import { cleanup, renderPage, screen } from '@app/testing';
import startStrings from '../bots/start/start.strings.en.json';
import newStrings from './new/NewChat.strings.en.json';
import page from './page';

const SLOW = { timeout: 8000 };
const start = () => screen.queryByRole('heading', { name: startStrings.title });
const fresh = () => screen.queryByRole('heading', { name: newStrings.title });

afterEach(cleanup);

it.each(['/ai', '/ai?win=menu-stop-agents', '/ai?win=realms'])('%s: the start page stays', async (path) => {
  const r = await renderPage(page, { path });
  await screen.findByRole('heading', { name: startStrings.title }, SLOW);
  expect(fresh()).toBeNull();
  expect(r.router.state.location.pathname).toBe('/ai');
});

it("a link to New chat's folder window opens New chat", async () => {
  await renderPage(page, { path: '/ai?win=chat-folder' });
  await screen.findByRole('heading', { name: newStrings.title, hidden: true }, SLOW);
  expect(start()).toBeNull();
});

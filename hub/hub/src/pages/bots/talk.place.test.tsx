// Vitest: a Bot's chat left further up opens there again: its page notes the place under the Bot's own key when it leaves the screen,
// and asks for it when its first rows are drawn (the arithmetic is kit chatPlace.test.ts's).
import { cleanup, renderPage } from '@app/testing';
import { noteChatPlace, toChatPlace } from '@kit/agent/chatPlace';
import { boot } from '@core/test/env';
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import page from './page';

vi.mock('@kit/agent/chatPlace', () => ({ noteChatPlace: vi.fn(), toChatPlace: vi.fn(() => null), keepsChatPlace: () => false, forgetChatPlaces: vi.fn() }));

const CHIEF = 'c-atlas~a1b2c3d4e5f60718293a4b5c~chief';
beforeAll(async () => { await import('./view'); }, 30000);
beforeEach(() => { boot(); vi.mocked(noteChatPlace).mockClear(); vi.mocked(toChatPlace).mockClear(); });
afterEach(cleanup);

it('the chat of a Bot keeps the place of its reader under its own key', async () => {
  await renderPage(page, { path: `/bots?sel=${encodeURIComponent(CHIEF)}` });
  await vi.waitFor(() => expect(document.querySelector('li[data-seq]')).not.toBeNull());
  expect(vi.mocked(toChatPlace).mock.calls.map((c) => c[0])).toContain(CHIEF);
  vi.mocked(noteChatPlace).mockClear();
  cleanup();
  expect(vi.mocked(noteChatPlace).mock.calls.map((c) => c[0])).toEqual([CHIEF]);
});

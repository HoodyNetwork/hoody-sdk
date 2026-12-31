// Text typed while the AI chat's panel loads is kept when the load fails, and it stays with the account it was typed under:
// after a switch neither the waiting text nor text still being typed is in the panel. The real shell, the panel's file held back.
// drawn: letters typed into a field that is replaced while they come need the real shell, its focus and its fields
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useEffect, useRef, useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import '@app/fixtures';
import { bump, setIdentity } from '@core/ctx';
import { dropAskDraft, resetAskForTests, setAskFocus, setAskForFixtures, useAskDock } from '@kit/ask';
import { definePage, type PageManifest } from '@kit/page';
import { LOAD_TIMEOUT_MS } from '@shell/staleChunk';
import { buildRouter } from '../app/router';

const gate = vi.hoisted(() => {
  let come = () => {};
  const wait = new Promise<void>((go) => { come = go; });
  return { wait, come: () => come() };
});
vi.mock('./AskPanel', async () => {
  await gate.wait;
  function Panel() {
    const field = useRef<HTMLTextAreaElement>(null);
    const dock = useAskDock();
    const [text, setText] = useState('');
    useEffect(() => {
      setAskFocus(() => { field.current?.focus(); return true; });
      const draft = dock.takeDraft();
      if (draft) setText(draft.text);
      return () => setAskFocus(null);
      // eslint-disable-next-line react-hooks/exhaustive-deps -- taken once, as the panel opens
    }, []);
    return <textarea ref={field} aria-label="Message to the agent" value={text} onChange={(e) => setText(e.target.value)} />;
  }
  return { AskPanel: Panel, freshFaces: () => undefined };
});

let draft: string | undefined;
function Probe() {
  draft = useAskDock().draft?.text;
  return null;
}
const PAGES: PageManifest[] = [
  definePage({ id: 'other', path: '/other', title: 'title', layout: 'settings', load: async () => ({ default: () => <><h1>Other</h1><Probe /></> }), status: 'ready', sensitive: false, strings: { title: 'Page' } }),
];
const as = (id: string) => act(() => { setIdentity({ id, banned: false }); bump('account'); });
const held = () => document.querySelector<HTMLInputElement>('[data-hub-typed-ahead]');
const late = () => act(async () => { await vi.advanceTimersByTimeAsync(LOAD_TIMEOUT_MS); });

/** The shell with the chat open, and `text` typed while its panel loads. */
async function typed(text: string) {
  const router = buildRouter(PAGES, { queryClient: new QueryClient(), history: createMemoryHistory({ initialEntries: ['/other'] }) });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await screen.findByRole('heading', { name: 'Other' });
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true });
  const user = userEvent.setup({ delay: null });
  await user.keyboard('{Control>}j{/Control}');
  await waitFor(() => expect(held()).toHaveFocus());
  await user.keyboard(text);
  return user;
}

beforeEach(() => {
  setAskForFixtures(true);
  as('account-one');
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  dropAskDraft();
  resetAskForTests();
  setAskForFixtures(false);
  document.body.innerHTML = '';
});

it('the load fails: the text waits, and is gone once another account is shown', async () => {
  await typed('stop web');
  await late();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(draft).toBe('stop web');
  as('account-two');
  await waitFor(() => expect(draft).toBeUndefined());
});

it('typed again after Try again, and failed again: both texts wait', async () => {
  const user = await typed('stop web');
  await late();
  await user.click(await screen.findByRole('button', { name: 'Try again' }));
  act(() => document.querySelector<HTMLElement>('[data-hub-dock]')!.focus());
  await user.keyboard('and api');
  await late();
  expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  expect(draft).toBe('stop web\nand api');
});

// Last: the panel has loaded from here on.
it('another account is shown while the panel still loads: only what is typed after that is in it', async () => {
  const user = await typed('stop web');
  as('account-two');
  await waitFor(() => expect(held()).toHaveValue(''));
  await user.keyboard('hello');
  await act(async () => { gate.come(); await gate.wait; });
  await waitFor(() => expect(screen.getByRole('textbox', { name: 'Message to the agent' })).toHaveValue('hello'));
});

// The phone's closed More drawer rests during a change of page (regions.tsx, useDrawerRests). Waking sets its effects up again:
// that may not close a menu that was just opened, nor take away what somebody had in it.
import '@app/fixtures';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryHistory, RouterProvider } from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { definePage, type PageManifest } from '@kit/page';
import { buildRouter } from '../app/router';
import { DRAWER_REST_MS } from './regions';
import strings from './strings.en.json';

vi.mock('../ask', () => ({
  AskPanel: () => null,
  focusAsk: () => false,
  askHasFocus: () => false,
  useAskWaiting: () => false,
  useOpenGates: () => new Set<string>(),
  useAskActivityLabel: () => ({ activity: null, label: '' }),
}));

const page = (id: string, name: string, order: number): PageManifest =>
  definePage({
    id,
    path: `/${id}`,
    title: 'title',
    layout: 'settings',
    load: async () => ({ default: (): ReactElement => <h1 data-hub-title tabIndex={-1}>{name}</h1> }),
    status: 'ready',
    sensitive: false,
    nav: { group: 'main', order, icon: 'hoody-ai', label: 'nav' },
    strings: { title: name, nav: name },
  });

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('an entry of a menu on the page that leads elsewhere does not close More, opened right after it', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return {
      matches: m ? (m[1] === '<' ? 375 < Number(m[2]) : 375 >= Number(m[2])) : false,
      media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
      onchange: null, dispatchEvent: () => false,
    };
  });
  const router = buildRouter([page('board', 'Board', 1), page('other', 'Other', 2)], {
    queryClient: new QueryClient(),
    history: createMemoryHistory({ initialEntries: ['/board'] }),
  });
  await act(async () => {
    render(<QueryClientProvider client={new QueryClient()}><RouterProvider router={router} /></QueryClientProvider>);
    await router.load();
  });
  await screen.findByRole('heading', { level: 1, name: 'Board' });
  const bar = document.querySelector(`nav[aria-label="${strings['bottom.label']}"]`) as HTMLElement;
  const more = within(bar).getByRole('button', { name: strings['bottom.more'] });
  fireEvent.click(more);
  fireEvent.keyDown(window, { key: 'Escape' });
  await act(async () => { await vi.advanceTimersByTimeAsync(DRAWER_REST_MS + 6000); });
  const menu = document.querySelector('[data-hub-sidebar]') as HTMLElement;

  const entry = document.createElement('div');
  entry.setAttribute('role', 'menuitem');
  document.body.append(entry);
  fireEvent.pointerDown(entry);
  entry.remove();
  await act(async () => { await router.navigate({ to: '/other' as never }); });
  await screen.findByRole('heading', { level: 1, name: 'Other' });
  expect(menu.style.display).toBe('none'); // it rests

  await act(async () => { fireEvent.click(more); });
  expect(more).toHaveAttribute('aria-expanded', 'true');
});

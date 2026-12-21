// Vitest: useMedia and useDocumentTheme subscribe once, not on every render. React subscribes again whenever the
// `subscribe` function is new, so it is kept per query (useMedia) or at module level (useDocumentTheme).
import { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';
import { useDocumentTheme, useMedia } from './media';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const realMatchMedia = window.matchMedia;
afterEach(() => {
  window.matchMedia = realMatchMedia;
  vi.restoreAllMocks();
});

test('useMedia: re-renders keep one listener; a new query moves it', async () => {
  let adds = 0;
  let removes = 0;
  window.matchMedia = ((q: string) => ({
    matches: q.includes('600'),
    media: q,
    addEventListener: () => { adds++; },
    removeEventListener: () => { removes++; },
  })) as unknown as typeof window.matchMedia;
  let bump: () => void = () => {};
  let setQuery: (q: string) => void = () => {};
  let seen: boolean | null = null;
  function C() {
    const [, set] = useState(0);
    const [q, setQ] = useState('(max-width: 600px)');
    bump = () => set((n) => n + 1);
    setQuery = setQ;
    seen = useMedia(q);
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<C />));
  expect(seen).toBe(true);
  const base = adds;
  for (let i = 0; i < 10; i++) await act(async () => bump());
  expect(adds - base).toBe(0);
  await act(async () => setQuery('(max-width: 900px)'));
  expect(seen).toBe(false);
  expect(adds - base).toBe(1);
  expect(removes).toBe(1);
  root.unmount();
});

test('useDocumentTheme: re-renders keep one observer, and it still follows the theme', async () => {
  const made = vi.fn();
  const Real = globalThis.MutationObserver;
  class Counting extends Real {
    constructor(cb: MutationCallback) {
      super(cb);
      made();
    }
  }
  vi.stubGlobal('MutationObserver', Counting);
  let bump: () => void = () => {};
  let theme: string | null = null;
  function C() {
    const [, set] = useState(0);
    bump = () => set((n) => n + 1);
    theme = useDocumentTheme();
    return null;
  }
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<C />));
  const base = made.mock.calls.length;
  for (let i = 0; i < 10; i++) await act(async () => bump());
  expect(made.mock.calls.length - base).toBe(0);
  await act(async () => {
    document.documentElement.setAttribute('data-hx-theme', 'dark');
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(theme).toBe('dark');
  document.documentElement.removeAttribute('data-hx-theme');
  root.unmount();
  vi.unstubAllGlobals();
});

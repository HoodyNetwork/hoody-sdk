// Vitest: no page shows the key of a text ("models.title") where its words belong.
// A page's manifest brings only the words its page.ts names (scripts/page-boot-strings.ts), so a part of the shell that asks
// a manifest for another one gets the key back, and no type says so. Every served page is drawn on its samples, wide and on a
// phone, and so is All tools; each shown text and each label is held against the keys of all string tables.
// drawn: a window or a tab that is only opened by a press is not looked at here
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, renderPage, waitFor } from '@app/testing';
import { CommandPalette } from '../shell/CommandPalette';
import { discoverPages, visiblePages } from './pages';

const TABLES = import.meta.glob<Record<string, string>>('../**/*strings.en.json', { eager: true, import: 'default' });
/** Keys with a dot in them: a key of one word ("title") can be a word a page means. */
const KEYS = new Set(Object.values(TABLES).flatMap((table) => Object.keys(table)).filter((key) => key.includes('.')));
const LABELS = ['aria-label', 'title', 'placeholder', 'alt'];

function rawKeys(): string[] {
  const found = new Set<string>();
  const look = (text: string | null) => {
    const said = text?.trim() ?? '';
    if (KEYS.has(said)) found.add(said);
  };
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) look(walk.currentNode.nodeValue);
  for (const el of document.body.querySelectorAll(LABELS.map((name) => `[${name}]`).join())) for (const name of LABELS) look(el.getAttribute(name));
  return [...found];
}

const own = Object.getOwnPropertyDescriptor(window, 'matchMedia');
/** The window as wide as the kit's width queries are told: 390 or 1440 px. */
function screenOf(width: number) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => {
      const [max, min] = [/max-width:\s*([\d.]+)px/.exec(query)?.[1], /min-width:\s*([\d.]+)px/.exec(query)?.[1]];
      const matches = (max !== undefined || min !== undefined) && (max === undefined || width <= Number(max)) && (min === undefined || width >= Number(min));
      return { matches, media: query, onchange: null, addEventListener: () => undefined, removeEventListener: () => undefined, addListener: () => undefined, removeListener: () => undefined, dispatchEvent: () => true };
    },
  });
}
afterEach(() => {
  cleanup();
  if (own) Object.defineProperty(window, 'matchMedia', own);
  else Reflect.deleteProperty(window, 'matchMedia');
});

const served = visiblePages(discoverPages().pages, { preview: false, only: '', fixtures: false });
const SCREENS = [['wide', 1440], ['phone', 390]] as const;

describe('no key of a text is shown', () => {
  it('the check finds one, as a text and as a label', () => {
    document.body.innerHTML = '<p>models.title</p><button aria-label="views.projects">Go to hoody.com</button>';
    expect(rawKeys()).toEqual(['models.title', 'views.projects']);
    document.body.innerHTML = '';
  });

  it.each(SCREENS)('All tools, %s', async (_name, width) => {
    screenOf(width);
    const router = createRouter({
      routeTree: createRootRoute({ component: () => <CommandPalette pages={served} isOpen tools onOpenChange={() => undefined} /> }),
      history: createMemoryHistory({ initialEntries: ['/home'] }),
    });
    await act(async () => {
      render(<RouterProvider router={router} />);
      await router.load();
    });
    const to = (href: string) => [...document.querySelectorAll('a')].find((a) => a.getAttribute('href')?.endsWith(href))?.textContent;
    await waitFor(() => expect(to('/computers/projects')).toBe('Projects'));
    expect(to('/ai/models')).toBe('Models & keys');
    expect(rawKeys()).toEqual([]);
  });

  describe.each(SCREENS)('%s', (_name, width) => {
    it.each(served.map((page) => [page.id, page] as const))('%s', async (_id, page) => {
      screenOf(width);
      await renderPage(page);
      // What the samples answer is drawn, not only the frame before it.
      await waitFor(() => {
        expect(document.body.textContent?.trim()).not.toBe('');
        expect(document.querySelector('[aria-busy="true"]')).toBeNull();
      }, { timeout: 15_000 });
      expect(rawKeys()).toEqual([]);
    });
  });
});

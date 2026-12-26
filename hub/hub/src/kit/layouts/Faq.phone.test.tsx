// Vitest: the closed row is the page's only fold, on a phone as on a wide screen: it says how many questions there are,
// opening it brings all of them at once (no second "show the rest" button), and a link to any of them lands on it.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, useRouter } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hubHref, hubNavigate } from '../../app/hrefs';
import { Faq, FaqLink, type FaqItem } from './Faq';
import { openQuestions } from './faq.testkit';

const NAMES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const items = (n: number): FaqItem[] => NAMES.slice(0, n).map((id) => ({ id, q: `Question ${id}?`, a: `Answer ${id}.` }));

/** The Hub's links go through the router, as in the app. */
function Bridge({ children }: { children: ReactNode }) {
  const router = useRouter();
  return (
    <AriaRouterProvider navigate={(to) => hubNavigate(to, (href) => void router.navigate({ href } as never))} useHref={hubHref}>
      {children}
    </AriaRouterProvider>
  );
}

/** The page at a viewport `width`: matchMedia answers the width queries against it. */
async function mount(width: number, count: number, path = '/', above: ReactNode = null) {
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return { matches: m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false, media: q, addEventListener: () => {}, removeEventListener: () => {} };
  });
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <Bridge>{above}<Faq faq={{ items: items(count) }} /></Bridge> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const buttons = () => within(document.getElementById('faq')!).getAllByRole('button').map((b) => b.textContent);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Faq: one fold at every width', () => {
  it.each([390, 768, 1440])('%d px: one closed row with the number; open, every question and no other button', async (width) => {
    await mount(width, 8);
    expect(buttons()).toEqual(['Questions']);
    expect(document.getElementById('faq')).toHaveTextContent(/^Questions8/);
    openQuestions();
    expect(buttons()).toEqual(['Questions', ...items(8).map((i) => i.q)]);
  });

  it('a phone: a link that names a question far down opens the row and the question', async () => {
    await mount(390, 8, '/#faq-seven');
    expect(buttons()).toHaveLength(9);
    expect(screen.getByRole('button', { name: 'Question seven?' })).toHaveAttribute('aria-expanded', 'true');
  });

  it('a phone: a link on the page to a question in the closed row opens it and lands, no peek', async () => {
    // jsdom draws nothing: every connected element counts as drawn here.
    const drawn = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility');
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value: () => true });
    try {
      await mount(390, 8, '/', <FaqLink item={items(8)[6]!}>How seven works</FaqLink>);
      expect(buttons()).toEqual(['Questions']);
      await userEvent.click(screen.getByRole('link', { name: 'How seven works' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      const seven = screen.getByRole('button', { name: 'Question seven?' });
      await waitFor(() => expect(seven).toHaveFocus());
      expect(seven).toHaveAttribute('aria-expanded', 'true');
    } finally {
      if (drawn) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', drawn);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).checkVisibility;
    }
  });
});

// Vitest: on a phone (below 600 px) a list of seven questions or more shows its first four and a button that names how
// many there are. From a tablet's width up nothing is folded: every question is in the page and there is no button.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider, useRouter } from '@tanstack/react-router';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { RouterProvider as AriaRouterProvider } from 'react-aria-components';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hubHref, hubNavigate } from '../../app/hrefs';
import { interpolate } from '../strings';
import strings from '../strings.en.json';
import { Faq, FaqLink, type FaqItem } from './Faq';

const NAMES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];
const items = (n: number): FaqItem[] => NAMES.slice(0, n).map((id) => ({ id, q: `Question ${id}?`, a: `Answer ${id}.` }));
const allOf = (n: number) => interpolate(strings['faq.all'], { total: n });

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

const questions = () => within(document.getElementById('faq')!).getAllByRole('button').map((b) => b.textContent).filter((x) => x?.startsWith('Question'));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Faq on a phone', () => {
  it('shows the first four of a long list; the button brings the rest, in place, and the focus goes to the fifth', async () => {
    await mount(390, 8);
    expect(questions()).toEqual(['Question one?', 'Question two?', 'Question three?', 'Question four?']);
    await userEvent.click(screen.getByRole('button', { name: allOf(8) }));
    expect(questions()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: allOf(8) })).toBeNull();
    await waitFor(() => expect(screen.getByRole('button', { name: 'Question five?' })).toHaveFocus());
  });

  it('a link to a question further down opens the whole list', async () => {
    await mount(390, 8, '/#faq-seven');
    expect(questions()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: allOf(8) })).toBeNull();
  });

  it('a link to one of the first four leaves the list folded', async () => {
    await mount(390, 8, '/#faq-two');
    expect(questions()).toHaveLength(4);
  });

  it('a link on the page to a question that is folded away opens the list and lands on it, no peek', async () => {
    // jsdom draws nothing: every connected element counts as drawn here.
    const drawn = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'checkVisibility');
    Object.defineProperty(HTMLElement.prototype, 'checkVisibility', { configurable: true, value: () => true });
    try {
      await mount(390, 8, '/', <FaqLink item={items(8)[6]!}>How seven works</FaqLink>);
      expect(questions()).toHaveLength(4);
      await userEvent.click(screen.getByRole('link', { name: 'How seven works' }));
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(questions()).toHaveLength(8);
      const seven = screen.getByRole('button', { name: 'Question seven?' });
      await waitFor(() => expect(seven).toHaveFocus());
      expect(seven).toHaveAttribute('aria-expanded', 'true');
    } finally {
      if (drawn) Object.defineProperty(HTMLElement.prototype, 'checkVisibility', drawn);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).checkVisibility;
    }
  });

  it('six questions are all shown', async () => {
    await mount(390, 6);
    expect(questions()).toHaveLength(6);
    expect(screen.queryByRole('button', { name: allOf(6) })).toBeNull();
  });
});

describe('Faq from a tablet up', () => {
  it.each([600, 768, 1024, 1440])('%d px: every question is in the page and nothing asks for more', async (width) => {
    await mount(width, 8);
    expect(questions()).toHaveLength(8);
    expect(screen.queryByRole('button', { name: allOf(8) })).toBeNull();
  });
});

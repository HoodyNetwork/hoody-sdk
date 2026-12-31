// Vitest: the questions on a phone. The panel fills the screen, so its arrow leads back to the page, also from an open answer.
// The keyboard stays away: its keys would cover the questions. On a wide screen there is no arrow.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Faq, type FaqItem } from './Faq';
import { QuestionsSlot } from './headQuestions';

const items: FaqItem[] = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'].map((id) => ({ id, q: `Question ${id}?`, a: `Answer ${id}.` }));

/** The page at a viewport `width`: matchMedia answers the width queries against it. */
async function mount(width: number, path = '/') {
  vi.stubGlobal('matchMedia', (q: string) => {
    const m = /\(width\s*(<|>=)\s*(\d+)px\)/.exec(q);
    return { matches: m ? (m[1] === '<' ? width < Number(m[2]) : width >= Number(m[2])) : false, media: q, addEventListener: () => {}, removeEventListener: () => {} };
  });
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <main><h1>Page</h1><QuestionsSlot /><Faq faq={{ items }} /></main> }),
    history: createMemoryHistory({ initialEntries: [path] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const panel = () => screen.queryByRole('dialog', { name: 'Questions' });
const press = (name: string) => userEvent.click(within(panel()!).getByRole('button', { name }));

afterEach(() => vi.unstubAllGlobals());

describe('the questions on a phone', () => {
  it('an answer opens between the questions, and the arrow leads back to the page', async () => {
    await mount(390);
    await userEvent.click(screen.getByRole('button', { name: 'Questions' }));
    await new Promise((r) => setTimeout(r, 450));
    expect(document.activeElement).not.toBe(within(panel()!).getByRole('searchbox'));
    await press('Question two?');
    expect(panel()).toHaveTextContent('Answer two.');
    expect(panel()).toHaveTextContent('Question one?');
    await press('Back to the page');
    await waitFor(() => expect(panel()).toBeNull());
  });

  it('a link to a question opens its answer among all the others', async () => {
    await mount(390, '/#faq-seven');
    await waitFor(() => expect(panel()).toHaveTextContent('Answer seven.'));
    for (const i of items) expect(within(panel()!).getByRole('button', { name: i.q })).toBeInTheDocument();
  });

  it('a wide screen has no arrow, with an answer open neither', async () => {
    await mount(1440);
    await userEvent.click(screen.getByRole('button', { name: 'Questions' }));
    await press('Question two?');
    expect(within(panel()!).queryByRole('button', { name: 'Back to the page' })).toBeNull();
  });
});

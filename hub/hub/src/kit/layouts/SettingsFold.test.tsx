// SettingsSection.fold: the card's own title is its fold, closed at first, so no line inside the card repeats the title. The
// rail and ?section= lead to the card as to every other, and leave the fold as it is.
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SettingsPage, type SettingsSection } from './Layouts';

const sections: SettingsSection[] = [
  { id: 'plain', title: 'Accounts', content: <p>two accounts</p> },
  { id: 'fine', title: 'Fine print', fold: true, content: <p>exact names</p> },
];

beforeEach(() => { vi.spyOn(HTMLElement.prototype, 'scrollTo').mockImplementation(() => {}); });
afterEach(() => vi.restoreAllMocks());

async function open(start = '/') {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <div id="hub-main"><SettingsPage header={{ title: 'Models' }} sections={sections} /></div> }),
    history: createMemoryHistory({ initialEntries: [start] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}
const card = (name: string) => screen.getByRole('region', { name });
const fold = () => within(card('Fine print')).getByRole('button', { name: 'Fine print' });

describe('SettingsPage: a card folded by its title', () => {
  it('is closed at first; a press on the title opens it and the next one closes it; the title stands in the card once', async () => {
    await open();
    expect(within(card('Fine print')).getAllByText('Fine print')).toHaveLength(1);
    expect(within(card('Fine print')).getByRole('heading', { level: 2, name: 'Fine print' })).toContainElement(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByText('exact names')).not.toBeVisible();
    await userEvent.click(fold());
    expect(fold()).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText('exact names')).toBeVisible();
    // What the button says it controls is what it shows.
    expect(document.getElementById(fold().getAttribute('aria-controls')!)).toContainElement(screen.getByText('exact names'));
    await userEvent.click(fold());
    expect(screen.getByText('exact names')).not.toBeVisible();
  });

  it('opens from the keyboard', async () => {
    await open();
    fold().focus();
    await userEvent.keyboard('{Enter}');
    expect(screen.getByText('exact names')).toBeVisible();
  });

  it('a card without it has no button in its title and shows its content', async () => {
    await open();
    expect(within(card('Accounts')).queryByRole('button')).toBeNull();
    expect(screen.getByText('two accounts')).toBeVisible();
  });

  it('?section= leads to the card and leaves it closed', async () => {
    await open('/?section=fine');
    expect(document.querySelector('[data-nav][aria-current="true"]')).toHaveTextContent('Fine print');
    expect(fold()).toHaveAttribute('aria-expanded', 'false');
  });
});

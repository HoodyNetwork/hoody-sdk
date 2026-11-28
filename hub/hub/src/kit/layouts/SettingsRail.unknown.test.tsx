// SettingsPage rail with a ?section= that names no section: the rail keeps exactly one Tab stop, the first entry, and it
// is the current one (an unknown id never becomes the current item).
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SettingsPage, type SettingsSection } from './Layouts';

const sections: SettingsSection[] = [
  { id: 'profile', title: 'Profile', content: <p>p</p> },
  { id: 'password', title: 'Password', content: <p>pw</p> },
  { id: 'agent', title: 'Agent sign-in', content: <p>agent</p> },
];

async function open(at: string) {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <SettingsPage header={{ title: 'Account' }} sections={sections} /> }),
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
}

const rail = () => sections.map((x) => screen.getByRole('button', { name: x.title }));

describe('SettingsPage rail, unknown section link', () => {
  it('keeps exactly one tabbable, current entry: the first', async () => {
    await open('/?section=nope');
    const buttons = rail();
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[0]]);
    expect(buttons.filter((b) => b.getAttribute('aria-current') === 'true')).toEqual([buttons[0]]);
  });

  it('a known section link makes that entry the tab stop', async () => {
    await open('/?section=agent');
    const buttons = rail();
    expect(buttons.filter((b) => b.tabIndex === 0)).toEqual([buttons[2]]);
  });
});

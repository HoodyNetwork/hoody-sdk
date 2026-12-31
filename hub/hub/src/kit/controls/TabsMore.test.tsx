import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from '@tanstack/react-router';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ViewStrip } from '../layouts/views';
import { Tabs, type TabItem } from './Tabs';

const items: TabItem[] = [
  { id: 'a', label: 'Overview', content: 'Overview body' },
  { id: 'b', label: 'Tasks', badge: 2, badgeUnit: () => 'tasks', content: 'Tasks body' },
  { id: 'c', label: 'Apps', content: 'Apps body', marks: {
    items: [{ id: 'slack', name: 'Slack', icon: 'slack', state: 'Failed', dot: 'danger' }],
    says: 'Slack failed',
  } },
];

it('reaches marked tabs by keyboard and labels the open panel with the menu tab', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  const { rerender } = render(<Tabs items={items} label="Work" shown={1} onChange={onChange} />);
  const more = screen.getByRole('tab', { name: 'More' });
  expect(more).toHaveAccessibleDescription('Needs a look');
  await user.tab();
  await user.keyboard('{End}{ArrowDown}');
  expect(await screen.findByRole('menuitem', { name: /Tasks.*2 tasks/ })).toBeInTheDocument();
  expect(screen.getByRole('menuitem', { name: 'Apps' })).toHaveAccessibleDescription('Slack failed');
  await user.keyboard('{End}{Enter}');
  expect(onChange).toHaveBeenCalledWith('c');
  rerender(<Tabs items={items} label="Work" shown={1} value="c" />);
  expect(screen.getByRole('tab', { name: 'Apps', selected: true })).toHaveAttribute('aria-controls', screen.getByRole('tabpanel').id);
  expect(screen.getByRole('tabpanel')).toHaveTextContent('Apps body');
});

it('opens a menu tab by address and writes the next choice to that parameter', async () => {
  const plain = items.map(({ id, label, content }) => ({ id, label, content }));
  const routeTree = createRootRoute({ component: () => <Tabs label="Work" shown={1} items={plain} param="view" /> });
  const history = createMemoryHistory({ initialEntries: ['/?view=c'] });
  const router = createRouter({ routeTree, history });
  await act(async () => {
    render(<RouterProvider router={router} />);
    await router.load();
  });
  await userEvent.click(screen.getByRole('tab', { name: 'Apps', selected: true }));
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Tasks' }));
  expect(await screen.findByText('Tasks body')).toBeInTheDocument();
  expect(history.location.search).toBe('?view=b');
});

it('keeps route addresses on menu entries', async () => {
  const views = items.map(({ id, label }) => ({ id, label }));
  render(<ViewStrip views={{ label: 'Work', items: views, value: 'a', shown: 1, hrefOf: (id) => '/' + id, onChange: vi.fn() }} />);
  await userEvent.click(screen.getByRole('tab', { name: 'More' }));
  expect(await screen.findByRole('menuitem', { name: 'Apps' })).toHaveAttribute('href', '/c');
});

it('keeps a lone extra tab and all editable tabs in the row', () => {
  const { rerender } = render(<Tabs items={items} label="Work" shown={2} />);
  expect(screen.getAllByRole('tab')).toHaveLength(3);
  rerender(<Tabs items={items} label="Work" shown={1} edit={{ onRename: vi.fn() }} />);
  expect(screen.getAllByRole('tab')).toHaveLength(3);
});

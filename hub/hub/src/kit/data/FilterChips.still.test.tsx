// A filter's list while it is open: an option that comes or goes moves none of the others (kit/overlays/Menu.still.ts).
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { FilterChips, type FilterChip } from './FilterChips';

const ROLE = { single: 'menuitemradio', multi: 'menuitemcheckbox' } as const;

it.each(['single', 'multi'] as const)('%s: a late option joins at the end, one that has gone stays in its place and chooses nothing', (kind) => {
  const onChange = vi.fn();
  const rows = () => screen.getAllByRole(ROLE[kind]).map((r) => r.getAttribute('data-key'));
  const filters = (...ids: string[]): FilterChip[] => [{ id: 'state', label: 'State', kind, value: undefined, required: true, onChange, options: ids.map((x) => ({ value: x, label: x })) }];
  const { rerender } = render(<FilterChips filters={filters('a', 'b', 'c')} />);
  const open = () => fireEvent.click(screen.getByRole('button', { name: /State/ }));
  open();
  expect(rows()).toEqual(['a', 'b', 'c']);
  rerender(<FilterChips filters={filters('new', 'a', 'c')} />);
  expect(rows()).toEqual(['a', 'b', 'c', 'new']);
  const gone = screen.getAllByRole(ROLE[kind])[1]!;
  expect(gone).toHaveAttribute('aria-disabled', 'true');
  fireEvent.click(gone);
  expect(onChange).not.toHaveBeenCalled();
  // Opened anew it is the list as it is now.
  fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });
  expect(screen.queryByRole('menu')).toBeNull();
  open();
  expect(rows()).toEqual(['new', 'a', 'c']);
});

// The tabs' More list while it is open: a tab that comes or goes moves none of the others (kit/overlays/Menu.still.ts).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Tabs, type TabItem } from './Tabs';

const tab = (id: string, badge = 2): TabItem => ({ id, label: id, badge });
const rows = () => screen.getAllByRole('menuitem').map((r) => r.getAttribute('data-key'));

it('a late tab joins at the end, and one that has gone stays in its place and opens nothing', async () => {
  const onChange = vi.fn();
  const strip = (...ids: string[]) => <Tabs items={ids.map((id) => tab(id))} label="Work" shown={1} onChange={onChange} />;
  const { rerender } = render(strip('a', 'b', 'c', 'd'));
  await userEvent.click(screen.getByRole('tab', { name: 'More' }));
  expect(rows()).toEqual(['b', 'c', 'd']);
  rerender(strip('a', 'b', 'new', 'd'));
  expect(rows()).toEqual(['b', 'c', 'd', 'new']);
  expect(screen.getAllByRole('menuitem')[1]).toHaveAttribute('aria-disabled', 'true');
  await userEvent.click(screen.getAllByRole('menuitem')[1]!);
  expect(onChange).not.toHaveBeenCalled();
  await userEvent.click(screen.getAllByRole('menuitem')[2]!);
  expect(onChange).toHaveBeenCalledWith('d');
});

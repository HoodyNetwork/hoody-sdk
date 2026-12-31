import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { Button, IconButton, LinkButton } from '../controls/Button';
import { ActionMenu } from '../overlays/Menu';
import { ColumnHead } from './ColumnHead';
import { PageHeader } from './PageHeader';

afterEach(() => vi.unstubAllGlobals());

it.each([
  { name: 'PageHeader', Head: PageHeader, existing: true },
  { name: 'ColumnHead', Head: ColumnHead, existing: false },
])('$name keeps the primary words and moves focus to one menu', async ({ Head, existing }) => {
  let resize: (width: number) => void;
  vi.stubGlobal('ResizeObserver', class {
    private parts = new Set<Element>();
    constructor(private notify: (entries: { target: Element; contentRect: { width: number } }[]) => void) {}
    observe(target: Element) {
      this.parts.add(target);
      if (!target.matches('header')) return;
      resize = width => this.notify([...this.parts].map(part => ({
        target: part,
        contentRect: { width: part === target ? width : part.matches('[data-head-gap]') ? 4 : part.childNodes.length || part.matches('span') ? 40 : 0 },
      })));
    }
    unobserve(target: Element) { this.parts.delete(target); }
    disconnect() { this.parts.clear(); }
  });
  const press = vi.fn();
  render(<Head title="Bots" subtitle="Your bots." primary={{ label: 'New Bot', icon: 'plus', onPress: vi.fn() }}
    menu={existing ? <ActionMenu items={[{ id: 'edit', label: 'Edit', onAction: vi.fn() }]} /> : undefined}
    actions={<>
      <Button onPress={press}>Ready-made Bots</Button>
      <IconButton label="Refresh" icon="reload" isDisabled disabledReason="Offline" onPress={vi.fn()} />
      <LinkButton href="https://example.org">Guide</LinkButton>
    </>}
  />);
  const button = screen.getByRole('button', { name: 'Ready-made Bots' });
  const row = button.closest('[data-head-row]')!;
  const full = (existing ? 7 : 6) * 44 - 4;
  act(() => resize(full));
  button.focus();
  act(() => resize(130));
  const more = screen.getByRole('button', { name: 'More actions' });
  expect(more).toHaveFocus();
  expect(row).toHaveAttribute('data-overflow');
  expect(row).not.toHaveAttribute('data-sign');
  expect(row).not.toHaveAttribute('data-crowded');
  await userEvent.click(more);
  const menu = within(await screen.findByRole('menu'));
  if (existing) expect(menu.getAllByRole('menuitem')[0]).toHaveTextContent('Edit');
  expect(menu.getByRole('menuitem', { name: 'Refresh' })).toHaveAccessibleDescription('Offline');
  expect(menu.getByRole('menuitem', { name: 'Guide' })).toHaveAttribute('href', 'https://example.org');
  expect(screen.getByText('Your bots.')).toBeVisible();
  await userEvent.click(menu.getByRole('menuitem', { name: 'Ready-made Bots' }));
  expect(press).toHaveBeenCalledOnce();
  // What they need in full decides, not whether they are folded now: one pixel short folds, the exact room shows them all.
  act(() => resize(full - 1));
  expect(row).toHaveAttribute('data-overflow');
  act(() => resize(full));
  expect(row).not.toHaveAttribute('data-overflow');
  expect(button).toBeInTheDocument();
});

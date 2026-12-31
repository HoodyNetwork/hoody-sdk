import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ColumnHead } from './ColumnHead';

afterEach(() => { vi.unstubAllGlobals(); });

it('gives the page one h1 and keeps its sentence behind About', async () => {
  render(<ColumnHead title="Notes" count={6} subtitle="Notes on your computers." />);
  expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  expect(screen.getByRole('heading', { name: 'Notes' })).toHaveAttribute('title', 'Notes');
  expect(screen.getByText('6')).toBeInTheDocument();
  expect(screen.queryByText('Notes on your computers.')).toBeNull();
  await userEvent.click(screen.getByRole('button', { name: 'About Notes' }));
  expect(await screen.findByRole('dialog')).toHaveTextContent('Notes on your computers.');
});

it('keeps the name and press when only the plus fits', async () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private notify: (entries: { target: Element; contentRect: { width: number } }[]) => void) {}
    observe(target: Element) {
      this.notify([{ target, contentRect: { width: target.tagName === 'SPAN' ? 80 : 12 } }]);
    }
    unobserve() {}
    disconnect() {}
  });
  const press = vi.fn();
  render(<ColumnHead title="Notes" primary={{ label: 'New note', icon: 'plus', onPress: press }} />);
  const button = screen.getByRole('button', { name: 'New note' });
  expect(button.closest('[data-sign]')).not.toBeNull();
  await userEvent.click(button);
  expect(press).toHaveBeenCalledOnce();
});

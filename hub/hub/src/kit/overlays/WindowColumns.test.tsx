// WindowColumns: the two parts keep their order and their place, whatever the width; the window that holds them is told to be wide.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WindowColumn, WindowColumns } from './WindowColumns';

const Form = ({ whole = false }: { whole?: boolean }) => (
  <WindowColumns whole={whole}>
    <WindowColumn><input aria-label="Which app?" /></WindowColumn>
    <WindowColumn>{whole ? null : <input aria-label="Computer" />}</WindowColumn>
  </WindowColumns>
);

describe('WindowColumns', () => {
  it('stands in the order of the Tab key and asks its window for room', () => {
    const { container } = render(<Form />);
    expect(screen.getAllByRole('textbox').map((x) => x.getAttribute('aria-label'))).toEqual(['Which app?', 'Computer']);
    expect(container.querySelector('[data-window-broad]')).not.toBeNull();
    expect(container.querySelectorAll('[data-window-column]')).toHaveLength(2);
  });

  it('a list over the whole width takes no focus away from the field above it', () => {
    const { rerender } = render(<Form />);
    const field = screen.getByRole('textbox', { name: 'Which app?' });
    field.focus();
    rerender(<Form whole />);
    expect(screen.getByRole('textbox', { name: 'Which app?' })).toBe(field);
    expect(field).toHaveFocus();
    rerender(<Form />);
    expect(field).toHaveFocus();
  });
});

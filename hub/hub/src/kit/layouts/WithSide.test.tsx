import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';
import { WithSide } from './WithSide';

it('keeps the main field mounted as the named side comes and goes', () => {
  const view = (side?: string | null) => (
    <WithSide side={side} sideLabel="Work on Atlas" sideFill>
      <input aria-label="Name" />
    </WithSide>
  );
  const { rerender } = render(view());
  const field = screen.getByRole('textbox');
  expect(screen.queryByRole('complementary')).toBeNull();
  rerender(view('Tasks'));
  expect(screen.getByRole('complementary', { name: 'Work on Atlas' })).toHaveTextContent('Tasks');
  expect(screen.getByRole('textbox')).toBe(field);
  rerender(view(null));
  expect(screen.queryByRole('complementary')).toBeNull();
  expect(screen.getByRole('textbox')).toBe(field);
});

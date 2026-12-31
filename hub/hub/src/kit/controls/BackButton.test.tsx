// A button that leads back has its arrow before the words, pointing back and mirrored right to left, and none after them.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { BackButton } from './BackButton';

it('the arrow stands before the words, and pressing goes back', async () => {
  const back = vi.fn();
  render(<BackButton onPress={back}>Back to the list</BackButton>);
  const button = screen.getByRole('button', { name: 'Back to the list' });
  expect(button.firstElementChild).toHaveAttribute('data-icon-mirror');
  expect(button.lastElementChild).toHaveTextContent('Back to the list');
  expect(button).not.toHaveAttribute('data-glyph');
  await userEvent.click(button);
  expect(back).toHaveBeenCalledOnce();
});

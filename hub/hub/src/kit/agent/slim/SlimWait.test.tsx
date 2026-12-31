import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { SlimWait } from './SlimWait';

it('says the name that is known, and the way back works at once', () => {
  const back = vi.fn();
  const { container } = render(<SlimWait title="Chief" face={{ kind: 'bot' }} onChats={back} />);
  expect(screen.getByRole('heading', { name: 'Chief' })).toBeTruthy();
  expect(container.querySelector('[data-kind="bot"]')).toBeTruthy();
  screen.getByRole('button', { name: 'All chats' }).click();
  expect(back).toHaveBeenCalledOnce();
});

it('never guesses a name: unknown, it says that it loads, and shows no face', () => {
  const { container } = render(<SlimWait title={null} face={{ kind: 'bot' }} onChats={() => undefined} />);
  expect(screen.getByRole('heading').textContent).toBe('Loading…');
  expect(container.querySelector('[data-kind="bot"]')).toBeNull();
  expect(container.textContent).not.toContain('New chat');
});

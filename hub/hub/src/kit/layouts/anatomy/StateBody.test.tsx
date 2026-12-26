// A drawer's or a pane's whole body drawn from its state: the page's own title and sentence, one or two actions, and the
// main one quiet where the page's decisive button stands elsewhere.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { Button } from '../../controls/Button';
import { StateBody } from './StateBody';

const act = (id: string, label: string, onPress = () => {}) => ({ id, label, onPress });

it('draws the action, and the second one beside it', async () => {
  const user = userEvent.setup();
  const check = vi.fn(), dismiss = vi.fn();
  render(<StateBody state={{ kind: 'notHere', title: 'Not sure yet', body: 'The answer was lost.', action: act('check', 'Check again', check), second: act('dismiss', 'Dismiss', dismiss) }} />);
  expect(screen.getByText('Not sure yet')).toBeInTheDocument();
  expect(screen.getByText('The answer was lost.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Check again' }));
  await user.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(check).toHaveBeenCalledTimes(1);
  expect(dismiss).toHaveBeenCalledTimes(1);
});

it('draws the action as the main button, or as a secondary where it is quiet', () => {
  render(
    <>
      <Button variant="primary">Main</Button>
      <Button variant="secondary">Other</Button>
      <StateBody state={{ kind: 'notHere', title: 'One', action: act('a', 'Loud') }} />
      <StateBody state={{ kind: 'notHere', title: 'Two', quiet: true, action: act('b', 'Quiet') }} />
    </>,
  );
  const look = (name: string) => screen.getByRole('button', { name }).className;
  expect(look('Main')).not.toBe(look('Other'));
  expect(look('Loud')).toBe(look('Main'));
  expect(look('Quiet')).toBe(look('Other'));
});

it('a failed read keeps the page\'s own title and sentence, and Try again', async () => {
  const user = userEvent.setup();
  const again = vi.fn();
  render(<StateBody state={{ kind: 'failed', title: 'Computer not loaded', body: 'Its list did not answer.', error: new Error('x'), onRetry: again }} />);
  expect(screen.getByText('Computer not loaded')).toBeInTheDocument();
  expect(screen.getByText('Its list did not answer.')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: /try again/i }));
  expect(again).toHaveBeenCalledTimes(1);
});

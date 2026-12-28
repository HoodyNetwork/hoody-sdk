// A row of the folded list that cannot be opened (a locked Bot) stays in reach: it takes the keyboard, says its name and
// state, and a press opens nothing.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { PaneStrip } from './PaneStrip';

afterEach(cleanup);

const draw = () => {
  const onPick = vi.fn();
  render(
    <PaneStrip
      groups={[[
        { key: 'atlas', name: 'Atlas', state: 'Idle', mark: null },
        { key: 'vault', name: 'Vault', state: 'Locked', mark: null, off: true },
      ]]}
      selected="atlas"
      onPick={onPick}
    />,
  );
  return onPick;
};

it('a row that is off can be focused and says its name, its state and that it is off', () => {
  draw();
  const row = screen.getByRole('button', { name: 'Vault, Locked' });
  act(() => row.focus());
  expect(document.activeElement).toBe(row);
  expect(row).toHaveAttribute('aria-disabled', 'true');
  expect(row).not.toHaveAttribute('disabled');
});

it('a press or a key on it opens nothing; the row beside it opens', () => {
  const onPick = draw();
  const row = screen.getByRole('button', { name: 'Vault, Locked' });
  fireEvent.click(row);
  fireEvent.keyDown(row, { key: 'Enter' });
  fireEvent.keyUp(row, { key: 'Enter' });
  expect(onPick).not.toHaveBeenCalled();
  const other = screen.getByRole('button', { name: 'Atlas, Idle' });
  expect(other).not.toHaveAttribute('aria-disabled');
  fireEvent.click(other);
  expect(onPick).toHaveBeenCalledExactlyOnceWith('atlas');
});

// The selected detail has independent controls and never takes over the radio label.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, it, vi } from 'vitest';
import { ChoiceCards } from './ChoiceCards';

it('opens the selected detail, keeps field arrows local and skips a locked choice', async () => {
  const user = userEvent.setup();
  const changed = vi.fn();
  function Editor() {
    const [value, setValue] = useState('a');
    return (
      <ChoiceCards label="Place" value={value} onChange={(next) => { changed(next); setValue(next); }} options={[
        { value: 'a', name: 'Local', flag: 'Current', line: 'On disk', cue: 'Free' },
        { value: 'b', name: 'Unavailable', isDisabled: true },
        { value: 'c', name: 'Other', detail: <input aria-label="Name" /> },
      ]} />
    );
  }
  render(<Editor />);
  expect(screen.queryByRole('textbox')).toBeNull();
  expect(screen.getByRole('radio', { name: 'Local' })).toHaveAccessibleDescription('Current On disk Free');
  await user.click(screen.getByRole('radio', { name: 'Unavailable' }));
  expect(changed).not.toHaveBeenCalled();
  await user.click(screen.getByRole('radio', { name: 'Other' }));
  expect(screen.getByRole('radio', { name: 'Other' })).toBeChecked();
  const input = screen.getByRole('textbox', { name: 'Name' });
  expect(input.closest('label')).toBeNull();
  await user.type(input, 'abc{ArrowLeft}d');
  expect(input).toHaveValue('abdc');
  expect(changed.mock.calls).toEqual([['c']]);
  await user.click(screen.getByRole('radio', { name: 'Local' }));
  expect(screen.queryByRole('textbox')).toBeNull();
});

it('says why the choice cannot stand under the cards, as the description of the whole choice', () => {
  const cards = (errorMessage?: string) => (
    <ChoiceCards label="Place" value="a" onChange={() => {}} errorMessage={errorMessage} options={[{ value: 'a', name: 'Local' }]} />
  );
  const { rerender } = render(cards());
  const group = screen.getByRole('radiogroup', { name: 'Place' });
  expect(group).not.toHaveAttribute('aria-invalid');
  expect(screen.queryByRole('alert')).toBeNull();
  rerender(cards('That place is gone.'));
  expect(screen.getByRole('radiogroup', { name: 'Place' })).toBe(group);
  expect(group).toHaveAttribute('aria-invalid', 'true');
  expect(group).toHaveAccessibleDescription('That place is gone.');
  expect(screen.getByRole('alert')).toHaveTextContent('That place is gone.');
});

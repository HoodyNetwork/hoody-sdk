// A letter on a closed Select takes the next choice that starts with it, without opening the list. Choices that are off are
// passed over, and a letter that fits none stays free for the page (its own shortcuts).
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { answerJumpWait } from '../jumpWait';
import { Pick } from '../pick/Pick';
import { Select } from './more';

const OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'later', label: 'Later', isDisabled: true },
  { value: 'last', label: 'Last' },
  { value: 'high', label: 'Élevée' },
];

function draw() {
  const onChange = vi.fn(), page = vi.fn();
  function Host() {
    const [value, setValue] = useState('none');
    return <Select label="Priority" options={OPTIONS} value={value} onChange={(v) => { onChange(v); setValue(v); }} />;
  }
  render(<Host />);
  const heard = (e: KeyboardEvent) => page(e.key);
  document.addEventListener('keydown', heard);
  onTestFinished(() => document.removeEventListener('keydown', heard));
  const field = screen.getByRole('button', { name: /Priority/ });
  field.focus();
  return { onChange, page, field };
}

describe('a letter on a closed Select', () => {
  it('takes the next choice that starts with it, round and round, past one that is off', async () => {
    const user = userEvent.setup();
    const { onChange, page, field } = draw();
    await user.keyboard('l');
    await user.keyboard('L');
    await user.keyboard('l');
    await user.keyboard('e');
    expect(onChange.mock.calls.map(([v]) => v)).toEqual(['low', 'last', 'low', 'high']);
    expect(screen.queryByRole('option')).toBeNull();
    expect(field).toHaveTextContent('Élevée');
    expect(page).not.toHaveBeenCalled();
  });

  it('changes nothing for a letter that fits none, for the only one that fits, or with Ctrl', async () => {
    const user = userEvent.setup();
    const { onChange, page, field } = draw();
    await user.keyboard('x');
    expect(page).toHaveBeenCalledWith('x');
    await user.keyboard('n');
    fireEvent.keyDown(field, { key: 'l', ctrlKey: true });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('a key held down moves one choice only, and the page does not hear it', () => {
    const { onChange, page, field } = draw();
    fireEvent.keyDown(field, { key: 'l' });
    fireEvent.keyDown(field, { key: 'l', repeat: true });
    fireEvent.keyDown(field, { key: 'l', repeat: true });
    expect(onChange.mock.calls.map(([v]) => v)).toEqual(['low']);
    expect(page).not.toHaveBeenCalled();
  });

  it('leaves the second letter of a jump (g, then l) to the page', async () => {
    const user = userEvent.setup();
    const { onChange, page } = draw();
    onTestFinished(answerJumpWait(() => true));
    await user.keyboard('l');
    expect(onChange).not.toHaveBeenCalled();
    expect(page).toHaveBeenCalledWith('l');
  });

  it('changes nothing where a choice is saved at once (letters={false})', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select letters={false} label="Mailbox" options={OPTIONS} value="none" onChange={onChange} />);
    screen.getByRole('button', { name: /Mailbox/ }).focus();
    await user.keyboard('l');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('is a Select\'s alone: a field of its own kind (the top bar\'s realm) keeps its choice', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Pick plain label="Realm" value="a" onChange={onChange} rows={[{ id: 'a', name: 'All' }, { id: 'l', name: 'Lab' }]} />);
    screen.getByRole('button', { name: /Realm/ }).focus();
    await user.keyboard('l');
    expect(onChange).not.toHaveBeenCalled();
  });
});

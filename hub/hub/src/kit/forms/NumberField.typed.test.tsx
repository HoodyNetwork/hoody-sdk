// NumberField reads what a person types or pastes as React Aria's parser reads it: zeros in front, spaces, a point at
// the end and -0 are taken as typed, and a paste over the whole field is committed at once.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NumberField } from './more';

function setup(step?: number) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<NumberField label="Count" onChange={onChange} step={step} />);
  const box = screen.getByRole('textbox', { name: 'Count' }) as HTMLInputElement;
  return { user, onChange, box };
}

describe('NumberField: typed text is read as the parser reads it', () => {
  it('zeros in front: "030" is 30', async () => {
    const { user, onChange, box } = setup();
    await user.type(box, '030');
    expect(box.value).toBe('030');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(30);
    expect(box.value).toBe('30');
  });

  it('no point goes in where only whole numbers count', async () => {
    const { user, onChange, box } = setup();
    await user.type(box, '2.5');
    expect(box.value).toBe('25');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(25);
  });

  it('a point at the end, in a field with decimals: "12." is 12', async () => {
    const { user, onChange, box } = setup(0.5);
    await user.type(box, '12.');
    expect(box.value).toBe('12.');
    expect(box).not.toHaveAttribute('aria-invalid', 'true');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(12);
    expect(box.value).toBe('12');
  });

  it('spaces around the number are dropped: " 5 " is 5', async () => {
    const { user, onChange, box } = setup();
    await user.type(box, ' 5 ');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(5);
    expect(box.value).toBe('5');
  });

  it('a paste over the whole field: "030" is 30, committed and shown at once', async () => {
    const { user, onChange, box } = setup();
    await user.click(box);
    await user.paste('030');
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith(30);
    expect(box.value).toBe('30');
  });

  it('"-0" is read as the parser reads it, and Enter commits it', async () => {
    const { user, onChange, box } = setup();
    await user.type(box, '-0{Enter}');
    expect(onChange).toHaveBeenCalledTimes(1);
    // Zero, whichever sign the parser gives it.
    expect(Math.abs(onChange.mock.calls[0]![0] as number)).toBe(0);
  });
});

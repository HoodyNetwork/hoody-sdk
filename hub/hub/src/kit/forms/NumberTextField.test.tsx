// NumberTextField: the draft stays text, only digits go into it, it follows every key, empty stays '', and a number
// outside the limits stays as typed with a sentence under it.
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { NumberTextField, type NumberTextFieldProps } from './NumberTextField';

function setup(props: Partial<NumberTextFieldProps> = {}) {
  const user = userEvent.setup();
  const onChange = vi.fn();
  function Kept() {
    const [value, setValue] = useState(props.value ?? '');
    return <NumberTextField label="Days" {...props} value={value} onChange={(v) => { onChange(v); setValue(v); }} />;
  }
  render(<><Kept /><button type="button">Next</button></>);
  return { user, onChange, box: screen.getByRole<HTMLInputElement>('textbox', { name: 'Days' }) };
}

describe('NumberTextField', () => {
  it('letters, a minus and a point do not go in, and the draft hears nothing of them', async () => {
    const { user, onChange, box } = setup({ minValue: 1, maxValue: 3650 });
    await user.type(box, 'dsfdsfa-.');
    expect(box.value).toBe('');
    expect(onChange).not.toHaveBeenCalled();
    await user.type(box, '3x0');
    expect(box.value).toBe('30');
    expect(onChange.mock.calls).toEqual([['3'], ['30']]);
  });

  it('a pasted word does not go in, a pasted number does', async () => {
    const { user, onChange, box } = setup({ minValue: 1 });
    await user.click(box);
    await user.paste('dsfdsfa');
    expect(box.value).toBe('');
    expect(onChange).not.toHaveBeenCalled();
    await user.paste('45');
    expect(box.value).toBe('45');
    expect(onChange).toHaveBeenLastCalledWith('45');
  });

  it('may be emptied again: the draft is then an empty text', async () => {
    const { user, onChange, box } = setup({ value: '7', minValue: 1, placeholder: 'Never' });
    await user.clear(box);
    await user.tab();
    expect(onChange.mock.calls).toEqual([['']]);
    expect(box.value).toBe('');
    expect(box.placeholder).toBe('Never');
  });

  it('a number outside the limits stays as typed, without thousands separators, and one sentence says so', async () => {
    const { user, onChange, box } = setup({ minValue: 1, maxValue: 65535 });
    await user.type(box, '80800');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('80800');
    expect(box.value).toBe('80800');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(box).toHaveAccessibleDescription('Enter a number from 1 to 65535.');
    await user.type(box, '{Backspace}');
    expect(box.value).toBe('8080');
    expect(box).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('a number below the least may be typed through; only leaving says that it is too small', async () => {
    const { user, onChange, box } = setup({ minValue: 10 });
    await user.type(box, '1');
    expect(box).not.toHaveAttribute('aria-invalid', 'true');
    await user.type(box, '5');
    expect(onChange.mock.calls).toEqual([['1'], ['15']]);
    await user.type(box, '{Backspace}');
    await user.tab();
    expect(box.value).toBe('1');
    expect(screen.getByText('Enter 10 or more.')).toBeInTheDocument();
  });

  it('the page\'s own words stand in place of the kit\'s', async () => {
    const { user, box } = setup({ minValue: 1, maxValue: 9, errorMessage: 'Too many.' });
    await user.type(box, '80');
    await user.tab();
    expect(box).toHaveAccessibleDescription('Too many.');
    expect(screen.queryByText(/Enter a number/)).toBeNull();
  });

  it('from outside the limits the arrows come back to the nearest one', async () => {
    const { user, onChange, box } = setup({ value: '99', minValue: 1, maxValue: 9 });
    await user.type(box, '{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('9');
  });

  it('a unit that is a word follows the number: 1 day, 30 days', async () => {
    const { user, box } = setup({ value: '1', measure: 'day' });
    expect(screen.getByText('day')).toBeInTheDocument();
    expect(box).toHaveAccessibleDescription('day');
    await user.type(box, '0');
    expect(screen.getByText('days')).toBeInTheDocument();
  });

  it('digits after the point can be deleted and typed anew; the text is not rewritten under the hand', async () => {
    const { user, onChange, box } = setup({ value: '1.05', decimals: 2 });
    await user.type(box, '{Backspace}');
    expect(box.value).toBe('1.0');
    await user.type(box, '7');
    expect(box.value).toBe('1.07');
    expect(onChange.mock.calls).toEqual([['1'], ['1.07']]);
    await user.tab();
    expect(box.value).toBe('1.07');
  });

  it('a number the page has from elsewhere replaces what is being typed, however it was typed', async () => {
    for (const typed of ['45', '060', '1.0']) {
      const user = userEvent.setup();
      let read: (v: string) => void = () => undefined;
      function Page() {
        const [value, setValue] = useState('5');
        read = setValue;
        return <NumberTextField label="Limit" decimals={2} value={value} onChange={setValue} />;
      }
      const { unmount } = render(<Page />);
      const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Limit' });
      await user.clear(box);
      await user.type(box, typed);
      expect(box.value).toBe(typed);
      act(() => read('30'));
      expect(box.value).toBe('30');
      unmount();
    }
  });

  describe('back to the number from before the typing: the page hears it, and it stays after leaving', () => {
    const six = async (more: Partial<NumberTextFieldProps> = {}) => {
      const all = setup({ value: '5', minValue: 1, maxValue: 99, ...more });
      await all.user.clear(all.box);
      await all.user.type(all.box, '6');
      expect(all.onChange).toHaveBeenLastCalledWith('6');
      return all;
    };
    const five = async ({ user, onChange, box }: Awaited<ReturnType<typeof six>>) => {
      expect(box.value).toBe('5');
      expect(onChange).toHaveBeenLastCalledWith('5');
      await user.tab();
      expect(box.value).toBe('5');
      expect(onChange).toHaveBeenLastCalledWith('5');
    };
    it('by the arrow key', async () => {
      const all = await six();
      await all.user.keyboard('{ArrowDown}');
      await five(all);
    });
    it('by the small button', async () => {
      const all = await six();
      await all.user.click(screen.getByRole('button', { name: /Decrease/ }));
      await five(all);
    });
    it('by a paste over the whole field', async () => {
      const all = await six();
      all.box.select();
      await all.user.paste('5');
      await five(all);
    });
    it('by Home, where it is the least', async () => {
      const all = await six({ minValue: 5 });
      await all.user.keyboard('{Home}');
      await five(all);
    });
    it('by a paste while the text is not yet how its number is written', async () => {
      const { user, onChange, box } = setup({ value: '1.05', decimals: 2 });
      await user.type(box, '{Backspace}');
      expect(onChange).toHaveBeenLastCalledWith('1');
      box.select();
      await user.paste('1.05');
      expect(box.value).toBe('1.05');
      expect(onChange).toHaveBeenLastCalledWith('1.05');
    });
  });

  it('the arrows and the arrow keys step inside the limits', async () => {
    const { user, onChange, box } = setup({ value: '2', minValue: 1, maxValue: 3 });
    await user.click(screen.getByRole('button', { name: /Increase/ }));
    expect(box.value).toBe('3');
    await user.type(box, '{ArrowUp}');
    expect(box.value).toBe('3');
    await user.type(box, '{ArrowDown}{ArrowDown}{ArrowDown}');
    expect(onChange).toHaveBeenLastCalledWith('1');
  });

  it('the wheel over the focused field changes nothing', async () => {
    const { user, onChange, box } = setup({ value: '2' });
    await user.click(box);
    fireEvent.wheel(box, { deltaY: -100 });
    fireEvent.wheel(box, { deltaY: 100 });
    expect(box.value).toBe('2');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('decimals let a point in', async () => {
    const { user, onChange, box } = setup({ minValue: 0, maxValue: 1, decimals: 2 });
    await user.type(box, '0.75');
    expect(box.value).toBe('0.75');
    expect(onChange).toHaveBeenLastCalledWith('0.75');
  });

  it('Enter goes to onEnter with the draft already handed over', async () => {
    const onEnter = vi.fn();
    const { user, onChange, box } = setup({ onEnter });
    await user.type(box, '8{Enter}');
    expect(onChange).toHaveBeenLastCalledWith('8');
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('an error that repeats the help is one line, another one stands beside it', () => {
    const { rerender } = render(<NumberTextField label="Days" value="" onChange={() => undefined} description="From 1 to 9." errorMessage="From 1 to 9." />);
    expect(screen.getAllByText('From 1 to 9.')).toHaveLength(1);
    expect(screen.getByRole('textbox')).toHaveAccessibleDescription('From 1 to 9.');
    rerender(<NumberTextField label="Days" value="" onChange={() => undefined} description="From 1 to 9." errorMessage="Taken." />);
    expect(screen.getByText('From 1 to 9.')).toBeInTheDocument();
    expect(screen.getByText('Taken.')).toBeInTheDocument();
  });
});

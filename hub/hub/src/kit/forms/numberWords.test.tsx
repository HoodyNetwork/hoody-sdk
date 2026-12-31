// The words around a number: the unit in the plural of its number, the sentence for a number outside the limits, and a
// NumberField in a form that waits while its number is outside.
import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Form, NumberField } from './more';
import { measureWord, numberFits } from './numberWords';

describe('measureWord', () => {
  it('is the word of its number, and the plural while there is none', () => {
    expect([1, 2, 30].map((n) => measureWord('day', n))).toEqual(['day', 'days', 'days']);
    expect(measureWord('second', Number.NaN)).toBe('seconds');
  });
});

describe('numberFits', () => {
  it('takes an empty field, and asks each limit that is there', () => {
    expect(numberFits(Number.NaN, 1, 5)).toBe(true);
    expect([0, 1, 5, 6].map((n) => numberFits(n, 1, 5))).toEqual([false, true, true, false]);
    expect(numberFits(1e9, 1)).toBe(true);
    expect(numberFits(-1, undefined, 5)).toBe(true);
  });
});

describe('NumberField outside its limits', () => {
  function Limit({ onSubmit, onChange }: { onSubmit?: () => void; onChange?: (n: number) => void }) {
    const [n, setN] = useState(5);
    return (
      <Form onSubmit={onSubmit ?? (() => undefined)}>
        <NumberField label="Limit" value={n} minValue={0} maxValue={10_000} formatOptions={{ style: 'currency', currency: 'USD' }} onChange={(v) => { onChange?.(v); setN(v); }} />
        <button type="submit">Save</button>
      </Form>
    );
  }

  it('hands the amount over as it was typed, and names the limits as amounts', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(<Limit onChange={onChange} />);
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Limit' });
    await user.clear(box);
    await user.type(box, '20000');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(20_000);
    expect(box.value).toBe('$20,000.00');
    expect(box).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByText('Enter a number from $0.00 to $10,000.00.')).toBeInTheDocument();
  });

  it('holds its form until the number fits', async () => {
    const onSubmit = vi.fn();
    const user = userEvent.setup();
    render(<Limit onSubmit={onSubmit} />);
    const box = screen.getByRole<HTMLInputElement>('textbox', { name: 'Limit' });
    await user.clear(box);
    await user.type(box, '20000');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.clear(box);
    await user.type(box, '20');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

// AmountField on the web: the typed text is the value (the sign and the code are drawn beside it, never in it); the help
// line and the error share one place; the quick picks fill the field, and the one the typed amount matches is pressed.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { AmountField, type AmountFieldProps } from './AmountField';

const PICKS = [
  { value: '10', label: '$10' },
  { value: '20', label: '$20' },
  { value: '7.50', label: 'Needed · $7.50', wide: true },
];

/** A parent that keeps the typed value, as a page does. */
function Kept(props: Partial<AmountFieldProps> & { seen?: (v: string) => void }) {
  const { seen, ...rest } = props;
  const [value, setValue] = useState(props.value ?? '');
  return (
    <AmountField
      label="Amount"
      {...rest}
      value={value}
      onChange={(v) => {
        seen?.(v);
        setValue(v);
      }}
    />
  );
}

const amount = () => screen.getByRole('textbox', { name: 'Amount' }) as HTMLInputElement;

describe('AmountField', () => {
  it('typing calls onChange with the typed string', async () => {
    const user = userEvent.setup();
    const seen = vi.fn();
    render(<Kept seen={seen} sign="$" code="USD" />);
    await user.type(amount(), '12.5');
    expect(seen.mock.calls.map((c) => c[0])).toEqual(['1', '12', '12.', '12.5']);
    expect(amount().value).toBe('12.5');
  });

  it('the label names the input, which takes decimal figures', () => {
    render(<AmountField label="Amount" value="" onChange={() => undefined} />);
    expect(amount()).toHaveAttribute('inputmode', 'decimal');
    expect(amount()).toHaveAttribute('placeholder', '0.00');
  });

  it('the sign and the code are shown, and are not part of the value', async () => {
    const user = userEvent.setup();
    const seen = vi.fn();
    render(<Kept seen={seen} sign="$" code="USD" />);
    expect(screen.getByText('$')).toBeVisible();
    expect(screen.getByText('USD')).toBeVisible();
    // In the page's order: the sign, the amount, the code.
    const before = (a: Node, b: Node) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    expect(before(screen.getByText('$'), amount())).toBe(true);
    expect(before(amount(), screen.getByText('USD'))).toBe(true);
    await user.type(amount(), '9');
    expect(seen).toHaveBeenLastCalledWith('9');
    expect(amount().value).toBe('9');
  });

  it('the description shows and describes the input', () => {
    render(<AmountField label="Amount" value="" onChange={() => undefined} description="From $5.00 to $2,000.00." />);
    const help = screen.getByText('From $5.00 to $2,000.00.');
    expect(amount().getAttribute('aria-describedby')?.split(' ')).toContain(help.id);
    expect(amount()).not.toHaveAttribute('aria-invalid');
  });

  it('the error replaces the description in the same place and marks the input invalid, described by the error', () => {
    const field = (errorMessage?: string) => <AmountField label="Amount" value="3" onChange={() => undefined} description="From $5.00 to $2,000.00." errorMessage={errorMessage} />;
    const { rerender } = render(field());
    const line = screen.getByText('From $5.00 to $2,000.00.').parentElement;
    rerender(field('Enter at least $5.00.'));
    expect(screen.queryByText('From $5.00 to $2,000.00.')).toBeNull();
    const error = screen.getByText('Enter at least $5.00.');
    // The same line: the error is drawn in the element that held the help, under the field.
    expect(error.parentElement).toBe(line);
    expect(amount()).toHaveAttribute('aria-invalid', 'true');
    const described = (amount().getAttribute('aria-describedby') ?? '').split(' ').map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain('Enter at least $5.00.');
    expect(described).not.toContain('From $5.00 to $2,000.00.');
  });

  it('a pick press fills the field and that pick is pressed', async () => {
    const user = userEvent.setup();
    const seen = vi.fn();
    render(<Kept seen={seen} picks={PICKS} picksLabel="Quick amounts" />);
    await user.click(screen.getByRole('button', { name: '$20' }));
    expect(seen).toHaveBeenCalledWith('20');
    expect(amount().value).toBe('20');
    expect(screen.getByRole('button', { name: '$20' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '$10' })).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByRole('button', { name: 'Needed · $7.50' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('"10" and "10.00" press the same pick; an empty field presses none', () => {
    const { rerender } = render(<AmountField label="Amount" value="10" onChange={() => undefined} picks={PICKS} />);
    expect(screen.getByRole('button', { name: '$10' })).toHaveAttribute('aria-pressed', 'true');
    rerender(<AmountField label="Amount" value="10.00" onChange={() => undefined} picks={PICKS} />);
    expect(screen.getByRole('button', { name: '$10' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: '$20' })).toHaveAttribute('aria-pressed', 'false');
    rerender(<AmountField label="Amount" value="7.5" onChange={() => undefined} picks={PICKS} />);
    expect(screen.getByRole('button', { name: 'Needed · $7.50' })).toHaveAttribute('aria-pressed', 'true');
    rerender(<AmountField label="Amount" value="" onChange={() => undefined} picks={[{ value: '0', label: '$0' }, ...PICKS]} />);
    for (const b of screen.getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it.each(['20.000', '2e1', '20.', '020', '+20', ' 0x14', '20,00'])('text that is not an amount (%s) presses no pick, whatever number it reads as', (typed) => {
    render(<AmountField label="Amount" value={typed} onChange={() => undefined} picks={PICKS} />);
    for (const b of screen.getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it("the pip's place after the words is spare: a pick's least width is its pip and words, so a narrow row keeps its picks on one line", () => {
    render(<AmountField label="Amount" value="10" onChange={() => undefined} picks={PICKS} />);
    // One face in each pick: the pip, then the words, and nothing after them that takes room of its own.
    for (const b of screen.getAllByRole('button')) {
      const face = b.querySelector('[data-btn-label] > span');
      expect(face?.children).toHaveLength(1);
      expect(face?.firstElementChild).toHaveAttribute('aria-hidden', 'true');
      expect(face?.lastChild?.nodeType).toBe(Node.TEXT_NODE);
    }
    const css = readFileSync(join(__dirname, 'AmountField.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = (name: string) => new RegExp(`\\.${name} \\{([^}]*)\\}`).exec(css)?.[1] ?? '';
    // The place after the words is a column that shrinks to nothing, and the pick's least width counts it as nothing.
    expect(rule('pickFace')).toMatch(/grid-template-columns: auto auto minmax\(0, calc\(var\(--ticket-pip\) \+ var\(--sp-2\)\)\);/);
    expect(rule('pick')).toMatch(/\bmin-inline-size: min-content;/);
    // No element of a fixed width stands after the words.
    expect(css).not.toMatch(/\.pipBalance\b/);
  });

  it('onPick wins over onChange when given', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onPick = vi.fn();
    render(<AmountField label="Amount" value="" onChange={onChange} onPick={onPick} picks={PICKS} />);
    await user.click(screen.getByRole('button', { name: '$10' }));
    expect(onPick).toHaveBeenCalledWith('10');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('disabled: the input and every pick are disabled, and a press does nothing', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onPick = vi.fn();
    render(<AmountField label="Amount" value="5" onChange={onChange} onPick={onPick} picks={PICKS} isDisabled />);
    expect(amount()).toBeDisabled();
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled();
    await user.click(screen.getByRole('button', { name: '$10' }));
    await user.type(amount(), '1');
    expect(onPick).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
    expect(amount().value).toBe('5');
  });

  it('the picks group has picksLabel as its name; no picks, no group', () => {
    const { rerender } = render(<AmountField label="Amount" value="" onChange={() => undefined} picks={PICKS} picksLabel="Quick amounts" />);
    const group = screen.getByRole('group', { name: 'Quick amounts' });
    expect(group.querySelectorAll('button')).toHaveLength(3);
    rerender(<AmountField label="Amount" value="" onChange={() => undefined} picksLabel="Quick amounts" />);
    expect(screen.queryByRole('group', { name: 'Quick amounts' })).toBeNull();
  });

  it('the amount reads left to right, and inputRef is the input', () => {
    let el: HTMLInputElement | null = null;
    render(<AmountField label="Amount" value="" onChange={() => undefined} sign="$" code="USD" inputRef={(n) => { el = n; }} />);
    expect(el).toBe(amount());
    expect(amount().closest('[dir]')).toHaveAttribute('dir', 'ltr');
  });

  it('a pick that shows data keeps its words as written (literal)', () => {
    render(<AmountField label="Amount" value="" onChange={() => undefined} picks={PICKS} />);
    for (const b of screen.getAllByRole('button')) expect(b).toHaveAttribute('data-literal', '');
  });
});

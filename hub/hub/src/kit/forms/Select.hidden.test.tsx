// A kit Select creates no native <select>. React Aria's HiddenSelect keeps one for forms and autofill; the Hub names no
// Select and submits no native form (its CSPs carry form-action 'none'). WebKit reports a CSP style-src-attr violation
// for every <select> a page creates (its user-agent shadow tree carries an inline style), so each one would be noise in
// Safari. patches/react-aria@3.53.1.patch renders that <select> only for a named or autofilled Select; this test guards
// dropping the patch (or a react-aria update that loses it).
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Select } from './more';

const OPTIONS = [
  { value: 'all', label: 'Everything' },
  { value: 'one', label: 'One realm' },
];

afterEach(() => vi.restoreAllMocks());

describe('a kit Select and the native <select>', () => {
  it('creates none, open or closed, and choosing still works', async () => {
    const made = vi.spyOn(document, 'createElement');
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select label="Destination" options={OPTIONS} value="all" onChange={onChange} />);
    expect(document.querySelector('select')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Destination/ }));
    await user.click(await screen.findByRole('option', { name: 'One realm' }));
    expect(onChange).toHaveBeenCalledWith('one');
    expect(document.querySelector('select')).toBeNull();
    expect(made.mock.calls.filter(([tag]) => String(tag).toLowerCase() === 'select')).toEqual([]);
  });
});

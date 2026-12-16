// The folded Filters button names what its required filters are set to: a required filter always has a value and is not
// counted, so a toolbar folded to one button would otherwise show no chosen value ("Filters · Inbox"). An unset optional
// filter adds nothing; a set one is still counted.
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FiltersButton, type FilterChip } from './FilterChips';
import { requiredValues } from './FilterChips.pure';

const box = (value: string | undefined = 'inbox'): FilterChip => ({
  id: 'box', label: 'Folder', required: true, value, onChange: () => undefined,
  options: [{ value: 'inbox', label: 'Inbox' }, { value: 'sent', label: 'Sent' }],
});
const tag = (value?: string): FilterChip => ({
  id: 'tag', label: 'Tag', value, onChange: () => undefined,
  options: [{ value: 'a', label: '+a' }],
});

describe('the folded Filters button and a required filter', () => {
  it('names the required filter\'s value after its words', () => {
    render(<FiltersButton filters={[box()]} />);
    const b = screen.getByRole('button', { name: /Filters/ });
    expect(b.textContent).toContain('Filters');
    expect(b.textContent).toContain('Inbox');
    expect(b.getAttribute('data-filters-trigger')).toBe('');
  });
  it('a set optional filter is still counted, beside the required value', () => {
    render(<FiltersButton filters={[box('sent'), tag('a')]} />);
    const b = screen.getByRole('button', { name: /Filters/ });
    expect(b.textContent).toMatch(/Filters \(1\)|Filters.*1/);
    expect(b.textContent).toContain('Sent');
  });
  it('without a required filter the button is as it was', () => {
    render(<FiltersButton filters={[tag()]} />);
    expect(screen.getByRole('button', { name: /Filters/ }).textContent).not.toContain('·');
  });
  it('the icon-only button carries the value in its name', () => {
    render(<FiltersButton filters={[box()]} iconOnly />);
    expect(screen.getByRole('button', { name: /Filters.*Inbox/ })).toBeTruthy();
  });
  it('requiredValues lists only required filters\' chosen values', () => {
    const t = (k: string) => k;
    expect(requiredValues([box(), tag('a')], t)).toEqual(['Inbox']);
    expect(requiredValues([tag('a')], t)).toEqual([]);
  });
});

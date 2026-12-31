// PageHeader `primary` with `disabledReason`: an off primary that says why stays focusable and carries the reason as its
// description, as any kit Button does. Without a reason it is plainly disabled, as before.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PageHeader, PrimaryButton } from './PageHeader';

vi.mock('../nav', () => ({ useSearchParam: () => [undefined, () => undefined] }));
vi.mock('../ask', () => ({ useAskDock: () => ({ isOpen: false }) }));

const CSS_ = readFileSync(join(__dirname, 'PageHeader.module.css'), 'utf8');
const REASON = 'No computer can take a new note right now.';

describe('PageHeader primary: the reason it is off', () => {
  it.each([false, true])('decorative marks replace the glyph and name the payment methods, quiet=%s', (quiet) => {
    const onPress = vi.fn();
    const ariaLabel = 'Add funds, by card or crypto';
    render(<PageHeader title="Billing" primaryQuiet={quiet} primaryAsFab={false}
      primary={{ label: 'Add funds', ariaLabel, glyph: 'dollar', marks: <><svg /><svg /></>, onPress }} />);
    const b = screen.getByRole('button', { name: ariaLabel });
    expect(b).toHaveTextContent(/^Add funds$/);
    expect(b.querySelectorAll('.marks[aria-hidden="true"] > svg')).toHaveLength(2);
    // The glyph waits in the button for a head with room for a sign alone (data-sign); beside the marks it is not drawn.
    expect(b.closest('[data-head-row]')).not.toHaveAttribute('data-sign');
    expect(b.closest('.primary')?.querySelector('.marks')).not.toBeNull();
    expect(b).toHaveClass('foldable', 'withMarks');
    expect(CSS_).toMatch(/\.row:not\(\[data-sign\]\) \.primary \.foldable\.withMarks > :is\(svg, \[data-glyph-mark\]\),[^{]*\{\s*display: none;/);
    expect(b).toHaveAttribute('data-variant', quiet ? 'secondary' : 'primary');
    b.click();
    expect(onPress).toHaveBeenCalledOnce();
  });

  it('an off primary with a reason is soft-disabled and described by the reason', () => {
    render(<PageHeader title="Notes" primary={{ label: 'New note', onPress: () => undefined, isDisabled: true, disabledReason: REASON }} />);
    const b = screen.getByRole('button', { name: 'New note' });
    expect(b.getAttribute('aria-disabled')).toBe('true');
    expect(b.hasAttribute('disabled')).toBe(false);
    expect(b).toHaveAccessibleDescription(REASON);
  });

  it('an off primary without a reason stays plainly disabled, with no description', () => {
    render(<PageHeader title="Notes" primary={{ label: 'New note', onPress: () => undefined, isDisabled: true }} />);
    const b = screen.getByRole('button', { name: 'New note' });
    expect(b).toBeDisabled();
    expect(b).not.toHaveAccessibleDescription();
  });

  it('an enabled primary never shows the reason', () => {
    render(<PrimaryButton action={{ label: 'New note', onPress: () => undefined, disabledReason: REASON }} />);
    const b = screen.getByRole('button', { name: 'New note' });
    expect(b).toBeEnabled();
    expect(b).not.toHaveAccessibleDescription();
  });
});

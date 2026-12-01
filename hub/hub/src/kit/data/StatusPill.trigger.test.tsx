// StatusToggle with no pressed state: the pill as a plain button for a state with more to read behind it, the trigger of a
// kit Popover. It is no switch (no aria-pressed), its aria-label names it when the pill's words say too little alone, and a
// press, Enter or Space opens the popover; the switch form keeps its aria-pressed.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { Popover } from '../overlays/Overlays';
import { StatusToggle } from './Display';

describe('StatusToggle as a Popover trigger', () => {
  it('is a plain button, named by its aria-label, that opens the popover by press and by keyboard', async () => {
    render(
      <Popover label="Access" trigger={<StatusToggle tone="warn" icon="warn" aria-label="Access of atlas: No access rules">No access rules</StatusToggle>}>
        <p>What it means.</p>
      </Popover>,
    );
    const b = screen.getByRole('button', { name: 'Access of atlas: No access rules' });
    expect(b.hasAttribute('aria-pressed')).toBe(false);
    expect(b.hasAttribute('data-status-pill-press')).toBe(true);
    expect(b.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(b);
    expect(await screen.findByRole('dialog', { name: 'Access' })).toHaveTextContent('What it means.');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Access' })).toBeNull();
    b.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByRole('dialog', { name: 'Access' })).toBeInTheDocument();
  });

  it('the switch form still says its state', () => {
    render(
      <StatusToggle isPressed={false} onPress={() => undefined}>
        Off
      </StatusToggle>,
    );
    expect(screen.getByRole('button', { name: 'Off' }).getAttribute('aria-pressed')).toBe('false');
  });
});

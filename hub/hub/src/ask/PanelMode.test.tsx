// Vitest: the side panel's approvals. What lets the agent do everything without asking stands there in words, never as a sign alone.
import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PanelMode } from './PanelParts';

const chip = () => screen.getByRole('button', { name: /^Approvals: / });

it('both states stand in words', () => {
  const p = { busy: false, onAll: vi.fn(), onAsk: vi.fn() };
  const { rerender } = render(<PanelMode {...p} shown />);
  expect(chip()).toHaveTextContent('Allow everything');
  expect(chip()).toHaveAttribute('data-approval-mode', 'everything');
  rerender(<PanelMode {...p} shown={false} />);
  expect(chip()).toHaveTextContent('Ask when needed');
  expect(chip()).toHaveAttribute('data-approval-mode', 'default');
  expect(chip()).toHaveAccessibleName('Approvals: Ask when needed');
});

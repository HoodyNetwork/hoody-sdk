// Vitest: the host's words for what else waits for a decision (a message the Bot reads after it) stand on the card's first line,
// beside "Needs you", while the card can be answered; they are words only, never a control, and never the card's name.
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { GateCard, type CardProps, type GateView } from './GateCard';
import strings from './Conversation.strings.en.json';

const bash: GateView = { kind: 'confirm', risk: 'write', tool: 'bash', params: { command: 'npm install chart.js' }, offerSession: true };
const WAITS = 'A message is waiting for this decision';
const props = (o: Partial<CardProps> = {}): CardProps => ({ gate: bash, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...o });
const card = () => screen.getByRole('region', { name: strings['agent.needsApproval'] });

describe('what else waits for the decision', () => {
  it('stands on the line that says the card needs the person', () => {
    const { rerender } = render(<GateCard {...props()} />);
    const controls = within(card()).getAllByRole('button').length;
    rerender(<GateCard {...props({ waits: WAITS })} />);
    const said = within(card()).getByText(WAITS);
    expect(said.parentElement?.textContent).toBe(strings['agent.needsYou'] + WAITS);
    expect(within(card()).getAllByRole('button')).toHaveLength(controls);
  });
  it('is not said by a host that has nothing to say, nor once the decision is on its way or its outcome is not known', () => {
    const { rerender } = render(<GateCard {...props()} />);
    expect(within(card()).getByText(strings['agent.needsYou']).textContent).toBe(strings['agent.needsYou']);
    for (const o of [{ pending: true }, { unknown: true }]) {
      rerender(<GateCard {...props({ waits: WAITS, ...o })} />);
      expect(screen.queryByText(WAITS)).toBeNull();
    }
  });
});

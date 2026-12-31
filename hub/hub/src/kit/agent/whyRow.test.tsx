// Vitest: a question before a command names the agent's reason in the page's words, and every other row as it was sent (whyRow.ts).
// drawn: that no value is lost and no other name is changed is seen only on the card a person decides on.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { GateCard } from './GateCard';
import strings from './Conversation.strings.en.json';
import { saysWhy } from './whyRow';

afterEach(cleanup);
const draw = (params: Record<string, unknown>) => render(<GateCard gate={{ kind: 'confirm', risk: '', tool: 'bash', params }}
  pending={false} unknown={false} typing onDecide={vi.fn()} onAnswer={vi.fn()} onCheck={vi.fn()} />);

it('only the two known names are a reason: not one that begins so, not one written otherwise', () => {
  expect(['reason', 'reason_to_use_instead_of_edit_file_tool', 'reason_code', 'Reason', 'reasons', 'command', ''].filter(saysWhy)).toEqual(['reason', 'reason_to_use_instead_of_edit_file_tool']);
});

it('the second reason is called Why beside the one the card lifts out; another parameter keeps the name the agent gave it', () => {
  draw({ command: 'uptime', reason: 'You asked for it', reason_to_use_instead_of_edit_file_tool: 'Nothing is edited', reason_code: 'here' });
  expect(screen.getAllByText(strings['agent.row.why'])).toHaveLength(1);
  expect(screen.getByText('Its reason: You asked for it')).toBeInTheDocument();
  expect(screen.getByText('Nothing is edited')).toBeInTheDocument();
  expect(screen.queryByText(/reason_to_use/)).toBeNull();
  expect(screen.getByText('reason_code')).toBeInTheDocument();
});

it('a reason with something hidden in it stays a row, called Why', () => {
  draw({ command: 'uptime', reason: 'Safe \u202Etxt' });
  expect(screen.getByText(strings['agent.row.why'])).toBeInTheDocument();
  expect(screen.queryByText('reason')).toBeNull();
});

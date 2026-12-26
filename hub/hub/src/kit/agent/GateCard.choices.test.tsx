// Vitest: a question whose agent takes only its own choices (a workflow's: Accept, Modify, Reject). A choice is picked and then sent
// with Send answer, as in every other question, and there is no free answer. A choice that asks for the person's words shows a field
// while it is picked. An answer the agent refused is said with the agent's reason, and what was typed stays.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './Conversation.strings.en.json';
import { GateCard, type CardProps, type GateView } from './GateCard';

const PLAN: GateView = {
  kind: 'question', risk: '', question: 'Review the plan above.', options: [],
  choices: [
    { title: 'Accept', description: 'Approve the plan and proceed to execution', input: false },
    { title: 'Modify', description: 'Provide feedback to refine the plan', input: true },
    { title: 'Reject', description: 'Reject the plan and stop the workflow', input: false },
  ],
};
const props = (over: Partial<CardProps> = {}): CardProps => ({ gate: PLAN, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...over });
const choice = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name}`) });
const field = () => screen.getByRole('textbox', { name: strings['agent.somethingElseField'] });
const send = () => screen.getByRole('button', { name: strings['agent.sendAnswer'] });

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => { user = userEvent.setup(); });

describe('a question with choices', () => {
  it('shows each one with what it does, read together, and no other way to answer', () => {
    render(<GateCard {...props()} />);
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    for (const c of PLAN.choices!) {
      expect(choice(c.title)).toHaveAccessibleName(expect.stringContaining(c.description));
      expect(screen.getByText(c.description)).toBeInTheDocument();
    }
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByText(strings['agent.somethingElse'])).toBeNull();
    expect(send()).toBeDisabled();
  });
  it('a pick sends nothing; Send answer sends that choice, exactly', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await user.click(choice('Accept'));
    await user.click(choice('Reject'));
    expect(p.onAnswer).not.toHaveBeenCalled();
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith({ choice: 'Reject' });
  });
  it('by keyboard alone: an arrow picks, Tab goes to Send answer', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await user.click(choice('Accept'));
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(choice('Reject')).toBeChecked();
    await user.tab();
    expect(send()).toHaveFocus();
    expect(p.onAnswer).not.toHaveBeenCalled();
  });
  it('a choice that asks for words shows a field, waits for them, and sends them with it', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await user.click(choice('Modify'));
    expect(send()).toBeDisabled();
    await user.type(field(), '  ');
    expect(send()).toBeDisabled();
    await user.type(field(), 'Use Postgres');
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith({ choice: 'Modify', text: 'Use Postgres' });
  });
  it('words left in the field never go with another choice, and are there when it is picked again', async () => {
    const p = props();
    render(<GateCard {...p} />);
    await user.click(choice('Modify'));
    await user.type(field(), 'Use Postgres');
    await user.click(choice('Accept'));
    expect(screen.queryByRole('textbox')).toBeNull();
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith({ choice: 'Accept' });
    await user.click(choice('Modify'));
    expect(field()).toHaveValue('Use Postgres');
  });
  it('two choices with the same title are two choices', async () => {
    const twin = { title: 'Retry', input: false };
    const p = props({ gate: { ...PLAN, choices: [{ ...twin, description: 'now' }, { ...twin, description: 'later' }] } });
    render(<GateCard {...p} />);
    await user.click(screen.getByRole('radio', { name: /later/ }));
    expect(screen.getAllByRole('radio').map((r) => (r as HTMLInputElement).checked)).toEqual([false, true]);
  });
  it('while the answer is on its way everything waits', async () => {
    const p = props();
    const { rerender } = render(<GateCard {...p} />);
    await user.click(choice('Accept'));
    await user.click(send());
    rerender(<GateCard {...p} pending />);
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledTimes(1);
    for (const r of screen.getAllByRole('radio')) expect(r).toBeDisabled();
  });
  it('hides a key the agent put into a choice, and still sends the choice as it is', async () => {
    const key = `ghp_${'a1B2'.repeat(9)}`;
    const p = props({ gate: { ...PLAN, choices: [{ title: `Use ${key}`, description: '', input: false }] } });
    render(<GateCard {...p} />);
    expect(document.body.textContent).not.toContain(key);
    await user.click(choice('Use '));
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith({ choice: `Use ${key}` });
  });
});

describe('an answer the agent refused', () => {
  const WHY = 'the answer names none of the question\'s options (Accept, Modify, Reject)';
  it('is said with the agent\'s reason, above Send answer, and the pick and the words stay', async () => {
    const p = props();
    const { rerender } = render(<GateCard {...p} />);
    await user.click(choice('Modify'));
    await user.type(field(), 'Use Postgres');
    await user.click(send());
    rerender(<GateCard {...p} pending />);
    rerender(<GateCard {...p} answerRefused={WHY} />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent(strings['agent.answerRefusedWhy'].replace('{{why}}', WHY));
    expect(choice('Modify')).toBeChecked();
    expect(field()).toHaveValue('Use Postgres');
    expect(send()).toBeEnabled();
    expect(field().compareDocumentPosition(screen.getByRole('status')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('status').compareDocumentPosition(send()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
  it('is said on a free answer too, with its text still there', async () => {
    const p = props({ gate: { kind: 'question', risk: '', question: 'Which port?' } });
    const { rerender } = render(<GateCard {...p} />);
    await user.type(field(), 'eighty');
    rerender(<GateCard {...p} answerRefused={WHY} />);
    expect(screen.getByRole('status')).toHaveTextContent(WHY);
    expect(field()).toHaveValue('eighty');
  });
  it('without a reason it is said in the Hub\'s own words, and never while the next answer is on its way', () => {
    const { rerender } = render(<GateCard {...props({ answerRefused: '' })} />);
    expect(screen.getByRole('status')).toHaveTextContent(strings['agent.answerRefused']);
    rerender(<GateCard {...props({ answerRefused: '', pending: true })} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
  it('an approval never shows it', () => {
    render(<GateCard {...props({ gate: { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'ls' } }, answerRefused: WHY })} />);
    expect(screen.queryByText(new RegExp('names none'))).toBeNull();
  });
});

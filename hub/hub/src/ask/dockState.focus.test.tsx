// focusAsk (Ctrl/⌘J, the Agent button, opening the dock): with an approval open in the dock the keyboard goes to the card
// itself, never to Allow once, so a typed "yes, but" allows nothing; without a card that can be answered, to the composer.
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GateCard, type GateView } from '@kit';
import strings from '@kit/agent/Conversation.strings.en.json';
import { focusAsk, holdAskComposer, holdAskPanel } from './dockState';

const undo: Array<() => void> = [];
afterEach(() => { for (const f of undo.splice(0)) f(); cleanup(); });

function dock(gate: GateView | null) {
  const onDecide = vi.fn();
  render(
    <div data-testid="panel">
      {/* `typing`: the card does not take the keyboard as it arrives, only focusAsk moves it here. */}
      {gate && <GateCard gate={gate} pending={false} unknown={false} typing onDecide={onDecide} onAnswer={vi.fn()} onCheck={vi.fn()} />}
      <textarea aria-label="Message" />
    </div>,
  );
  undo.push(holdAskPanel(screen.getByTestId('panel')), holdAskComposer(screen.getByLabelText<HTMLTextAreaElement>('Message')));
  return onDecide;
}

it('an approval: the card itself takes the keyboard, and typed words allow nothing', async () => {
  // No code block, so Allow once is the first button of the card.
  const onDecide = dock({ kind: 'confirm', risk: '', tool: 'delete_file', params: { path: 'a.txt' } });
  expect(focusAsk()).toBe(true);
  expect(document.activeElement).toBe(screen.getByRole('region', { name: strings['agent.needsApproval'] }));
  await userEvent.keyboard('yes, but');
  expect(onDecide).not.toHaveBeenCalled();
});

it('a question that is answered in a field: that field', () => {
  dock({ kind: 'question', risk: '', question: 'What should it be called?', options: [] });
  expect(focusAsk()).toBe(true);
  expect(document.activeElement?.closest('[data-ask-gate]')).toBeTruthy();
  expect(document.activeElement?.matches('textarea, input')).toBe(true);
});

it('no card, or one that is answered elsewhere: the composer', () => {
  dock(null);
  expect(focusAsk()).toBe(true);
  expect(document.activeElement).toBe(screen.getByLabelText('Message'));
});

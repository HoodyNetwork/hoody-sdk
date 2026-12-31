// A page's single keys (its "n" for New) while a waiting card has the keyboard: they do nothing. The card keeps its own Y and
// N, a text field its letters, and a page's chords work as everywhere.
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePageShortcuts } from '../../shell/pageShortcuts';
import strings from './Conversation.strings.en.json';
import { GateCard, type CardProps, type GateView } from './GateCard';
import { openMore } from './slim/openMore.testing';

const LISTED: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
const FREE: GateView = { kind: 'question', risk: '', question: 'Which port?' };
const APPROVAL: GateView = { kind: 'confirm', risk: '', tool: 'bash', params: { command: 'make' } };
const pageKey = vi.fn();
const chord = vi.fn();

/** A page with its keys, the card, and a button of the page's own. */
function Page(p: Partial<CardProps>) {
  usePageShortcuts([
    ...['n', 'y', 's'].map((key) => ({ key, label: key, run: () => pageKey(key) })),
    { key: 'KeyE', mods: ['alt'], label: 'Edit', run: chord },
  ]);
  return (
    <>
      <GateCard gate={LISTED} pending={false} unknown={false} typing onDecide={vi.fn()} onAnswer={vi.fn()} onCheck={vi.fn()} {...p} />
      <button type="button">Page button</button>
    </>
  );
}
const button = (name: string) => screen.getByRole('button', { name });
const on = (el: HTMLElement) => { act(() => el.focus()); expect(el).toHaveFocus(); };

let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => { user = userEvent.setup(); });
afterEach(() => { vi.clearAllMocks(); });

describe('a page key while a waiting card has the keyboard', () => {
  it("does nothing at a question's button or choice, and works again outside the card", async () => {
    const onAnswer = vi.fn();
    render(<Page onAnswer={onAnswer} />);
    const choice = screen.getByRole('radio', { name: '8080' });
    await user.click(choice);
    for (const el of [choice, button(strings['agent.sendAnswer'])]) {
      on(el);
      await user.keyboard('nys');
      expect(el).toHaveFocus();
    }
    expect(pageKey).not.toHaveBeenCalled();
    expect(onAnswer).not.toHaveBeenCalled();
    on(button('Page button'));
    await user.keyboard('n');
    expect(pageKey).toHaveBeenCalledExactlyOnceWith('n');
  });

  it("does nothing at an approval's buttons, where Y and N stay the card's own on the two that name them", async () => {
    const onDecide = vi.fn();
    render(<Page gate={APPROVAL} onDecide={onDecide} />);
    openMore();
    on(button(strings['agent.addReason']));
    await user.keyboard('nys');
    expect(onDecide).not.toHaveBeenCalled();
    on(screen.getByRole('button', { name: new RegExp(`^${strings['agent.deny']}`) }));
    await user.keyboard('s');
    expect(onDecide).not.toHaveBeenCalled();
    await user.keyboard('n');
    expect(onDecide).toHaveBeenCalledTimes(1);
    expect(onDecide.mock.calls[0]?.[0]).toBe('deny');
    expect(pageKey).not.toHaveBeenCalled();
  });

  it("does nothing while the answer is checked, at that card's buttons", async () => {
    const onCheck = vi.fn();
    render(<Page unknown onCheck={onCheck} />);
    on(button(strings['agent.checkAgain']));
    await user.keyboard('n');
    expect(pageKey).not.toHaveBeenCalled();
    expect(onCheck).not.toHaveBeenCalled();
  });

  it('leaves letters to the answer field, and chords to the page', async () => {
    render(<Page gate={FREE} />);
    const field = screen.getByRole('textbox', { name: strings['agent.somethingElseField'] });
    await user.click(field);
    await user.keyboard('nys');
    expect(field).toHaveValue('nys');
    expect(pageKey).not.toHaveBeenCalled();
    on(button(strings['agent.sendAnswer']));
    await user.keyboard('{Alt>}[KeyE]{/Alt}');
    expect(chord).toHaveBeenCalledTimes(1);
  });
});

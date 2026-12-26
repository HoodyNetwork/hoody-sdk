// A question's buttons on the web: Enter or Space on Send answer, Decline or Cancel counts when it is a press of its own. One
// that ends text typed at the button presses nothing, and the card says so. A click always counts.
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import strings from './Conversation.strings.en.json';
import { GateCard, type CardProps, type GateView } from './GateCard';
import { withGateArm } from './gateArm';

const FREE: GateView = { kind: 'question', risk: '', question: 'Which port?' };
const LISTED: GateView = { kind: 'question', risk: '', question: 'Which port?', options: ['3000', '8080'] };
const NOTE = strings['agent.gateArming'];
const props = (over: Partial<CardProps>): CardProps => ({ gate: FREE, pending: false, unknown: false, typing: true, onDecide: vi.fn(), onAnswer: vi.fn(), onCheck: vi.fn(), ...over });
const button = (key: 'agent.sendAnswer' | 'agent.decline') => screen.getByRole('button', { name: strings[key] });
const send = () => button('agent.sendAnswer');
const field = () => screen.getByRole('textbox', { name: strings['agent.somethingElseField'] });

/** The card's clock, moved by the test alone: a slow machine never ends a moment. */
let clock = 0;
const MOMENT = 60;
/** The moment is over: the clock says so, and the card's own timer has asked it. */
const over = () => act(async () => { clock += MOMENT * 3; await new Promise((r) => setTimeout(r, MOMENT * 2)); });

let user: ReturnType<typeof userEvent.setup>;
let restore: () => void;
beforeEach(() => {
  user = userEvent.setup();
  restore = withGateArm(MOMENT, () => clock);
});
afterEach(() => restore());
async function tabTo(to: () => HTMLElement): Promise<void> {
  for (let i = 0; i < 8 && document.activeElement !== to(); i++) await user.tab();
  expect(to()).toHaveFocus();
}

/** 8080 written in the card's field, then Tab to Send answer: a row of buttons (with Cancel), or the arrow in the field. */
async function written(more: Partial<CardProps>): Promise<CardProps> {
  const p = props(more);
  render(<GateCard {...p} />);
  await user.click(field());
  await user.keyboard('8080');
  await tabTo(send);
  return p;
}
const ROW = { onDecline: vi.fn(async () => ({ k: 'refused' as const, code: 'not_sent' })) };

describe.each([['the button in the row', ROW], ['the arrow in the field', {}]] as const)('Send answer, %s', (_n, more) => {
  it.each([['Enter', '{Enter}'], ['Space', ' ']])('after writing the answer and Tab, %s sends it at once', async (_k, key) => {
    const p = await written(more);
    await user.keyboard(key);
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
    expect(screen.queryByText(NOTE)).toBeNull();
  });
  it.each([
    ['a word and Enter', 'wait{Enter}'], ['a word and Space', 'wait '], ['two words and Enter', 'not yet{Enter}'],
    ['a word taken back, then Enter', 'wait{Backspace}{Backspace}{Backspace}{Backspace}{Enter}'], ['Delete, then Enter', '{Delete}{Enter}'],
  ])('%s sends nothing; the card says so; the next press counts', async (_w, keys) => {
    const p = await written(more);
    await user.keyboard(keys);
    expect(p.onAnswer).not.toHaveBeenCalled();
    expect(screen.getByRole('status')).toHaveTextContent(NOTE);
    expect(send()).toHaveFocus();
    await over();
    expect(screen.queryByText(NOTE)).toBeNull();
    expect(p.onAnswer).not.toHaveBeenCalled();
    await user.keyboard('{Enter}');
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
  });
  it('a refused press starts the time again: pressed again shortly after, still nothing is sent', async () => {
    const p = await written(more);
    await user.keyboard('wait');
    clock += MOMENT * 0.8;
    await user.keyboard('{Enter}');
    clock += MOMENT * 0.8;
    await user.keyboard('{Enter}');
    expect(p.onAnswer).not.toHaveBeenCalled();
    await over();
    await user.keyboard('{Enter}');
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
  });
  it('a paste there, then Enter, sends nothing', async () => {
    const p = await written(more);
    fireEvent.paste(send(), { clipboardData: { getData: () => '9090' } });
    await user.keyboard('{Enter}');
    expect(p.onAnswer).not.toHaveBeenCalled();
  });
  it('Enter held down after a word sends nothing until it is let go and pressed again', async () => {
    const p = await written(more);
    await user.keyboard('wait');
    for (let i = 0; i < 12; i++) { clock += MOMENT / 2; fireEvent.keyDown(send(), { key: 'Enter', repeat: i > 0 }); }
    fireEvent.keyUp(send(), { key: 'Enter' });
    expect(p.onAnswer).not.toHaveBeenCalled();
    await over();
    await user.keyboard('{Enter}');
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
  });
  it('a click right after a word sends the answer', async () => {
    const p = await written(more);
    await user.keyboard('wait');
    await user.click(send());
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
  });
  it('letters alone show no line, and keys with Ctrl, Alt or Cmd hold back no press', async () => {
    const p = await written(more);
    await user.keyboard('wait');
    expect(screen.queryByText(NOTE)).toBeNull();
    await over();
    await user.keyboard('{Control>}c{/Control}{Alt>}x{/Alt}{Meta>}k{/Meta}{Shift}{Enter}');
    expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
  });
});

it('a space let go after a press that did not count presses nothing either', async () => {
  // Some browsers press a button when Space is let go, whatever became of the key going down.
  await written(ROW);
  await user.keyboard('wait');
  expect(fireEvent.keyDown(send(), { key: ' ' })).toBe(false);
  expect(fireEvent.keyUp(send(), { key: ' ' })).toBe(false);
});

it('a listed answer picked with the arrows, Tab, Enter: it goes at once', async () => {
  const p = props({ gate: LISTED, ...ROW });
  render(<GateCard {...p} />);
  await user.tab();
  await user.keyboard('{ArrowDown}');
  expect(screen.getByRole('radio', { name: '8080' })).toBeChecked();
  await tabTo(send);
  await user.keyboard('{Enter}');
  expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
});

it('words typed at the card itself, then Enter on Cancel: the button is not pressed; the next press counts', async () => {
  render(<GateCard {...props({ gate: LISTED, typing: false, ...ROW })} />);
  expect(screen.getByRole('region', { name: strings['agent.needsAnswer'] })).toHaveFocus();
  await user.keyboard('not yet');
  await tabTo(() => screen.getByRole('button', { name: 'Cancel' }));
  await user.keyboard('{Enter}');
  expect(screen.queryByRole('textbox', { name: strings['agent.comment'] })).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent(NOTE);
  await over();
  await user.keyboard('{Enter}');
  expect(screen.getByRole('textbox', { name: strings['agent.comment'] })).toHaveFocus();
});

it('Decline: Enter after a word there declines nothing; alone it does', async () => {
  const onDecline = vi.fn(async () => ({ k: 'refused' as const, code: 'not_sent' }));
  render(<GateCard {...props({ onDecline })} />);
  await user.click(screen.getByRole('button', { name: 'Cancel' }));
  await user.keyboard('Not today');
  await tabTo(() => button('agent.decline'));
  await user.keyboard('no{Enter}');
  expect(onDecline).not.toHaveBeenCalled();
  await over();
  await user.keyboard('{Enter}');
  expect(onDecline).toHaveBeenCalledExactlyOnceWith(strings['agent.declineComment'].replace('{{comment}}', 'Not today'));
});

it('text typed in the answer field holds back no press on the button beside it', async () => {
  const p = props(ROW);
  render(<GateCard {...p} />);
  await user.click(field());
  await user.keyboard('8080');
  act(() => send().focus());
  await user.keyboard('{Enter}');
  expect(p.onAnswer).toHaveBeenCalledExactlyOnceWith('8080');
});

// Vitest: the message box while a card waits for the person (Composer `resting`): on a phone one row, so that the card's buttons are on
// screen, with every control one press away. In a browser: pages/ai/question.phone.spec.ts.
// drawn: the box opens or closes by where the focus goes and for how long, with a made-up clock and width that would change another file's cases
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import kitStrings from '../strings.en.json';
import { Composer, type ComposerProps } from './Composer';
import strings from './Conversation.strings.en.json';
import s from './Conversation.module.css';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function mount(width: number, initial: Partial<ComposerProps> = {}) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  const props: ComposerProps = {
    draft: 'hello', setDraft: vi.fn(), inputRef: createRef<HTMLTextAreaElement>(), placeholder: 'Ask anything',
    max: 4000, canSend: true, onSend: vi.fn(), notes: [], attachments: [], show: false,
    onAddFiles: vi.fn(), onRemoveAttachment: vi.fn(), flash: false, onTyping: vi.fn(),
    tools: <button>Mode</button>, mic: <button>Talk</button>,
    sendMenu: [{ id: 'other', label: 'Other', onAction: vi.fn() }], ...initial,
  };
  const { rerender } = render(<Composer {...props} />);
  return (resting: boolean) => rerender(<Composer {...props} resting={resting} />);
}

const field = () => screen.getByRole('textbox');
const more = () => screen.queryByRole('button', { name: kitStrings['action.more'] });

function check(compact: boolean) {
  expect(field().parentElement!.classList.contains(s.inline!)).toBe(compact);
  expect(field()).toHaveValue('hello');
  expect(screen.getByRole('button', { name: strings['agent.send'] })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: strings['agent.sendMenu'] })).toBeInTheDocument();
  if (compact) expect(more()).toHaveAttribute('aria-expanded', 'false');
  else expect(more()).toBeNull();
  for (const name of [strings['agent.attach'], 'Mode', 'Talk']) {
    expect(!!screen.queryByRole('button', { name })).toBe(!compact);
  }
}

describe('Composer while a card waits', () => {
  it('keeps the tools without resting and at the wide boundary', () => {
    const rest = mount(600);
    check(false);
    rest(true);
    check(false);
  });
  it('opens all tools until the wait ends, then makes room for the next card', () => {
    const rest = mount(328);
    check(false);
    rest(true);
    check(true);
    fireEvent.click(more()!);
    check(false);
    act(() => { field().focus(); field().blur(); });
    rest(true);
    check(false);
    rest(false);
    check(false);
    rest(true);
    check(true);
  });
  const later = () => act(() => { vi.advanceTimersByTime(1000); });
  it('waits for focus to leave the whole box when a card arrives during typing, and for the tap that took it to end', () => {
    vi.useFakeTimers();
    const rest = mount(328);
    act(() => field().focus());
    rest(true);
    check(false);
    expect(field()).toHaveFocus();
    const mode = screen.getByRole('button', { name: 'Mode' });
    act(() => mode.focus());
    later();
    check(false);
    act(() => mode.blur());
    check(false);
    later();
    check(true);
    act(() => field().focus());
    later();
    check(true);
  });
  it('left for one of the card\'s own buttons it stays as it is; left for the card itself it makes room', () => {
    vi.useFakeTimers();
    const card = document.createElement('section');
    card.tabIndex = -1;
    card.dataset.askGate = '';
    const deny = card.appendChild(document.createElement('button'));
    document.body.append(card);
    const rest = mount(328);
    act(() => field().focus());
    rest(true);
    act(() => deny.focus());
    later();
    check(false);
    act(() => field().focus());
    act(() => card.focus());
    later();
    check(true);
    card.remove();
  });
});

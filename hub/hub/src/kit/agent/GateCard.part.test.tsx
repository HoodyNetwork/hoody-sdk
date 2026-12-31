// Vitest: an approval card that does not hold the whole call says so above its choices; every choice that allows waits (Allow once,
// Allow for this session, Allow everything, the key Y), Deny does not. A card that holds the call, as in an opened task, has all of
// it on the page: 24 lines, and one line of 2,000 characters.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import modes from './ApprovalMode.strings.en.json';
import strings from './Conversation.strings.en.json';
import { GateAllowAll, GateCard, type CardProps } from './GateCard';
import { withGateArm } from './gateArm';
import { openMore } from './slim/openMore.testing';

let restore = () => {};
beforeEach(() => { restore = withGateArm(0); vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} }); });
afterEach(() => { cleanup(); restore(); vi.unstubAllGlobals(); });

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name: new RegExp(`^${name}`) });
function draw(p: Partial<CardProps>) {
  const onDecide = vi.fn();
  const all = vi.fn();
  const card = (more: Partial<CardProps>) => (
    <GateAllowAll.Provider value={all}>
      <GateCard gate={{ kind: 'confirm', risk: '', tool: 'bash', params: { command: 'make' }, offerSession: true }} pending={false} unknown={false} typing onDecide={onDecide} onAnswer={() => {}} onCheck={() => {}} {...more} />
    </GateAllowAll.Provider>
  );
  const r = render(card(p));
  return { onDecide, all, again: (more: Partial<CardProps>) => r.rerender(card(more)) };
}

describe('a card without the whole call', () => {
  it('says so, offers the host\'s ways, and nothing on it allows; Deny answers', () => {
    const read = vi.fn();
    const c = draw({ part: { text: 'Only the beginning', ways: [{ label: 'Read it again', onPress: read }] } });
    expect(screen.getByText('Only the beginning')).toBeTruthy();
    openMore();
    for (const name of [strings['agent.allowOnce'], strings['agent.allowSession'], modes['am.card.all']]) expect(button(name).disabled, name).toBe(true);
    button(strings['agent.deny']).focus();
    fireEvent.keyDown(button(strings['agent.deny']), { key: 'y' });
    expect(c.onDecide).not.toHaveBeenCalled();
    fireEvent.click(button('Read it again'));
    expect(read).toHaveBeenCalledTimes(1);
    fireEvent.click(button(strings['agent.deny']));
    expect(c.onDecide).toHaveBeenCalledTimes(1);
    expect(c.onDecide.mock.calls[0]![0]).toBe('deny');
  });

  it('allows once the call is there', () => {
    const c = draw({ part: { text: 'Loading' } });
    c.again({});
    expect(screen.queryByText('Loading')).toBeNull();
    fireEvent.click(button(strings['agent.allowOnce']));
    expect(c.onDecide).toHaveBeenCalledWith('once');
  });
});

describe('a card with the whole call', () => {
  const lines = Array.from({ length: 24 }, (_, i) => `mkdir -p site/part-${String(i + 1).padStart(2, '0')}`).join('\n');
  const wide = `${'photo.jpg '.repeat(199)}last-word`;
  it.each([['24 lines', lines], ['one line of 2,000 characters', wide]])('%s: every character is on the page', (_what, command) => {
    draw({ gate: { kind: 'confirm', risk: 'write', tool: 'bash', params: { command } } });
    const text = document.querySelector('[data-ask-gate] pre')!.textContent!;
    expect(text.replace(/\s+/g, ' ')).toContain(command.replace(/\s+/g, ' '));
    expect(button(strings['agent.allowOnce']).disabled).toBe(false);
  });

  it('its whole text, for a host without the parameters: drawn as written, and what a screen would hide waits for the tick', () => {
    const gate = { kind: 'confirm', risk: '', tool: 'bash' } as const;
    const c = draw({ gate: { ...gate, text: lines } });
    const text = () => document.querySelector('[data-ask-gate] pre')!.textContent!;
    expect(text()).toContain(lines);
    expect(button(strings['agent.allowOnce']).disabled).toBe(false);
    c.again({ gate: { ...gate, text: '**rm** notes.txt\u200b' } });
    expect(text()).toContain('**rm** notes.txt⟨');
    expect(button(strings['agent.allowOnce']).disabled).toBe(true);
  });
});

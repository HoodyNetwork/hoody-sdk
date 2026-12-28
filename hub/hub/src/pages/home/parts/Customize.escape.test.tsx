// Vitest: Escape closes "Customize Home" from wherever the focus is in its list, also right after a card's switch or its
// arrow was pressed. Alt+Up/Alt+Down on the same controls still moves the card and closes nothing.
// drawn: whether the drawer closes depends on which drawn control has the focus and which of its handlers stops the key
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import homeStrings from '../strings.en.json';
import { Customize } from './Customize';

const ALL = [{ key: 'bots', title: 'Bots' }, { key: 'billing', title: 'Billing' }, { key: 'email', title: 'Email' }];

function open() {
  const calls = { onDone: vi.fn(), onToggle: vi.fn(), onMove: vi.fn() };
  render(<Customize all={ALL} hiddenKeys={new Set()} onMoveTo={() => undefined} onReset={() => undefined} {...calls} />);
  const drawer = within(screen.getByRole('dialog'));
  return { ...calls, toggle: drawer.getByRole('switch', { name: 'Billing' }), up: drawer.getByRole('button', { name: homeStrings['customize.up'].replace('{{title}}', 'Billing') }) };
}

describe('Customize Home: Escape', () => {
  it('closes it after a switch was pressed', async () => {
    const { onDone, onToggle, toggle } = open();
    await userEvent.click(toggle);
    expect(onToggle).toHaveBeenCalledWith('billing', false);
    expect(toggle).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closes it after an arrow was pressed', async () => {
    const { onDone, onMove, up } = open();
    up.focus();
    await userEvent.keyboard('{Enter}');
    expect(onMove).toHaveBeenCalledWith('billing', -1);
    expect(up).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('Alt+Down on a switch moves its card and leaves the drawer open', async () => {
    const { onDone, onMove, toggle } = open();
    toggle.focus();
    await userEvent.keyboard('{Alt>}{ArrowDown}{/Alt}');
    expect(onMove).toHaveBeenCalledWith('billing', 1);
    expect(onDone).not.toHaveBeenCalled();
  });
});

// Vitest: a schedule's held operation names its attempt to the kit banner (OpNote: action, hold, earlier send). An open
// "Stop tracking this?" belongs to that attempt: another held send in the note's place closes it and closes nothing
// else; the same attempt drawn again keeps it.
import { render, screen, userEvent, waitFor, within } from '@app/testing';
import kitStates from '@kit/states/strings.en.json';
import { describe, expect, it, vi } from 'vitest';
import { OpNote } from './OpNote';
import type { Op } from './ops';

const held = (over: Partial<Op>): Op => ({ act: 'del', status: 'unknown', stuck: true, hold: 'h1', ...over });
const note = (op: Op, onDismiss: () => void) => <OpNote op={op} onCheck={() => undefined} onDismiss={onDismiss} />;
const ask = async () => {
  await userEvent.click(screen.getByRole('button', { name: kitStates['err.stopTracking'] }));
  return screen.getByRole('alertdialog');
};

describe('OpNote: the Stop tracking question follows its held send', () => {
  it.each([
    ['another hold', held({ hold: 'h2' })],
    ['another action', held({ act: 'pause' })],
    ['an earlier send', held({ earlier: true })],
  ] as const)('%s in its place closes the open question and nothing is dismissed', async (_name, next) => {
    const dismiss = vi.fn();
    const view = render(note(held({}), dismiss));
    await ask();
    // The same attempt drawn again (a new object, the same send): the question stays.
    view.rerender(note(held({}), dismiss));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    view.rerender(note(next, dismiss));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(dismiss).not.toHaveBeenCalled();
  });

  it('confirmed for the send it was opened for, it is dismissed once', async () => {
    const dismiss = vi.fn();
    render(note(held({}), dismiss));
    await userEvent.click(within(await ask()).getByRole('button', { name: kitStates['outcome.pending.dismissConfirm'] }));
    expect(dismiss).toHaveBeenCalledTimes(1);
  });
});

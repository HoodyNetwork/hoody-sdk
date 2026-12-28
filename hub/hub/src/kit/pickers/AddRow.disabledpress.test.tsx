// A press on the "New ..." line of a list while it is off must not cost the next one (controls/disabledPress.ts): the line is
// off, it is clicked, it comes on with no press anywhere else, and the one click that follows opens the form.
// drawn: only a real button that was clicked while it was off can lose the click after it
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AddRow } from './AddRow';

describe('AddRow: a click while it is off, then one click once it is on', () => {
  it('the one click closes the list and opens the form', async () => {
    const user = userEvent.setup();
    const close = vi.fn();
    const open = vi.fn();
    const draw = (off: boolean) => <AddRow add={{ label: 'New computer', onPress: open }} close={close} isDisabled={off} />;
    const { rerender } = render(draw(true));
    const line = screen.getByRole('button', { name: 'New computer' });
    expect(line).toBeDisabled();
    await user.click(line);
    expect(close).not.toHaveBeenCalled();
    rerender(draw(false));
    expect(line).toBeEnabled();
    await user.click(line);
    expect(close).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  });
});

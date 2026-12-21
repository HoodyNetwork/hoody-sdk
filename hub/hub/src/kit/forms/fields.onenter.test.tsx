// Vitest: TextField `onEnter` is the field's own Enter. An Enter the caller's own onKeyDown already took (a popup's
// choice: it called preventDefault) runs no `onEnter`, as in the terminal, where a consumed key never submits. React Aria
// hands each handler a copy of the event, so the field asks the event itself (isDefaultPrevented), not the copy's flag.
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { TextField } from './fields';

const PLAIN = { key: 'Enter', keyCode: 13 };

describe('TextField onEnter and the caller\'s own onKeyDown', () => {
  it('an Enter the caller prevented runs no onEnter; one it let through does', () => {
    const onEnter = vi.fn();
    let take = true;
    render(<TextField label="To" defaultValue="ada" onEnter={onEnter} onKeyDown={(e) => { if (take && e.key === 'Enter') e.preventDefault(); }} />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.keyDown(box, PLAIN);
    expect(onEnter).not.toHaveBeenCalled();
    take = false;
    fireEvent.keyDown(box, PLAIN);
    expect(onEnter).toHaveBeenCalledTimes(1);
  });
});

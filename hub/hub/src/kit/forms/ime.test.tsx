// Vitest: an input method's Enter (picking a candidate) is never the field's. Browsers mark it with `isComposing`, and
// Safari with keyCode 229 (its composition's last key has `isComposing` false). The kit check reads both, and every
// kit field that acts on Enter uses it: TextField `onEnter`, a Tabs rename, an AddressListField chip.
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Tabs } from '../controls/Tabs';
import { AddressListField } from './AddressListField';
import { TextField } from './fields';
import { isComposing, isComposingEnter, isOwnEnter } from './ime';

/** The two ways a browser marks a composition's Enter, and a plain Enter. */
const SAFARI = { key: 'Enter', keyCode: 229 };
const COMPOSING = { key: 'Enter', isComposing: true };
const PLAIN = { key: 'Enter', keyCode: 13 };

describe('isComposing / isComposingEnter / isOwnEnter', () => {
  it('reads isComposing and keyCode 229, on the event or its native event', () => {
    expect(isComposing({ key: 'a', nativeEvent: { isComposing: true } })).toBe(true);
    expect(isComposing({ key: 'Enter', keyCode: 229 })).toBe(true);
    expect(isComposing({ key: 'Enter', nativeEvent: { keyCode: 229 } })).toBe(true);
    expect(isComposing({ key: 'Enter', keyCode: 13, nativeEvent: { isComposing: false, keyCode: 13 } })).toBe(false);
    expect(isComposingEnter({ key: 'Enter', nativeEvent: { isComposing: true } })).toBe(true);
    expect(isComposingEnter({ key: 'a', keyCode: 229 })).toBe(false);
    expect(isOwnEnter({ key: 'Enter', keyCode: 13 })).toBe(true);
    expect(isOwnEnter({ key: 'Enter', keyCode: 229 })).toBe(false);
  });
});

describe('TextField onEnter', () => {
  it('runs on the person\'s Enter only, never on a composition\'s (either mark) or with a modifier', () => {
    const onEnter = vi.fn();
    render(<TextField label="Name" defaultValue="ada" onEnter={onEnter} />);
    const box = screen.getByRole('textbox', { name: 'Name' });
    fireEvent.keyDown(box, SAFARI);
    fireEvent.keyDown(box, COMPOSING);
    fireEvent.keyDown(box, { ...PLAIN, shiftKey: true });
    expect(onEnter).not.toHaveBeenCalled();
    fireEvent.keyDown(box, PLAIN);
    expect(onEnter).toHaveBeenCalledTimes(1);
  });

  it('takes the Enter it answers (the form is not submitted by it); other keys still reach a handler around it', () => {
    const onSubmit = vi.fn((e: { preventDefault(): void }) => e.preventDefault());
    const outer = vi.fn();
    const onEnter = vi.fn();
    render(
      // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- a listener around the field, for the test
      <div onKeyDown={(e) => outer(e.key)}>
        <form onSubmit={onSubmit}>
          <TextField label="Name" defaultValue="ada" onEnter={onEnter} />
        </form>
      </div>,
    );
    const box = screen.getByRole('textbox', { name: 'Name' });
    const enter = fireEvent.keyDown(box, PLAIN);
    expect(enter).toBe(false);
    expect(onEnter).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(box, { key: 'Escape' });
    expect(outer).toHaveBeenCalledWith('Escape');
  });
});

describe('kit fields ignore a composition\'s Enter', () => {
  it('a Tabs rename keeps editing on Safari\'s candidate Enter and saves on the person\'s', async () => {
    const onRename = vi.fn();
    render(<Tabs label="Board" items={[{ id: 'a', label: 'Overview' }, { id: 'b', label: 'Builds' }]} value="a" edit={{ onRename, onMove: () => {} }} />);
    await userEvent.dblClick(screen.getByText('Builds'));
    const input = screen.getByRole('textbox', { name: /Rename Builds/ });
    fireEvent.change(input, { target: { value: '配備' } });
    fireEvent.keyDown(input, SAFARI);
    expect(onRename).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: /Rename Builds/ })).toBeInTheDocument();
    fireEvent.keyDown(input, PLAIN);
    expect(onRename).toHaveBeenCalledWith('b', '配備');
  });

  it('an AddressListField makes no chip on a composition\'s Enter, and one on the person\'s', () => {
    function Harness() {
      const [value, setValue] = useState<string[]>([]);
      return <AddressListField label="To" value={value} onChange={setValue} />;
    }
    render(<Harness />);
    const box = screen.getByRole('textbox', { name: 'To' });
    fireEvent.change(box, { target: { value: 'ada@hoody.com' } });
    fireEvent.keyDown(box, SAFARI);
    fireEvent.keyDown(box, COMPOSING);
    expect(box).toHaveValue('ada@hoody.com');
    fireEvent.keyDown(box, PLAIN);
    expect(box).toHaveValue('');
  });
});
